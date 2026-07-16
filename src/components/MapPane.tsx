import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useStore } from '../store'
import type { MapToken } from '../types'

const BUILTIN_ID = 'builtin:ironlands'
const KIND_LABEL: Record<MapToken['kind'], string> = { party: 'Party', site: 'Site', other: 'Marker' }

function readAsDataUrl(f: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(r.result as string)
    r.onerror = () => rej(r.error)
    r.readAsDataURL(f)
  })
}

export default function MapPane() {
  const { maps, mapState, ensureMapState, patchMapState, addToken, updateToken, removeToken, addMapImage, deleteMapImage } = useStore()
  const boxRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)

  useEffect(() => { ensureMapState() }, [])

  if (!mapState) return null

  const activeMap = maps.find(m => `custom:${m.id}` === mapState.activeMapId)
  const bgUrl = activeMap ? activeMap.dataUrl : import.meta.env.BASE_URL + 'assets/map/ironlands.jpg'
  const sel = mapState.tokens.find(t => t.id === selected) ?? null

  const upload = async (f: File | undefined) => {
    if (!f) return
    const dataUrl = await readAsDataUrl(f)
    await addMapImage(f.name.replace(/\.[^.]+$/, ''), dataUrl)
  }

  const addQuick = (kind: MapToken['kind']) => {
    const id = Math.random().toString(36).slice(2, 10)
    addToken({ id, x: 50, y: 50, label: KIND_LABEL[kind], kind })
    setSelected(id)
  }

  const clientToPct = (clientX: number, clientY: number) => {
    const box = boxRef.current!.getBoundingClientRect()
    const x = Math.min(100, Math.max(0, ((clientX - box.left) / box.width) * 100))
    const y = Math.min(100, Math.max(0, ((clientY - box.top) / box.height) * 100))
    return { x, y }
  }

  const onTokenDown = (e: ReactPointerEvent, id: string) => {
    e.stopPropagation()
    boxRef.current?.setPointerCapture(e.pointerId)
    setDragId(id)
    setSelected(id)
  }
  const onBoxMove = (e: ReactPointerEvent) => {
    if (!dragId) return
    const { x, y } = clientToPct(e.clientX, e.clientY)
    updateToken(dragId, { x, y })
  }
  const onBoxUp = () => setDragId(null)

  return (
    <>
      <div className="sec">
        <div className="sechead">Map</div>
        <div className="tbtns" style={{ alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
          <select className="field" style={{ minWidth: 160 }} value={mapState.activeMapId}
            onChange={e => patchMapState({ activeMapId: e.target.value })}>
            <option value={BUILTIN_ID}>Ironlands (built-in)</option>
            {maps.map(m => <option key={m.id} value={`custom:${m.id}`}>{m.name}</option>)}
          </select>
          <button className="abtn" onClick={() => fileRef.current?.click()}>Upload map</button>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }}
            onChange={e => { upload(e.target.files?.[0]); e.target.value = '' }} />
          {activeMap && (
            <button className="abtn" onClick={() => deleteMapImage(activeMap.id!)}>Delete this map</button>
          )}
        </div>
        <div className="tbtns" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="abtn" onClick={() => addQuick('party')}>+ Party</button>
          <button className="abtn" onClick={() => addQuick('site')}>+ Site</button>
          <button className="abtn" onClick={() => addQuick('other')}>+ Marker</button>
          <span style={{ flex: 1 }} />
          <span className="lbl2" style={{ flex: 'none', fontSize: 12.5 }}>Hex grid</span>
          <button className={'switch' + (mapState.hexOverlay ? ' on' : '')} role="switch" aria-checked={mapState.hexOverlay}
            onClick={() => patchMapState({ hexOverlay: !mapState.hexOverlay })} />
        </div>
      </div>

      <div className="sec">
        <div ref={boxRef} className="mapbox big" style={{ backgroundImage: `url(${bgUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
          onPointerMove={onBoxMove} onPointerUp={onBoxUp} onClick={() => setSelected(null)}>
          {mapState.hexOverlay && (
            <svg style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: .35 }} width="100%" height="100%">
              <defs>
                <pattern id="hexgrid" width="28" height="48.5" patternUnits="userSpaceOnUse">
                  <path d="M14 0 L28 8 L28 24 L14 32 L0 24 L0 8 Z" fill="none" stroke="var(--frost)" strokeWidth="1" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#hexgrid)" />
            </svg>
          )}
          {mapState.tokens.map(t => (
            <div key={t.id} className={'token ' + t.kind} style={{ left: `${t.x}%`, top: `${t.y}%` }}
              onPointerDown={e => onTokenDown(e, t.id)} onClick={e => e.stopPropagation()}>
              <div className="dot" />
              <span className="tl">{t.label}</span>
            </div>
          ))}
        </div>
        <div className="mapnote">Drag tokens to place them. Click a token to edit its label and note.</div>
      </div>

      {sel && (
        <div className="sec">
          <div className="sechead">Token</div>
          <div className="track">
            <input className="field" style={{ width: '100%', marginBottom: 8 }} placeholder="Label"
              value={sel.label} onChange={e => updateToken(sel.id, { label: e.target.value })} />
            <textarea className="field" style={{ width: '100%', minHeight: 60, marginBottom: 8, resize: 'vertical' }}
              placeholder="Note…" value={sel.note ?? ''} onChange={e => updateToken(sel.id, { note: e.target.value })} />
            <div className="tbtns" style={{ flexWrap: 'wrap' }}>
              {(['party', 'site', 'other'] as const).map(k => (
                <button key={k} className={'abtn' + (sel.kind === k ? ' primary' : '')} onClick={() => updateToken(sel.id, { kind: k })}>{KIND_LABEL[k]}</button>
              ))}
              <button className="abtn" onClick={() => { removeToken(sel.id); setSelected(null) }}>Remove token</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
