import { useState } from 'react'
import { moveById, useStore } from '../store'
import { RANKS, rankMeta, trackScore } from '../lib/rolls'
import { oracleById } from '../lib/oracles'
import { TickTrack } from './Ticks'
import type { DelveSite, Rank } from '../types'

export default function DelvePane() {
  const { sites, entries, ui, performRevealDanger, performFindOpportunity, performDelveSite, performDelveWeak, resolveDelveChoice } = useStore()
  const [rank, setRank] = useState<Rank>('dangerous')

  const active = sites.find(s => s.active)
  const past = sites.filter(s => !s.active)

  const pendingWeak = [...entries].reverse().find(
    e => e.kind === 'move' && e.move?.moveId === 'delve-the-depths' && e.move.outcome === 'weak' && !e.move.resolution,
  )

  return (
    <>
      {ui.delveChoice && (
        <div className="sec">
          <div className="sechead">Weak hit · choose one</div>
          <div className="track">
            <div className="momline" style={{ margin: '0 0 8px' }}>
              Rolled {ui.delveChoice.roll} on {ui.delveChoice.stat}. Mark progress, or Find an Opportunity instead.
            </div>
            <div className="tbtns">
              <button className="abtn primary" onClick={() => resolveDelveChoice('progress')}>Mark progress</button>
              <button className="abtn" onClick={() => resolveDelveChoice('opportunity')}>Find an Opportunity</button>
            </div>
          </div>
        </div>
      )}

      {!ui.delveChoice && pendingWeak && (
        <div className="sec">
          <div className="sechead">Weak hit pending</div>
          <div className="track">
            <div className="momline" style={{ margin: '0 0 8px' }}>Delve the Depths came back a weak hit. Roll the depth table.</div>
            <button className="abtn primary" onClick={() => performDelveWeak(pendingWeak.id!)}>Roll weak-hit table</button>
          </div>
        </div>
      )}

      <div className="sec">
        <div className="sechead">Active site</div>
        {active ? <SiteCard s={active} /> : (
          <div className="momline" style={{ margin: '0 0 8px' }}>No active site. Discover one below to start tracking it.</div>
        )}
      </div>

      <div className="sec">
        <div className="sechead">Discover a site</div>
        <div className="tbtns" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <select className="field" style={{ flex: 'none', minWidth: 0 }} value={rank} onChange={e => setRank(e.target.value as Rank)}>
            {RANKS.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
          <button className="abtn primary" onClick={() => useStore.getState().discoverNewSite(rank)}>Discover a Site</button>
        </div>
      </div>

      <div className="sec">
        <div className="sechead">Delve oracles</div>
        <div className="sm">
          <button className="smove" onClick={performRevealDanger}>
            <span className="n">Reveal a Danger</span><span className="st">theme/domain aware</span>
          </button>
          <button className="smove" onClick={performFindOpportunity}>
            <span className="n">Find an Opportunity</span><span className="st">table</span>
          </button>
          <button className="smove" onClick={performDelveSite}>
            <span className="n">Generate Delve Site</span><span className="st">name only, not tracked</span>
          </button>
          {active && (
            <>
              <button className="smove" onClick={() => {
                const t = oracleById(`delve-theme-${active.themeSlug}-features`)
                if (t) useStore.getState().performOracleTable(t)
              }}>
                <span className="n">Roll Theme Feature</span><span className="st">{active.themeLabel}</span>
              </button>
              <button className="smove" onClick={() => {
                const t = oracleById(`delve-domain-${active.domainSlug}-features`)
                if (t) useStore.getState().performOracleTable(t)
              }}>
                <span className="n">Roll Domain Feature</span><span className="st">{active.domainLabel}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {past.length > 0 && (
        <div className="sec">
          <div className="sechead">Past sites<span className="count">{past.length}</span></div>
          {past.map(s => <SiteCard key={s.id} s={s} />)}
        </div>
      )}
    </>
  )
}

function SiteCard({ s }: { s: DelveSite }) {
  const { patchSite, deleteSite, openRoll, performProgressRoll } = useStore()
  const [editing, setEditing] = useState(false)
  const meta = rankMeta(s.rank)
  const score = trackScore(s.ticks)
  const delveMove = moveById('delve-the-depths')!
  const escapeMove = moveById('escape-the-depths')!
  const locateMove = moveById('locate-your-objective')!

  const rename = (name: string) => {
    const v = name.trim()
    if (v && v !== s.name) patchSite(s.id!, { name: v })
    setEditing(false)
  }
  const cycleRank = () => {
    const i = RANKS.findIndex(r => r.key === s.rank)
    patchSite(s.id!, { rank: RANKS[(i + 1) % RANKS.length].key })
  }

  return (
    <div className="track">
      <div className="thead">
        <span style={{ fontFamily: "'Barlow Condensed'", fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--faint)' }}>
          {s.themeLabel} · {s.domainLabel}
        </span>
        {editing ? (
          <input className="field" style={{ flex: 1, minWidth: 0, padding: '2px 6px' }} autoFocus defaultValue={s.name}
            onBlur={e => rename(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') rename((e.target as HTMLInputElement).value); if (e.key === 'Escape') setEditing(false) }} />
        ) : (
          <span className="tname" style={{ cursor: 'text' }} title="Click to rename" onClick={() => setEditing(true)}>{s.name}</span>
        )}
        {s.active && <button className="trank" style={{ cursor: 'pointer' }} title="Click to change rank" onClick={cycleRank}>{meta.label}</button>}
        <button className="entry-del" style={{ opacity: 1 }} title="Delete site" onClick={() => deleteSite(s.id!)}>✕</button>
      </div>
      <TickTrack ticks={s.ticks} />
      {s.active ? (
        <div className="tbtns" style={{ flexWrap: 'wrap' }}>
          <button className="abtn" title={`-${meta.ticksPerMark} ticks`} onClick={() => patchSite(s.id!, { ticks: Math.max(0, s.ticks - meta.ticksPerMark) })}>−</button>
          <button className="abtn" title={`Mark progress: +${meta.ticksPerMark} ticks per area`} onClick={() => patchSite(s.id!, { ticks: Math.min(40, s.ticks + meta.ticksPerMark) })}>+ progress</button>
          <button className="abtn primary" onClick={() => openRoll(delveMove)}>Delve the Depths</button>
          <button className="abtn" title={`Locate Your Objective · progress ${score} vs 2d10`} onClick={() => performProgressRoll(locateMove, score, s)}>Locate · {score}</button>
          <button className="abtn" onClick={() => openRoll(escapeMove)}>Escape the Depths</button>
          <button className="abtn" title="Leave this site active but stop delving for now" onClick={() => patchSite(s.id!, { active: false })}>Archive</button>
        </div>
      ) : (
        <div className="tbtns" style={{ flexWrap: 'wrap' }}>
          <span className="momline" style={{ margin: 0, alignSelf: 'center' }}>archived · progress {score}</span>
          <button className="abtn" onClick={() => {
            const others = useStore.getState().sites.filter(x => x.active)
            others.forEach(o => patchSite(o.id!, { active: false }))
            patchSite(s.id!, { active: true })
          }}>Reopen</button>
        </div>
      )}
    </div>
  )
}
