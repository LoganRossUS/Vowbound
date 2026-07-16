import Fuse from 'fuse.js'
import type { Move } from '../types'
import MOVES from '../data/moves.json'

/**
 * Rules corpus for the tooltip / Q&A engine. Two sources:
 * 1. Move text straight from moves.json (Ironsworn CC BY 4.0, already shipped in-app).
 * 2. GLOSSARY: original terse summaries of core mechanics, written for this app.
 * Local fuzzy match answers first; Claude is a fallback when the match is weak.
 */

export interface RuleDoc {
  id: string
  title: string
  tag: string // shown as the small category label
  body: string
  keywords?: string
}

const GLOSSARY: RuleDoc[] = [
  {
    id: 'g-action-roll', title: 'Action roll', tag: 'basics',
    keywords: 'roll dice d6 d10 challenge score adds',
    body: 'Roll 1d6 (action die) + your stat + adds, capped at 10. Compare that score to two d10 challenge dice separately. Beat both: strong hit. Beat one: weak hit. Beat neither: miss. Ties go to the challenge die.',
  },
  {
    id: 'g-progress-roll', title: 'Progress roll', tag: 'basics',
    keywords: 'fulfill vow reach destination end fight progress score',
    body: 'No action die. Use the track\'s progress score (full boxes, 0-10) as your score against the two challenge dice. Momentum cannot be burned on a progress roll, and adds do not apply.',
  },
  {
    id: 'g-match', title: 'Matches (doubles)', tag: 'basics',
    keywords: 'doubles twist complication opportunity same challenge dice',
    body: 'When both challenge dice show the same number, something unexpected happens: a twist, complication, or opportunity in the fiction. On oracle rolls, doubles (11, 22 ... 99, 100) mean an extreme or twist-worthy result.',
  },
  {
    id: 'g-momentum', title: 'Momentum', tag: 'basics',
    keywords: 'burn reset max negative -6 +10 cancel dice',
    body: 'Momentum runs -6 to +10 (max drops by 1 per marked debility). Burn momentum after a roll: if your momentum beats a challenge die, cancel that die and improve the outcome, then reset momentum (+2 with no debilities, +1 with one, 0 with two or more). Negative momentum equal to your action die cancels that die.',
  },
  {
    id: 'g-ranks', title: 'Ranks and progress ticks', tag: 'tracks',
    keywords: 'troublesome dangerous formidable extreme epic ticks marks boxes',
    body: 'Tracks have 10 boxes of 4 ticks each. Marking progress: troublesome 12 ticks (3 boxes), dangerous 8 (2 boxes), formidable 4 (1 box), extreme 2 ticks, epic 1 tick. Progress score = full boxes only.',
  },
  {
    id: 'g-xp', title: 'Experience and advancement', tag: 'tracks',
    keywords: 'xp advance vow reward legacy spend asset upgrade',
    body: 'Fulfilling a vow earns xp by rank: troublesome 1, dangerous 2, formidable 3, extreme 4, epic 5 (mark one less on a weak hit). Spend 3 xp for a new asset, 2 xp to upgrade an ability on an asset you have.',
  },
  {
    id: 'g-debilities', title: 'Debilities', tag: 'basics',
    keywords: 'wounded shaken unprepared encumbered maimed corrupted cursed tormented conditions banes burdens',
    body: 'Marked conditions (wounded, shaken, unprepared, encumbered), banes (maimed, corrupted), and burdens (cursed, tormented). Each marked debility lowers max momentum by 1 and reduces your momentum reset. Maimed and corrupted are permanent.',
  },
  {
    id: 'g-bonds', title: 'Bonds', tag: 'tracks',
    keywords: 'bond track forge bond community epilogue',
    body: 'Bonds are marked as ticks on your bond track (one tick per bond forged). When you retire or write your epilogue, roll against your bond track\'s progress score.',
  },
  {
    id: 'g-oracle-odds', title: 'Ask the Oracle odds', tag: 'oracles',
    keywords: 'yes no likely unlikely certain small chance 50/50 d100',
    body: 'Roll d100 against the odds: Almost Certain yes on 11+, Likely 26+, 50/50 51+, Unlikely 76+, Small Chance 91+. Doubles (11, 22 ... 100) add a twist to the answer.',
  },
  {
    id: 'g-clocks', title: 'Clocks', tag: 'tracks',
    keywords: 'campaign clock tension segments fill',
    body: 'Optional tension timers with 4, 6, 8, or 10 segments. Fill a segment when events advance a looming threat or deadline; when the clock fills, the event comes to pass.',
  },
  {
    id: 'g-failure-track', title: 'Failure track (Lodestar)', tag: 'delve',
    keywords: 'learn from your failures mark failure miss ticks',
    body: 'Mark 1 tick on the failure track when you miss on an action roll, 2 ticks on a progress move miss (this app does it automatically; burning momentum out of a miss removes the mark). At progress 6+, you may roll Learn From Your Failures, which grants xp and clears the track on a hit.',
  },
  {
    id: 'g-delve-flow', title: 'Delving a site', tag: 'delve',
    keywords: 'discover a site delve the depths locate your objective escape theme domain denizen',
    body: 'Discover a Site sets theme, domain, and rank. Delve the Depths to explore and mark progress (weak hits roll on a stat-keyed table that can reveal dangers or opportunities). Locate Your Objective is the site\'s progress roll. Escape the Depths to leave under pressure.',
  },
  {
    id: 'g-initiative', title: 'Initiative', tag: 'combat',
    keywords: 'combat control fight you foe advantage',
    body: 'In combat you either have initiative (act on your terms: Strike, Turn the Tide) or you don\'t (react: Clash, face what comes). Strong hits generally take or keep initiative; misses generally lose it.',
  },
  {
    id: 'g-assets', title: 'Assets', tag: 'basics',
    keywords: 'companion path combat talent ritual abilities marked',
    body: 'Assets are cards (companions, paths, combat talents, rituals) with up to three abilities. Start with three; buy more for 3 xp or upgrade an ability for 2 xp. Some have their own health track (companions).',
  },
  {
    id: 'g-meters', title: 'Health, spirit, supply', tag: 'basics',
    keywords: 'condition meters endure harm stress sacrifice resources 0 zero',
    body: 'Each runs 0 to 5. At 0 health or spirit, further harm/stress forces momentum loss or worse (Face Death, Face Desolation). Supply is shared by the party and hitting 0 marks unprepared.',
  },
]

