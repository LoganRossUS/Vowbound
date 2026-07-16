import { useEffect, useRef, useState } from 'react'
import { useStore, moveById } from '../store'
import type { JournalEntry, MoveChoice, MovePayload } from '../types'
import { burnImprovement, labelFor, momentumReset } from '../lib/rolls'

export default function JournalView() {
  const { entries } = useStore()
  const ref = useRef<HTMLDivElement>(null)
  const count = entries.length

  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight })
  }, [count])

  return (
    <div id="journal" ref={ref}>
      <div className="jcol">
        {entries.length === 0 && (
          <div className="jempty">The page is blank.<br />Write what happens, or press / for a move.</div>
        )}
        {entries.map(e => <Entry key={e.id} e={e} />)}
      </div>
    </div>
  )
}

function Entry({ e }: { e: JournalEntry }) {
  const del = useStore(s => s.deleteEntry)
  if (e.kind === 'prose') return (
    <div className="prosewrap">
      <p className="prose">{e.text}
        <button className="entry-del" onClick={() => del(e.id!)} title="Delete entry">✕</button>
      </p>
    </div>
  )
  if (e.kind === 'scene') return <div className="scene">{e.text}</div>
  if (e.kind === 'system') return <p className="sysline">{e.text}</p>
  if (e.kind === 'summary') return (
    <div className="card">
      <div className="chead"><span className="ctype">Recap</span><span className="cname">Session summary</span>
        <button className="entry-del" style={{ marginLeft: 'auto' }} onClick={() => del(e.id!)} title="Delete entry">✕</button></div>
      <div className="cbody" style={{ whiteSpace: 'pre-wrap' }}>{e.text}</div>
    </div>
  )
  if (e.kind === 'oracle' && e.oracle) return (
    <div className="card oracle">
      <div className="chead"><span className="ctype">Oracle</span><span className="cname">{e.oracle.name}</span>
        <button className="entry-del" style={{ marginLeft: 'auto' }} onClick={() => del(e.id!)} title="Delete entry">✕</button></div>
      <div className="oresult">{e.oracle.result}</div>
      <div className="oroll">{e.oracle.detail}</div>
      {e.oracle.rolls?.map((r, i) => (
        <div key={i} style={{ marginTop: 6 }}>
          <div className="oroll" style={{ opacity: 1 }}>{r.label}</div>
          <div className="oresult" style={{ fontSize: 15, margin: '0 0 2px' }}>{r.result}</div>
          <div className="oroll">{r.detail}</div>
        </div>
      ))}
    </div>
  )
  if (e.kind === 'move' && e.move) return <MoveCard e={e} m={e.move} />
  return null
}

const OUT_CLS = { strong: 'strong', weak: 'weak', miss: 'miss' } as const
const OUT_LBL = { strong: 'Strong Hit', weak: 'Weak Hit', miss: 'Miss' } as const

/** choice labels that reference another move chain into it on Apply */
const FOLLOW_UPS = [
  { label: 'Endure Harm', id: 'endure-harm' },
  { label: 'Endure Stress', id: 'endure-stress' },
  { label: 'Face Death', id: 'face-death' },
  { label: 'Face Desolation', id: 'face-desolation' },
  { label: 'Pay the Price', id: 'pay-the-price' },
]

