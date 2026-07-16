import { useRef, useState } from 'react'
import { useStore } from '../store'
import { importCampaign } from '../db'

export default function CampaignScreen() {
  const { campaigns, createCampaign, openCampaign, refreshCampaigns } = useStore()
  const [name, setName] = useState('')
  const [charName, setCharName] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const create = () => {
    if (!name.trim() || !charName.trim()) return
    createCampaign(name.trim(), charName.trim())
  }

  const onImport = async (f: File | undefined) => {
    if (!f) return
    try {
      const id = await importCampaign(JSON.parse(await f.text()))
      await refreshCampaigns()
      await openCampaign(id)
    } catch (e: any) { alert(e.message ?? 'Import failed.') }
  }

  return (
    <div className="campaigns">
      <div className="inner">
        <div className="cmp-title">Campaigns</div>
        <div className="cmp-sub">Swear your vows. The journal keeps the record.</div>
        {campaigns.map(c => (
          <div key={c.id} className="cmp-card" onClick={() => openCampaign(c.id!)}>
            <span className="n">{c.name}</span>
            <span className="d">{new Date(c.createdAt).toLocaleDateString()}</span>
          </div>
        ))}
        {campaigns.length === 0 && <div className="cmp-sub" style={{ fontStyle: 'italic' }}>No campaigns yet.</div>}
        <div className="cmp-new">
          <div className="sechead">New campaign</div>
          <div className="row">
            <input className="field" placeholder="Campaign name" value={name} onChange={e => setName(e.target.value)} />
            <input className="field" placeholder="Character name" value={charName} onChange={e => setCharName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && create()} />
          </div>
          <div className="tbtns">
            <button className="abtn primary" onClick={create}>Begin</button>
            <button className="abtn" onClick={() => fileRef.current?.click()}>Import export file</button>
            <input ref={fileRef} type="file" accept=".json" style={{ display: 'none' }}
              onChange={e => onImport(e.target.files?.[0])} />
          </div>
        </div>
      </div>
    </div>
  )
}
