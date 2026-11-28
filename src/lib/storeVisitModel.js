import {visitPurposeLabel} from '../data/visitReasons.js'
export const isoLocal=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
export const dateBR=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?v.split('-').reverse().join('/'):'Não informado'
export function validateRange(start,end){if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end||end>isoLocal())throw Error('Informe um período válido, sem datas futuras.')}
async function pageAll(make){const out=[];for(let i=0;;i+=200){const {data,error}=await make().range(i,i+199);if(error)throw Error(error.message);if(!Array.isArray(data))throw Error('Resposta incompleta.');out.push(...data);if(data.length<200)return out}}
export async function loadStores(db){return pageAll(()=>db.from('farms').select('id,name').eq('segment','loja').order('id'))}
export async function loadStoreVisits(db,storeId,start,end){
 validateRange(start,end)
 const {data:store,error}=await db.from('farms').select('id,name').eq('id',storeId).eq('segment','loja').maybeSingle()
 if(error||!store)throw Error('Loja indisponível ou sem acesso.')
 const farms=(await pageAll(()=>db.from('farms').select('id,name,city,state,segment,parent_store_id').eq('parent_store_id',storeId).order('id'))).filter(f=>f.segment!=='loja'&&f.parent_store_id===storeId)
 const ids=farms.map(f=>f.id),visits=[]
 for(let i=0;i<ids.length;i+=50)visits.push(...await pageAll(()=>db.from('visits').select('id,farm_id,visit_date,seller_id,visit_purpose,next_visit_date,notes').in('farm_id',ids.slice(i,i+50)).gte('visit_date',start).lte('visit_date',end).order('id')))
 const sellers=[...new Set(visits.map(v=>v.seller_id).filter(Boolean))],profiles=[]
 for(let i=0;i<sellers.length;i+=50){const {data,error}=await db.from('profiles').select('id,name').in('id',sellers.slice(i,i+50));if(error)throw Error(error.message);profiles.push(...(data||[]))}
 return {store,farms,visits,profiles,start,end}
}
export function reportRows(source,selected,summaries={}){
 const farms=new Map(source.farms.filter(f=>f.parent_store_id===source.store.id&&f.segment!=='loja').map(f=>[f.id,f]))
 const names=new Map(source.profiles.map(p=>[p.id,p.name]))
 const ids=new Set(selected),seen=new Set(),rows=[]
 for(const v of source.visits){const f=farms.get(v.farm_id);if(!f||!ids.has(v.id)||seen.has(v.id)||!v.visit_date||v.visit_date<source.start||v.visit_date>source.end)continue
 seen.add(v.id)
 rows.push({id:v.id,farmId:f.id,farm:f.name||'Propriedade',city:[f.city,f.state].filter(Boolean).join(' / '),date:v.visit_date,seller:names.get(v.seller_id)||'Não informado',purpose:visitPurposeLabel(v.visit_purpose),summary:String(summaries[v.id]||'').trim().slice(0,2000)})}
 return rows.sort((a,b)=>a.farm.localeCompare(b.farm,'pt-BR')||a.date.localeCompare(b.date)||String(a.id).localeCompare(String(b.id)))
}
export function totals(rows){return {visits:rows.length,farms:new Set(rows.map(r=>r.farmId)).size}}
