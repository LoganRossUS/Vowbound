import { useState } from 'react'
import { useStore } from '../store'
import { STAT_KEYS } from '../types'
import type { CharAsset } from '../types'
import { momentumMax, momentumReset } from '../lib/rolls'
import { TickTrack } from './Ticks'
import ASSETS from '../data/assets.json'
import type { AssetDef } from '../types'

const ASSET_DEFS = ASSETS as AssetDef[]
const assetById = (id: string) => ASSET_DEFS.find(a => a.id === id)

const DEBILITIES = ['wounded', 'shaken', 'unprepared', 'encumbered', 'maimed', 'corrupted']
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export default function SheetPane() {
  const { char, setChar, addEntry } = useStore()
  const [armed, setArmed] = useState<string | null>(null) // "<assetId>:<abilityIdx>" pending 2-xp upgrade
  if (!char) return null
  const xpFree = char.xpEarned - char.xpSpent

  const mMax = momentumMax(char)
  const mReset = momentumReset(char)

  const setStat = (k: string, d: number) =>
    setChar({ stats: { ...char.stats, [k]: clamp((char.stats as any)[k] + d, 0, 5) } })

  const toggleDebility = (d: string) => {
    const debilities = char.debilities.includes(d)
      ? char.debilities.filter(x => x !== d)
      : [...char.debilities, d]
    const max = 10 - debilities.length
    setChar({ debilities, momentum: Math.min(char.momentum, max) })
  }

  const setMeter = (key: 'health' | 'spirit' | 'supply', v: number) =>
    setChar({ [key]: v === char[key] ? v - 1 : v })

  const removeAsset = (assetId: string) =>
    setChar({ assets: char.assets.filter(a => a.assetId !== assetId) })

  const patchAsset = (assetId: string, patch: Partial<CharAsset>) =>
    setChar({ assets: char.assets.map(a => (a.assetId === assetId ? { ...a, ...patch } : a)) })

  return (
    <>
      <input className="namefield" value={char.name} placeholder="Character name"
        onChange={e => setChar({ name: e.target.value })} />

      <div className="sec">
        <div className="sechead">Stats</div>
        <div className="stats">
          {STAT_KEYS.map(k => (
            <div key={k} className="stat">
              <b>{char.stats[k]}</b>
              <span>{k}</span>
              <div className="statedit">
                <button onClick={() => setStat(k, -1)}>−</button>
                <button onClick={() => setStat(k, +1)}>+</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="sec">
        <div className="sechead">Condition</div>
        {(['health', 'spirit', 'supply'] as const).map(key => (
          <div key={key} className="meter">
            <span className="lbl">{key}</span>
            <div className="cells">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className={'cell' + (char[key] >= i + 1 ? ' f' : '')}
                  onClick={() => setMeter(key, i + 1)} />
              ))}
            </div>
            <span className="val">{char[key]}</span>
          </div>
        ))}
        <div className="meter">
          <span className="lbl">momentum</span>
          <div className="cells">
            {Array.from({ length: mMax + 7 }, (_, i) => {
              const v = i - 6
              return <div key={v} className={'cell' + (v <= char.momentum ? ' f' : '')}
                title={v >= 0 ? `+${v}` : `${v}`}
                onClick={() => setChar({ momentum: v })} />
            })}
          </div>
          <span className="val">{char.momentum >= 0 ? '+' : ''}{char.momentum}</span>
        </div>
        <div className="momline">max <b>{mMax}</b> · reset <b>+{mReset}</b></div>
      </div>

      <div className="sec">
        <div className="sechead">Debilities</div>
        <div className="debs">
          {DEBILITIES.map(d => (
            <label key={d}>
              <input type="checkbox" checked={char.debilities.includes(d)} onChange={() => toggleDebility(d)} />
              {d}
            </label>
          ))}
        </div>
      </div>

      <div className="sec">
        <div className="sechead">Bonds<span className="count">{char.bonds} ticks</span></div>
        <TickTrack ticks={char.bonds} />
        <div className="tbtns">
          <button className="abtn" onClick={() => setChar({ bonds: clamp(char.bonds - 1, 0, 40) })}>− tick</button>
          <button className="abtn" onClick={() => setChar({ bonds: clamp(char.bonds + 1, 0, 40) })}>+ tick</button>
        </div>
      </div>

      <div className="sec">
        <div className="sechead">Experience</div>
        <div className="xprow">
          <span className="lbl2">earned <b>{char.xpEarned}</b> · spent <b>{char.xpSpent}</b></span>
          <div className="xpbtns">
            <button className="abtn" onClick={() => setChar({
              xpEarned: Math.max(char.xpSpent, char.xpEarned - 1),
            })}>− xp</button>
            <button className="abtn" onClick={() => setChar({ xpEarned: char.xpEarned + 1 })}>+ xp</button>
            <button className="abtn" onClick={() => setChar({ xpSpent: clamp(char.xpSpent + 1, 0, char.xpEarned) })}>spend</button>
          </div>
        </div>
        <div className="xp" style={{ marginTop: 8 }}>
          {Array.from({ length: char.xpEarned }, (_, i) => (
            <div key={i} className={'xpdot ' + (i < char.xpSpent ? 'spent' : 'f')} />
          ))}
        </div>
        <div className="momline" style={{ margin: '6px 0 0' }}>Advance: 3 xp new asset / 2 xp upgrade</div>
      </div>

      <div className="sec">
        <div className="sechead">Assets<span className="count">{char.assets.length}</span></div>
        {char.assets.length === 0 && (
          <div className="momline" style={{ margin: 0 }}>None yet. Pick three from the Assets tab.</div>
        )}
        {char.assets.map(ca => {
          const def = assetById(ca.assetId)
          if (!def) return null
          return (
            <div key={ca.assetId} className="assetcard">
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span className="at">{def.type}</span>
                <span className="an">{def.name}</span>
                <button className="entry-del" style={{ opacity: 1, marginLeft: 'auto' }}
                  title="Remove asset" onClick={() => removeAsset(ca.assetId)}>✕</button>
              </div>
              <div className="abody" style={{ marginTop: 6 }}>
                {def.abilities.map((ab, i) => {
                  const key = ca.assetId + ':' + i
                  const mark = (spendXp: boolean) => {
                    patchAsset(ca.assetId, { marked: ca.marked.map((m, j) => (j === i ? true : m)) })
                    if (spendXp) {
                      setChar({ xpSpent: char.xpSpent + 2 })
                      addEntry({ kind: 'system', text: `Advance: upgraded ${def.name} for 2 xp.` })
                    }
                    setArmed(null)
                  }
                  return (
                    <div key={i}>
                      <div className={'abil' + (ca.marked[i] ? ' on' : '')}
                        style={{ cursor: 'pointer' }}
                        title={ca.marked[i] ? 'Unmark ability' : 'Mark ability'}
                        onClick={() => {
                          if (ca.marked[i]) {
                            patchAsset(ca.assetId, { marked: ca.marked.map((m, j) => (j === i ? false : m)) })
                            setArmed(null)
                          } else if (xpFree >= 2) {
                            setArmed(armed === key ? null : key)
                          } else {
                            mark(false)
                          }
                        }}>
                        <div className="dotb" />
                        <span>{ab.text}</span>
                      </div>
                      {armed === key && (
                        <div className="tbtns" style={{ margin: '2px 0 6px 20px' }}>
                          <button className="abtn primary" onClick={() => mark(true)}>Upgrade · 2 xp</button>
                          <button className="abtn" title="Mark without spending (correction)" onClick={() => mark(false)}>Mark free</button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              {def.track != null && (
                <div className="meter" style={{ marginTop: 4, marginBottom: 0 }}>
                  <span className="lbl">track</span>
                  <div className="cells">
                    {Array.from({ length: def.track }, (_, i) => (
                      <div key={i} className={'cell' + ((ca.track ?? 0) >= i + 1 ? ' f' : '')}
                        onClick={() => patchAsset(ca.assetId, { track: (ca.track ?? 0) === i + 1 ? i : i + 1 })} />
                    ))}
                  </div>
                  <span className="val">{ca.track ?? 0}</span>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}
