#!/usr/bin/env python3
"""Extract oracle tables from Ironsworn-Lodestar-Expanded.pdf into src/data/oracles.json.

Strategy:
- pdfplumber word extraction (upright words only, which drops the rotated sidebar labels).
- Table titles located via the ModestoExpanded display font.
- Generic grid parser: range tokens (e.g. "1", "26", "1-4", "96-100") are detected,
  clustered into columns by right-edge x, and every other word is assigned to
  (column, row) by position. Handles 1-5 column layouts and wrapped row text.
- Per-table validation: rows must exactly tile the expected span with no gaps/overlaps.
  Failures abort loudly; nothing is silently dropped.
- A handful of layout-heavy tables (nested settlement names, quick name generator,
  scale rank, threat action, delve theme/domain masters, name template, battleground)
  are hand-keyed below, transcribed from pdftotext -layout output of the same PDF
  (pages noted inline) and still validated the same way.

Usage: python3 tools/parse_oracles.py <pdf> <out.json>
"""
import json, re, sys, unicodedata
from collections import defaultdict

import pdfplumber

DASH = '\u2013'
RANGE_RE = re.compile(r'^\d{1,3}(?:[\u2013-]\d{1,3})?$')

def norm(s):
    s = s.replace('\u2019', "'").replace('\u2018', "'").replace('\u201c', '"').replace('\u201d', '"')
    s = s.replace('\ufb01', 'fi').replace('\ufb02', 'fl').replace('\u2014', ' - ')
    return unicodedata.normalize('NFC', s)

def parse_range(tok):
    tok = tok.replace('-', DASH)
    if DASH in tok:
        lo, hi = tok.split(DASH)
        return int(lo), int(hi)
    v = int(tok)
    return v, v

# ---------------------------------------------------------------- grid parser

def words_in(page, bbox=None):
    ws = page.extract_words(extra_attrs=['upright', 'fontname', 'size'])
    ws = [w for w in ws if w['upright']]
    if bbox:
        x0, top, x1, bottom = bbox
        ws = [w for w in ws if x0 <= w['x0'] < x1 and top <= w['top'] < bottom]
    return ws

def row_starter_tokens(ws):
    """Range tokens that start a row: right edges cluster, nothing hugs their left."""
    def gap_ok(c):
        left = [w for w in ws if abs(w['top'] - c['top']) < 3 and w['x1'] <= c['x0'] + 1]
        if not left:
            return True
        return c['x0'] - max(w['x1'] for w in left) >= 7
    cands = [w for w in ws if RANGE_RE.match(w['text'])]
    # cluster by token center; columns are >50pt apart, single values may sit centered
    mid = lambda w: (w['x0'] + w['x1']) / 2
    cands.sort(key=mid)
    clusters = []
    for w in cands:
        if clusters and mid(w) - mid(clusters[-1][-1]) < 16:
            clusters[-1].append(w)
        else:
            clusters.append([w])
    # a real number column: >=3 tokens, most of them with clear space to their left
    clusters = [c for c in clusters
                if len(c) >= 3 and sum(gap_ok(w) for w in c) >= 0.6 * len(c)]
    return clusters

def grid_parse(ws, region_right=432):
    """Return list of (lo, hi, text) from a region's words."""
    clusters = row_starter_tokens(ws)
    if not clusters:
        return []
    tokset = {id(w) for c in clusters for w in c}
    cols = []
    for i, c in enumerate(clusters):
        text_start = max(w['x1'] for w in c) + 1
        col_end = min(w['x0'] for w in clusters[i + 1]) - 1 if i + 1 < len(clusters) else region_right
        toks = sorted(c, key=lambda w: w['top'])
        cols.append({'start': text_start, 'end': col_end, 'toks': toks, 'x0': min(w['x0'] for w in c)})
    rows = []  # (colidx, tokidx) -> list of words
    cells = defaultdict(list)
    dropped = []
    for w in ws:
        if id(w) in tokset:
            continue
        ci = None
        for i, col in enumerate(cols):
            zone_left = col['x0'] - 2
            if zone_left <= w['x0'] < col['end'] + 2:
                ci = i
        if ci is None:
            dropped.append(w['text'])
            continue
        col = cols[ci]
        ti = None
        for j, t in enumerate(col['toks']):
            if w['top'] >= t['top'] - 3.5:
                ti = j
        if ti is None:
            dropped.append(w['text'])   # header text above first row
            continue
        # footer cutoff: text far below the last token in its column
        if ti == len(col['toks']) - 1 and w['top'] > col['toks'][ti]['top'] + 11:
            dropped.append(w['text'])
            continue
        cells[(ci, ti)].append(w)
    for (ci, ti), wl in cells.items():
        wl.sort(key=lambda w: (round(w['top']), w['x0']))
        lo, hi = parse_range(cols[ci]['toks'][ti]['text'])
        rows.append((lo, hi, norm(' '.join(w['text'] for w in wl))))
    rows.sort(key=lambda r: r[0])
    return rows

def validate(name, rows, lo_expect=1, hi_expect=100):
    if not rows:
        raise SystemExit(f'FAIL {name}: no rows parsed')
    cur = lo_expect
    for lo, hi, text, *_ in rows:
        if lo != cur or hi < lo or not text.strip():
            raise SystemExit(f'FAIL {name}: bad row ({lo},{hi},{text!r}) expected lo={cur}\n{rows}')
        cur = hi + 1
    if cur != hi_expect + 1:
        raise SystemExit(f'FAIL {name}: coverage ends at {cur - 1}, expected {hi_expect}')

