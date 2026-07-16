import { useEffect } from 'react'
import { useStore } from './store'
import { momentumMax, momentumReset } from './lib/rolls'
import { initDice } from './lib/dice3d'
import CampaignScreen from './components/CampaignScreen'
import JournalView from './components/JournalView'
import Composer from './components/Composer'
import Rail from './components/Rail'
import Palette from './components/Palette'
import RollModal from './components/RollModal'
import RulesModal from './components/RulesModal'

export default function App() {
  const { booted, boot, campaign, char, settings, setSettings, ui, setUI } = useStore()

  useEffect(() => { boot() }, [])
  useEffect(() => { if (settings.dice3d) initDice() }, [settings.dice3d])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setUI({ paletteOpen: true, paletteQuery: '' })
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '/') {
        e.preventDefault()
        useStore.getState().openRules()
      }
      if (e.key === 'Escape') setUI({ paletteOpen: false, rollMove: null, rulesOpen: false })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!booted) return null

  return (
    <>
      <header>
        <div className="wordmark" style={{ cursor: campaign ? 'pointer' : 'default' }}
          onClick={() => campaign && useStore.getState().closeCampaign()}
          title={campaign ? 'Back to campaigns' : ''}>
          Vow<b>bound</b>
        </div>
        {campaign && <span className="pcname">{char?.name} · {campaign.name}</span>}
        <div className="spacer" />
        {char && (
          <div className="chips">
            <div className="chip mom"><span>Mom</span><b>{char.momentum >= 0 ? '+' : ''}{char.momentum}</b>
              <span className="sub">max {momentumMax(char)} · reset +{momentumReset(char)}</span></div>
            <div className="chip"><span>H</span><b>{char.health}</b></div>
            <div className="chip"><span>Sp</span><b>{char.spirit}</b></div>
            <div className="chip"><span>Su</span><b>{char.supply}</b></div>
          </div>
        )}
        {campaign && (
          <button className="iconbtn" title="Rules Q&A (Ctrl/⌘-/)"
            onClick={() => useStore.getState().openRules()}>?</button>
        )}
        <button className="iconbtn" title="Toggle theme"
          onClick={() => setSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}>◐</button>
      </header>

      {!campaign ? (
        <CampaignScreen />
      ) : (
        <>
          <main>
            <div id="journalWrap">
              <JournalView />
              <Composer />
            </div>
            <Rail />
          </main>
          <nav id="mtabs">
            {(['journal', 'sheet', 'moves', 'oracles', 'truths', 'tracks', 'delve', 'combat', 'map', 'assets', 'settings'] as const).map(t => (
              <button key={t}
                className={'mtab' + ((t === 'journal' ? ui.mobilePane === 'journal' : ui.mobilePane === 'rail' && ui.railTab === t) ? ' on' : '')}
                onClick={() => t === 'journal'
                  ? setUI({ mobilePane: 'journal' })
                  : setUI({ mobilePane: 'rail', railTab: t })}>
                {t}
              </button>
            ))}
          </nav>
          {ui.rolling && <div className="rolling">Rolling…</div>}
          {ui.summarizing && <div className="rolling">Summarizing…</div>}
          <Palette />
          <RollModal />
          <RulesModal />
        </>
      )}
    </>
  )
}
