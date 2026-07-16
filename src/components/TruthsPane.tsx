import { useState } from 'react'
import { useStore } from '../store'
import type { Truth } from '../types'

/**
 * Your Truths reference (phase 4.1, owner request). Each truth card: three options,
 * click to choose, Roll for the book's 1-33 / 34-66 / 67-100 split (writes a journal
 * card), Edit for title/options, and free notes. Seeds are original one-line gists
 * (the book's truth text isn't in the extracted data) — meant to be rewritten.
 */
export default function TruthsPane() {
  const { truths, addTruth } = useStore()
  const [name, setName] = useState('')

  const create = () => {
    if (!name.trim()) return
    addTruth(name)
    setName('')
  }

  return (
    <>
      <div className="sec">
        <div className="sechead">Your Truths<span className="count">{truths.length}</span></div>
        {truths.length === 0 && <div className="momline" style={{ margin: 0 }}>No truths yet. Add one below.</div>}
        {truths.map(t => <TruthCard key={t.id} t={t} />)}
      </div>
      <div className="sec">
        <div className="sechead">New truth</div>
        <div className="tbtns" style={{ alignItems: 'center' }}>
          <input className="field" placeholder="Category… e.g. War"
            value={name} onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && create()} />
          <button className="abtn primary" onClick={create}>Add</button>
        </div>
        <div className="momline" style={{ margin: '10px 0 0' }}>
          Seeded options are terse summaries, not the book text. Edit them into your book's truths or your own.
        </div>
      </div>
    </>
  )
}

function TruthCard({ t }: { t: Truth }) {
  const { patchTruth, deleteTruth, rollTruth } = useStore()
  const [editing, setEditing] = useState(false)
  const [armed, setArmed] = useState(false)

  const setOption = (i: number, text: string) => {
    const options = t.options.map((o, j) => (j === i ? text : o))
    patchTruth(t.id!, { options })
  }

  return (
    <div className="track" style={{ marginBottom: 10 }}>
      <div className="thead">
        {editing ? (
          <input className="field" style={{ flex: 1 }} value={t.title}
            onChange={e => patchTruth(t.id!, { title: e.target.value })} />
        ) : (
          <span className="tname" style={{ cursor: "pointer" }} title="Edit" onClick={() => setEditing(true)}>{t.title}</span>
        )}
        <span className="spacer" />
        <button className="abtn primary" onClick={() => rollTruth(t.id!)}>Roll</button>
        <button className="abtn" onClick={() => { setEditing(!editing); setArmed(false) }}>{editing ? 'Done' : 'Edit'}</button>
      </div>

      <div className="sm" style={{ marginTop: 8 }}>
        {t.options.map((o, i) => editing ? (
          <textarea key={i} className="field" rows={2} style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit' }}
            placeholder={`Option ${i + 1} (${i === 0 ? '1-33' : i === 1 ? '34-66' : '67-100'})`}
            value={o} onChange={e => setOption(i, e.target.value)} />
        ) : (
          <button key={i} className={'smove' + (t.chosen === i ? ' sel' : '')}
            title={t.chosen === i ? 'Your truth (click to unset)' : 'Set as your truth'}
            onClick={() => patchTruth(t.id!, { chosen: t.chosen === i ? null : i })}>
            <span className="st" style={{ flex: 'none', width: 44 }}>{i === 0 ? '1-33' : i === 1 ? '34-66' : '67-100'}</span>
            <span className="n" style={{ fontWeight: t.chosen === i ? 600 : 400 }}>{o || <i style={{ color: 'var(--faint)' }}>blank — edit to fill in</i>}</span>
          </button>
        ))}
      </div>

      {(editing || t.notes) && (
        editing ? (
          <textarea className="field" rows={2} style={{ width: '100%', resize: 'vertical', marginTop: 8, fontFamily: 'inherit' }}
            placeholder="Notes… how this truth shows up in your campaign"
            value={t.notes} onChange={e => patchTruth(t.id!, { notes: e.target.value })} />
        ) : (
          <div className="momline" style={{ margin: '8px 0 0' }}>{t.notes}</div>
        )
      )}

      {editing && (
        <div className="tbtns" style={{ marginTop: 8 }}>
          <button className="abtn" style={armed ? { borderColor: 'var(--miss)', color: 'var(--miss)' } : undefined}
            onClick={() => {
              if (!armed) { setArmed(true); window.setTimeout(() => setArmed(false), 4000); return }
              deleteTruth(t.id!)
            }}>
            {armed ? 'Click again to delete' : 'Delete truth'}
          </button>
        </div>
      )}
    </div>
  )
}
