import { create } from 'zustand'
import { db, loadSettings, DEFAULT_SETTINGS } from './db'
import type {
  Campaign, Character, Clock, DelveSite, Foe, JournalEntry, MapImage, MapState, MapToken,
  Move, MovePayload, OracleSubRoll, OracleTable, ProgressTrack, Rank, Settings, Truth,
} from './types'
import { applyEffects, askTheOracle, burnImprovement, d, d100, outcomeOf, rankMeta, rollTable, trackScore } from './lib/rolls'
import { denizenHint, discoverSite, generateDelveSite, oracleById, resolveOracle, rollOnOracle } from './lib/oracles'
import { roll3dAction, roll3dChallenge } from './lib/dice3d'
import { askClaude } from './lib/claude'
import { buildSummaryPrompt, SUMMARY_SYSTEM } from './lib/summary'
import { DEFAULT_TRUTHS } from './lib/truths'
import MOVES from './data/moves.json'

export const ALL_MOVES = MOVES as Move[]
export const moveById = (id: string) => ALL_MOVES.find(m => m.id === id)

interface UIState {
  paletteOpen: boolean
  paletteQuery: string
  rollMove: Move | null
  railTab: 'sheet' | 'moves' | 'oracles' | 'truths' | 'tracks' | 'delve' | 'combat' | 'map' | 'assets' | 'settings'
  mobilePane: 'journal' | 'rail'
  rolling: boolean
  /** combat: who currently has initiative. Not persisted — a fresh session starts undecided. */
  initiative: 'you' | 'foe' | null
  /** delve: a weak-hit "choose one" (mark progress vs Find an Opportunity) awaiting the player's pick */
  delveChoice: { entryId: number; roll: number; stat: string } | null
  /** phase 4: rules Q&A modal */
  rulesOpen: boolean
  rulesQuery: string
  /** phase 4: a session summary request is in flight */
  summarizing: boolean
}

interface Store {
  booted: boolean
  settings: Settings
  campaigns: Campaign[]
  campaign: Campaign | null
  char: Character | null
  entries: JournalEntry[]
  tracks: ProgressTrack[]
  clocks: Clock[]
  sites: DelveSite[]
  foes: Foe[]
  truths: Truth[]
  maps: MapImage[]
  mapState: MapState | null
  ui: UIState

  boot: () => Promise<void>
  refreshCampaigns: () => Promise<void>
  createCampaign: (name: string, charName: string) => Promise<void>
  openCampaign: (id: number) => Promise<void>
  closeCampaign: () => void
  deleteCampaign: (id: number) => Promise<void>

  setSettings: (patch: Partial<Settings>) => void
  setChar: (patch: Partial<Character>) => void
  applyToChar: (effects: string[]) => void

  addEntry: (e: Omit<JournalEntry, 'id' | 'campaignId' | 'ts'>) => Promise<JournalEntry>
  updateEntry: (id: number, patch: Partial<JournalEntry>) => void
  deleteEntry: (id: number) => void

  setUI: (patch: Partial<UIState>) => void
  openRoll: (move: Move) => void
  performActionRoll: (move: Move, stat: string, adds: number, preEffects?: string[]) => Promise<void>
  performProgressRoll: (move: Move, progress: number, track?: { id?: number; name: string }) => Promise<void>
  performTableRoll: (move: Move) => Promise<void>
  performOracle: (oddsKey: string) => Promise<void>
  performOracleTable: (table: OracleTable) => Promise<void>
  performDelveSite: () => Promise<void>
  burnMomentum: (entryId: number) => void

  // phase 4
  openRules: (query?: string) => void
  runSessionSummary: () => Promise<void>

  addTrack: (t: Omit<ProgressTrack, 'id' | 'campaignId' | 'createdAt' | 'ticks' | 'complete'>) => Promise<void>
  patchTrack: (id: number, patch: Partial<ProgressTrack>) => void
  deleteTrack: (id: number) => void
  completeTrack: (id: number) => void
  addClock: (name: string, segments: number) => Promise<void>
  patchClock: (id: number, patch: Partial<Clock>) => void
  deleteClock: (id: number) => void

  // truths
  addTruth: (title: string) => Promise<void>
  patchTruth: (id: number, patch: Partial<Truth>) => void
  deleteTruth: (id: number) => void
  rollTruth: (id: number) => Promise<void>