function MoveCard({ e, m }: { e: JournalEntry; m: MovePayload }) {
  const { char, settings, applyToChar, updateEntry, burnMomentum, deleteEntry } = useStore()
  const move = moveById(m.moveId)
  const [choiceIdx, setChoiceIdx] = useState(m.choiceIdx ?? 0)

  if (m.mode === 'table') return (
    <div className="card oracle">
      <div className="chead"><span className="ctype">Table</span><span className="cname">{m.moveName}</span>
        <button className="entry-del" style={{ opacity: 1, marginLeft: 'auto' }} onClick={() => deleteEntry(e.id!)}>✕</button></div>
      <div className="oresult">{m.tableRow}</div>
      <div className="oroll">rolled {m.tableRoll}</div>
    </div>
  )

  const out = m.outcome!
  const spec = move?.outcomes?.[out]
  const choices: MoveChoice[] | undefined = spec?.choices
  const chosen = choices?.[choiceIdx]
  const pendingEffects = [...(chosen ? chosen.effects : (spec?.effects ?? [])), ...(m.extraEffects ?? [])]
  const resolved = !!m.resolution
  const canBurn = !m.burned && !resolved && char && m.mode === 'action' && m.c1 != null && m.c2 != null && m.score != null
    && burnImprovement(char.momentum, m.score, m.c1, m.c2)
  // confirm mode always; auto mode only for choice moves autoResolve can't decide.
  // choice moves show Apply/Skip even with no direct effects (e.g. End the Fight weak hit,
  // where every option is fiction or a follow-up move) — otherwise the pick dead-ends.
  const showPending = !resolved && settings.automation !== 'manual' && (pendingEffects.length > 0 || m.burned || !!choices) && (settings.automation === 'confirm' || !!choices)
  const dieCls = (v: number) => {
    if (m.burned && char) { /* burned dice styling handled below */ }
    return (m.score ?? 0) > v ? 'beat' : 'lost'
  }
  const isCancelled = (v: number) => m.burned && char != null && char.momentum > v

  const apply = () => {
    const effects = [...pendingEffects, ...(m.burned ? ['mom:reset'] : [])]
    if (effects.length) applyToChar(effects)
    updateEntry(e.id!, { move: { ...m, choiceIdx, resolution: effects.length ? labelFor(effects) + ' applied' : 'choice recorded' } })
    // a chosen option that names a follow-up move opens it — app proposes, you roll
    if (chosen) {
      const follow = FOLLOW_UPS.find(f => chosen.label.includes(f.label))
      if (follow) {
        const fm = moveById(follow.id)
        if (fm) {
          if (fm.roll === 'table') useStore.getState().performTableRoll(fm)
          else useStore.getState().openRoll(fm)
        }
      }
    }
  }
  const skip = () => updateEntry(e.id!, { move: { ...m, choiceIdx, resolution: 'skipped' } })

  return (
    <div className={'card ' + OUT_CLS[out]}>
      <div className="chead">
        <span className="ctype">{m.mode === 'progress' ? 'Progress Move' : 'Move'}</span>
        <span className="cname" style={{ cursor: 'help' }} title="Look up this move"
          onClick={() => useStore.getState().openRules(m.moveName)}>{m.moveName}</span>
        <span className={'outcome ' + (out === 'strong' ? 's' : out === 'weak' ? 'w' : 'm')}>
          {OUT_LBL[out]}{m.burned ? ' · burned' : ''}
        </span>
        <button className="entry-del" onClick={() => deleteEntry(e.id!)} title="Delete entry">✕</button>
      </div>
      <div className="dice">
        {m.mode === 'action' ? (
          <>
            <div className="die action">{m.action}</div>
            <span className="dcalc">+{m.statVal} {m.stat}{m.adds ? ` +${m.adds}` : ''} = <b>{m.score}</b> vs</span>
          </>
        ) : (
          <span className="dcalc">progress <b>{m.progress}</b>{m.trackName ? <> · {m.trackName}</> : null} vs</span>
        )}
        <div className={'die ' + dieCls(m.c1!) + (isCancelled(m.c1!) ? ' cx' : '')}>{m.c1}</div>
        <div className={'die ' + dieCls(m.c2!) + (isCancelled(m.c2!) ? ' cx' : '')}>{m.c2}</div>
        {m.c1 === m.c2 && <span className="dcalc" style={{ fontStyle: 'italic' }}>match</span>}
      </div>
      {spec && <div className="cbody">{spec.text}</div>}
      {choices && !resolved && (
        <div className="choice">
          {choices.map((c, i) => (
            <label key={i}>
              <input type="radio" name={'ch' + e.id} checked={choiceIdx === i} onChange={() => setChoiceIdx(i)} />
              {c.label}
            </label>
          ))}
        </div>
      )}
      {choices && resolved && chosen && <div className="cbody" style={{ marginTop: 6 }}>→ {chosen.label}</div>}
      {m.preEffects && m.preEffects.length > 0 && (
        <div className="cbody" style={{ marginTop: 4, color: 'var(--faint)' }}>suffered {labelFor(m.preEffects)} before the roll</div>
      )}
      {canBurn && (
        <div className="cactions">
          <button className="abtn burn" onClick={() => burnMomentum(e.id!)}>Burn momentum +{char!.momentum}</button>
        </div>
      )}
      {showPending && (
        <div className="pending">
          <span className="pl">Pending:</span>
          <span>{labelFor([...pendingEffects, ...(m.burned ? ['mom:reset'] : [])]) || (choices ? 'record your choice' : 'confirm')}{m.burned && char ? ` (+${momentumReset(char)})` : ''}</span>
          <span className="spacer" />
          <button className="abtn" data-apply onClick={apply}>Apply</button>
          <button className="abtn" onClick={skip}>Skip</button>
        </div>
      )}
      {resolved && (
        <div className="applied" style={m.resolution === 'skipped' ? { color: 'var(--faint)' } : undefined}>
          {m.resolution === 'skipped' ? '— skipped, handled in fiction' : '✓ ' + m.resolution}
        </div>
      )}
    </div>
  )
}
