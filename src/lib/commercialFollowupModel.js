export const stages = ['Em aberto','Em andamento','Aguardando terceiros','Em decisão','Concluído','Perdido']
export const isClosed = r => ['Concluído','Perdido'].includes(r.stage)
export const dateLabel = d => d ? String(d).slice(0,10).split('-').reverse().join('/') : 'Sem prazo'
export function localDay(offset=0) { const d=new Date(); d.setDate(d.getDate()+offset); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-') }
export function actionsOf(r) {
 if(Array.isArray(r.actions)) return r.actions
 return r.next_action && r.due_date ? [{id:'legacy-'+r.id,title:r.next_action,due_date:r.due_date,note:'',status:isClosed(r)?(r.stage==='Perdido'?'Cancelada':'Concluída'):'Pendente'}] : []
}
export const pendingOf=r=>isClosed(r)?[]:actionsOf(r).filter(a=>a.status==='Pendente').sort((a,b)=>a.due_date.localeCompare(b.due_date)||a.title.localeCompare(b.title))
export const dueState=(d,today)=>d<today?'Vencido':d===today?'Hoje':'A vencer'
export const countryNames={BR:'Brasil',AO:'Angola',OUTRO:'Outros países'}
export function reportModel(rows,owners,today=localDay()) {
 const names=new Map(owners.map(p=>[p.id,p.name]))
 const name=r=>names.get(r.owner_id)||'Responsável indisponível'
 const open=rows.filter(r=>!isClosed(r)).sort((a,b)=>name(a).localeCompare(name(b),'pt-BR')||a.owner_id.localeCompare(b.owner_id)||stages.indexOf(a.stage)-stages.indexOf(b.stage)||a.title.localeCompare(b.title,'pt-BR'))
 const groups=[]
 for(const r of open){let g=groups.find(g=>g.id===r.owner_id);if(!g){g={id:r.owner_id,name:name(r),rows:[]};groups.push(g)}g.rows.push(r)}
 const calendar=open.flatMap(r=>pendingOf(r).map(a=>({...a,deal:r.title,partner:r.partner,owner:name(r),stage:r.stage,country:countryNames[r.country_code]||r.country_code,state:dueState(a.due_date,today)}))).sort((a,b)=>a.due_date.localeCompare(b.due_date)||a.owner.localeCompare(b.owner,'pt-BR')||a.deal.localeCompare(b.deal,'pt-BR'))
 return {open,groups,calendar,overdue:calendar.filter(a=>a.due_date<today).length,withoutAction:open.filter(r=>!pendingOf(r).length).length,months:[...new Set(calendar.map(a=>a.due_date.slice(0,7)))]}
}
