import json, re, unicodedata

RAW = open('/home/claude/assets_raw.txt').read()
RAW = RAW.replace('SHAD0W-WALK', 'SHADOW-WALK').replace('\u2019', "'").replace('\u2018', "'").replace('\u201c','"').replace('\u201d','"').replace('\u2026','...')

CATS = {
 'companion': ['CAVE LION','HAWK','HORSE','HOUND','KINDRED','MAMMOTH','OWL','RAVEN','GIANT SPIDER','YOUNG WYVERN'],
 'path': ['ALCHEMIST','ANIMAL KIN','BANNER-SWORN','BATTLE-SCARRED','BLADE-BOUND','BONDED','COMMANDER','DANCER','DEVOTANT','EMPOWERED','FATED','FORTUNE HUNTER','HERBALIST','HONORBOUND','IMPROVISER','INFILTRATOR','LOREKEEPER','LOYALIST','MASKED','OATHBREAKER','OUTCAST','PRETENDER','REVENANT','RIDER','RITUALIST','SHADOW-KIN','SIGHTED','SLAYER','SPIRIT-BOUND','STORYWEAVER','TRICKSTER','VETERAN','WATERBORN','WAYFINDER','WEAPONMASTER','WILDBLOOD','WRIGHT'],
 'combat talent': ['ARCHER','BERSERKER','BRAWLER','CUTTHROAT','DUELIST','FLETCHER','IRONCLAD','LONG-ARM','SHIELD-BEARER','SKIRMISHER','SLINGER','SUNDERER','SWORDMASTER','THUNDER-BRINGER'],
 'ritual': ['AUGUR','AWAKENING','BIND','COMMUNION','DIVINATION','INVOKE','KEEN','LEECH','LIGHTBEARER','SCRY','SHADOW-WALK','SWAY','TALISMAN','TETHER','TOTEM','VISAGE','WARD'],
}
NAME2CAT = {n:c for c,ns in CATS.items() for n in ns}
ALLNAMES = sorted(NAME2CAT, key=len, reverse=True)

JUNK_LINE = re.compile(r'^(COMPANION|PATH|RITUAL|COMBAT|TALENT|COMBAT TALENT|LIGHTLY|ARMORED|GEARED|FOR WAR)(\s+(COMPANION|PATH|RITUAL|COMBAT|TALENT))*\s*$')
MARK = '\uf0a1'; MARKED = '\uf098'

lines = RAW.split('\n')
# find card start indices
starts = []
for i, ln in enumerate(lines):
    if ln.strip() in NAME2CAT:
        starts.append(i)
starts.append(len(lines))

def clean_block(block_lines):
    out = []
    for ln in block_lines:
        s = ln.strip()
        if not s or JUNK_LINE.match(s):
            continue
        out.append(s)
    return out

def join_wrapped(text):
    # repair hyphenated wraps then join lines with spaces
    text = re.sub(r'(\w)-\n(\w)', r'\1-\2', text)
    text = re.sub(r'\s*\n\s*', ' ', text)
    return re.sub(r'\s{2,}', ' ', text).strip()

assets = []
seen = set()
for a, b in zip(starts, starts[1:]):
    name = lines[a].strip()
    if name in seen:      # cards appear once; guard against stray repeats
        continue
    seen.add(name)
    body = clean_block(lines[a+1:b])
    text = '\n'.join(body)

    # track: trailing "0 +1 +2 ..." possibly wrapped
    track = None
    m = re.search(r'(?:^|\n)0(?:[ \n]\+\d+)+\s*$', text)
    if m:
        nums = re.findall(r'\+(\d+)', m.group(0))
        track = int(nums[-1])
        text = text[:m.start()].rstrip()

    # fields: leading "Something:" lines with empty value (Name:, God's Name:, Stat:, Title/Lineage:, Specialty:)
    fields = []
    while True:
        m = re.match(r'^([A-Z][A-Za-z\'/ ]{1,18}):\s*\n', text)
        if not m: break
        fields.append(m.group(1))
        text = text[m.end():]

    # split abilities on marker glyphs
    parts = re.split(f'[{MARK}{MARKED}]', text)
    markers = [c for c in text if c in (MARK, MARKED)]
    requirement = join_wrapped(parts[0]) if parts[0].strip() else None
    abilities = []
    for idx, chunk in enumerate(parts[1:]):
        abilities.append({'text': join_wrapped(chunk), 'enabled': markers[idx] == MARKED})

    assets.append({
        'id': name.lower().replace(' ', '-'),
        'name': name.title().replace("'S", "'s"),
        'type': NAME2CAT[name],
        'fields': fields or None,
        'requirement': requirement,
        'abilities': abilities,
        'track': track,
    })


for a in assets:
    if a['id']=='masked':
        ab=a['abilities']
        mats=' '.join('\u25a2 '+x['text'] for x in ab[1:5])
        first={'text': ab[0]['text']+' '+mats+'. '+'When you wear the mask and make a move which uses its stat, add +1. If you roll a 1 on your action die, suffer -1 to the associated track (in addition to any other outcome of the move).','enabled':True}
        # the wear-the-mask clause was fused into Whisperwood line; rebuild cleanly
        first['text']=ab[0]['text']+' \u25a2 Thunderwood: Edge / Health \u25a2 Bloodwood: Iron / Health \u25a2 Ghostwood: Shadow / Spirit \u25a2 Whisperwood: Wits / Spirit. When you wear the mask and make a move which uses its stat, add +1. If you roll a 1 on your action die, suffer -1 to the associated track (in addition to any other outcome of the move).'
        a['abilities']=[first, ab[5], ab[6]]

missing = [n for n in NAME2CAT if n not in seen]
print('parsed:', len(assets), 'missing:', missing)
bad = [a['name'] for a in assets if len(a['abilities']) != 3]
print('ability-count != 3:', bad)
notrack = [a['name'] for a in assets if a['type']=='companion' and not a['track']]
print('companions missing track:', notrack)
json.dump(assets, open('/home/claude/ironjournal/src/data/assets.json','w'), indent=1)
print('sample:', json.dumps(assets[1], indent=1)[:500])
