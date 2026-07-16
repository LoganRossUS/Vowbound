import { useMemo, useState } from 'react'
import Fuse from 'fuse.js'
import { useStore } from '../store'
import ASSETS from '../data/assets.json'
import type { AssetDef } from '../types'

const ASSET_DEFS = ASSETS as AssetDef[]
const TYPE_ORDER = ['companion', 'path', 'combat talent', 'ritual']
const fuse = new Fuse(ASSET_DEFS, { keys: ['name', 'type', 'abilities.text'], threshold: 0.35 })

export default function AssetsPane() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const defs = useMemo(
    () => (q.trim() ? fuse.search(q).map(r => r.item) : ASSET_DEFS),
    [q],
  )
  const groups = useMemo(() => {
    const g = new Map<string, AssetDef[]>()
    for (const a of defs) {
      if (!g.has(a.type)) g.set(a.type, [])
      g.get(a.type)!.push(a)
    }
    return [...g.entries()].sort(
      (a, b) => TYPE_ORDER.indexOf(a[0]) - TYPE_ORDER.indexOf(b[0]),
    )
  }, [defs])

  return (
    <>
      <input className="field" style={{ width: '100%', marginBottom: 12 }}
        placeholder="Search assets…" value={q} onChange={e => setQ(e.target.value)} />
      {groups.map(([type, as]) => (
        <div key={type} className="sec">
          <div className="sechead">{type}<span className="count">{as.length}</span></div>
          {as.map(a => <AssetRow key={a.id} a={a} open={open === a.id}
            toggle={() => setOpen(open === a.id ? null : a.id)} />)}
        </div>
      ))}
      {groups.length === 0 && <div className="momline" style={{ margin: 0 }}>No assets match.</div>}
    </>
  )
}

function AssetRow({ a, open, toggle }: { a: AssetDef; open: boolean; toggle: () => void }) {
  const { char, setChar, addEntry } = useStore()
  const onSheet = !!char?.assets.some(x => x.assetId === a.id)
  const xpFree = char ? char.xpEarned - char.xpSpent : 0

  const add = (spendXp: boolean) => {
    if (!char || onSheet) return
    if (spendXp && xpFree < 3) return
    setChar({
      assets: [...char.assets, {
        assetId: a.id,
        marked: a.abilities.map(ab => ab.enabled),
        track: a.track ?? undefined,
      }],
      ...(spendXp ? { xpSpent: char.xpSpent + 3 } : {}),
    })
    addEntry({ kind: 'system', text: spendXp
      ? `Advance: bought ${a.name} (${a.type}) for 3 xp.`
      : `Asset gained: ${a.name} (${a.type}).` })
  }

  return (
    <div className="mrow">
      <button className="head" onClick={toggle}>
        <span className="mn">{a.name}</span>
        <span className="mc">{onSheet ? 'on sheet' : a.type}</span>
      </button>
      {open && (
        <div className="body">
          <div className="abody">
            {a.requirement && <div className="req">{a.requirement}</div>}
            {a.abilities.map((ab, i) => (
              <div key={i} className={'abil' + (ab.enabled ? ' on' : '')}>
                <div className="dotb" />
                <span>{ab.text}</span>
              </div>
            ))}
            {a.track != null && <div className="req" style={{ marginTop: 4 }}>Track: {a.track}</div>}
          </div>
          <div className="tbtns">
            <button className="abtn primary" disabled={onSheet} style={onSheet ? { opacity: .5 } : undefined}
              onClick={() => add(false)}>
              {onSheet ? 'On sheet' : 'Add to sheet'}
            </button>
            {!onSheet && xpFree >= 3 && (
              <button className="abtn" title="Advance: spend 3 xp" onClick={() => add(true)}>Buy · 3 xp</button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