  // delve
  discoverNewSite: (rank: Rank) => Promise<void>
  patchSite: (id: number, patch: Partial<DelveSite>) => void
  deleteSite: (id: number) => void
  performRevealDanger: () => Promise<void>
  performFindOpportunity: () => Promise<void>
  performDelveWeak: (entryId: number) => Promise<void>
  resolveDelveChoice: (pick: 'progress' | 'opportunity') => Promise<void>

  // combat
  addFoe: (name: string, rank: Rank) => Promise<void>
  patchFoe: (id: number, patch: Partial<Foe>) => void
  deleteFoe: (id: number) => void

  // map
  ensureMapState: () => Promise<void>
  patchMapState: (patch: Partial<MapState>) => void
  addToken: (t: MapToken) => void
  updateToken: (id: string, patch: Partial<MapToken>) => void
  removeToken: (id: string) => void
  addMapImage: (name: string, dataUrl: string) => Promise<void>
  deleteMapImage: (id: number) => void
}

export const useStore = create<Store>((set, get) => ({
  booted: false,
  settings: DEFAULT_SETTINGS,
  campaigns: [],
  campaign: null,
  char: null,
  entries: [],
  tracks: [],
  clocks: [],
  sites: [],
  foes: [],
  truths: [],
  maps: [],
  mapState: null,
  ui: {
    paletteOpen: false, paletteQuery: '', rollMove: null, railTab: 'sheet', mobilePane: 'journal', rolling: false,
    initiative: null, delveChoice: null,
    rulesOpen: false, rulesQuery: '', summarizing: false,
  },

  boot: async () => {
    const settings = await loadSettings()
    document.documentElement.dataset.theme = settings.theme
    const campaigns = await db.campaigns.orderBy('createdAt').reverse().toArray()
    set({ settings, campaigns, booted: true })
  },

  refreshCampaigns: async () => {
    set({ campaigns: await db.campaigns.orderBy('createdAt').reverse().toArray() })
  },

  createCampaign: async (name, charName) => {
    const id = await db.campaigns.add({ name, createdAt: Date.now() })
    await db.characters.add({
      campaignId: id, name: charName,
      stats: { edge: 1, heart: 2, iron: 1, shadow: 2, wits: 3 },
      health: 5, spirit: 5, supply: 5, momentum: 2,
      debilities: [], assets: [], bonds: 0, xpEarned: 0, xpSpent: 0,
    })
    await db.entries.add({
      campaignId: id, ts: Date.now(), kind: 'system',
      text: 'Campaign created. Set your stats on the Sheet (arrange 3, 2, 2, 1, 1) and pick three assets from the Assets tab.',
    })
    await get().refreshCampaigns()
    await get().openCampaign(id)
  },

  openCampaign: async (id) => {
    const campaign = (await db.campaigns.get(id)) ?? null
    const char = (await db.characters.where({ campaignId: id }).first()) ?? null
    const entries = await db.entries.where({ campaignId: id }).sortBy('ts')
    const tracks = await db.tracks.where({ campaignId: id }).sortBy('createdAt')
    const clocks = await db.clocks.where({ campaignId: id }).sortBy('createdAt')
    const sites = await db.sites.where({ campaignId: id }).sortBy('createdAt')
    const foes = await db.foes.where({ campaignId: id }).sortBy('createdAt')
    let truths = await db.truths.where({ campaignId: id }).sortBy('createdAt')
    const maps = await db.maps.where({ campaignId: id }).sortBy('createdAt')
    // built-in tracks every campaign has: the background vow and the failure track
    if (campaign && !tracks.some(t => t.slot === 'background')) {
      const bg: ProgressTrack = { campaignId: id, name: 'Background Vow', kind: 'vow', rank: 'extreme', ticks: 0, complete: false, createdAt: Date.now(), slot: 'background' }
      bg.id = await db.tracks.add(bg)
      tracks.push(bg)
    }
    // seed the Your Truths reference once per campaign (edit or delete freely afterwards)
    if (campaign && truths.length === 0) {
      const now = Date.now()
      const seeded = DEFAULT_TRUTHS.map((t, i) => ({ ...t, options: [...t.options], campaignId: id, createdAt: now + i }))
      await db.truths.bulkAdd(seeded)
      truths = await db.truths.where({ campaignId: id }).sortBy('createdAt')
    }
    if (campaign && !tracks.some(t => t.slot === 'failure')) {
      const ft: ProgressTrack = { campaignId: id, name: 'Failures', kind: 'failure', rank: 'epic', ticks: 0, complete: false, createdAt: Date.now(), slot: 'failure' }
      ft.id = await db.tracks.add(ft)
      tracks.push(ft)
    }
    set({ campaign, char, entries, tracks, clocks, sites, foes, truths, maps, mapState: null, ui: { ...get().ui, initiative: null, delveChoice: null } })
    await get().ensureMapState()
  },

  closeCampaign: () => set({
    campaign: null, char: null, entries: [], tracks: [], clocks: [],
    sites: [], foes: [], truths: [], maps: [], mapState: null,
  }),

  deleteCampaign: async (id) => {
    await db.entries.where({ campaignId: id }).delete()
    await db.characters.where({ campaignId: id }).delete()
    await db.tracks.where({ campaignId: id }).delete()
    await db.clocks.where({ campaignId: id }).delete()
    await db.sites.where({ campaignId: id }).delete()
    await db.foes.where({ campaignId: id }).delete()
    await db.maps.where({ campaignId: id }).delete()
    await db.mapStates.where({ campaignId: id }).delete()
    await db.truths.where({ campaignId: id }).delete()
    await db.campaigns.delete(id)
    await get().refreshCampaigns()
    set({
      campaign: null, char: null, entries: [], tracks: [], clocks: [],
      sites: [], foes: [], truths: [], maps: [], mapState: null,
    })
  },

  setSettings: (patch) => {
    const settings = { ...get().settings, ...patch }
    set({ settings })
    document.documentElement.dataset.theme = settings.theme
    db.settings.put(settings)
  },

  setChar: (patch) => {
    const cur = get().char
    if (!cur) return
    const char = { ...cur, ...patch }
    set({ char })
    db.characters.put(char)
  },

  applyToChar: (effects) => {
    const cur = get().char
    if (!cur) return
    const failFx = effects.filter(e => e.startsWith('fail:'))
    get().setChar(applyEffects(cur, effects.filter(e => !e.startsWith('fail:'))))
    if (failFx.length) {
      const ft = get().tracks.find(t => t.slot === 'failure')
      if (ft) {
        let ticks = ft.ticks
        for (const f of failFx) {
          const v = f.split(':')[1]
          ticks = v === 'clear' ? 0 : Math.min(40, Math.max(0, ticks + Number(v)))
        }
        get().patchTrack(ft.id!, { ticks })
      }
    }
  },

  addEntry: async (e) => {
    const campaignId = get().campaign?.id
    if (!campaignId) throw new Error('no campaign')
    const entry: JournalEntry = { ...e, campaignId, ts: Date.now() }
    entry.id = await db.entries.add(entry)
    set({ entries: [...get().entries, entry] })
    return entry
  },

  updateEntry: (id, patch) => {
    const entries = get().entries.map(e => (e.id === id ? { ...e, ...patch } : e))
    set({ entries })
    const e = entries.find(x => x.id === id)
    if (e) db.entries.put(e)
  },

  deleteEntry: (id) => {
    set({ entries: get().entries.filter(e => e.id !== id) })
    db.entries.delete(id)
  },

  setUI: (patch) => set({ ui: { ...get().ui, ...patch } }),

  openRoll: (move) => set({ ui: { ...get().ui, rollMove: move, paletteOpen: false } }),

  performActionRoll: async (move, stat, adds, preEffects) => {
    if (!get().char) return
    // mandated costs (Endure Harm/Stress suffer) are paid before the roll, so the
    // rolled stat reflects the reduced meter; the user picked the amount in the modal
    if (preEffects?.length) get().applyToChar(preEffects)
    const { char, settings } = get()
    if (!char) return
    set({ ui: { ...get().ui, rollMove: null, rolling: true } })
    const statVal =
      stat === 'health' ? char.health :
      stat === 'spirit' ? char.spirit :
      stat === 'supply' ? char.supply :
      (char.stats as any)[stat] ?? 0
    let dice: [number, number, number] | null = null
    if (settings.dice3d && !settings.fastDice) dice = await roll3dAction()
    const [action, c1, c2] = dice ?? [d(6), d(10), d(10)]
    const score = Math.min(10, action + statVal + adds)
    const outcome = outcomeOf(score, c1, c2)
    const payload: MovePayload = {
      moveId: move.id, moveName: move.name, mode: 'action', stat, statVal, adds, action, c1, c2, score, outcome,
      ...(preEffects?.length ? { preEffects } : {}), ...failMark(get, outcome, 1, move.id),
    }
    const entry = await get().addEntry({ kind: 'move', move: payload })
    set({ ui: { ...get().ui, rolling: false } })
    autoResolve(entry.id!, move, payload)
  },

  performProgressRoll: async (move, progress, track) => {
    const { settings } = get()
    set({ ui: { ...get().ui, rollMove: null, rolling: true } })
    let dice: [number, number] | null = null
    if (settings.dice3d && !settings.fastDice) dice = await roll3dChallenge()
    const [c1, c2] = dice ?? [d(10), d(10)]
    const outcome = outcomeOf(progress, c1, c2)
    const payload: MovePayload = {
      moveId: move.id, moveName: move.name, mode: 'progress', progress, c1, c2, score: progress, outcome,
      ...(track ? { trackId: track.id, trackName: track.name } : {}),
      ...failMark(get, outcome, 2, move.id),
    }
    const entry = await get().addEntry({ kind: 'move', move: payload })
    set({ ui: { ...get().ui, rolling: false } })
    autoResolve(entry.id!, move, payload)
  },

  performTableRoll: async (move) => {
    if (move.id === 'reveal-a-danger') { await get().performRevealDanger(); return }
    if (move.id === 'find-an-opportunity') { await get().performFindOpportunity(); return }
    const r = rollTable(move.text)
    if (!r) return
    await get().addEntry({ kind: 'move', move: { moveId: move.id, moveName: move.name, mode: 'table', tableRoll: r.roll, tableRow: r.text } })
    set({ ui: { ...get().ui, paletteOpen: false } })
  },

  performOracle: async (oddsKey) => {
    const r = askTheOracle(oddsKey)
    await get().addEntry({
      kind: 'oracle',
      oracle: {
        name: `Ask the Oracle · ${r.odds}`,
        result: (r.yes ? 'Yes' : 'No') + (r.match ? ' — with a twist' : ''),
        detail: `rolled ${r.roll} · yes on ${r.yesOn}+` + (r.match ? ' · doubles = twist' : ''),
      },
    })
    set({ ui: { ...get().ui, paletteOpen: false } })
  },

  performOracleTable: async (table) => {
    const rolls = resolveOracle(table)
    const first = rolls[0]
    await get().addEntry({
      kind: 'oracle',
      oracle: rolls.length === 1
        ? { name: table.name, result: first.result, detail: first.detail }
        : { name: table.name, result: first.result, detail: first.detail, rolls: rolls.slice(1) },
    })
    set({ ui: { ...get().ui, paletteOpen: false } })
  },

  performDelveSite: async () => {
    const site = generateDelveSite()
    await get().addEntry({
      kind: 'oracle',
      oracle: { name: 'Delve Site', result: site.title, detail: 'theme · domain · name', rolls: site.rolls },
    })
    set({ ui: { ...get().ui, paletteOpen: false } })
  },

  addTrack: async (t) => {
    const campaignId = get().campaign?.id
    if (!campaignId) return
    const track: ProgressTrack = { ...t, campaignId, ticks: 0, complete: false, createdAt: Date.now() }
    track.id = await db.tracks.add(track)
    set({ tracks: [...get().tracks, track] })
    const verb = t.kind === 'vow' ? 'Vow sworn' : t.kind === 'journey' ? 'Journey begun'
      : t.kind === 'bond' ? 'Bond forged' : t.kind === 'failure' ? 'Failure track started' : 'Track started'
    await get().addEntry({ kind: 'system', text: `${verb}: ${t.name} (${t.rank}).` })
  },

  patchTrack: (id, patch) => {
    const tracks = get().tracks.map(t => (t.id === id ? { ...t, ...patch } : t))
    set({ tracks })
    const t = tracks.find(x => x.id === id)
    if (t) db.tracks.put(t)
  },

  deleteTrack: (id) => {
    if (get().tracks.find(t => t.id === id)?.slot) return // built-ins stay
    set({ tracks: get().tracks.filter(t => t.id !== id) })
    db.tracks.delete(id)
  },

  completeTrack: (id) => {
    const t = get().tracks.find(x => x.id === id)
    if (!t || t.complete || t.slot === 'failure') return
    get().patchTrack(id, { complete: true })
    if (t.kind === 'vow') {
      const char = get().char
      const xp = rankMeta(t.rank).xp
      if (char) get().setChar({ xpEarned: char.xpEarned + xp })
      get().addEntry({ kind: 'system', text: `Vow fulfilled: ${t.name}. +${xp} xp (${t.rank}). Adjust xp on the sheet if it was a weak hit.` })
    } else {
      get().addEntry({ kind: 'system', text: `Track complete: ${t.name} (progress ${trackScore(t.ticks)}).` })
    }
  },

  addClock: async (name, segments) => {
    const campaignId = get().campaign?.id
    if (!campaignId) return
    const clock: Clock = { campaignId, name, segments, filled: 0, createdAt: Date.now() }
    clock.id = await db.clocks.add(clock)
    set({ clocks: [...get().clocks, clock] })
  },

  patchClock: (id, patch) => {
    const clocks = get().clocks.map(c => (c.id === id ? { ...c, ...patch } : c))
    set({ clocks })
    const c = clocks.find(x => x.id === id)
    if (c) db.clocks.put(c)
  },

  deleteClock: (id) => {
    set({ clocks: get().clocks.filter(c => c.id !== id) })
    db.clocks.delete(id)
  },

  // ---------- truths ----------

  addTruth: async (title) => {
    const campaignId = get().campaign?.id
    if (!campaignId || !title.trim()) return
    const t: Truth = { campaignId, title: title.trim(), options: ['', '', ''], chosen: null, notes: '', createdAt: Date.now() }
    t.id = await db.truths.add(t)
    set({ truths: [...get().truths, t] })
  },

  patchTruth: (id, patch) => {
    const truths = get().truths.map(t => (t.id === id ? { ...t, ...patch } : t))
    set({ truths })
    const t = truths.find(x => x.id === id)
    if (t) db.truths.put(t)
  },

  deleteTruth: (id) => {
    set({ truths: get().truths.filter(t => t.id !== id) })
    db.truths.delete(id)
  },

  rollTruth: async (id) => {
    const t = get().truths.find(x => x.id === id)
    if (!t) return
    const roll = d100()
    const idx = roll <= 33 ? 0 : roll <= 66 ? 1 : 2
    get().patchTruth(id, { chosen: idx })
    await get().addEntry({
      kind: 'oracle',
      oracle: { name: `Truth · ${t.title}`, result: t.options[idx] || `Option ${idx + 1} (blank — edit it in Truths)`, detail: `rolled ${roll} · option ${idx + 1} of 3` },
    })
  },

  // ---------- delve ----------

  discoverNewSite: async (rank) => {
    const campaignId = get().campaign?.id
    if (!campaignId) return
    const cur = get().sites.find(s => s.active)
    if (cur) get().patchSite(cur.id!, { active: false })
    const d0 = discoverSite()
    const site: DelveSite = {
      campaignId, name: d0.title, themeLabel: d0.themeLabel, themeSlug: d0.themeSlug,
      domainLabel: d0.domainLabel, domainSlug: d0.domainSlug, rank, ticks: 0, active: true, createdAt: Date.now(),
    }
    site.id = await db.sites.add(site)
    set({ sites: [...get().sites, site] })
    await get().addEntry({
      kind: 'oracle',
      oracle: { name: 'Discover a Site', result: d0.title, detail: `${d0.themeLabel} · ${d0.domainLabel} · ${rank}`, rolls: d0.rolls },
    })
  },

  patchSite: (id, patch) => {
    const sites = get().sites.map(s => (s.id === id ? { ...s, ...patch } : s))
    set({ sites })
    const s = sites.find(x => x.id === id)
    if (s) db.sites.put(s)
  },

  deleteSite: (id) => {
    set({ sites: get().sites.filter(s => s.id !== id) })
    db.sites.delete(id)
  },

  performRevealDanger: async () => {
    const site = get().sites.find(s => s.active) ?? null
    const { result, detail, rolls } = rollRevealDangerCore(site)
    await get().addEntry({ kind: 'oracle', oracle: { name: 'Reveal a Danger', result, detail, rolls: rolls.length ? rolls : undefined } })
    set({ ui: { ...get().ui, paletteOpen: false } })
  },

  performFindOpportunity: async () => {
    const { result, detail } = rollFindOpportunityCore()
    await get().addEntry({ kind: 'oracle', oracle: { name: 'Find an Opportunity', result, detail } })
    set({ ui: { ...get().ui, paletteOpen: false } })
  },

  performDelveWeak: async (entryId) => {
    const e = get().entries.find(x => x.id === entryId)
    if (!e?.move || e.move.moveId !== 'delve-the-depths' || e.move.outcome !== 'weak' || e.move.resolution) return
    const stat = e.move.stat ?? 'wits'
    const roll = d100()
    const branch = delveWeakBranch(stat, roll)
    if (branch === 'choice') {
      set({ ui: { ...get().ui, delveChoice: { entryId, roll, stat } } })
      return
    }
    await resolveDelveBranch(get, entryId, branch, roll, stat)
  },

  resolveDelveChoice: async (pick) => {
    const dc = get().ui.delveChoice
    if (!dc) return
    await resolveDelveBranch(get, dc.entryId, pick, dc.roll, dc.stat)
  },

  // ---------- combat ----------

  addFoe: async (name, rank) => {
    const campaignId = get().campaign?.id
    if (!campaignId || !name.trim()) return
    const foe: Foe = { campaignId, name: name.trim(), rank, ticks: 0, defeated: false, createdAt: Date.now() }
    foe.id = await db.foes.add(foe)
    set({ foes: [...get().foes, foe] })
  },

  patchFoe: (id, patch) => {
    const foes = get().foes.map(f => (f.id === id ? { ...f, ...patch } : f))
    set({ foes })
    const f = foes.find(x => x.id === id)
    if (f) db.foes.put(f)
  },

  deleteFoe: (id) => {
    set({ foes: get().foes.filter(f => f.id !== id) })
    db.foes.delete(id)
  },

  // ---------- map ----------

  ensureMapState: async () => {
    const campaignId = get().campaign?.id
    if (!campaignId || get().mapState) return
    let ms = await db.mapStates.where({ campaignId }).first()
    if (!ms) {
      ms = { campaignId, activeMapId: 'builtin:ironlands', tokens: [], hexOverlay: false }
      ms.id = await db.mapStates.add(ms)
    }
    set({ mapState: ms })
  },

  patchMapState: (patch) => {
    const cur = get().mapState
    if (!cur) return
    const ms = { ...cur, ...patch }
    set({ mapState: ms })
    db.mapStates.put(ms)
  },

  addToken: (t) => {
    const cur = get().mapState
    if (!cur) return
    get().patchMapState({ tokens: [...cur.tokens, t] })
  },

  updateToken: (id, patch) => {
    const cur = get().mapState
    if (!cur) return
    get().patchMapState({ tokens: cur.tokens.map(t => (t.id === id ? { ...t, ...patch } : t)) })
  },

  removeToken: (id) => {
    const cur = get().mapState
    if (!cur) return
    get().patchMapState({ tokens: cur.tokens.filter(t => t.id !== id) })
  },

  addMapImage: async (name, dataUrl) => {
    const campaignId = get().campaign?.id
    if (!campaignId) return
    const m: MapImage = { campaignId, name, dataUrl, createdAt: Date.now() }
    m.id = await db.maps.add(m)
    set({ maps: [...get().maps, m] })
  },

  deleteMapImage: (id) => {
    set({ maps: get().maps.filter(m => m.id !== id) })
    db.maps.delete(id)
    const cur = get().mapState
    if (cur?.activeMapId === `custom:${id}`) get().patchMapState({ activeMapId: 'builtin:ironlands' })
  },

  openRules: (query) => set({
    ui: { ...get().ui, rulesOpen: true, rulesQuery: query ?? '', paletteOpen: false },
  }),

  runSessionSummary: async () => {
    const { settings, entries, char, tracks, sites, foes, ui } = get()
    if (ui.summarizing) return
    if (!settings.anthropicKey) {
      await get().addEntry({ kind: 'system', text: 'Session summaries need your Anthropic API key. Add it in Settings.' })
      set({ ui: { ...get().ui, paletteOpen: false } })
      return
    }
    const built = buildSummaryPrompt({ entries, char, tracks, sites, foes })
    if (!built) {
      await get().addEntry({ kind: 'system', text: 'Nothing new to summarize since the last summary.' })
      set({ ui: { ...get().ui, paletteOpen: false } })
      return
    }
    set({ ui: { ...get().ui, paletteOpen: false, summarizing: true } })
    try {
      const text = await askClaude({
        apiKey: settings.anthropicKey, model: settings.summaryModel,
        system: SUMMARY_SYSTEM, user: built.prompt, maxTokens: 500,
      })
      await get().addEntry({ kind: 'summary', text })
    } catch (e: any) {
      await get().addEntry({ kind: 'system', text: `Summary failed: ${e?.message ?? 'unknown error'}` })
    } finally {
      set({ ui: { ...get().ui, summarizing: false } })
    }
  },

  burnMomentum: (entryId) => {
    const { char, entries } = get()
    const e = entries.find(x => x.id === entryId)
    if (!char || !e?.move || e.move.burned || e.move.resolution) return
    const m = e.move
    if (m.c1 == null || m.c2 == null || m.score == null) return
    const improved = burnImprovement(char.momentum, m.score, m.c1, m.c2)
    if (!improved) return
    const extraEffects = improved !== 'miss' ? m.extraEffects?.filter(x => !x.startsWith('fail:')) : m.extraEffects
    get().updateEntry(entryId, { move: { ...m, burned: true, outcome: improved, extraEffects: extraEffects?.length ? extraEffects : undefined } })
  },
}))

