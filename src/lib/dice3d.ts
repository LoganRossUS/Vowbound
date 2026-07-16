import DiceBox from '@3d-dice/dice-box'

let box: any = null
let ready = false
let failed = false
let clearTimer: number | undefined

export async function initDice(): Promise<boolean> {
  if (ready) return true
  if (failed || box) return ready
  try {
    box = new DiceBox('#dice-overlay', {
      // dice-box fetches WASM/textures from inside a worker, where a relative path
      // resolves against the origin root, not the page. Resolve to an absolute path
      // ('/Vowbound/assets/dice-box/' on GitHub Pages, '/assets/dice-box/' at a root)
      assetPath: new URL(import.meta.env.BASE_URL + 'assets/dice-box/', document.baseURI).pathname,
      scale: 7, gravity: 1.5, throwForce: 6, spinForce: 5,
      lightIntensity: 0.9,
      themeColor: '#c46f33',
    })
    await box.init()
    ready = true
  } catch (e) {
    console.warn('3D dice unavailable, falling back to quick rolls.', e)
    failed = true; box = null
  }
  return ready
}

const val10 = (v: number) => (v === 0 ? 10 : v)

/** Roll 1d6 + 2d10 with physics. Returns [action, c1, c2] or null on failure. */
export async function roll3dAction(): Promise<[number, number, number] | null> {
  if (!ready && !(await initDice())) return null
  try {
    window.clearTimeout(clearTimer)
    const res: any[] = await box.roll(['1d6', '2d10'])
    const flat = res.flatMap((r: any) => (r?.rolls ? r.rolls : [r]))
    const d6 = flat.find((r: any) => r.sides === 6)
    const d10s = flat.filter((r: any) => r.sides === 10)
    clearTimer = window.setTimeout(() => box?.clear(), 2200)
    if (!d6 || d10s.length < 2) return null
    return [d6.value, val10(d10s[0].value), val10(d10s[1].value)]
  } catch { return null }
}

/** Roll 2d10 (progress / oracle). Returns [c1, c2] or null. */
export async function roll3dChallenge(): Promise<[number, number] | null> {
  if (!ready && !(await initDice())) return null
  try {
    window.clearTimeout(clearTimer)
    const res: any[] = await box.roll(['2d10'])
    const flat = res.flatMap((r: any) => (r?.rolls ? r.rolls : [r]))
    const d10s = flat.filter((r: any) => r.sides === 10)
    clearTimer = window.setTimeout(() => box?.clear(), 2200)
    if (d10s.length < 2) return null
    return [val10(d10s[0].value), val10(d10s[1].value)]
  } catch { return null }
}
