import { FieldGroup, Label } from '@/components/ui/field'
import { NativeSelect } from '@/components/ui/native-select'
import { useState } from 'react'
import programs from '../../shared/dmp-sources.json'
import { variant } from '../../shared/dmp'
import { SettingsTitle } from './SettingsParts'

// Synthetic excerpts only. No KBV sample, profile file, patient or network access.
const findings:Record<string,[string,string,string]> = {
  E1:['Insulintherapie','Schulung geplant','Schulung besucht'],
  E2:['Fußstatus','Untersuchung ausstehend','Untersuchung dokumentiert'],
  E3:['Asthmakontrolle','Teilweise kontrolliert','Kontrolliert'],
  E4:['Inhalationstechnik','Schulung geplant','Überprüft'],
  E5:['Nachsorge','Termin vereinbart','Termin wahrgenommen'],
  E6:['Angina pectoris','Bei Belastung','Keine Beschwerden angegeben'],
  E7:['Belastbarkeit','Eingeschränkt','Unverändert'],
  E8:['Psychotherapie','Erstgespräch geplant','Begonnen'],
  E9:['Stürze','Ein Sturz im Vorjahr','Kein weiterer Sturz'],
  E10:['Morgensteifigkeit','45 Minuten','30 Minuten'],
  E11:['Schmerzstärke','6 von 10','4 von 10'],
  E12:['Bewegungsprogramm','Vorgespräch geplant','Teilnahme begonnen'],
  E13:['Familienberatung','Angeboten','Wahrgenommen'],
}

export function DemoDmp() {
  const [id,choose] = useState('E1')
  const [index,show] = useState(0)
  const program = programs.find(p=>p.id===id)!
  const skin = id==='E14'
  const forms = skin ? ['EHKS_ND','EHKS_ND_EV','EHKS_D','EHKS_D_EV'] : ['DMP_EE','DMP_EV']
  const rows = skin ? [
    ['Untersuchung', index<2 ? 'Ersteinschätzung' : 'Dermatologische Abklärung'],
    ['Beispielbefund', index<2 ? 'Auffällige Hautveränderung' : 'Abklärung dokumentiert'],
    ['Vertragsart', index%2 ? 'Ergänzende Verträge' : 'Standard'],
  ] : [
    ['Erhebung',index ? '15.10.2026 · Verlauf' : '14.07.2026 · Aufnahme'],
    [findings[id][0],findings[id][index+1]],
    ...(index ? [['Bei Aufnahme',findings[id][1]]] : []),
  ]
  return <div className="page"><div className="settings-inner">
    <SettingsTitle title="Dokumentationsbögen" subtitle="Fiktive Auszüge zum Vergleichen · schreibgeschützt · kein Versand"/>
    <FieldGroup>
      <Label>Programm<NativeSelect value={id} onChange={e=>{choose(e.target.value);show(0)}}>
        {programs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </NativeSelect></Label>
      <Label>Bogen<NativeSelect value={index} onChange={e=>show(Number(e.target.value))}>
        {forms.map((code,i)=><option key={code} value={i}>{variant(code)}</option>)}
      </NativeSelect></Label>
      <article className="wide demo-paper" aria-live="polite">
        <h3>{program.name}</h3>
        <p><b>{variant(forms[index])}</b><span>{id} · Schnittstelle {program.version}</span></p>
        <dl>{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <small>Frei erfundene Beispiele. Die technische XML-Prüfung erfolgt separat im lokalen OpenHealth Studio.</small>
      </article>
    </FieldGroup>
  </div></div>
}