const MOVE_DOCS: RuleDoc[] = (MOVES as Move[]).map(m => ({
  id: 'm-' + m.id,
  title: m.name,
  tag: m.source === 'delve' ? 'delve move' : m.category + ' move',
  body: m.trigger + '\n' + m.text + (m.outcomes
    ? `\nStrong hit: ${m.outcomes.strong.text}\nWeak hit: ${m.outcomes.weak.text}\nMiss: ${m.outcomes.miss.text}`
    : ''),
}))

export const RULE_DOCS: RuleDoc[] = [...MOVE_DOCS, ...GLOSSARY]

const fuse = new Fuse(RULE_DOCS, {
  keys: [
    { name: 'title', weight: 0.5 },
    { name: 'keywords', weight: 0.3 },
    { name: 'body', weight: 0.2 },
  ],
  includeScore: true,
  ignoreLocation: true,
  threshold: 0.42,
})

export interface RuleMatch { doc: RuleDoc; score: number }

/** Local fuzzy lookup. `confident` gates whether Claude fallback is suggested. */
export function matchRules(query: string): { matches: RuleMatch[]; confident: boolean } {
  const q = query.trim()
  if (!q) return { matches: [], confident: false }
  const res = fuse.search(q).slice(0, 5)
  const matches = res.map(r => ({ doc: r.item, score: r.score ?? 1 }))
  // fuse scores: 0 = perfect. Short keyword-ish queries match tightly; questions rarely do.
  const confident = matches.length > 0 && matches[0].score <= 0.25
  return { matches, confident }
}

export const QA_SYSTEM =
  'You are a rules assistant for the solo tabletop RPG Ironsworn, its Delve expansion, and the Lodestar reference. ' +
  'Answer using ONLY the rules excerpts provided. Be terse and direct: a short paragraph, no headings, no bullet lists unless quoting move outcomes. ' +
  'If the excerpts do not cover the question, say so plainly rather than guessing. ' +
  'Never narrate story or suggest fiction; mechanics only.'

/** Grounding block for the Claude fallback: the question plus the best local excerpts. */
export function buildQaPrompt(query: string, matches: RuleMatch[]): string {
  const docs = (matches.length ? matches : fuse.search(query.split(/\s+/).slice(0, 3).join(' ')).slice(0, 4).map(r => ({ doc: r.item, score: r.score ?? 1 })))
    .slice(0, 6)
  let out = 'Rules excerpts:\n'
  let used = 0
  for (const m of docs) {
    const block = `\n## ${m.doc.title} (${m.doc.tag})\n${m.doc.body}\n`
    if (used + block.length > 6000) break
    out += block
    used += block.length
  }
  out += `\nQuestion: ${query}`
  return out
}
