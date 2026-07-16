import { useState } from 'react'
import { ALL_MOVES, moveById, useStore } from '../store'
import { RANKS, rankMeta, trackScore } from '../lib/rolls'
import { TickTrack } from './Ticks'
import type { Foe, Rank } from '../types'

const SUGGESTED: Record<'none' | 'you' | 'foe', string[]> = {
  none: ['enter-the-fray'],
  you: ['strike', 'turn-the-tide', 'aid-your-ally'],
  foe: ['clash', 'turn-the-tide', 'endure-harm', 'endure-stress', 'face-death'],
}
const COMBAT_MOVE_IDS = new Set(
  ALL_MOVES.filter(m => (m.category === 'combat' || m.category === 'suffer' || m.id === 'aid-your-ally') && m.id !== 'end-the-fight').map(m => m.id),
)

export default function CombatPane() {
  const { foes, ui, setUI, addFoe, openRoll, addEntry } = useStore()
  const [name, setName] = useState('')
  const [rank, setRank] = useState<Rank>('dangerous')
  const [showAll, setShowAll] = useState(false)

  const live = foes.filter(f => !f.defeated)
  const down = foes.filter(f => f.defeated)
  const initKey = ui.initiative ?? 'none'
  const suggestedIds = SUGGESTED[initKey]
  const suggested = suggestedIds.map(id => moveById(id)).filter((m): m is NonNullable<typeof m> => !!m)
  const more = ALL_MOVES.filter(m => COMBAT_MOVE_IDS.has(m.id) && !suggestedIds.includes(m.id))

  const create = () => {
    if (!name.trim()) return
    addFoe(name.trim(), rank)
    setName('')
  }

  const run = (m: (typeof ALL_MOVES)[number]) => {
    if (m.roll === 'action' || m.roll === 'progress') openRoll(m)
    else if (m.roll === 'table') useStore.getState().performTableRoll(m)
    else addEntry({ kind: 'system', text: `${m.name} — ${m.trigger}` })
  }

  return (
    <>
      <div className="sec">
        <div className="sechead">Initiative</div>
        <div className="initrow">
          <button className={ui.initiative === 'you' ? 'on' : ''} onClick={() => setUI({ initiative: 'you' })}>You</button>
          <button className={ui.initiative == null ? 'on' : ''} onClick={() => setUI({ initiative: null })}>—</button>
          <button className={ui.initiative === 'foe' ? 'on' : ''} onClick={() => setUI({ initiative: 'foe' })}>Foe</button>
        </div>
      </div>

      <div className="sec">
        <div className="sechead">Suggested moves</div>
        <div className="sm">
          {suggested.map(m => (
            <button key={m.id} className="smove" onClick={() => run(m)}>
              <span className="n">{m.name}</span><span className="st">{m.category}</span>
            </button>
          ))}
        </div>
        <button className="abtn" style={{ marginTop: 8 }} onClick={() => setShowAll(v => !v)}>
          {showAll ? 'Hide other combat moves' : 'Show other combat moves'}
        </button>
        {showAll && (
          <div className="sm" style={{ marginTop: 8 }}>
            {more.map(m => (
              <button key={m.id} className="smove" onClick={() => run(m)}>
                <span className="n">{m.name}</span><span className="st">{m.category}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="sec">
        <div className="sechead">New foe</div>
        <input className="field" style={{ width: '100%', marginBottom: 8 }} placeholder="Foe name…"
          value={name} onChange={e => setName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && create()} />
        <div className="tbtns" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <select className="field" style={{ flex: 'none', minWidth: 0 }} value={rank} onChange={e => setRank(e.target.value as Rank)}>
            {RANKS.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
          <button className="abtn primary" onClick={create}>Add</button>
        </div>
      </div>

      <div className="sec">
        <div className="sechead">Foes<span className="count">{live.length}</span></div>
        {live.length === 0 && <div className="momline" style={{ margin: 0 }}>No foes yet. Enter the Fray, then add them here.</div>}
        {live.map(f => <FoeCard key={f.id} f={f} />)}
      </div>

      {down.length > 0 && (
        <div className="sec">
          <div className="sechead">Defeated<span className="count">{down.length}</span></div>
          {down.map(f => <FoeCard key={f.id} f={f} />)}
        </div>
      )}
    </>
  )
}

function FoeCard({ f }: { f: Foe }) {
  const { patchFoe, deleteFoe, performProgressRoll } = useStore()
  const [editing, setEditing] = useState(false)
  const meta = rankMeta(f.rank)
  const score = trackScore(f.ticks)
  const endTheFight = moveById('end-the-fight')!

  const rename = (name: string) => {
    const v = name.trim()
    if (v && v !== f.name) patchFoe(f.id!, { name: v })
    setEditing(false)
  }
  const cycleRank = () => {
    const i = RANKS.findIndex(r => r.key === f.rank)
    patchFoe(f.id!, { rank: RANKS[(i + 1) % RANKS.length].key })
  }

  return (
    <div className="foe">
      <div className="thead">
        {editing ? (
          <input className="field" style={{ flex: 1, minWidth: 0, padding: '2px 6px' }} autoFocus defaultValue={f.name}
            onBlur={e => rename(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') rename((e.target as HTMLInputElement).value); if (e.key === 'Escape') setEditing(false) }} />
        ) : (
          <span className="tname" style={{ cursor: 'text' }} title="Click to rename" onClick={() => setEditing(true)}>{f.name}</span>
        )}
        {!f.defeated && <button className="trank" style={{ cursor: 'pointer' }} title="Click to change rank" onClick={cycleRank}>{meta.label}</button>}
        <button className="entry-del" style={{ opacity: 1 }} title="Remove foe" onClick={() => deleteFoe(f.id!)}>✕</button>
      </div>
      <TickTrack ticks={f.ticks} />
      {!f.defeated ? (
        <div className="tbtns" style={{ flexWrap: 'wrap' }}>
          <button className="abtn" title={`-${meta.ticksPerMark} ticks`} onClick={() => patchFoe(f.id!, { ticks: Math.max(0, f.ticks - meta.ticksPerMark) })}>−</button>
          <button className="abtn" title={`+${meta.ticksPerMark} ticks`} onClick={() => patchFoe(f.id!, { ticks: Math.min(40, f.ticks + meta.ticksPerMark) })}>+ progress</button>
          <button className="abtn primary" title={`End the Fight · progress ${score} vs 2d10`} onClick={() => performProgressRoll(endTheFight, score, f)}>End the Fight · {score}</button>
          <button className="abtn" onClick={() => patchFoe(f.id!, { defeated: true })}>Defeated</button>
        </div>
      ) : (
        <div className="tbtns" style={{ flexWrap: 'wrap' }}>
          <span className="momline" style={{ margin: 0, alignSelf: 'center' }}>defeated</span>
          <button className="abtn" onClick={() => patchFoe(f.id!, { defeated: false })}>Undo</button>
        </div>
      )}
    </div>
  )
}