/** Auto mode: immediately apply unambiguous outcome effects. */
function autoResolve(entryId: number, move: Move, payload: MovePayload) {
  const s = useStore.getState()
  if (s.settings.automation !== 'auto' || !payload.outcome) return
  const out = move.outcomes?.[payload.outcome]
  const effects = [...(out?.effects ?? []), ...(payload.extraEffects ?? [])]
  if (effects.length && !out?.choices) {
    s.applyToChar(effects)
    s.updateEntry(entryId, { move: { ...payload, resolution: 'auto-applied' } })
  }
}

/** Delve failure rule: a miss marks the failure track (1 tick on action rolls, 2 on progress moves). */
function failMark(get: () => Store, outcome: string, ticks: 1 | 2, moveId: string): Pick<MovePayload, 'extraEffects'> {
  if (outcome !== 'miss' || moveId === 'learn-from-your-failures') return {}
  if (!get().tracks.some(t => t.slot === 'failure')) return {}
  return { extraEffects: [`fail:+${ticks}`] }
}

/**
 * Reveal a Danger, theme/domain aware: 1-30 checks the active site's theme card (dangers),
 * 31-45 checks its domain card (dangers), 46-57 is a hostile denizen (original flavor hint,
 * Delve's own denizen matrix isn't in the extracted oracle data), 95-00 rolls twice more.
 */
