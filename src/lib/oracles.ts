import type { OracleRow, OracleSubRoll, OracleTable } from '../types'
import { d100 } from './rolls'
import ORACLES from '../data/oracles.json'

export const ALL_ORACLES = ORACLES as OracleTable[]
export const oracleById = (id: string) => ALL_ORACLES.find(t => t.id === id)

export const ORACLE_CATEGORIES = [...new Set(ALL_ORACLES.map(t => t.category))]

/** Tables surfaced in the pane / palette. Sub-tables only reachable via chains stay hidden. */
const HIDDEN = new Set(
  ALL_ORACLES
    .filter(t =>
      /^delve-name-place-./.test(t.id) ||
      /^settlement-name-./.test(t.id) ||
      t.id === 'settlement-quick-name-suffix')
    .map(t => t.id),
)
export const VISIBLE_ORACLES = ALL_ORACLES.filter(t => !HIDDEN.has(t.id))

export interface OracleRollResult { roll: number; match: boolean; row: OracleRow }

export function rollOnOracle(t: OracleTable): OracleRollResult {
  // some card tables cover a partial d100 span (e.g. theme features 1-20,
  // domain dangers 31-45); rolled standalone, roll uniformly within the span
  const lo = t.rows[0].lo
  const hi = t.rows[t.rows.length - 1].hi
  const roll = lo === 1 && hi === 100 ? d100() : lo + Math.floor(Math.random() * (hi - lo + 1))
  const row = t.rows.find(r => roll >= r.lo && roll <= r.hi)!
  // doubles on the tens/units dice: 11, 22, ... 99, and 100 (00)
  return { roll, match: roll === 100 || roll % 11 === 0, row }
}

const MAX_DEPTH = 5

/**
 * Roll a table and resolve chains into a flat list of sub-rolls:
 * - row.goto: roll each referenced table
 * - row.reroll: roll twice more on the same table
 * - table.chain: always roll the listed companion tables afterwards
 */
export function resolveOracle(t: OracleTable, depth = 0, label?: string): OracleSubRoll[] {
  const { roll, row } = rollOnOracle(t)
  const out: OracleSubRoll[] = [{
    label: label ?? t.name,
    result: row.text,
    detail: `rolled ${roll}`,
  }]
  if (depth >= MAX_DEPTH) return out
  if (row.reroll) {
    for (let i = 0; i < 2; i++) {
      const sub = rollOnOracle(t)
      out.push({ label: `${t.name} · again`, result: sub.row.text, detail: `rolled ${sub.roll}` })
    }
  }
  for (const g of row.goto ?? []) {
    const gt = oracleById(g)
    if (gt) out.push(...resolveOracle(gt, depth + 1))
  }
  for (const c of t.chain ?? []) {
    const ct = oracleById(c)
    if (ct) out.push(...resolveOracle(ct, depth + 1))
  }
  return out
}

/** Fill a site-name template like "[Place] of [Detail]" using the site's domain for [Place]. */
function composeSiteName(templateText: string, domainPlaceId: string): { name: string; rolls: OracleSubRoll[] } {
  const rolls: OracleSubRoll[] = []
  const name = templateText.replace(/\[([^\]]+)\]/g, (_, slot: string) => {
    const key = slot.replace(/'s$/i, '').toLowerCase()
    const tid = key === 'place' ? domainPlaceId : `delve-name-${key}`
    const t = oracleById(tid)
    if (!t) return slot
    const { roll, row } = rollOnOracle(t)
    rolls.push({ label: t.name, result: row.text, detail: `rolled ${roll}` })
    return slot.endsWith("'s") ? `${row.text}'s` : row.text
  })
  return { name, rolls }
}

export const slugOf = (label: string) => label.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')

export interface DiscoveredSite {
  title: string; themeLabel: string; themeSlug: string; domainLabel: string; domainSlug: string; rolls: OracleSubRoll[]
}

/** Roll theme + domain + composed name, and expose the theme/domain slugs (used to find each's feature/danger tables). */
export function discoverSite(): DiscoveredSite {
  const rolls: OracleSubRoll[] = []
  const themeT = oracleById('delve-site-theme')!
  const domainT = oracleById('delve-site-domain')!
  const theme = rollOnOracle(themeT)
  const themeLabel = theme.row.text.split(' - ')[0]
  rolls.push({ label: 'Theme', result: theme.row.text, detail: `rolled ${theme.roll}` })
  const domain = rollOnOracle(domainT)
  const domainLabel = domain.row.text.split(' - ')[0]
  rolls.push({ label: 'Domain', result: domain.row.text, detail: `rolled ${domain.roll}` })
  const placeId = 'delve-name-place-' + slugOf(domainLabel)
  const tmplT = oracleById('delve-name-template')!
  const tmpl = rollOnOracle(tmplT)
  const composed = composeSiteName(tmpl.row.text, oracleById(placeId) ? placeId : 'delve-name-place')
  rolls.push({ label: 'Name', result: composed.name, detail: `template ${tmpl.row.text} · rolled ${tmpl.roll}` })
  rolls.push(...composed.rolls.map(r => ({ ...r, label: '· ' + r.label.replace('Site Name: ', '') })))
  return { title: composed.name, themeLabel, themeSlug: slugOf(themeLabel), domainLabel, domainSlug: slugOf(domainLabel), rolls }
}

/**
 * Denizen matrix substitute: short original flavor per domain to seed a hostile-denizen result
 * (Delve's own denizen matrix is book content and isn't in the extracted oracle data).
 */
const DOMAIN_DENIZENS: Record<string, string> = {
  barrow: 'undead guardians, grave robbers, or a spirit still bound to its tomb',
  cavern: 'lurking beasts, blind hunters, or a clan of cave-dwellers',
  'frozen-cavern': 'ice-crusted beasts or something that hungers in the cold and dark',
  icereach: 'raiders hardened to the ice, or a creature born of frost',
  mine: 'greedy prospectors, tunnel-collapse horrors, or laborers turned desperate',
  pass: 'bandits watching the high road, territorial beasts, or a stranded traveler',
  ruin: 'scavengers picking the bones of the place, cultists, or echoes of its fall',
  'sea-cave': 'smugglers, tide-beasts, or something that washed in and stayed',
  shadowfen: 'bog-witches, biting swarms, or something that lures travelers off the path',
  stronghold: 'armed defenders, a paranoid warlord, or guards with their own agenda',
  tanglewood: 'territorial predators, a corrupted grove-keeper, or bandits using the cover',
  underkeep: 'ancient automatons, subterranean raiders, or something that has waited a long time',
}
export function denizenHint(domainSlug?: string): string {
  return (domainSlug && DOMAIN_DENIZENS[domainSlug]) || 'a denizen suited to this place — set its rank and add it to Combat'
}

/** One-tap delve site: theme + domain + composed name (palette generator; no mechanical tracking). */
export function generateDelveSite(): { title: string; rolls: OracleSubRoll[] } {
  const s = discoverSite()
  return { title: s.title, rolls: s.rolls }
}