def finish(rows):
    out = []
    for lo, hi, text in rows:
        row = {'lo': lo, 'hi': hi, 'text': text}
        if re.search(r'roll twice', text, re.I):
            row['reroll'] = True
        out.append(row)
    return out

# ---------------------------------------------------------------- main

def title_regions(page):
    """[(title, top, x0s)] for Modesto display titles on a page."""
    ws = [w for w in words_in(page) if 'Modesto' in w['fontname'] and w['size'] > 11]
    lines = defaultdict(list)
    for w in ws:
        lines[round(w['top'] / 4)].append(w)
    out = []
    for k in sorted(lines):
        wl = sorted(lines[k], key=lambda w: w['x0'])
        out.append((' '.join(w['text'] for w in wl), min(w['top'] for w in wl), wl))
    return out

STOP_TITLES = ('SEEKING', 'BUILDING', 'ENVISIONING', 'MORE ORACLE')

def region_for(page, title_frag, expect_index=0):
    """bbox from the given title's bottom to the next title/stop-heading top."""
    regions = title_regions(page)
    hits = [i for i, (t, _, _) in enumerate(regions) if title_frag in t]
    i = hits[expect_index]
    top = regions[i][1] + 14
    bottom = page.height - 18
    if i + 1 < len(regions):
        bottom = regions[i + 1][1] - 2
    return (0, top, page.width, bottom)

def parse_simple(pdf, spec):
    """spec: (id, name, category, [(page, title_frag, idx), ...], lo, hi, note)"""
    tid, name, cat, locs, lo, hi, note = spec
    rows = []
    for pageno, frag, idx in locs:
        page = pdf.pages[pageno - 1]
        bbox = region_for(page, frag, idx)
        rows += grid_parse(words_in(page, bbox), region_right=page.width)
    rows.sort(key=lambda r: r[0])
    validate(tid, rows, lo, hi)
    t = {'id': tid, 'name': name, 'category': cat, 'source': 'lodestar', 'die': hi, 'rows': finish(rows)}
    if note:
        t['note'] = note
    return t