function rollRevealDangerCore(site: DelveSite | null): { result: string; detail: string; rolls: OracleSubRoll[] } {
  const move = moveById('reveal-a-danger')!
  const r = rollTable(move.text)!
  const rolls: OracleSubRoll[] = []
  if (r.roll <= 30 && site) {
    const t = oracleById(`delve-theme-${site.themeSlug}-dangers`)
    if (t) { const sub = rollOnOracle(t); rolls.push({ label: `Theme card · ${site.themeLabel}`, result: sub.row.text, detail: `rolled ${sub.roll}` }) }
  } else if (r.roll <= 45 && site) {
    const t = oracleById(`delve-domain-${site.domainSlug}-dangers`)
    if (t) { const sub = rollOnOracle(t); rolls.push({ label: `Domain card · ${site.domainLabel}`, result: sub.row.text, detail: `rolled ${sub.roll}` }) }
  } else if (r.roll <= 57) {
    rolls.push({ label: 'Denizen', result: denizenHint(site?.domainSlug), detail: 'suggested — set its rank and add it in Combat' })
  } else if (r.roll >= 95) {
    for (let i = 0; i < 2; i++) {
      const r2 = rollTable(move.text)!
      rolls.push({ label: 'Roll again', result: r2.text, detail: `rolled ${r2.roll}` })
    }
  }
  return { result: r.text, detail: `rolled ${r.roll}`, rolls }
}

