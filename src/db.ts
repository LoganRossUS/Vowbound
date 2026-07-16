import Dexie, { type Table } from 'dexie'
import type { Campaign, Character, Clock, DelveSite, Foe, JournalEntry, MapImage, MapState, ProgressTrack, Settings, Truth } from './types'

class IronDB extends Dexie {
  campaigns!: Table<Campaign, number>
  characters!: Table<Character, number>
  entries!: Table<JournalEntry, number>
  settings!: Table<Settings, number>
  tracks!: Table<ProgressTrack, number>
  clocks!: Table<Clock, number>
  sites!: Table<DelveSite, number>
  foes!: Table<Foe, number>
  maps!: Table<MapImage, number>
  mapStates!: Table<MapState, number>
  truths!: Table<Truth, number>
  constructor() {
    // renamed to Vowbound; the DB name and export format strings stay 'ironjournal'
    // on purpose so existing browser data and old backup files keep working
    super('ironjournal')
    this.version(1).stores({
      campaigns: '++id, name, createdAt',
      characters: '++id, campaignId',
      entries: '++id, campaignId, ts',
      settings: 'id',
    })
    // v2 (phase 2): progress tracks + clocks. Additive, no data transform needed.
    this.version(2).stores({
      campaigns: '++id, name, createdAt',
      characters: '++id, campaignId',
      entries: '++id, campaignId, ts',
      settings: 'id',
      tracks: '++id, campaignId',
      clocks: '++id, campaignId',
    })
    // v3 (phase 3): delve sites, combat foes, custom map images, one map-state row per campaign. Additive.
    this.version(3).stores({
      campaigns: '++id, name, createdAt',
      characters: '++id, campaignId',
      entries: '++id, campaignId, ts',
      settings: 'id',
      tracks: '++id, campaignId',
      clocks: '++id, campaignId',
      sites: '++id, campaignId',
      foes: '++id, campaignId',
      maps: '++id, campaignId',
      mapStates: '++id, campaignId',
    })
    // v4 (phase 4.1): Your Truths reference. Additive.
    this.version(4).stores({
      campaigns: '++id, name, createdAt',
      characters: '++id, campaignId',
      entries: '++id, campaignId, ts',
      settings: 'id',
      tracks: '++id, campaignId',
      clocks: '++id, campaignId',
      sites: '++id, campaignId',
      foes: '++id, campaignId',
      maps: '++id, campaignId',
      mapStates: '++id, campaignId',
      truths: '++id, campaignId',
    })
  }
}
export const db = new IronDB()

export const DEFAULT_SETTINGS: Settings = {
  id: 1, theme: 'dark', dice3d: true, fastDice: false, automation: 'confirm',
  anthropicKey: '', qaModel: 'claude-haiku-4-5-20251001', summaryModel: 'claude-sonnet-4-6',
}

export async function loadSettings(): Promise<Settings> {
  const s = await db.settings.get(1)
  if (s) return { ...DEFAULT_SETTINGS, ...s }
  await db.settings.put(DEFAULT_SETTINGS)
  return DEFAULT_SETTINGS
}

export async function exportCampaign(campaignId: number) {
  const campaign = await db.campaigns.get(campaignId)
  const characters = await db.characters.where({ campaignId }).toArray()
  const entries = await db.entries.where({ campaignId }).toArray()
  const tracks = await db.tracks.where({ campaignId }).toArray()
  const clocks = await db.clocks.where({ campaignId }).toArray()
  const sites = await db.sites.where({ campaignId }).toArray()
  const foes = await db.foes.where({ campaignId }).toArray()
  const maps = await db.maps.where({ campaignId }).toArray()
  const mapStates = await db.mapStates.where({ campaignId }).toArray()
  const truths = await db.truths.where({ campaignId }).toArray()
  return { format: 'ironjournal/4', exportedAt: Date.now(), campaign, characters, entries, tracks, clocks, sites, foes, maps, mapStates, truths }
}

export async function importCampaign(data: any): Promise<number> {
  const ok = ['ironjournal/1', 'ironjournal/2', 'ironjournal/3', 'ironjournal/4'].includes(data?.format)
  if (!ok || !data.campaign) throw new Error('Not a Vowbound export file.')
  const { id: _c, ...camp } = data.campaign
  const newId = await db.campaigns.add({ ...camp, name: camp.name + ' (imported)' })
  for (const ch of data.characters ?? []) { const { id: _i, ...c } = ch; await db.characters.add({ ...c, campaignId: newId }) }
  for (const e of data.entries ?? []) { const { id: _e, ...en } = e; await db.entries.add({ ...en, campaignId: newId }) }
  for (const t of data.tracks ?? []) { const { id: _t, ...tr } = t; await db.tracks.add({ ...tr, campaignId: newId }) }
  for (const c of data.clocks ?? []) { const { id: _k, ...cl } = c; await db.clocks.add({ ...cl, campaignId: newId }) }
  for (const s of data.sites ?? []) { const { id: _s, ...si } = s; await db.sites.add({ ...si, campaignId: newId }) }
  for (const f of data.foes ?? []) { const { id: _f, ...fo } = f; await db.foes.add({ ...fo, campaignId: newId }) }
  for (const m of data.maps ?? []) { const { id: _m, ...mp } = m; await db.maps.add({ ...mp, campaignId: newId }) }
  for (const ms of data.mapStates ?? []) { const { id: _ms, ...m } = ms; await db.mapStates.add({ ...m, campaignId: newId }) }
  for (const t of data.truths ?? []) { const { id: _tr, ...tr } = t; await db.truths.add({ ...tr, campaignId: newId }) }
  return newId
}
