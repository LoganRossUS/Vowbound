export type StatKey = 'edge' | 'heart' | 'iron' | 'shadow' | 'wits'
export const STAT_KEYS: StatKey[] = ['edge', 'heart', 'iron', 'shadow', 'wits']

export interface Campaign { id?: number; name: string; createdAt: number }

export interface CharAsset { assetId: string; marked: boolean[]; label?: string; track?: number }

export interface Character {
  id?: number; campaignId: number; name: string
  stats: Record<StatKey, number>
  health: number; spirit: number; supply: number; momentum: number
  debilities: string[]
  assets: CharAsset[]
  bonds: number
  xpEarned: number; xpSpent: number
}

export type Outcome = 'strong' | 'weak' | 'miss'
export type EntryKind = 'prose' | 'scene' | 'move' | 'oracle' | 'system' | 'summary'

export interface MovePayload {
  moveId: string; moveName: string
  mode: 'action' | 'progress' | 'table'
  stat?: string; statVal?: number; adds?: number
  action?: number; c1?: number; c2?: number; score?: number
  progress?: number
  outcome?: Outcome
  tableRoll?: number; tableRow?: string
  burned?: boolean
  choiceIdx?: number
  resolution?: string
  /** effects injected at roll time (e.g. mark failure on a miss), merged with the outcome's effects */
  extraEffects?: string[]
  /** costs paid BEFORE rolling (e.g. Endure Harm's suffer -health), already applied */
  preEffects?: string[]
  trackId?: number
  trackName?: string
}

export interface OracleSubRoll { label: string; result: string; detail: string }
export interface OraclePayload { name: string; result: string; detail: string; rolls?: OracleSubRoll[] }

export interface OracleRow { lo: number; hi: number; text: string; reroll?: boolean; goto?: string[] }
export interface OracleTable {
  id: string; name: string; category: string; source: string
  die: number; rows: OracleRow[]; note?: string; chain?: string[]
}

export type Rank = 'troublesome' | 'dangerous' | 'formidable' | 'extreme' | 'epic'
export type TrackKind = 'vow' | 'journey' | 'bond' | 'failure' | 'other'
export type TrackSlot = 'background' | 'failure'

export interface ProgressTrack {
  id?: number; campaignId: number; name: string
  kind: TrackKind; rank: Rank; ticks: number
  complete: boolean; createdAt: number
  /** permanent built-in tracks: the background vow and the failure track */
  slot?: TrackSlot
}

/** phase 4.1: a Your Truths entry — three rollable options, user-editable, plus notes */
export interface Truth {
  id?: number; campaignId: number; title: string
  options: string[]; chosen: number | null; notes: string; createdAt: number
}

export interface Clock {
  id?: number; campaignId: number; name: string
  segments: number; filled: number; createdAt: number
}

export interface DelveSite {
  id?: number; campaignId: number; name: string
  themeLabel: string; themeSlug: string; domainLabel: string; domainSlug: string
  rank: Rank; ticks: number; active: boolean; createdAt: number
}

export interface Foe {
  id?: number; campaignId: number; name: string
  rank: Rank; ticks: number; defeated: boolean; createdAt: number
}

export interface MapImage { id?: number; campaignId: number; name: string; dataUrl: string; createdAt: number }
export interface MapToken {
  id: string; x: number; y: number; label: string
  kind: 'party' | 'site' | 'other'; note?: string
}
export interface MapState {
  id?: number; campaignId: number
  activeMapId: string // 'builtin:ironlands' or 'custom:<mapImage id>'
  tokens: MapToken[]; hexOverlay: boolean
}

export interface JournalEntry {
  id?: number; campaignId: number; ts: number; kind: EntryKind
  text?: string; move?: MovePayload; oracle?: OraclePayload
}

export interface Settings {
  id: number; theme: 'dark' | 'light'
  dice3d: boolean; fastDice: boolean
  automation: 'confirm' | 'auto' | 'manual'
  /** phase 4: user's own Anthropic API key, stored on this device only */
  anthropicKey: string
  qaModel: string
  summaryModel: string
}

export interface MoveChoice { label: string; effects: string[] }
export interface MoveOutcome { text: string; effects?: string[]; choices?: MoveChoice[] }
export interface Move {
  id: string; name: string; category: string; source: string
  roll: 'action' | 'progress' | 'none' | 'table' | 'oracle'
  stats?: string[]; trigger: string; text: string
  outcomes?: { strong: MoveOutcome; weak: MoveOutcome; miss: MoveOutcome }
}

export interface AssetAbility { text: string; enabled: boolean }
export interface AssetDef {
  id: string; name: string; type: string
  fields: string[] | null; requirement: string | null
  abilities: AssetAbility[]; track: number | null
}