function rollFindOpportunityCore(): { result: string; detail: string } {
  const move = moveById('find-an-opportunity')!
  const r = rollTable(move.text)!
  return { result: r.text, detail: `rolled ${r.roll} · then choose: gain insight (+1 momentum) or act now (leverage it — add +1, and +1 momentum on a hit)` }
}

type DelveBranch = 'progress' | 'danger' | 'choice' | 'both' | 'severe' | 'opportunity'

/** Delve the Depths weak-hit table (Lodestar), keyed by the stat rolled. */
function delveWeakBranch(stat: string, roll: number): DelveBranch {
  const ranges: Record<string, [number, number, DelveBranch][]> = {
    edge: [[1, 45, 'danger'], [46, 65, 'progress'], [66, 75, 'choice'], [76, 80, 'both'], [81, 100, 'severe']],
    shadow: [[1, 30, 'danger'], [31, 65, 'progress'], [66, 90, 'choice'], [91, 99, 'both'], [100, 100, 'severe']],
    wits: [[1, 40, 'danger'], [41, 55, 'progress'], [56, 80, 'choice'], [81, 99, 'both'], [100, 100, 'severe']],
  }
  const rows = ranges[stat] ?? ranges.wits
  return rows.find(([lo, hi]) => roll >= lo && roll <= hi)?.[2] ?? 'progress'
}