SIMPLE = [
    # id, name, category, [(page, title fragment, index)], lo, hi, note
    ('action', 'Action', 'core', [(51, 'CORE: ACTION', 0)], 1, 100, None),
    ('theme', 'Theme', 'core', [(52, 'CORE: THEME', 0)], 1, 100, None),
    ('descriptor', 'Descriptor', 'core', [(53, 'CORE: DESCRIPTOR', 0)], 1, 100, None),
    ('focus', 'Focus', 'core', [(54, 'CORE: FOCUS', 0)], 1, 100, None),
    ('overland-landmark', 'Overland Landmark', 'location', [(55, 'OVERLAND LANDMARK', 0)], 1, 100, None),
    ('overland-waypoint', 'Overland Waypoint', 'location',
     [(56, 'OVERLAND WAYPOINT', 0), (57, 'OVERLAND WAYPOINT', 0), (58, 'OVERLAND WAYPOINT', 0)], 1, 100,
     'Envision a location, discovery, or event at a journey waypoint.'),
    ('overland-peril', 'Overland Peril', 'location', [(59, 'OVERLAND PERIL', 0)], 1, 100, None),
    ('overland-opportunity', 'Overland Opportunity', 'location', [(60, 'OVERLAND OPPORTUNITY', 0)], 1, 100, None),
    ('coastal-landmark', 'Coastal Waters Landmark', 'location', [(61, 'COASTAL WATERS LANDMARK', 0)], 1, 100, None),
    ('coastal-waypoint', 'Coastal Waters Waypoint', 'location',
     [(61, 'COASTAL WATERS WAYPOINT', 0), (62, 'COASTAL WATERS WAYPOINT', 0)], 1, 100, None),
    ('coastal-peril', 'Coastal Waters Peril', 'location', [(63, 'COASTAL WATERS PERIL', 0)], 1, 100, None),
    ('coastal-opportunity', 'Coastal Waters Opportunity', 'location', [(64, 'COASTAL WATERS OPPORTUNITY', 0)], 1, 100, None),
    ('settlement-type', 'Settlement Type', 'settlement', [(65, 'SETTLEMENT: TYPE', 0)], 1, 100, None),
    ('settlement-condition', 'Settlement Condition', 'settlement', [(65, 'SETTLEMENT: CONDITION', 0)], 1, 100, None),
    ('settlement-disposition', 'Settlement Disposition', 'settlement', [(65, 'SETTLEMENT: DISPOSITION', 0)], 1, 100, None),
    ('settlement-first-look', 'Settlement First Look', 'settlement', [(66, 'FIRST LOOK', 0)], 1, 100, None),
    ('settlement-projects', 'Settlement Projects', 'settlement', [(67, 'PROJECTS', 0)], 1, 100, None),
    ('settlement-troubles', 'Settlement Troubles', 'settlement', [(67, 'TROUBLES', 0)], 1, 100, None),
    ('settlement-touchstones', 'Settlement Cultural Touchstones', 'settlement', [(68, 'CULTURAL', 0)], 1, 100, None),
    ('char-first-look', 'Character First Look', 'character', [(71, 'FIRST LOOK', 0)], 1, 100, None),
    ('char-activity', 'Character Activity', 'character', [(71, 'ACTIVITY', 0)], 1, 100, None),
    ('char-disposition', 'Character Disposition', 'character', [(72, 'DISPOSITION', 0)], 1, 100, None),
    ('char-role', 'Character Role', 'character', [(72, 'ROLE', 0)], 1, 100, None),
    ('char-goal', 'Character Goal', 'character', [(72, 'GOAL', 0)], 1, 100, None),
    ('char-details', 'Character Revealed Details', 'character', [(73, 'REVEALED DETAILS', 0)], 1, 100, None),
    ('char-name-1', 'Ironlander Name (Set 1)', 'character', [(74, 'IRONLANDER SET 1', 0)], 1, 100, None),
    ('char-name-2', 'Ironlander Name (Set 2)', 'character', [(75, 'IRONLANDER SET 2', 0)], 1, 100, None),
    ('delve-name-description', 'Site Name: Description', 'delve site', [(83, 'NAME (DESCRIPTION)', 0)], 1, 100, None),
    ('delve-name-detail', 'Site Name: Detail', 'delve site', [(84, 'NAME (DETAIL)', 0)], 1, 100, None),
    ('delve-name-namesake', 'Site Name: Namesake', 'delve site', [(84, 'NAME (NAMESAKE)', 0)], 1, 100, None),

    ('delve-trap-trigger', 'Trap Trigger', 'delve site', [(86, 'TRAP TRIGGER', 0)], 1, 100, None),
    ('delve-trap-component', 'Trap Component', 'delve site', [(86, 'TRAP COMPONENT', 0)], 1, 100, None),
    ('monstrosity-size', 'Monstrosity Size', 'monstrosity', [(87, 'SIZE', 0)], 1, 100, None),
    ('monstrosity-form', 'Monstrosity Primary Form', 'monstrosity', [(87, 'PRIMARY FORM', 0)], 1, 100, None),
    ('monstrosity-characteristics', 'Monstrosity Characteristics', 'monstrosity', [(87, 'CHARACTERISTICS', 0)], 1, 100, None),
    ('monstrosity-abilities', 'Monstrosity Abilities', 'monstrosity', [(88, 'ABILITIES', 0)], 1, 100, None),
    ('threat-burgeoning-conflict', 'Threat: Burgeoning Conflict', 'threat', [(90, 'BURGEONING CONFLICT', 0)], 1, 100, None),
    ('threat-cursed-site', 'Threat: Cursed Site', 'threat', [(90, 'CURSED SITE', 0)], 1, 100, None),
    ('threat-environmental-calamity', 'Threat: Environmental Calamity', 'threat', [(90, 'ENVIRONMENTAL CALAMITY', 0)], 1, 100, None),
    ('threat-malignant-plague', 'Threat: Malignant Plague', 'threat', [(91, 'MALIGNANT PLAGUE', 0)], 1, 100, None),
    ('threat-rampaging-creature', 'Threat: Rampaging Creature', 'threat', [(91, 'RAMPAGING CREATURE', 0)], 1, 100, None),
    ('threat-ravaging-horde', 'Threat: Ravaging Horde', 'threat', [(91, 'RAVAGING HORDE', 0)], 1, 100, None),
    ('threat-scheming-leader', 'Threat: Scheming Leader', 'threat', [(92, 'SCHEMING LEADER', 0)], 1, 100, None),
    ('threat-power-hungry-mystic', 'Threat: Power-Hungry Mystic', 'threat', [(92, 'POWER-HUNGRY MYSTIC', 0)], 1, 100, None),
    ('threat-zealous-cult', 'Threat: Zealous Cult', 'threat', [(92, 'ZEALOUS CULT', 0)], 1, 100, None),
    ('story-region', 'Region', 'story', [(93, 'STORY: REGION', 0)], 1, 100, None),
    ('story-plot-twist', 'Plot Twist', 'story', [(93, 'PLOT TWIST', 0)], 1, 100,
     'Introduce a narrative surprise; useful on a miss with a match.'),
    ('story-clue', 'Clue', 'story', [(94, 'STORY: CLUE', 0)], 1, 100, None),
    ('combat-tactic', 'Combat Tactic', 'combat', [(95, 'TACTIC', 0)], 1, 100, None),
    ('combat-event-method', 'Combat Event Method', 'combat', [(96, 'EVENT METHOD', 0)], 1, 100,
     'Pair with Event Target: [method] + [target].'),
    ('combat-event-target', 'Combat Event Target', 'combat', [(96, 'EVENT TARGET', 0)], 1, 100, None),
    ('magic-backlash', 'Ritual Backlash', 'magic', [(97, 'RITUAL BACKLASH', 0)], 1, 100,
     'Can supplement or replace Pay the Price for a failed ritual.'),
    ('magic-mystic-effect', 'Mystic Effect', 'magic', [(98, 'MYSTIC EFFECT', 0)], 1, 100, None),
]

THEMES = ['Ancient', 'Corrupted', 'Fortified', 'Hallowed', 'Haunted', 'Infested', 'Ravaged', 'Wild']
DOMAINS = ['Barrow', 'Cavern', 'Frozen Cavern', 'Icereach', 'Mine', 'Pass', 'Ruin', 'Sea Cave',
           'Shadowfen', 'Stronghold', 'Tanglewood', 'Underkeep']

