import { useMemo, useState } from 'react'
import Fuse from 'fuse.js'
import { useStore } from '../store'
import { ODDS } from '../lib/rolls'
import { ORACLE_CATEGORIES, VISIBLE_ORACLES, rollOnOracle } from '../lib/oracles'
import type { OracleTable } from '../types'

const fuse = new Fuse(VISIBLE_ORACLES, { keys: ['name', 'category'], threshold: 0.35 })

export default function OraclesPane() {
  const { performOracle, performDelveSite } = useStore()
  const [q, setQ] = useState('')

  const tables = useMemo(
    () => (q.trim() ? fuse.search(q).map(r => r.item) : VISIBLE_ORACLES),
    [q],
  )
  const groups = useMemo(() => {
    const g = new Map<string, OracleTable[]>()
    for (const t of tables) {
      if (!g.has(t.category)) g.set(t.category, [])
      g.get(t.category)!.push(t)
    }
    return [...g.entries()].sort(
      (a, b) => ORACLE_CATEGORIES.indexOf(a[0]) - ORACLE_CATEGORIES.indexOf(b[0]),
    )
  }, [tables])

  return (
    <>
      <input id="osearch" placeholder="Search oracles…" value={q} onChange={e => setQ(e.target.value)} />

      {!q.trim() && (
        <>
          <div className="sec">
            <div className="sechead">Ask the Oracle</div>
            <div className="tbtns" style={{ flexWrap: 'wrap', gap: 6 }}>
              {ODDS.map(o => (
                <button key={o.key} className="abtn" title={`yes on ${o.yesOn}+`}
                  onClick={() => performOracle(o.key)}>{o.label}</button>
              ))}
            </div>
          </div>
          <div className="sec">
            <div className="sechead">Generators</div>
            <div className="tbtns">
              <button className="abtn primary" onClick={() => performDelveSite()}>Delve site · theme + domain + name</button>
            </div>
          </div>
        </>
      )}

      {groups.map(([cat, ts]) => (
        <div key={cat} className="sec">
          <div className="sechead">{cat}<span className="count">{ts.length}</span></div>
          {ts.map(t => <OracleRow key={t.id} t={t} />)}
        </div>
      ))}
      {groups.length === 0 && <div className="momline" style={{ margin: 0 }}>No oracles match.</div>}
    </>
  )
}

function OracleRow({ t }: { t: OracleTable }) {
  const performOracleTable = useStore(s => s.performOracleTable)
  const [last, setLast] = useState<{ roll: number; text: string } | null>(null)

  const roll = () => {
    // preview inline; the full (possibly chained) result is a fresh roll into the journal
    performOracleTable(t)
    setLast(null)
  }
  const peek = () => {
    const r = rollOnOracle(t)
    setLast({ roll: r.roll, text: r.row.text })
  }

  return (
    <div className="orow">
      <div className="top">
        <span className="on2">{t.name}</span>
        <span className="osrc">{t.category}</span>
        <button className="abtn" title="Roll without writing to the journal" onClick={peek}>Peek</button>
        <button className="abtn primary" onClick={roll}>Roll</button>
      </div>
      {t.note && !last && <div className="ores" style={{ color: 'var(--faint)' }}>{t.note}</div>}
      {last && (
        <div className="ores">
          <span className="ow">{last.text}</span>
          <span>rolled {last.roll}</span>
        </div>
      )}
    </div>
  )
}
