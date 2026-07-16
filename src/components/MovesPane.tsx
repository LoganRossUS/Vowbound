import { useMemo, useState } from 'react'
import Fuse from 'fuse.js'
import { ALL_MOVES, useStore } from '../store'
import type { Move, MoveOutcome } from '../types'

const CATEGORY_ORDER = ['adventure', 'relationship', 'combat', 'suffer', 'quest', 'fate', 'delve', 'threat', 'failure', 'rarity']
const fuse = new Fuse(ALL_MOVES, { keys: ['name', 'category', 'trigger'], threshold: 0.35 })

export default function MovesPane() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const moves = useMemo(
    () => (q.trim() ? fuse.search(q).map(r => r.item) : ALL_MOVES),
    [q],
  )
  const groups = useMemo(() => {
    const g = new Map<string, Move[]>()
    for (const m of moves) {
      if (!g.has(m.category)) g.set(m.category, [])
      g.get(m.category)!.push(m)
    }
    return [...g.entries()].sort(
      (a, b) => CATEGORY_ORDER.indexOf(a[0]) - CATEGORY_ORDER.indexOf(b[0]),
    )
  }, [moves])

  return (
    <>
      <input className="field" style={{ width: '100%', marginBottom: 12 }}
        placeholder="Search moves…" value={q} onChange={e => setQ(e.target.value)} />
      {groups.map(([cat, ms]) => (
        <div key={cat} className="sec">
          <div className="sechead">{cat}<span className="count">{ms.length}</span></div>
          {ms.map(m => <MoveRow key={m.id} m={m} open={open === m.id}
            toggle={() => setOpen(open === m.id ? null : m.id)} />)}
        </div>
      ))}
      {groups.length === 0 && <div className="momline" style={{ margin: 0 }}>No moves match.</div>}
    </>
  )
}

function OutcomeLine({ cls, label, o }: { cls: string; label: string; o?: MoveOutcome }) {
  if (!o) return null
  return (
    <div className="ol"><span className={cls}>{label}:</span> {o.text}</div>
  )
}

function MoveRow({ m, open, toggle }: { m: Move; open: boolean; toggle: () => void }) {
  const { openRoll, performTableRoll } = useStore()
  return (
    <div className="mrow">
      <button className="head" onClick={toggle}>
        <span className="mn">{m.name}</span>
        <span className="mc">{m.source === 'delve' ? 'delve' : m.category}</span>
      </button>
      {open && (
        <div className="body">
          <div className="trigger">{m.trigger}</div>
          {m.text}
          {m.outcomes && (
            <div className="outline">
              <OutcomeLine cls="os" label="Strong hit" o={m.outcomes.strong} />
              <OutcomeLine cls="ow2" label="Weak hit" o={m.outcomes.weak} />
              <OutcomeLine cls="om" label="Miss" o={m.outcomes.miss} />
            </div>
          )}
          {(m.roll === 'action' || m.roll === 'progress') && (
            <div className="tbtns">
              <button className="abtn primary" onClick={() => openRoll(m)}>Roll</button>
            </div>
          )}
          {m.roll === 'table' && (
            <div className="tbtns">
              <button className="abtn primary" onClick={() => performTableRoll(m)}>Roll on table</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