def parse_cards(pdf, pages, names, kind):
    """Theme/domain cards: 2 per row, 2 rows per page. Features + Dangers subtables."""
    out = []
    order = list(names)
    for pageno in pages:
        page = pdf.pages[pageno - 1]
        regions = title_regions(page)
        # each region line holds two card titles; split words at the page midline
        bands = []
        for _, top, wl in regions:
            wl = sorted(wl, key=lambda w: w['x0'])
            gaps = [(wl[i + 1]['x0'] - wl[i]['x1'], i) for i in range(len(wl) - 1)]
            cut = max(gaps)[1] + 1 if gaps else len(wl)
            left, right = wl[:cut], wl[cut:]
            split_x = right[0]['x0'] - 8 if right else page.width
            bands.append((top, ' '.join(w['text'] for w in left).title(), ' '.join(w['text'] for w in right).title(), split_x))
        for bi, (top, lname, rname, split_x) in enumerate(bands):
            bottom = bands[bi + 1][0] - 2 if bi + 1 < len(bands) else page.height - 16
            for side, cname in ((0, lname), (1, rname)):
                if cname.replace(' ', '') == '':
                    continue
                assert order and order[0].lower() == cname.lower(), f'card order: got {cname}, want {order[0]}'
                order.pop(0)
                x0 = 0 if side == 0 else split_x
                x1 = split_x if side == 0 else page.width
                ws = words_in(page, (x0, top + 12, x1, bottom))
                # segment at the Features / Dangers labels
                labels = sorted([w for w in ws if w['text'] in ('Features', 'Dangers')], key=lambda w: w['top'])
                assert len(labels) == 2, f'{cname}: expected 2 labels, got {[w["text"] for w in labels]}'
                segs = []
                for li, lw in enumerate(labels):
                    seg_top = lw['top'] + 8
                    seg_bot = labels[li + 1]['top'] - 1 if li + 1 < len(labels) else bottom
                    seg_ws = [w for w in ws if seg_top <= w['top'] < seg_bot]
                    segs.append((lw['text'], grid_parse(seg_ws, region_right=x1)))
                for label, rows in segs:
                    sub = label.lower()
                    slug = re.sub(r'[^a-z]+', '-', cname.lower()).strip('-')
                    tid = f'delve-{kind}-{slug}-{sub}'
                    if kind == 'theme':
                        lo, hi = (1, 20) if sub == 'features' else (1, 30)
                    else:
                        lo, hi = (21, 100) if sub == 'features' else (31, 45)
                    validate(tid, rows, lo, hi)
                    out.append({'id': tid, 'name': f'{cname} \u00b7 {kind.title()} {label}',
                                'category': 'delve site', 'source': 'lodestar', 'die': 100,
                                'rows': finish(rows)})
    assert not order, f'cards missing: {order}'
    return out

def parse_firstborn(pdf):
    page = pdf.pages[75]  # pdf page 76
    bbox = region_for(page, 'FIRSTBORN', 0)
    ws = words_in(page, bbox)
    clusters = row_starter_tokens(ws)
    assert len(clusters) == 1, 'firstborn: expected single roll column'
    toks = sorted(clusters[0], key=lambda w: w['top'])
    header_top = toks[0]['top'] - 4
    heads = [w for w in ws if w['top'] < header_top and w['text'] in ('Elf', 'Giant', 'Varou', 'Troll')]
    heads.sort(key=lambda w: w['x0'])
    assert [h['text'] for h in heads] == ['Elf', 'Elf', 'Giant', 'Varou', 'Troll'], [h['text'] for h in heads]
    bounds = [h['x0'] - 3 for h in heads] + [page.width]
    kins = ['elf', 'elf2', 'giant', 'varou', 'troll']
    tables = {k: [] for k in kins}
    tokset = {id(t) for t in toks}
    for i, t in enumerate(toks):
        lo, hi = parse_range(t['text'])
        row_top, row_bot = t['top'] - 3.5, (toks[i + 1]['top'] - 3.5 if i + 1 < len(toks) else t['top'] + 11)
        roww = [w for w in ws if id(w) not in tokset and row_top <= w['top'] < row_bot and w['top'] >= header_top]
        for k, (bx0, bx1) in zip(kins, zip(bounds, bounds[1:])):
            cell = sorted([w for w in roww if bx0 <= w['x0'] < bx1], key=lambda w: w['x0'])
            assert cell, f'firstborn {k} {lo}-{hi}: empty cell'
            tables[k].append((lo, hi, norm(' '.join(w['text'] for w in cell))))
    elf = [(lo, hi, f'{a} / {b}') for (lo, hi, a), (_, _, b) in zip(tables['elf'], tables['elf2'])]
    out = []
    for tid, nm, rows in (('char-name-elf', 'Elf Name', elf), ('char-name-giant', 'Giant Name', tables['giant']),
                          ('char-name-varou', 'Varou Name', tables['varou']), ('char-name-troll', 'Troll Name', tables['troll'])):
        validate(tid, rows, 1, 100)
        out.append({'id': tid, 'name': nm, 'category': 'character', 'source': 'lodestar', 'die': 100, 'rows': finish(rows)})
    return out

