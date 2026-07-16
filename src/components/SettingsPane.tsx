import { useRef, useState } from 'react'
import { useStore } from '../store'
import { exportCampaign, importCampaign } from '../db'
import { CLAUDE_MODELS, testKey } from '../lib/claude'

function Switch({ on, onClick }: { on: boolean; onClick: () => void }) {
  return <button className={'switch' + (on ? ' on' : '')} role="switch" aria-checked={on} onClick={onClick} />
}

export default function SettingsPane() {
  const { settings, setSettings, campaign, deleteCampaign, refreshCampaigns, openCampaign } = useStore()
  const fileRef = useRef<HTMLInputElement>(null)
  const [armed, setArmed] = useState(false)
  const [keyState, setKeyState] = useState<'idle' | 'busy' | 'ok' | 'bad'>('idle')

  const doTestKey = async () => {
    setKeyState('busy')
    try { await testKey(settings.anthropicKey); setKeyState('ok') }
    catch { setKeyState('bad') }
    window.setTimeout(() => setKeyState('idle'), 4000)
  }

  const doExport = async () => {
    if (!campaign?.id) return
    const data = await exportCampaign(campaign.id)
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = campaign.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  const doImport = async (f: File | undefined) => {
    if (!f) return
    try {
      const id = await importCampaign(JSON.parse(await f.text()))
      await refreshCampaigns()
      await openCampaign(id)
    } catch (e: any) { alert(e.message ?? 'Import failed.') }
  }

  const doDelete = () => {
    if (!campaign?.id) return
    if (!armed) { setArmed(true); window.setTimeout(() => setArmed(false), 4000); return }
    if (window.confirm(`Delete "${campaign.name}" and all its journal entries? This cannot be undone.`)) {
      deleteCampaign(campaign.id)
    }
    setArmed(false)
  }

  return (
    <>
      <div className="setrow">
        <span className="lbl2">Light theme<span className="hint">Parchment daylight instead of forge dark.</span></span>
        <Switch on={settings.theme === 'light'}
          onClick={() => setSettings({ theme: settings.theme === 'light' ? 'dark' : 'light' })} />
      </div>
      <div className="setrow">
        <span className="lbl2">3D dice<span className="hint">Physics dice. Falls back to instant rolls if WebGL fails.</span></span>
        <Switch on={settings.dice3d} onClick={() => setSettings({ dice3d: !settings.dice3d })} />
      </div>
      <div className="setrow">
        <span className="lbl2">Fast dice<span className="hint">Skip the 3D throw, show results instantly.</span></span>
        <Switch on={settings.fastDice} onClick={() => setSettings({ fastDice: !settings.fastDice })} />
      </div>
      <div className="setrow">
        <span className="lbl2">Automation<span className="hint">How outcome effects reach your sheet.</span></span>
        <select value={settings.automation}
          onChange={e => setSettings({ automation: e.target.value as any })}>
          <option value="auto">auto</option>
          <option value="confirm">confirm</option>
          <option value="manual">manual</option>
        </select>
      </div>
      <div className="sechead" style={{ marginTop: 18 }}>Claude</div>
      <div className="setrow">
        <span className="lbl2">Anthropic API key<span className="hint">Stored on this device only. Calls go straight from your browser to the API. Powers rules Q&A and session summaries.</span></span>
      </div>
      <div className="setrow" style={{ paddingTop: 0 }}>
        <input className="field" type="password" style={{ flex: 1 }} placeholder="sk-ant-…"
          value={settings.anthropicKey} autoComplete="off"
          onChange={e => setSettings({ anthropicKey: e.target.value.trim() })} />
        <button className="abtn" disabled={!settings.anthropicKey || keyState === 'busy'} onClick={doTestKey}>
          {keyState === 'busy' ? 'Testing…' : keyState === 'ok' ? '✓ works' : keyState === 'bad' ? 'Failed' : 'Test'}
        </button>
      </div>
      <div className="setrow">
        <span className="lbl2">Rules Q&A model<span className="hint">Fallback when the local rules match is weak.</span></span>
        <select value={settings.qaModel} onChange={e => setSettings({ qaModel: e.target.value })}>
          {CLAUDE_MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
      </div>
      <div className="setrow">
        <span className="lbl2">Summary model<span className="hint">Writes session recaps from your journal.</span></span>
        <select value={settings.summaryModel} onChange={e => setSettings({ summaryModel: e.target.value })}>
          {CLAUDE_MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
      </div>

      <div className="sechead" style={{ marginTop: 18 }}>Data</div>
      <div className="setrow">
        <span className="lbl2">Export campaign<span className="hint">Download this campaign as a JSON backup.</span></span>
        <button className="abtn" onClick={doExport}>Export</button>
      </div>
      <div className="setrow">
        <span className="lbl2">Import campaign<span className="hint">Load a Vowbound export file.</span></span>
        <button className="abtn" onClick={() => fileRef.current?.click()}>Import</button>
        <input ref={fileRef} type="file" accept=".json" style={{ display: 'none' }}
          onChange={e => { doImport(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      <div className="setrow" style={{ borderBottom: 'none' }}>
        <span className="lbl2">Delete campaign<span className="hint">Removes the campaign, character, and journal.</span></span>
        <button className="abtn" style={armed ? { borderColor: 'var(--miss)', color: 'var(--miss)' } : undefined}
          onClick={doDelete}>
          {armed ? 'Click again to delete' : 'Delete'}
        </button>
      </div>
      <div className="attrib">
        Ironsworn ©2018–2020 Shawn Tomkin. Text licensed under CC BY 4.0. Oracle tables from Ironsworn: Lodestar ©2025 Shawn Tomkin, licensed CC BY-NC-SA 4.0 (personal, non-commercial use). Ironlands map ©2025 Shawn Tomkin, illustration by Damien Mammoliti, permission granted to print for personal use. ironswornrpg.com · tomkinpress.com. Unofficial fan tool.
      </div>
    </>
  )
}
