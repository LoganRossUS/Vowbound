import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { STAT_KEYS } from '../types'
import { trackScore } from '../lib/rolls'

/** moves whose trigger mandates a meter loss before rolling; player picks the amount */
const SUFFER_MOVES: Record<string, { key: 'h' | 'sp'; meter: string }> = {
  'endure-harm': { key: 'h', meter: 'health' },
  'endure-stress': { key: 'sp', meter: 'spirit' },
}
const SUFFER_HINT = ['none', 'troublesome', 'dangerous', 'formidable', 'extreme', 'epic']

export default function RollModal() {
  const { ui, setUI, char, tracks, performActionRoll, performProgressRoll } = useStore()
  const move = ui.rollMove
  const [stat, setStat] = useState('wits')
  const [adds, setAdds] = useState(0)
  const [progress, setProgress] = useState(0)
  const [trackId, setTrackId] = useState<number | null>(null)
  const [suffer, setSuffer] = useState(0)

  useEffect(() => {
    if (move) { setStat(move.stats?.[0] ?? 'wits'); setAdds(0); setProgress(0); setTrackId(null); setSuffer(0) }
  }, [move])

  if (!move || !char) return null
  const isProgress = move.roll === 'progress'
  // Endure moves mandate suffering the meter loss before rolling; the amount is the
  // foe's rank or situational, so the player picks it here and it applies on Roll
  const sufferSpec = SUFFER_MOVES[move.id]
  const openTracks = tracks.filter(t => !t.complete && (move.id === 'learn-from-your-failures' ? t.slot === 'failure' : t.slot !== 'failure'))
  const pickTrack = (id: number | null, score?: number) => {
    setTrackId(id)
    if (score != null) setProgress(score)
  }
  const statVal = (k: string) =>
    k === 'health' ? char.health : k === 'spirit' ? char.spirit : k === 'supply' ? char.supply : (char.stats as any)[k] ?? 0
  const options = move.stats?.length ? move.stats : [...STAT_KEYS]

  return (
    <>
      <div id="scrim" className="on" onClick={() => setUI({ rollMove: null })} />
      <div id="rollmod" className="on">
        <h3>{move.name}</h3>
        <div className="sub">{move.trigger}</div>
        {isProgress ? (
          <>
            {openTracks.length > 0 && (
              <div className="sm" style={{ marginBottom: 10 }}>
                {openTracks.map(t => (
                  <button key={t.id} className={'smove' + (trackId === t.id ? ' sel' : '')}
                    onClick={() => pickTrack(trackId === t.id ? null : t.id!, trackScore(t.ticks))}>
                    <span className="n">{t.name}</span>
                    <span className="st">{t.kind} · progress {trackScore(t.ticks)}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="statpick">
              {Array.from({ length: 11 }, (_, i) => (
                <button key={i} className={'spbtn' + (progress === i ? ' on' : '')} style={{ padding: '6px 0' }}
                  onClick={() => { setProgress(i); setTrackId(null) }}><b>{i}</b></button>
              ))}
            </div>
          </>
        ) : (
          <>
            {sufferSpec && (
              <>
                <div className="sub" style={{ marginBottom: 6 }}>Suffer -{sufferSpec.meter} (foe's rank or as appropriate) — applied before the roll:</div>
                <div className="statpick">
                  {[0, 1, 2, 3, 4, 5].map(n => (
                    <button key={n} className={'spbtn' + (suffer === n ? ' on' : '')} onClick={() => setSuffer(n)}>
                      <b>{n === 0 ? '0' : `-${n}`}</b><span>{SUFFER_HINT[n]}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="statpick">
              {options.map(k => (
                <button key={k} className={'spbtn' + (stat === k ? ' on' : '')} onClick={() => setStat(k)}>
                  <b>{sufferSpec && (k === 'health' || k === 'spirit') ? Math.max(0, statVal(k) - suffer) : statVal(k)}</b><span>{k}</span>
                </button>
              ))}
            </div>
            <div className="statpick">
              {[0, 1, 2].map(a => (
                <button key={a} className={'spbtn' + (adds === a ? ' on' : '')} onClick={() => setAdds(a)}>
                  <b>+{a}</b><span>adds</span>
                </button>
              ))}
            </div>
          </>
        )}
        <button className="rollgo"
          onClick={() => isProgress
            ? performProgressRoll(move, progress, openTracks.find(t => t.id === trackId))
            : performActionRoll(move, stat, adds, sufferSpec && suffer > 0 ? [`${sufferSpec.key}:-${suffer}`] : undefined)}>
          Roll
        </button>
        <div className="dice3d">{isProgress ? 'progress score vs 2d10 · momentum is ignored' : '1d6 + stat + adds vs 2d10'}</div>
      </div>
    </>
  )
}
