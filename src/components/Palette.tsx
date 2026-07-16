import { useEffect, useMemo, useRef, useState } from 'react'
import Fuse from 'fuse.js'
import { ALL_MOVES, useStore } from '../store'
import { ODDS } from '../lib/rolls'
import { VISIBLE_ORACLES } from '../lib/oracles'
import ASSETS from '../data/assets.json'
import type { AssetDef, Move, OracleTable } from '../types'

type Item =
  | { kind: 'move'; move: Move; name: string; sub: string }
  | { kind: 'oracle'; oddsKey: string; name: string; sub: string }
  | { kind: 'otable'; table: OracleTable; name: string; sub: string }
  | { kind: 'gen'; name: string; sub: string }
  | { kind: 'asset'; asset: AssetDef; name: string; sub: string }
  | { kind: 'rules'; name: string; sub: string }
  | { kind: 'summary'; name: string; sub: string }

const ITEMS: Item[] = [
  ...ALL_MOVES.map(m => ({
    kind: 'move' as const, move: m, name: m.name,
    sub: m.source === 'delve' ? 'Delve · ' + m.category : m.category,
  })),
  ...ODDS.map(o => ({ kind: 'oracle' as const, oddsKey: o.key, name: 'Ask the Oracle · ' + o.label, sub: `yes on ${o.yesOn}+` })),
  { kind: 'gen' as const, name: 'Generate Delve Site', sub: 'theme + domain + name' },
  { kind: 'rules' as const, name: 'Ask the Rules', sub: 'local lookup · Claude fallback' },
  { kind: 'summary' as const, name: 'Summarize Session', sub: 'Claude recap of the journal' },
  ...VISIBLE_ORACLES.map(t => ({ kind: 'otable' as const, table: t, name: 'Oracle · ' + t.name, sub: t.category })),
  ...(ASSETS as AssetDef[]).map(a => ({ kind: 'asset' as const, asset: a, name: a.name, sub: a.type })),
]
const fuse = new Fuse(ITEMS, { keys: ['name', 'sub'], threshold: 0.35 })

export default function Palette() {
  const { ui, setUI, openRoll, performTableRoll, performOracle, performOracleTable, performDelveSite, setChar, char, addEntry } = useStore()
  const [sel, setSel] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const results = useMemo(() => {
    if (!ui.paletteQuery.trim()) return ITEMS.slice(0, 14)
    return fuse.search(ui.paletteQuery).slice(0, 14).map(r => r.item)
  }, [ui.paletteQuery])

  useEffect(() => { if (ui.paletteOpen) { setSel(0); setTimeout(() => inputRef.current?.focus(), 30) } }, [ui.paletteOpen])

  if (!ui.paletteOpen) return null

  const run = (item: Item) => {
    if (item.kind === 'oracle') { performOracle(item.oddsKey); return }
    if (item.kind === 'otable') { performOracleTable(item.table); return }
    if (item.kind === 'gen') { performDelveSite(); return }
    if (item.kind === 'rules') { useStore.getState().openRules(ui.paletteQuery.replace(/rules?/i, '').trim()); return }
    if (item.kind === 'summary') { useStore.getState().runSessionSummary(); return }
    if (item.kind === 'move') {
      const m = item.move
      if (m.roll === 'action' || m.roll === 'progress') openRoll(m)
      else if (m.roll === 'table') performTableRoll(m)
      else {
        addEntry({ kind: 'system', text: `${m.name} — ${m.trigger}` })
        setUI({ paletteOpen: false })
      }
      return
    }
    // asset: add to character
    if (char) {
      if (char.assets.some(a => a.assetId === item.asset.id)) {
        addEntry({ kind: 'system', text: `${item.asset.name} is already on your sheet.` })
      } else {
        setChar({
          assets: [...char.assets, {
            assetId: item.asset.id,
            marked: item.asset.abilities.map(a => a.enabled),
            track: item.asset.track ?? undefined,
          }],
        })
        addEntry({ kind: 'system', text: `Asset gained: ${item.asset.name} (${item.asset.type}).` })
      }
    }
    setUI({ paletteOpen: false })
  }

  return (
    <>
      <div id="scrim" className="on" onClick={() => setUI({ paletteOpen: false })} />
      <div id="palette" className="on">
        <input id="pinput" ref={inputRef} placeholder="Moves, oracles, assets…" autoComplete="off"
          value={ui.paletteQuery}
          onChange={e => { setUI({ paletteQuery: e.target.value }); setSel(0) }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, results.length - 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)) }
            if (e.key === 'Enter' && results[sel]) run(results[sel])
          }} />
        <div id="plist">
          {results.map((r, i) => (
            <div key={r.kind + r.name} className={'pitem' + (i === sel ? ' sel' : '')} onClick={() => run(r)}>
              <span className={'badge ' + (r.kind === 'move' ? 'MOVE' : r.kind === 'asset' ? 'ASSET' : r.kind === 'rules' || r.kind === 'summary' ? '' : 'ORACLE')}>
                {r.kind === 'otable' || r.kind === 'gen' ? 'ORACLE' : r.kind === 'rules' ? 'RULES' : r.kind === 'summary' ? 'CLAUDE' : r.kind.toUpperCase()}
              </span>
              <span className="pn">{r.name}</span>
              <span className="ps">{r.sub}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
