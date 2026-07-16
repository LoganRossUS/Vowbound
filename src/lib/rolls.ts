import type { Character, Outcome } from '../types'

export const d = (n: number) => 1 + Math.floor(Math.random() * n)
export const d100 = () => { const v = (d(10) % 10) * 10 + (d(10) % 10); return v === 0 ? 100 : v }

export function outcomeOf(score: number, c1: number, c2: number): Outcome {
  const beat = (score > c1 ? 1 : 0) + (score > c2 ? 1 : 0)
  return beat === 2 ? 'strong' : beat === 1 ? 'weak' : 'miss'
}

export const isMatch = (c1: number, c2: number) => c1 === c2

export function momentumMax(char: Character) { return 10 - char.debilities.length }
export function momentumReset(char: Character) {
  const n = char.debilities.length
  return n === 0 ? 2 : n === 1 ? 1 : 0
}

/** Would burning momentum improve this result? Returns the improved outcome or null. */
export function burnImprovement(mom: number, score: number, c1: number, c2: number): Outcome | null {
  if (mom <= 0) return null
  const cur = outcomeOf(score, c1, c2)
  if (cur === 'strong') return null
  const n1 = mom > c1 ? 0 : c1
  const n2 = mom > c2 ? 0 : c2
  const next = outcomeOf(score, n1, n2)
  return next !== cur ? next : null
}

export const EFF_LABEL: Record<string, string> = {
  'mom:+1': '+1 momentum', 'mom:+2': '+2 momentum', 'mom:+3': '+3 momentum',
  'mom:-1': '-1 momentum', 'mom:-2': '-2 momentum', 'mom:reset': 'momentum resets',
  'h:+1': '+1 health', 'h:+2': '+2 health',
  'h:-1': '-1 health', 'h:-2': '-2 health', 'h:-3': '-3 health', 'h:-4': '-4 health', 'h:-5': '-5 health',
  'sp:+1': '+1 spirit',
  'sp:-1': '-1 spirit', 'sp:-2': '-2 spirit', 'sp:-3': '-3 spirit', 'sp:-4': '-4 spirit', 'sp:-5': '-5 spirit',
  'su:+1': '+1 supply', 'su:+2': '+2 supply', 'su:-1': '-1 supply', 'su:-2': '-2 supply',
  'bond:+1': 'mark a bond tick',
  'fail:+1': 'mark failure', 'fail:+2': 'mark failure (2 ticks)', 'fail:clear': 'clear the failure track',
  'xp:+1': '+1 xp', 'xp:+2': '+2 xp', 'xp:+3': '+3 xp',
}
export const labelFor = (effects: string[]) => effects.map(e => EFF_LABEL[e] ?? e).join(', ')

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Char-stat effects only; 'fail:*' (failure track) and 'xp:*' are routed by the store's applyToChar. */
export function applyEffects(char: Character, effects: string[]): Partial<Character> {
  const p: Partial<Character> = {}
  let { momentum, health, spirit, supply, bonds, xpEarned } = char
  for (const eff of effects) {
    const [k, v] = eff.split(':')
    if (k === 'mom') momentum = v === 'reset' ? momentumReset(char) : clamp(momentum + Number(v), -6, momentumMax(char))
    else if (k === 'h') health = clamp(health + Number(v), 0, 5)
    else if (k === 'sp') spirit = clamp(spirit + Number(v), 0, 5)
    else if (k === 'su') supply = clamp(supply + Number(v), 0, 5)
    else if (k === 'bond') bonds = clamp(bonds + Number(v), 0, 40)
    else if (k === 'xp') xpEarned = Math.max(0, xpEarned + Number(v))
  }
  p.momentum = momentum; p.health = health; p.spirit = spirit; p.supply = supply; p.bonds = bonds; p.xpEarned = xpEarned
  return p
}

export const ODDS: { key: string; label: string; yesOn: number }[] = [
  { key: 'almost-certain', label: 'Almost Certain', yesOn: 11 },
  { key: 'likely', label: 'Likely', yesOn: 26 },
  { key: '50-50', label: '50/50', yesOn: 51 },
  { key: 'unlikely', label: 'Unlikely', yesOn: 76 },
  { key: 'small-chance', label: 'Small Chance', yesOn: 91 },
]

export function askTheOracle(oddsKey: string) {
  const odds = ODDS.find(o => o.key === oddsKey) ?? ODDS[2]
  const t = d(10) % 10, u = d(10) % 10
  const roll = t * 10 + u === 0 ? 100 : t * 10 + u
  return { odds: odds.label, roll, yes: roll >= odds.yesOn, match: t === u, yesOn: odds.yesOn }
}

/** Roll on a d100 table encoded as "N-M text" lines inside a move's text. */
export function rollTable(text: string) {
  const rows = text.split('\n')
    .map(l => /^(\d+)-(\d+)\s+(.*)$/.exec(l.trim()))
    .filter((m): m is RegExpExecArray => !!m)
    .map(m => ({ lo: Number(m[1]), hi: m[2] === '00' ? 100 : Number(m[2]), text: m[3] }))
  if (!rows.length) return null
  const roll = d100()
  const row = rows.find(r => roll >= r.lo && roll <= r.hi)
  return { roll, text: row?.text ?? '—' }
}

export const RANKS: { key: import('../types').Rank; label: string; ticksPerMark: number; xp: number }[] = [
  { key: 'troublesome', label: 'Troublesome', ticksPerMark: 12, xp: 1 },
  { key: 'dangerous', label: 'Dangerous', ticksPerMark: 8, xp: 2 },
  { key: 'formidable', label: 'Formidable', ticksPerMark: 4, xp: 3 },
  { key: 'extreme', label: 'Extreme', ticksPerMark: 2, xp: 4 },
  { key: 'epic', label: 'Epic', ticksPerMark: 1, xp: 5 },
]
export const rankMeta = (k: string) => RANKS.find(r => r.key === k) ?? RANKS[0]
export const trackScore = (ticks: number) => Math.min(10, Math.floor(ticks / 4))
