/**
 * Direct browser calls to the Anthropic API using the user's own key (stored on device).
 * Locked decision: no proxy, no server. The dangerous-direct-browser-access header opts
 * into CORS; the key never leaves this device except to api.anthropic.com itself.
 */

export const CLAUDE_MODELS: { id: string; label: string }[] = [
  { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5 · fastest, cheapest' },
  { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6 · balanced' },
  { id: 'claude-opus-4-8', label: 'Opus 4.8 · strongest' },
  { id: 'claude-fable-5', label: 'Fable 5 · newest' },
]
export const DEFAULT_QA_MODEL = 'claude-haiku-4-5-20251001'
export const DEFAULT_SUMMARY_MODEL = 'claude-sonnet-4-6'

export async function askClaude(opts: {
  apiKey: string; model: string; system: string; user: string; maxTokens?: number
}): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': opts.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: opts.model,
      max_tokens: opts.maxTokens ?? 700,
      system: opts.system,
      messages: [{ role: 'user', content: opts.user }],
    }),
  })
  if (!res.ok) {
    let msg = `API error ${res.status}`
    try {
      const j = await res.json()
      if (j?.error?.message) msg = j.error.message
    } catch { /* keep status message */ }
    throw new Error(msg)
  }
  const data = await res.json()
  const text = (data.content ?? [])
    .filter((b: any) => b.type === 'text')
    .map((b: any) => b.text)
    .join('\n')
    .trim()
  if (!text) throw new Error('Empty response from the API.')
  return text
}

/** Cheapest possible round trip to validate a key. */
export async function testKey(apiKey: string): Promise<void> {
  await askClaude({ apiKey, model: DEFAULT_QA_MODEL, system: 'Reply with the single word: ok', user: 'ok?', maxTokens: 8 })
}
