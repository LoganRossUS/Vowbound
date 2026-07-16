import { useState } from 'react'
import { moveById, useStore } from '../store'
import { RANKS, rankMeta, trackScore } from '../lib/rolls'
import { TickTrack } from './Ticks'
import type { ProgressTrack, Rank, TrackKind } from '../types'

const KINDS: { key: TrackKind; label: string; moveId: string }[] = [
  { key: 'vow', label: 'vow', moveId: 'fulfill-your-vow' },
  { key: 'journey', label: 'journey', moveId: 'reach-your-destination' },
  { key: 'bond', label: 'bond', moveId: 'write-your-epilogue' },
  { key: 'failure', label: 'failure', moveId: 'learn-from-your-failures' },
  { key: 'other', label: 'other', moveId: 'fulfill-your-vow' },
]
const progressMoveFor = (kind: TrackKind) =>
  moveById(KINDS.find(k => k.key === kind)!.moveId)

export default function TracksPane() {
  const { tracks, clocks, addTrack, addClock } = useStore()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<TrackKind>('vow')
  const [rank, setRank] = useState<Rank>('dangerous')
  const [cname, setCname] = useState('')
  const [csegs, setCsegs] = useState(6)

  const builtin = tracks.filter(t => t.slot && !t.complete)
  const open = tracks.filter(t => !t.slot && !t.complete)
  const done = tracks.filter(t => t.complete)

  const create = () => {
    if (!name.trim()) return
    addTrack({ name: name.trim(), kind, rank })
    setName('')
  }

  return (
    <>
      <div className="sec">
        <div className="sechead">New track</div>
        <input className="field" style={{ width: '100%', marginBottom: 8 }} placeholder="I swear to…"
          value={name} onChange={e => setName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && create()} />
        <div className="tbtns" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <select className="field" style={{ flex: 'none', minWidth: 0 }} value={kind}
            onChange={e => setKind(e.target.value as TrackKind)}>
            {KINDS.map(k => <option key={k.key} value={k.key}>{k.label}</option>)}
          </select>
          <select className="field" style={{ flex: 'none', minWidth: 0 }} value={rank}
            onChange={e => setRank(e.target.value as Rank)}>
            {RANKS.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
          <button className="abtn primary" onClick={create}>Add</button>
        </div>
      </div>

      <div className="sec">
        <div className="sechead">Tracks<span className="count">{builtin.length + open.length}</span></div>
        {builtin.map(t => <TrackCard key={t.id} t={t} />)}
        {open.length === 0 && <div className="momline" style={{ margin: 0 }}>No other tracks. Swear a vow above.</div>}
        {open.map(t => <TrackCard key={t.id} t={t} />)}
      </div>

      <div className="sec">
        <div className="sechead">Clocks<span className="count">{clocks.length}</span></div>
        {clocks.map(c => <ClockRow key={c.id} c={c} />)}
        <div className="tbtns" style={{ alignItems: 'center', flexWrap: 'wrap', marginTop: clocks.length ? 8 : 0 }}>
          <input className="field" style={{ minWidth: 120 }} placeholder="Tension clock…"
            value={cname} onChange={e => setCname(e.target.value)} />
          <select className="field" style={{ flex: 'none', minWidth: 0 }} value={csegs}
            onChange={e => setCsegs(Number(e.target.value))}>
            {[4, 6, 8, 10].map(n => <option key={n} value={n}>{n} seg</option>)}
          </select>
          <button className="abtn" onClick={() => { if (cname.trim()) { addClock(cname.trim(), csegs); setCname('') } }}>Add</button>
        </div>
      </div>

      {done.length > 0 && (
        <div className="sec">
          <div className="sechead">Completed<span className="count">{done.length}</span></div>
          {done.map(t => <TrackCard key={t.id} t={t} />)}
        </div>
      )}
    </>
  )
}

function TrackCard({ t }: { t: ProgressTrack }) {
  const { patchTrack, deleteTrack, completeTrack, performProgressRoll } = useStore()
  const [editing, setEditing] = useState(false)
  const meta = rankMeta(t.rank)
  const score = trackScore(t.ticks)
  const move = progressMoveFor(t.kind)
  const isFailure = t.slot === 'failure'
  const canRoll = !isFailure || score >= 6 // Learn From Your Failures unlocks at progress 6+

  const rename = (name: string) => {
    const v = name.trim()
    if (v && v !== t.name) patchTrack(t.id!, { name: v })
    setEditing(false)
  }
  const cycleRank = () => {
    const i = RANKS.findIndex(r => r.key === t.rank)
    patchTrack(t.id!, { rank: RANKS[(i + 1) % RANKS.length].key })
  }

  return (
    <div className="track">
      <div className="thead">
        <span style={{ fontFamily: "'Barlow Condensed'", fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--faint)' }}>{t.slot === 'background' ? 'background vow' : t.kind}</span>
        {editing ? (
          <input className="field" style={{ flex: 1, minWidth: 0, padding: '2px 6px' }} autoFocus defaultValue={t.name}
            onBlur={e => rename(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') rename((e.target as HTMLInputElement).value); if (e.key === 'Escape') setEditing(false) }} />
        ) : (
          <span className="tname" style={{ cursor: 'text' }} title="Click to rename" onClick={() => setEditing(true)}>{t.name}</span>
        )}
        {!isFailure && (
          <button className="trank" style={{ cursor: 'pointer' }} title="Click to change rank" onClick={cycleRank} disabled={t.complete}>{meta.label}</button>
        )}
        {!t.slot && <button className="entry-del" style={{ opacity: 1 }} title="Remove track" onClick={() => deleteTrack(t.id!)}>✕</button>}
      </div>
      <TickTrack ticks={t.ticks} />
      {!t.complete ? (
        <div className="tbtns" style={{ flexWrap: 'wrap' }}>
          <button className="abtn" title={isFailure ? '-1 tick' : `-${meta.ticksPerMark} ticks`}
            onClick={() => patchTrack(t.id!, { ticks: Math.max(0, t.ticks - meta.ticksPerMark) })}>−</button>
          <button className="abtn" title={isFailure ? 'Mark failure: +1 tick (misses mark this automatically)' : `Mark progress: +${meta.ticksPerMark} ticks`}
            onClick={() => patchTrack(t.id!, { ticks: Math.min(40, t.ticks + meta.ticksPerMark) })}>{isFailure ? '+ failure' : '+ progress'}</button>
          {move && canRoll && (
            <button className="abtn primary" title={`${move.name} · progress ${score} vs 2d10`}
              onClick={() => performProgressRoll(move, score, t)}>Roll · {score}</button>
          )}
          {isFailure && !canRoll && (
            <span className="momline" style={{ margin: 0, alignSelf: 'center' }}>Learn From Your Failures at 6+</span>
          )}
          {!isFailure && (
            <button className="abtn" title={t.kind === 'vow' ? `Fulfilled: +${meta.xp} xp` : 'Mark complete'}
              onClick={() => completeTrack(t.id!)}>Complete</button>
          )}
        </div>
      ) : (
        <div className="momline" style={{ margin: 0 }}>complete · finished at progress {score}</div>
      )}
    </div>
  )
}

function ClockRow({ c }: { c: { id?: number; name: string; segments: number; filled: number } }) {
  const { patchClock, deleteClock } = useStore()
  const R = 17, C = 20
  const seg = (i: number) => {
    const a0 = (i / c.segments) * 2 * Math.PI - Math.PI / 2
    const a1 = ((i + 1) / c.segments) * 2 * Math.PI - Math.PI / 2
    const large = 1 / c.segments > 0.5 ? 1 : 0
    return `M${C} ${C} L${(C + R * Math.cos(a0)).toFixed(2)} ${(C + R * Math.sin(a0)).toFixed(2)} A${R} ${R} 0 ${large} 1 ${(C + R * Math.cos(a1)).toFixed(2)} ${(C + R * Math.sin(a1)).toFixed(2)} Z`
  }
  return (
    <div className="track">
      <div className="clockrow">
        <svg className="clock" width="40" height="40" viewBox="0 0 40 40"
          onClick={() => patchClock(c.id!, { filled: Math.min(c.segments, c.filled + 1) })}>
          {Array.from({ length: c.segments }, (_, i) => (
            <path key={i} className={'seg' + (i < c.filled ? ' f' : '')} d={seg(i)} />
          ))}
        </svg>
        <div style={{ flex: 1 }}>
          <div className="tname">{c.name}</div>
          <div className="momline" style={{ margin: 0 }}>{c.filled} / {c.segments}</div>
        </div>
        <button className="abtn" onClick={() => patchClock(c.id!, { filled: Math.max(0, c.filled - 1) })}>−</button>
        <button className="abtn" onClick={() => patchClock(c.id!, { filled: Math.min(c.segments, c.filled + 1) })}>+</button>
        <button className="entry-del" style={{ opacity: 1 }} title="Remove clock" onClick={() => deleteClock(c.id!)}>✕</button>
      </div>
    </div>
  )
}
