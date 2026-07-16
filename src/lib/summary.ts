import type { Character, DelveSite, Foe, JournalEntry, ProgressTrack } from '../types'
import { trackScore } from './rolls'

export const SUMMARY_SYSTEM =
  'You summarize a solo Ironsworn play journal. Write a terse recap in past tense, 100-180 words, plain prose, no headings or lists. ' +
  'Cover what happened, the move outcomes that mattered, and where things stand (open vows, threats, unresolved threads). ' +
  'Use only what is in the journal and state snapshot. Invent nothing, embellish nothing, add no advice.'

const OUT = { strong: 'strong hit', weak: 'weak hit', miss: 'miss' } as const

function entryLine(e: JournalEntry): string | null {
  if (e.kind === 'summary') return null // don't summarize summaries
  if (e.kind === 'scene') return `== ${e.text} ==`
  if (e.kind === 'prose') return e.text ?? null
  if (e.kind === 'system') return `* ${e.text}`
  if (e.kind === 'oracle' && e.oracle) {
    const subs = e.oracle.rolls?.map(r => `${r.label}: ${r.result}`).join('; ')
    return `[oracle] ${e.oracle.name}: ${e.oracle.result}${subs ? ` (${subs})` : ''}`
  }
  if (e.kind === 'move' && e.move) {
    const m = e.move
    if (m.mode === 'table') return `[move] ${m.moveName}: ${m.tableRow}`
    const vs = m.mode === 'action' ? `${m.score} vs ${m.c1}/${m.c2}` : `progress ${m.progress} vs ${m.c1}/${m.c2}`
    return `[move] ${m.moveName}${m.trackName ? ` (${m.trackName})` : ''}: ${m.outcome ? OUT[m.outcome] : ''}${m.burned ? ', momentum burned' : ''} (${vs})${m.resolution ? ` — ${m.resolution}` : ''}`
  }
  return null
}

export function buildSummaryPrompt(args: {
  entries: JournalEntry[]
  char: Character | null
  tracks: ProgressTrack[]
  sites: DelveSite[]
  foes: Foe[]
}): { prompt: string; covered: number } | null {
  const { entries, char, tracks, sites, foes } = args
  // summarize everything since the last summary entry (or the whole journal)
  const lastIdx = entries.map(e => e.kind).lastIndexOf('summary')
  const slice = entries.slice(lastIdx + 1)
  const lines = slice.map(entryLine).filter((l): l is string => !!l)
  if (!lines.length) return null

  // cap the transcript: keep the newest ~12k chars, drop oldest lines first
  const CAP = 12000
  let total = 0
  const kept: string[] = []
  for (let i = lines.length - 1; i >= 0; i--) {
    total += lines[i].length + 1
    if (total > CAP) { kept.unshift('[earlier entries omitted]'); break }
    kept.unshift(lines[i])
  }

  const open = tracks.filter(t => !t.complete && !t.slot)
  const state = [
    char ? `Character: ${char.name} — health ${char.health}, spirit ${char.spirit}, supply ${char.supply}, momentum ${char.momentum}${char.debilities.length ? ', debilities: ' + char.debilities.join(', ') : ''}` : null,
    open.length ? 'Open tracks: ' + open.map(t => `${t.name} (${t.kind}, ${t.rank}, progress ${trackScore(t.ticks)})`).join('; ') : null,
    sites.filter(s => s.active).map(s => `Active site: ${s.name} (${s.themeLabel} ${s.domainLabel}, ${s.rank}, progress ${trackScore(s.ticks)})`).join('; ') || null,
    foes.filter(f => !f.defeated).length ? 'Foes in play: ' + foes.filter(f => !f.defeated).map(f => `${f.name} (${f.rank})`).join(', ') : null,
  ].filter(Boolean).join('\n')

  return {
    prompt: `Journal since the last summary:\n${kept.join('\n')}\n\nCurrent state:\n${state}`,
    covered: slice.length,
  }
}
