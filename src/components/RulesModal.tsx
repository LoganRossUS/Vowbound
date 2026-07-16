import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { matchRules, buildQaPrompt, QA_SYSTEM } from '../lib/rules'
import { askClaude } from '../lib/claude'

/**
 * Rules lookup (phase 4). Local fuzzy match answers instantly; when the match is weak
 * (or the user wants more), Ask Claude sends the question grounded in the best local
 * excerpts, using the on-device API key. App proposes, user clicks — no silent API spend.
 */
export default function RulesModal() {
  const { ui, setUI, settings } = useStore()
  const inputRef = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState('')
  const [ai, setAi] = useState<{ state: 'idle' | 'busy' | 'done' | 'error'; text?: string }>({ state: 'idle' })

  useEffect(() => {
    if (ui.rulesOpen) {
      setQ(ui.rulesQuery)
      setAi({ state: 'idle' })
      setTimeout(() => inputRef.current?.focus(), 30)
    }
  }, [ui.rulesOpen, ui.rulesQuery])

  const { matches, confident } = useMemo(() => matchRules(q), [q])

  if (!ui.rulesOpen) return null
  const close = () => setUI({ rulesOpen: false, rulesQuery: '' })
  const hasKey = !!settings.anthropicKey
  const asked = q.trim().length > 0

  const askAi = async () => {
    if (!hasKey || ai.state === 'busy' || !asked) return
    setAi({ state: 'busy' })
    try {
      const text = await askClaude({
        apiKey: settings.anthropicKey, model: settings.qaModel,
        system: QA_SYSTEM, user: buildQaPrompt(q, matches), maxTokens: 500,
      })
      setAi({ state: 'done', text })
    } catch (e: any) {
      setAi({ state: 'error', text: e?.message ?? 'Request failed.' })
    }
  }

  return (
    <>
      <div id="scrim" className="on" onClick={close} />
      <div id="rulesmod" className="on">
        <input ref={inputRef} placeholder="Ask the rules… momentum, Strike, weak hit on Delve…"
          autoComplete="off" value={q}
          onChange={e => { setQ(e.target.value); setAi({ state: 'idle' }) }}
          onKeyDown={e => {
            if (e.key === 'Escape') close()
            if (e.key === 'Enter' && !confident) askAi()
          }} />
        <div className="rulesbody">
          {matches.map(m => (
            <div key={m.doc.id} className="ruledoc">
              <div className="sechead" style={{ marginBottom: 5 }}>{m.doc.title}<span className="count">{m.doc.tag}</span></div>
              <div className="ruletext">{m.doc.body}</div>
            </div>
          ))}
          {asked && matches.length === 0 && (
            <div className="momline" style={{ margin: '4px 0 10px' }}>No local match.</div>
          )}
          {!asked && (
            <div className="momline" style={{ margin: '4px 0 10px' }}>
              Type a move name or rules question. Local lookup is instant; Claude is the fallback when the books need interpreting.
            </div>
          )}

          {asked && (
            <div className="ruleask">
              {ai.state === 'idle' && (
                hasKey ? (
                  <button className={'abtn' + (confident ? '' : ' primary')} onClick={askAi}>
                    {confident ? 'Ask Claude anyway' : 'Ask Claude'}
                  </button>
                ) : !confident ? (
                  <span className="momline" style={{ margin: 0 }}>No confident match. Add your Anthropic API key in Settings to ask Claude.</span>
                ) : null
              )}
              {ai.state === 'busy' && <span className="momline" style={{ margin: 0 }}>Asking Claude…</span>}
              {ai.state === 'done' && (
                <div className="ruledoc" style={{ borderColor: 'var(--frost)' }}>
                  <div className="sechead" style={{ marginBottom: 5 }}>Claude<span className="count">{settings.qaModel.replace('claude-', '')}</span></div>
                  <div className="ruletext">{ai.text}</div>
                </div>
              )}
              {ai.state === 'error' && (
                <span className="momline" style={{ margin: 0, color: 'var(--miss)' }}>{ai.text}</span>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