def parse_place(pdf):
    """Site Name (Place), pp.85-86: a matrix of 12 d100 columns, one per domain.

    Emits delve-name-place-<domain> tables plus a delve-name-place dispatch table
    whose rows mirror the domain roll ranges (so [Place] can be rolled standalone).
    """
    out = []
    dispatch = []
    for pageno in (85, 86):
        page = pdf.pages[pageno - 1]
        bbox = region_for(page, 'NAME (PLACE)', 0)
        ws = words_in(page, bbox)
        # band headers: "<range> / <Domain...>"; group words into lines by top proximity
        lines = []
        for w in sorted(ws, key=lambda w: w['top']):
            if lines and w['top'] - lines[-1][-1]['top'] < 2.5:
                lines[-1].append(w)
            else:
                lines.append([w])
        headers = []  # (top, [(x0, lo, hi, domain)])
        for wl in lines:
            wl = sorted(wl, key=lambda w: w['x0'])
            texts = [w['text'] for w in wl]
            if '/' in texts and RANGE_RE.match(texts[0]):
                cells, cur = [], None
                for w in wl:
                    if RANGE_RE.match(w['text']):
                        if cur:
                            cells.append(cur)
                        lo, hi = parse_range(w['text'])
                        cur = {'x0': w['x0'], 'lo': lo, 'hi': hi, 'name': []}
                    elif w['text'] != '/' and cur:
                        cur['name'].append(w['text'])
                if cur:
                    cells.append(cur)
                headers.append((min(w['top'] for w in wl), cells))
        assert headers, f'place p{pageno}: no band headers found'
        header_tops = [h[0] for h in headers] + [bbox[3]]
        for bi, (htop, cells) in enumerate(headers):
            band_bot = header_tops[bi + 1] - 2
            xs = [c['x0'] - 4 for c in cells] + [page.width]
            for ci, c in enumerate(cells):
                zone = [w for w in ws if xs[ci] <= w['x0'] < xs[ci + 1] and htop + 8 <= w['top'] < band_bot]
                rows = grid_parse(zone, region_right=xs[ci + 1])
                dom = ' '.join(c['name'])
                slug = re.sub(r'[^a-z]+', '-', dom.lower()).strip('-')
                tid = f'delve-name-place-{slug}'
                validate(tid, rows, 1, 100)
                out.append({'id': tid, 'name': f'Site Name: Place \u00b7 {dom}', 'category': 'delve site',
                            'source': 'lodestar', 'die': 100, 'rows': finish(rows)})
                dispatch.append({'lo': c['lo'], 'hi': c['hi'], 'text': dom, 'goto': [tid]})
    dispatch.sort(key=lambda r: r['lo'])
    validate('delve-name-place', [(r['lo'], r['hi'], r['text']) for r in dispatch], 1, 100)
    assert [r['text'] for r in dispatch] == DOMAINS, [r['text'] for r in dispatch]
    out.append({'id': 'delve-name-place', 'name': 'Site Name: Place', 'category': 'delve site',
                'source': 'lodestar', 'die': 100, 'rows': dispatch,
                'note': 'Place names are keyed to the site\u2019s domain; rolled standalone, this first picks a domain.'})
    return out

def parse_magnitude(pdf):
    page = pdf.pages[98]  # pdf page 99
    bbox = region_for(page, 'SCALE: MAGNITUDE', 0)
    ws = words_in(page, bbox)
    clusters = row_starter_tokens(ws)
    assert len(clusters) == 3, f'magnitude: expected 3 columns, got {len(clusters)}'
    names = [['Size', 'Time', 'Value'], ['Number', 'Power', 'Influence'], ['Distance', 'Complexity', 'Disposition']]
    present = {w['text'] for w in ws}
    for col in names:
        for n in col:
            assert n in present, f'magnitude label {n} not found'
    out = []
    xs = [min(w['x0'] for w in c) for c in clusters] + [page.width]
    for ci in range(3):
        zone = [w for w in ws if xs[ci] - 16 <= w["x0"] < xs[ci + 1] - 16]
        labels = sorted([w for w in zone if w['text'] in names[ci]], key=lambda w: w['top'])
        assert [w['text'] for w in labels] == names[ci], f'magnitude col {ci}: {[w["text"] for w in labels]}'
        tops = [w['top'] for w in labels] + [bbox[3]]
        for si, nm in enumerate(names[ci]):
            sub_zone = [w for w in zone if tops[si] + 6 <= w['top'] < tops[si + 1] - 1]
            sub = grid_parse(sub_zone, region_right=xs[ci + 1] - 2)
            tid = 'scale-' + nm.lower()
            validate(tid, sub, 1, 100)
            out.append({'id': tid, 'name': f'Scale: {nm}', 'category': 'scale', 'source': 'lodestar',
                        'die': 100, 'rows': finish(sub)})
    return out

# ------------------------------------------------- hand-keyed tables
# Transcribed from `pdftotext -layout` output of this same PDF; page refs are PDF pages.
# Validated with the same coverage checks as parsed tables.

def hk(tid, name, cat, rows, lo=1, hi=100, note=None, chain=None):
    validate(tid, rows, lo, hi)
    t = {'id': tid, 'name': name, 'category': cat, 'source': 'lodestar', 'die': hi, 'rows': []}
    for r in rows:
        row = {'lo': r[0], 'hi': r[1], 'text': r[2]}
        if len(r) > 3 and r[3]:
            row.update(r[3])
        if re.search(r'roll twice', r[2], re.I):
            row['reroll'] = True
        t['rows'].append(row)
    if note:
        t['note'] = note
    if chain:
        t['chain'] = chain
    return t

