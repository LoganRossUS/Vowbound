import { useRef, useState } from 'react'
import { useStore } from '../store'
import { createPushToTalk, speechSupported } from '../lib/speech'

export default function Composer() {
  const { addEntry, setUI } = useStore()
  const [text, setText] = useState('')
  const [rec, setRec] = useState(false)
  const [micErr, setMicErr] = useState('')

  // push-to-talk plumbing: base = committed text when the hold began; speech.ts rebuilds
  // the hold's full transcript every event (Android re-delivers results), we just render it
  const baseRef = useRef('')
  const finalsRef = useRef('')
  const pttRef = useRef(createPushToTalk({
    onTranscript: (finals, interim) => {
      finalsRef.current = finals
      setText((baseRef.current + finals + (interim ? (finals ? ' ' : '') + interim : '')).trimStart())
    },
    onEnd: () => {
      setRec(false)
      setText((baseRef.current + finalsRef.current).trimStart())
    },
    onError: (msg) => { if (msg) setMicErr(msg) },
  }))

  const micToggle = () => {
    if (!pttRef.current) return
    if (rec) { pttRef.current.stop(); return }
    setMicErr('')
    baseRef.current = text ? text.replace(/\s+$/, '') + ' ' : ''
    finalsRef.current = ''
    setRec(true)
    pttRef.current.start()
  }

  const submit = () => {
    const t = text.trim()
    if (!t) return
    if (t.startsWith('/scene ')) addEntry({ kind: 'scene', text: t.slice(7).trim() })
    else if (t.startsWith('/')) { setUI({ paletteOpen: true, paletteQuery: t.slice(1) }); setText(''); return }
    else addEntry({ kind: 'prose', text: t })
    setText('')
  }

  return (
    <div id="composer">
      <div className="crow">
        <input id="ctext" placeholder="Write the fiction. Type / for moves & oracles…" autoComplete="off"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') submit()
            if (e.key === '/' && text === '') { e.preventDefault(); setUI({ paletteOpen: true, paletteQuery: '' }) }
          }} />
        <button className="cbtn" title="Command palette (Ctrl/⌘-K)" onClick={() => setUI({ paletteOpen: true, paletteQuery: '' })}>⌘K</button>
        {speechSupported ? (
          <button className={'cbtn' + (rec ? ' rec' : '')}
            title={rec ? 'Stop dictation' : 'Start dictation'}
            aria-pressed={rec}
            onClick={micToggle}>
            ●
          </button>
        ) : (
          <button className="cbtn" title="Dictation isn't supported in this browser" disabled style={{ opacity: .4 }}>●</button>
        )}
      </div>
      <div className="chint">
        {micErr ? (
          <span style={{ color: 'var(--miss)' }}>{micErr}</span>
        ) : rec ? (
          <span style={{ color: 'var(--miss)' }}>Listening… tap ● to stop</span>
        ) : (
          <>
            <span><kbd>/</kbd> moves &amp; oracles</span>
            <span><kbd>/scene Title</kbd> scene break</span>
            <span><kbd>Enter</kbd> add to journal</span>
            {speechSupported && <span>tap <kbd>●</kbd> to dictate</span>}
          </>
        )}
      </div>
    </div>
  )
}
