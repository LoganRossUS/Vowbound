import { useStore } from '../store'
import SheetPane from './SheetPane'
import MovesPane from './MovesPane'
import OraclesPane from './OraclesPane'
import TruthsPane from './TruthsPane'
import TracksPane from './TracksPane'
import DelvePane from './DelvePane'
import CombatPane from './CombatPane'
import MapPane from './MapPane'
import AssetsPane from './AssetsPane'
import SettingsPane from './SettingsPane'

const TABS = ['sheet', 'moves', 'oracles', 'truths', 'tracks', 'delve', 'combat', 'map', 'assets', 'settings'] as const

export default function Rail() {
  const { ui, setUI } = useStore()
  return (
    <aside id="rail" className={ui.mobilePane === 'rail' ? 'open' : ''}>
      <div id="railTabs">
        {TABS.map(t => (
          <button key={t} className={'rtab' + (ui.railTab === t ? ' on' : '')}
            onClick={() => setUI({ railTab: t })}>
            {t}
          </button>
        ))}
      </div>
      <div id="railBody">
        <div className={'pane' + (ui.railTab === 'sheet' ? ' on' : '')}><SheetPane /></div>
        <div className={'pane' + (ui.railTab === 'moves' ? ' on' : '')}><MovesPane /></div>
        <div className={'pane' + (ui.railTab === 'oracles' ? ' on' : '')}><OraclesPane /></div>
        <div className={'pane' + (ui.railTab === 'truths' ? ' on' : '')}><TruthsPane /></div>
        <div className={'pane' + (ui.railTab === 'tracks' ? ' on' : '')}><TracksPane /></div>
        <div className={'pane' + (ui.railTab === 'delve' ? ' on' : '')}><DelvePane /></div>
        <div className={'pane' + (ui.railTab === 'combat' ? ' on' : '')}><CombatPane /></div>
        <div className={'pane' + (ui.railTab === 'map' ? ' on' : '')}><MapPane /></div>
        <div className={'pane' + (ui.railTab === 'assets' ? ' on' : '')}><AssetsPane /></div>
        <div className={'pane' + (ui.railTab === 'settings' ? ' on' : '')}><SettingsPane /></div>
      </div>
    </aside>
  )
}