def hand_keyed():
    T = []
    # p.52 - Building a Prompt
    T.append(hk('building-a-prompt', 'Building a Prompt', 'core', [
        (1, 20, 'Action + Theme', {'goto': ['action', 'theme']}),
        (21, 40, 'Descriptor + Focus', {'goto': ['descriptor', 'focus']}),
        (41, 55, 'Action + Focus', {'goto': ['action', 'focus']}),
        (56, 70, 'Descriptor + Theme', {'goto': ['descriptor', 'theme']}),
        (71, 85, 'Action + Descriptor + Focus', {'goto': ['action', 'descriptor', 'focus']}),
        (86, 100, 'Action + Descriptor + Theme', {'goto': ['action', 'descriptor', 'theme']}),
    ], note='Rolls a structured prompt across the Core oracles.'))
    # p.77 - Delve Site: Theme / Domain masters (name - detail)
    theme_rows = [
        (1, 11, 'Ancient - This place holds the secrets of a bygone age'),
        (12, 23, 'Corrupted - This place is tainted by dark magic'),
        (24, 35, 'Fortified - Foes defend this place against intruders'),
        (36, 48, 'Hallowed - The faithful worship here'),
        (49, 61, 'Haunted - Restless spirits are bound to this place'),
        (62, 74, 'Infested - Foul creatures dwell here'),
        (75, 87, 'Ravaged - Time, disaster, or strife have taken their toll'),
        (88, 100, 'Wild - Nature prevails in this place'),
    ]
    T.append(hk('delve-site-theme', 'Delve Site Theme', 'delve site', theme_rows))
    domain_rows = [
        (1, 6, 'Barrow - The dead are enshrined here'),
        (7, 18, 'Cavern - A place of stone and darkness'),
        (19, 28, 'Frozen Cavern - A place of deep caves and eternal cold'),
        (29, 32, 'Icereach - A frigid landscape formed of frozen seas'),
        (33, 38, 'Mine - Tunnels dug greedily and deep'),
        (39, 48, 'Pass - Treacherous paths over high mountains'),
        (49, 58, 'Ruin - The crumbling legacy of a dead civilization'),
        (59, 68, 'Sea Cave - Stone passages carved by ocean waves'),
        (69, 78, 'Shadowfen - A primeval marsh, cloaked in mist'),
        (79, 83, 'Stronghold - A fortress secured against trespassers'),
        (84, 95, 'Tanglewood - A perilous forest of eternal shadow'),
        (96, 100, 'Underkeep - An age-old subterranean dungeon'),
    ]
    T.append(hk('delve-site-domain', 'Delve Site Domain', 'delve site', domain_rows))
    # p.83 - Delve Site: Name (Template)
    T.append(hk('delve-name-template', 'Site Name: Template', 'delve site', [
        (1, 25, '[Description] [Place]', {'goto': ['delve-name-description', 'delve-name-place']}),
        (26, 50, '[Place] of [Detail]', {'goto': ['delve-name-place', 'delve-name-detail']}),
        (51, 70, '[Place] of [Description] [Detail]', {'goto': ['delve-name-place', 'delve-name-description', 'delve-name-detail']}),
        (71, 80, "[Place] of [Namesake's] [Detail]", {'goto': ['delve-name-place', 'delve-name-namesake', 'delve-name-detail']}),
        (81, 85, "[Namesake's] [Place]", {'goto': ['delve-name-namesake', 'delve-name-place']}),
        (86, 95, '[Description] [Place] of [Namesake]', {'goto': ['delve-name-description', 'delve-name-place', 'delve-name-namesake']}),
        (96, 100, '[Place] of [Namesake]', {'goto': ['delve-name-place', 'delve-name-namesake']}),
    ], note='Roll the template, then fill the blanks from the name tables.'))
    # p.89 - Threat: Category (chains to the specific threat tables)
    T.append(hk('threat-category', 'Threat Category', 'threat', [
        (1, 12, 'Burgeoning Conflict', {'goto': ['threat-burgeoning-conflict']}),
        (13, 24, 'Cursed Site', {'goto': ['threat-cursed-site']}),
        (25, 34, 'Environmental Calamity', {'goto': ['threat-environmental-calamity']}),
        (35, 46, 'Malignant Plague', {'goto': ['threat-malignant-plague']}),
        (47, 60, 'Rampaging Creature', {'goto': ['threat-rampaging-creature']}),
        (61, 72, 'Ravaging Horde', {'goto': ['threat-ravaging-horde']}),
        (73, 84, 'Scheming Leader', {'goto': ['threat-scheming-leader']}),
        (85, 94, 'Power-Hungry Mystic', {'goto': ['threat-power-hungry-mystic']}),
        (95, 99, 'Zealous Cult', {'goto': ['threat-zealous-cult']}),
        (100, 100, 'Roll Twice', {'reroll': True}),
    ]))
    # p.89 - Threat: Action (Advance a Threat)
    T.append(hk('threat-action', 'Threat Action', 'threat', [
        (1, 30, 'The threat readies its next step, or a new danger looms. If you are in a position to prevent this development, you may attempt to do so. If you succeed, Reach a Milestone. Otherwise, mark menace.'),
        (31, 70, 'The threat works subtly to advance toward its goal, or the danger escalates. Mark menace.'),
        (71, 100, 'The threat makes a dramatic and immediate move, or a major event reveals new complications. Mark menace twice.'),
    ]))
    # p.95 - Combat: Battleground (environment + examples)
    T.append(hk('combat-battleground', 'Combat Battleground', 'combat', [
        (1, 5, 'Slippery surface (mud, ice, rain-slick rocks)'),
        (6, 10, 'Encumbering terrain (water, muck, deep snow, webs)'),
        (11, 15, 'Precipitous drop (cliff, ravine, pit, stairs)'),
        (16, 20, 'Obstructed path (barricade, toppled ruin, fallen tree)'),
        (21, 25, 'High ground (mound, outcropping, climbable structure)'),
        (26, 30, 'Cluttered terrain (rubble, rocks, roots)'),
        (31, 35, 'Low visibility (darkness, smoke, mist, torrential rain)'),
        (36, 40, 'Impassable border (deep waterway, high wall, cliff face, locked door)'),
        (41, 45, 'Scattered cover (low walls, boulders, trees, crates)'),
        (46, 50, 'Cramped spaces (narrow tunnel, crowded room, dense woods)'),
        (51, 55, 'Treacherous ground (fire pit, boiling hot spring, quagmire)'),
        (56, 60, 'Restricted approach (bridge, corridor, river ford, narrow canyon)'),
        (61, 65, 'Collapsing foundation (crumbling ruins, thin ice, undermined earth)'),
        (66, 70, 'Bounded space (dueling circle, woodland clearing, standing stones)'),
        (71, 75, 'Pitched ground (steep hillside, rooftop, collapsed ruin, ship deck)'),
        (76, 80, 'Hidden hazard (trap, sinkhole, lurking creature, waiting ambushers)'),
        (81, 85, 'Frenzied distractions (noncombatants, panicked creatures, insect swarms)'),
        (86, 90, 'Destructive chaos (storm, fire, flooding, rampaging creature)'),
        (91, 95, 'Unnatural forces (mystic energies, runic symbols, sorcerous artifacts)'),
        (96, 100, 'Cursed ground (corpses, shambling undead, ghostly specters)'),
    ]))
    # p.100 - Scale: Rank
    T.append(hk('scale-rank', 'Challenge Rank', 'scale', [
        (1, 15, 'Troublesome'),
        (16, 35, 'Dangerous'),
        (36, 65, 'Formidable'),
        (66, 85, 'Extreme'),
        (86, 100, 'Epic'),
    ], note='Randomly set the challenge rank of a quest, journey, or foe.'))
    # p.68-69 - Settlement: Name (category + subtables)
    T.append(hk('settlement-name', 'Settlement Name', 'settlement', [
        (1, 15, 'Terrain Feature', {'goto': ['settlement-name-terrain']}),
        (16, 30, 'Key Structure', {'goto': ['settlement-name-structure']}),
        (31, 45, 'Creature', {'goto': ['settlement-name-creature']}),
        (46, 60, 'Historical Event', {'goto': ['settlement-name-event']}),
        (61, 75, 'Old Language', {'goto': ['settlement-name-language']}),
        (76, 90, 'Environment', {'goto': ['settlement-name-environment']}),
        (91, 100, 'Something Else', {'goto': ['settlement-name-else']}),
    ], note='Roll the category, then the example table; or invent a name that fits the theme.'))
    def name_sub(tid, nm, names10):
        rows = [(i * 10 + 1, i * 10 + 10, n) for i, n in enumerate(names10)]
        return hk(tid, nm, 'settlement', rows)
    T.append(name_sub('settlement-name-terrain', 'Settlement Name: Terrain Feature',
        ['Highmount', 'Brackwater', 'Frostwood', 'Redcrest', 'Grimtree', 'Stoneford', 'Deepwater', 'Whitefall', 'Graycliff', 'Three Rivers']))
    T.append(name_sub('settlement-name-structure', 'Settlement Name: Key Structure',
        ['Whitebridge', 'Lonefort', 'Highcairn', 'Redhall', 'Darkwell', 'Timberwall', 'Stonetower', 'Thornhall', 'Cinderhome', 'Fallowfield']))
    T.append(name_sub('settlement-name-creature', 'Settlement Name: Creature',
        ['Ravencliff', 'Bearmark', 'Wolfcrag', 'Eaglespire', "Wyvern's Rest", 'Boarwood', 'Foxhollow', 'Elderwatch', 'Elkfield', 'Dragonshadow']))
    T.append(name_sub('settlement-name-event', 'Settlement Name: Historical Event',
        ['Swordbreak', "Fool's Fall", 'Firstmeet', 'Brokenhelm', 'Mournhaunt', "Olgar's Stand", 'Lostwater', "Rojirra's Lament", 'Lastmarch', 'Rockfall']))
    T.append(name_sub('settlement-name-language', 'Settlement Name: Old Language',
        ['Abon', 'Daveza', 'Damula', 'Essus', 'Sina', 'Kazeera', 'Khazu', 'Sova', 'Nabuma', 'Tiza']))
    T.append(name_sub('settlement-name-environment', 'Settlement Name: Environment',
        ['Winterhome', 'Windhaven', 'Stormrest', 'Bleakfrost', 'Springtide', 'Duskmoor', 'Frostcrag', 'Springbrook', 'Icebreak', 'Summersong']))
    T.append(name_sub('settlement-name-else', 'Settlement Name: Something Else',
        ['Trade good (Ironhome)', 'Old World city (New Arkesh)', 'Founder or elder (Kei\'s Hall)', 'God (Elisora)',
         'Historical item (Blackhelm)', 'Firstborn heritage (Elfbrook)', 'Elvish word or name (Nessana)',
         'Mythic belief or event (Ghostwalk)', 'Positive term (Hope)', 'Negative term (Forsaken)']))
    # p.70 - Settlement: Quick Name Generator (roll prefix + suffix; each row offers two picks)
    QN = [
        (1, 4, 'Lost-', '-grove', 'Forge-', '-break'), (5, 8, 'Gloom-', '-haven', 'Fallow-', '-mire'),
        (9, 12, 'Night-', '-bourne', 'Red-', '-brook'), (13, 16, 'Stone-', '-bridge', 'Wyrd-', '-wick'),
        (17, 20, 'Bright-', '-peak', 'Bleak-', '-harrow'), (21, 24, 'Dusk-', '-shard', 'Wood-', '-hall'),
        (25, 28, 'White-', '-glade', 'Gray-', '-watch'), (29, 32, 'Grim-', '-hold', 'Draug-', '-well'),
        (33, 36, 'Wrath-', '-stead', 'High-', '-gate'), (37, 40, 'Sword-', '-crest', 'Raven-', '-mount'),
        (41, 43, 'Wyrm-', '-rock', 'Deep-', '-ridge'), (44, 46, 'Shield-', '-fall', 'Tide-', '-ward'),
        (47, 49, 'Keld-', '-mark', 'Ash-', '-mere'), (50, 52, 'Low-', '-fen', 'Frost-', '-field'),
        (53, 55, 'Troll-', '-barrow', 'Dark-', '-river'), (56, 58, 'New-', '-ford', 'Storm-', '-hill'),
        (59, 61, 'Mead-', '-wood', 'Ember-', '-tarn'), (62, 64, 'Drift-', '-run', 'Flint-', '-spire'),
        (65, 67, 'Wolf-', '-croft', 'Thorn-', '-scar'), (68, 70, 'Long-', '-knoll', 'Axe-', '-roost'),
        (71, 73, 'Iron-', '-march', 'Black-', '-shade'), (74, 76, 'Shale-', '-reach', 'Nettle-', '-stone'),
        (77, 79, 'Woad-', '-bluff', 'Broad-', '-nest'), (80, 82, 'Rock-', '-holt', 'Hearth-', '-pass'),
        (83, 85, 'Murk-', '-home', 'Ice-', '-point'), (86, 88, 'Moon-', '-hope', 'Bitter-', '-vault'),
        (89, 91, 'Fire-', '-wark', 'Great-', '-cairn'), (92, 94, 'Green-', '-burrow', 'Bear-', '-hollow'),
        (95, 97, 'Gold-', '-glen', 'Skarn-', '-moor'), (98, 100, 'Mourn-', '-mist', 'Shade-', '-crag'),
    ]
    T.append(hk('settlement-quick-name-prefix', 'Quick Name: Prefix', 'settlement',
                [(lo, hi, f'{p1} or {p2}') for lo, hi, p1, s1, p2, s2 in QN],
                chain=['settlement-quick-name-suffix'],
                note='Roll a prefix and a suffix; take your pick in each row.'))
    T.append(hk('settlement-quick-name-suffix', 'Quick Name: Suffix', 'settlement',
                [(lo, hi, f'{s1} or {s2}') for lo, hi, p1, s1, p2, s2 in QN]))
    return T

