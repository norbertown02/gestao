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
 for(let i=0;i<ids.length;i+=50)visits.push(...await pageAll(()=>db.from('visits').select('id,farm_id,visit_date,seller_id,visit_purpose,outcome,next_visit_date,notes').in('farm_id',ids.slice(i,i+50)).gte('visit_date',start).lte('visit_date',end).order('id')))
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
 rows.push({id:v.id,farmId:f.id,farm:f.name||'Propriedade',city:[f.city,f.state].filter(Boolean).join(' / '),date:v.visit_date,seller:names.get(v.seller_id)||'Não informado',sellerId:v.seller_id||null,purpose:visitPurposeLabel(v.visit_purpose),outcome:normalizeOutcome(v.outcome),nextVisit:/^\d{4}-\d{2}-\d{2}$/.test(v.next_visit_date||'')?v.next_visit_date:null,summary:String(summaries[v.id]||'').trim()})}
 return rows.sort((a,b)=>a.farm.localeCompare(b.farm,'pt-BR')||a.date.localeCompare(b.date)||String(a.id).localeCompare(String(b.id)))
}
export function totals(rows){return {visits:rows.length,farms:new Set(rows.map(r=>r.farmId)).size}}

export const OUTCOMES=[{key:'positiva',label:'Positivas',singular:'Positiva',color:[45,123,78]},{key:'neutra',label:'Neutras',singular:'Neutra',color:[205,145,44]},{key:'negativa',label:'Negativas',singular:'Negativa',color:[180,62,54]},{key:'nao_informado',label:'Não informadas',singular:'Não informado',color:[145,145,145]}]
export function normalizeOutcome(v){const o=String(v||'').trim().toLowerCase();if(['positiva','positivo','boa','bom','success'].includes(o))return 'positiva';if(['negativa','negativo','ruim','problema'].includes(o))return 'negativa';if(['neutra','neutro','neutral'].includes(o))return 'neutra';return 'nao_informado'}
export const outcomeLabel=v=>OUTCOMES.find(o=>o.key===v)?.singular||'Não informado'
export function reportMetrics(rows,today=isoLocal()){
 const total=rows.length, counts=OUTCOMES.map(o=>({...o,count:rows.filter(r=>(r.outcome||'nao_informado')===o.key).length})),purposeMap=new Map(),upcoming=new Map()
 for(const r of rows){const p=r.purpose||'Não informado';purposeMap.set(p,(purposeMap.get(p)||0)+1);if(r.nextVisit&&r.nextVisit>=today){const k=r.farmId+'|'+r.nextVisit;if(!upcoming.has(k))upcoming.set(k,{farm:r.farm,city:r.city,date:r.nextVisit,seller:r.seller})}}
 const objectives=[...purposeMap].map(([label,count])=>({label,count})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'pt-BR'))
 return {...totals(rows),staff:new Set(rows.map(r=>r.sellerId).filter(Boolean)).size,positivePct:total?100*counts[0].count/total:0,counts,objectives,upcoming:[...upcoming.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.farm.localeCompare(b.farm,'pt-BR')),observations:rows.filter(r=>r.summary).length}
}
export function initialSummaries(source){return Object.fromEntries(source.visits.map(v=>[v.id,String(v.notes||'')]))}
export function notesUnchanged(before,after,selected){const a=new Map(before.visits.map(v=>[v.id,String(v.notes||'')])),b=new Map(after.visits.map(v=>[v.id,String(v.notes||'')]));return selected.every(id=>a.has(id)&&b.has(id)&&a.get(id)===b.get(id))}