const DELVE_BRANCH_LABEL: Record<Exclude<DelveBranch, 'choice'>, string> = {
  progress: 'Mark progress.', danger: 'Mark progress and reveal a danger.',
  both: 'Mark progress and find an opportunity.', severe: 'Mark progress twice and reveal a danger.',
  opportunity: 'Find an opportunity.',
}

/**
 * Applies one resolved weak-hit branch: marks site progress, chains danger/opportunity, and closes
 * out the original roll entry. Never called with 'choice' — performDelveWeak stops at 'choice' and
 * waits for resolveDelveChoice to pick a concrete branch ('progress' or 'opportunity') first.
 */
async function resolveDelveBranch(get: () => Store, entryId: number, branch: Exclude<DelveBranch, 'choice'>, roll: number, stat: string) {
  const s = get()
  const site = s.sites.find(x => x.active) ?? null
  const meta = site ? rankMeta(site.rank) : null
  const rolls: OracleSubRoll[] = []
  let progressNote = ''
  if (site && meta && branch !== 'opportunity') {
    const mult = branch === 'severe' ? 2 : 1
    s.patchSite(site.id!, { ticks: Math.min(40, site.ticks + meta.ticksPerMark * mult) })
    progressNote = mult === 2 ? 'progress marked twice' : 'progress marked'
  } else if (!site && branch !== 'opportunity') {
    progressNote = 'no active site — start one on the Delve tab to track progress'
  }
  if (branch === 'danger' || branch === 'severe') {
    const dr = rollRevealDangerCore(site)
    rolls.push({ label: 'Reveal a Danger', result: dr.result, detail: dr.detail })
    rolls.push(...dr.rolls)
  }
  if (branch === 'opportunity' || branch === 'both') {
    const or = rollFindOpportunityCore()
    rolls.push({ label: 'Find an Opportunity', result: or.result, detail: or.detail })
  }
  await s.addEntry({
    kind: 'oracle',
    oracle: { name: 'Delve the Depths · weak hit', result: `${DELVE_BRANCH_LABEL[branch]} ${progressNote}`.trim(), detail: `rolled ${roll} on ${stat}`, rolls: rolls.length ? rolls : undefined },
  })
  const e = get().entries.find(x => x.id === entryId)
  if (e?.move) get().updateEntry(entryId, { move: { ...e.move, resolution: 'weak-hit table rolled' } })
  get().setUI({ delveChoice: null })
}