def main():
    pdf_path, out_path = sys.argv[1], sys.argv[2]
    pdf = pdfplumber.open(pdf_path)
    tables = []
    for spec in SIMPLE:
        tables.append(parse_simple(pdf, spec))
    tables += parse_cards(pdf, [78, 79], THEMES, 'theme')
    tables += parse_cards(pdf, [80, 81, 82], DOMAINS, 'domain')
    tables += parse_firstborn(pdf)
    tables += parse_place(pdf)
    tables += parse_magnitude(pdf)
    tables += hand_keyed()
    ids = [t['id'] for t in tables]
    assert len(ids) == len(set(ids)), 'duplicate table ids'
    # verify goto/chain targets exist
    idset = set(ids)
    for t in tables:
        for r in t['rows']:
            for g in r.get('goto', []):
                assert g in idset, f'{t["id"]}: goto {g} missing'
        for g in t.get('chain', []):
            assert g in idset, f'{t["id"]}: chain {g} missing'
    order = ['core', 'location', 'settlement', 'character', 'delve site', 'monstrosity',
             'threat', 'story', 'combat', 'magic', 'scale']
    tables.sort(key=lambda t: order.index(t['category']))
    with open(out_path, 'w') as f:
        json.dump(tables, f, indent=1, ensure_ascii=False)
    nrows = sum(len(t['rows']) for t in tables)
    print(f'OK: {len(tables)} tables, {nrows} rows -> {out_path}')

if __name__ == '__main__':
    main()
