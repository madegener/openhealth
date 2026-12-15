import type {PoolClient} from 'pg'
import type {PilotRun} from '../../shared/pilot.js'
import {observationPeriod,type Observation} from '../../shared/acceptance.js'
import {seriesSummary} from '../../shared/series.js'
import {readAppointments,readEntries} from './series.js'

// The release scope is deliberately limited to the shipped physiotherapy module.
// Do not expose identifiers, free text or counts from other periods to the dossier.
export async function observe(db:PoolClient,run:PilotRun,to:string):Promise<Observation> {
  const period=observationPeriod(run,to)
  const {from}=period
  let series=0
  if(!from || from>to || !run.plan.assignments.some(a=>a.process==='therapy') ||
     !run.build?.modules.some(m=>m.startsWith('physiotherapy@'))) return {...period,series}

  const moduleId='physiotherapy'
  let after:string|null=null
  for(;;) {
    const rows:{patient_id:string,id:string}[]=(await db.query(`
      WITH batch AS (
        SELECT DISTINCT patient_id FROM module_entries WHERE module_id=$1 AND form_id='close'
          AND created_at BETWEEN $2 AND $3 AND author_id=ANY($4::uuid[])
          AND ($5::uuid IS NULL OR patient_id>$5) ORDER BY patient_id LIMIT 40
      )
      SELECT e.patient_id,e.id FROM module_entries e JOIN batch USING(patient_id)
      WHERE e.module_id=$1 AND e.form_id='close' AND e.created_at BETWEEN $2 AND $3
        AND e.author_id=ANY($4::uuid[]) ORDER BY e.patient_id`,[moduleId,from,to,run.plan.team,after])).rows
    if(!rows.length) break
    const people=[...new Set(rows.map(r=>r.patient_id))]
    const keys=new Set(rows.map(r=>r.id))
    const entries=await readEntries(db,moduleId,people,true,['series','session','proof','report','close'])
    const orders=entries.filter(e=>e.formId==='series')
    const slots=await readAppointments(db,orders.map(e=>e.id))
    for(const order of orders) {
      const related=entries.filter(e=>e.patientId===order.patientId && e.values.series===order.id)
      const ends=related.filter(e=>e.formId==='close')
      const close=ends[0]
      if(ends.length!==1 || !keys.has(close.id) || close.values.kind!=='Abgeschlossen' ||
        !related.some(e=>e.formId==='report' && e.id===close.values.report)) continue
      const summary=seriesSummary(order,related,slots)
      if(summary.units>0 && summary.confirmed===summary.units && summary.confirmed===close.values.checked &&
         !summary.missing && !summary.planned) series++
    }
    if(people.length<40) break
    after=people.at(-1)!
  }
  return {...period,series}
}
