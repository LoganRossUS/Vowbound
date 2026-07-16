/**
 * Toggle dictation (mic-mute style, owner's call in Phase 4 testing; replaced the
 * original push-to-talk plan) over the Web Speech API. Tap to start, tap to stop.
 * The service may also auto-stop after long silence; onEnd keeps the UI honest.
 * No audio leaves the page except via the browser's own recognition service.
 */

type SR = any // lib.dom has no SpeechRecognition types in this TS config

const Ctor: (new () => SR) | undefined =
  (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition

export const speechSupported = !!Ctor

export interface PushToTalk {
  start: () => void
  stop: () => void
}

export function createPushToTalk(handlers: {
  /** Full transcript for THIS hold, rebuilt every event: finalized text + current interim. */
  onTranscript: (finals: string, interim: string) => void
  onEnd: () => void
  onError: (message: string) => void
}): PushToTalk | null {
  if (!Ctor) return null
  let rec: SR | null = null
  let holding = false

  const start = () => {
    if (holding) return
    holding = true
    rec = new Ctor!()
    rec.continuous = true
    rec.interimResults = true
    rec.lang = navigator.language || 'en-US'
    rec.onresult = (e: any) => {
      // Android Chrome re-delivers the whole results list (resultIndex is unreliable),
      // so never accumulate across events — rebuild the transcript from scratch each time.
      let finals = ''
      let interim = ''
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i]
        if (r.isFinal) finals += (finals ? ' ' : '') + r[0].transcript.trim()
        else interim += r[0].transcript
      }
      handlers.onTranscript(finals, interim)
    }
    rec.onerror = (e: any) => {
      const code = e?.error ?? 'unknown'
      handlers.onError(
        code === 'not-allowed' || code === 'service-not-allowed'
          ? 'Mic permission denied. Allow microphone access for this site.'
          : code === 'no-speech' ? '' // releasing without speaking is not an error worth showing
          : `Speech error: ${code}`,
      )
    }
    rec.onend = () => { holding = false; handlers.onEnd() }
    try { rec.start() } catch { holding = false; handlers.onError('Could not start dictation.') }
  }

  const stop = () => {
    if (rec) { try { rec.stop() } catch { /* already stopped */ } }
  }

  return { start, stop }
}
