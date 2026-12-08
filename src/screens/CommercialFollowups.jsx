import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/useAuth'
import { IconPlus, IconCalendar, IconClock, IconList, IconColumns, IconSearch, IconX } from '@tabler/icons-react'
import './CommercialFollowups.css'

const stages = ['Em aberto','Em andamento','Aguardando terceiros','Em decisão','Concluído','Perdido']
const types = ['Prospecção','Negociação comercial','Parceria estratégica','Desenvolvimento de produto','Teste de produto','Expansão de carteira','Renovação de contrato','Outros']
const priorities = ['Baixa','Normal','Alta','Urgente']
const countryNames = { BR:'Brasil', AO:'Angola', OUTRO:'Outros países' }
const money = v => Number(v || 0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const closed = r => ['Concluído','Perdido'].includes(r.stage)
const dateLabel = d => d ? d.slice(0,10).split('-').reverse().join('/') : 'Sem prazo'
function localDay(offset=0) { const d=new Date(); d.setDate(d.getDate()+offset); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-') }
function blank(uid,country='BR') { return {title:'',partner:'',farm_id:null,country_code:country,category:'Negociação comercial',context:'',stage:'Em aberto',priority:'Normal',owner_id:uid,next_action:'',due_date:localDay(1),potential_brl:'',restricted:false,outcome:'',update_note:''} }
const fields=Object.keys(blank(''))
function fromRow(row) { return Object.fromEntries(fields.map(k=>[k,row[k] ?? (k==='farm_id'?null:'')])) }
export default function CommercialFollowups() {
 const {user}=useAuth()
 const [rows,setRows]=useState([]),[owners,setOwners]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[saving,setSaving]=useState(false)
 const [country,setCountry]=useState('BR'),[view,setView]=useState('list'),[search,setSearch]=useState(''),[status,setStatus]=useState('active'),[owner,setOwner]=useState('all'),[deadline,setDeadline]=useState('all')
 const [draft,setDraft]=useState(null),[selected,setSelected]=useState(null),[farmQuery,setFarmQuery]=useState(''),[farms,setFarms]=useState([]),[farmError,setFarmError]=useState('')
 const today=localDay(), nextWeek=localDay(7)
 async function load() {
   setLoading(true);setError('')
   try {
     const all=[]
     for(let start=0;;start+=500){
       const {data,error:e}=await supabase.from('commercial_followups').select('*').order('id').range(start,start+499)
       if(e) throw e
       all.push(...data); if(data.length<500) break
     }
     const {data:p,error:e}=await supabase.from('profiles').select('id,name,role').eq('active',true).in('role',['admin','gestor','gestor_comercial']).order('name')
     if(e) throw e
     setRows(all);setOwners(p||[]);return all
   } catch(e){setError('Não foi possível carregar os acompanhamentos: '+e.message);return null} finally{setLoading(false)}
 }
 useEffect(()=>{load()},[])
 useEffect(()=>{
   let active=true
   setFarms([]);setFarmError('')
   if(!draft || farmQuery.trim().length<2) return
   const t=setTimeout(async()=>{
     let q=supabase.from('farms').select('id,name,city,state,country_code').ilike('name','%'+farmQuery.trim().replace(/[%_]/g,'')+'%').order('name').limit(25)
     q=draft.country_code==='BR'?q.or('country_code.eq.BR,country_code.is.null'):q.eq('country_code',draft.country_code)
     const {data,error:e}=await q
     if(active){setFarms(data||[]);if(e)setFarmError('Não foi possível consultar clientes.')}
   },250)
   return ()=>{active=false;clearTimeout(t)}
 },[farmQuery,draft?.country_code,!!draft])
 const ownerName=id=>owners.find(p=>p.id===id)?.name || (id===user.id?user.name:'Responsável indisponível')
 const scoped=useMemo(()=>rows.filter(r=>country==='all'||r.country_code===country),[rows,country])
 const active=scoped.filter(r=>!closed(r))
 const overdue=r=>!closed(r)&&r.due_date&&r.due_date<today
 const upcoming=r=>!closed(r)&&r.due_date>=today&&r.due_date<=nextWeek
 const displayed=scoped.filter(r=>{
   const s=search.trim().toLocaleLowerCase('pt-BR')
   return (!s||[r.title,r.partner,r.context,r.next_action].some(v=>String(v||'').toLocaleLowerCase('pt-BR').includes(s))) &&
   (status==='all'||status==='active'&&!closed(r)||r.stage===status) &&
   (owner==='all'||r.owner_id===(owner==='mine'?user.id:owner)) &&
   (deadline==='all'||deadline==='overdue'&&overdue(r)||deadline==='week'&&upcoming(r))
 }).sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999')||b.updated_at.localeCompare(a.updated_at))
 function open(row) {setSelected(row||null);setDraft(row?fromRow(row):blank(user.id,country==='all'?'BR':country));setFarmQuery('');setError('')}
 function patch(k,v){setDraft(d=>({...d,[k]:v,...(k==='country_code'?{farm_id:null}:{})}))}
 async function save(e){
   e.preventDefault();if(saving)return
   setSaving(true);setError('')
   try{
     const payload={...draft,title:draft.title.trim(),partner:draft.partner.trim(),next_action:draft.next_action.trim(),outcome:draft.outcome.trim(),due_date:draft.due_date||null,potential_brl:draft.potential_brl===''?null:Number(draft.potential_brl)}
     if(!payload.title||!payload.partner||(!closed(payload)&&(!payload.due_date||!payload.next_action))||(closed(payload)&&!payload.outcome))throw new Error('Preencha os campos obrigatórios, incluindo a próxima ação e prazo ou o resultado final.')
     const q=selected?supabase.from('commercial_followups').update(payload).eq('id',selected.id).eq('updated_at',selected.updated_at):supabase.from('commercial_followups').insert(payload)
     const {data,error:e}=await q.select('id').single()
     if(e||!data)throw new Error(e?.message||'O assunto foi alterado por outro usuário. Reabra para atualizar.')
     setDraft(null);setSelected(null);await load()
   }catch(e){setError('Não foi possível salvar: '+e.message)}finally{setSaving(false)}
 }
 function metric(label,value,action){return <button type="button" className="cf-metric" onClick={action}><small>{label}</small><strong>{value}</strong></button>}
 function card(r){return <button key={r.id} type="button" className={'cf-item'+(overdue(r)?' cf-overdue':'')} onClick={()=>open(r)}>
   <div className="cf-item-head"><strong>{r.title}</strong><span className="cf-tag">{r.stage}</span></div>
   <small>{r.partner} · {r.category}{r.restricted?' · Restrito':''}</small>
   <p>{closed(r)?r.outcome:r.next_action}</p>
   <div className="cf-item-foot"><span>{ownerName(r.owner_id)}</span><span className={overdue(r)?'cf-danger':''}>{overdue(r)?'Vencido · ':''}{dateLabel(r.due_date)}</span></div>
   <div className="cf-item-foot"><span>{r.priority}</span>{r.potential_brl!=null&&<span>{money(r.potential_brl)}</span>}</div>
 </button>}
 return <section className="cf-page">
   <header className="cf-header"><div><span className="cf-eyebrow">COMERCIAL / RELACIONAMENTO</span><h1>Acompanhamento comercial</h1><p>Negociações, compromissos e próximas ações — sem depender de uma cotação.</p></div><button className="cf-primary" onClick={()=>open(null)}><IconPlus size={18}/> Novo assunto</button></header>
   <div className="cf-country">{[['BR','Brasil'],['AO','Angola'],['OUTRO','Outros'],['all','Todos']].map(([k,v])=><button key={k} className={country===k?'cf-active':''} onClick={()=>setCountry(k)}>{v}</button>)}</div>
   <div className="cf-metrics">{metric('Em andamento',active.length,()=>{setStatus('active');setDeadline('all')})}{metric('Prazos vencidos',active.filter(overdue).length,()=>{setStatus('active');setDeadline('overdue')})}{metric('Próximos 7 dias',active.filter(upcoming).length,()=>{setStatus('active');setDeadline('week')})}{metric('Potencial informado',money(active.reduce((s,r)=>s+Number(r.potential_brl||0),0)),()=>{setStatus('active');setDeadline('all')})}</div>
   <div className="cf-toolbar">
    <label className="cf-search"><IconSearch size={18}/><input aria-label="Buscar assuntos" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar assunto ou cliente"/></label>
    <select aria-label="Etapa" value={status} onChange={e=>setStatus(e.target.value)}><option value="active">Em aberto e andamento</option><option value="all">Todas as etapas</option>{stages.map(s=><option key={s}>{s}</option>)}</select>
    <select aria-label="Responsável" value={owner} onChange={e=>setOwner(e.target.value)}><option value="all">Todos responsáveis</option><option value="mine">Minhas pendências</option>{owners.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
    <select aria-label="Prazo" value={deadline} onChange={e=>setDeadline(e.target.value)}><option value="all">Todos os prazos</option><option value="overdue">Vencidos</option><option value="week">Próximos 7 dias</option></select>
    <div className="cf-switch"><button title="Lista" aria-label="Lista" className={view==='list'?'cf-active':''} onClick={()=>setView('list')}><IconList size={19}/></button><button title="Kanban" aria-label="Kanban" className={view==='board'?'cf-active':''} onClick={()=>{setView('board');setStatus('all')}}><IconColumns size={19}/></button><button title="Agenda" aria-label="Agenda" className={view==='agenda'?'cf-active':''} onClick={()=>{setView('agenda');setStatus('active')}}><IconCalendar size={19}/></button></div>
   </div>
   {error&&!draft&&<div role="alert" className="cf-alert">{error} <button onClick={load}>Tentar novamente</button></div>}
   {loading?<div className="cf-empty">Carregando acompanhamentos…</div>:!displayed.length?<div className="cf-empty"><IconClock size={30}/><h3>{rows.length?'Nenhum assunto nos filtros':'Nenhum acompanhamento cadastrado'}</h3><p>{rows.length?'Altere os filtros para consultar outros assuntos.':'Cadastre uma conversa, parceria ou negociação e defina a próxima ação.'}</p><button className="cf-primary" onClick={()=>open(null)}>Novo acompanhamento</button></div>:view==='board'?<div className="cf-board">{stages.map(s=><section key={s}><h3>{s} <span>{displayed.filter(r=>r.stage===s).length}</span></h3>{displayed.filter(r=>r.stage===s).map(card)}</section>)}</div>:view==='agenda'?<div className="cf-agenda">{[...new Set(displayed.map(r=>r.due_date||''))].map(day=><section key={day}><h3>{dateLabel(day)}</h3><div className="cf-list">{displayed.filter(r=>(r.due_date||'')===day).map(card)}</div></section>)}</div>:<div className="cf-list">{displayed.map(card)}</div>}
   {draft&&<div className="cf-overlay" onClick={()=>{if(!saving){setDraft(null);setError('')}}}><aside className="cf-drawer" role="dialog" aria-modal="true" aria-label="Editar acompanhamento" onClick={e=>e.stopPropagation()}>
    <div className="cf-drawer-head"><div><span className="cf-eyebrow">ACOMPANHAMENTO</span><h2>{selected?'Editar assunto':'Novo assunto comercial'}</h2></div><button aria-label="Fechar" onClick={()=>{setDraft(null);setError('')}} disabled={saving}><IconX size={22}/></button></div>
    <form onSubmit={save}>
     {error&&<div role="alert" className="cf-alert">{error}</div>}
     <label>Título *<input required maxLength={200} value={draft.title} onChange={e=>patch('title',e.target.value)} placeholder="Ex.: Nova parceria de distribuição"/></label>
     <div className="cf-fields"><label>Operação<select value={draft.country_code} onChange={e=>{patch('country_code',e.target.value);setFarmQuery('')}}>{Object.entries(countryNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Tipo<select value={draft.category} onChange={e=>patch('category',e.target.value)}>{types.map(s=><option key={s}>{s}</option>)}</select></label></div>
     <label>Cliente ou parceiro *<input required maxLength={200} value={draft.partner} onChange={e=>setDraft(d=>({...d,partner:e.target.value,farm_id:null}))} placeholder="Nome do parceiro ou cliente"/></label>
     <label>Vincular cliente cadastrado (opcional)<input value={farmQuery} onChange={e=>setFarmQuery(e.target.value)} placeholder={draft.farm_id?'Cliente vinculado — buscar outro':'Digite pelo menos 2 caracteres'}/></label>
     {farmError&&<small>{farmError}</small>}{farms.length>0&&<div className="cf-results">{farms.map(f=><button type="button" key={f.id} onClick={()=>{setDraft(d=>({...d,farm_id:f.id,partner:f.name}));setFarmQuery('');setFarms([])}}>{f.name} · {f.city||''} {f.state||''}</button>)}</div>}
     {draft.farm_id&&<small>Cliente vinculado <button type="button" onClick={()=>patch('farm_id',null)}>Desvincular</button></small>}
     <label>Contexto<textarea rows={3} value={draft.context} onChange={e=>patch('context',e.target.value)} placeholder="O que está sendo discutido?"/></label>
     <div className="cf-fields"><label>Responsável *<select required value={draft.owner_id} onChange={e=>patch('owner_id',e.target.value)}>{!owners.some(p=>p.id===draft.owner_id)&&<option value={draft.owner_id}>{ownerName(draft.owner_id)}</option>}{owners.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Prioridade<select value={draft.priority} onChange={e=>patch('priority',e.target.value)}>{priorities.map(s=><option key={s}>{s}</option>)}</select></label></div>
     <label>Etapa<select value={draft.stage} onChange={e=>patch('stage',e.target.value)}>{stages.map(s=><option key={s}>{s}</option>)}</select></label>
     {closed(draft)?<label>Resultado ou motivo da perda *<textarea required rows={3} value={draft.outcome} onChange={e=>patch('outcome',e.target.value)}/></label>:<><label>Próxima ação *<input required value={draft.next_action} onChange={e=>patch('next_action',e.target.value)} placeholder="Ex.: Retornar com condições comerciais"/></label><label>Prazo *<input required type="date" value={draft.due_date} onChange={e=>patch('due_date',e.target.value)}/></label></>}
     <label>Potencial estimado em reais (opcional)<input type="number" min="0" step="0.01" value={draft.potential_brl} onChange={e=>patch('potential_brl',e.target.value)} placeholder="R$ 0,00"/></label>
     <label className="cf-check"><input type="checkbox" checked={draft.restricted} onChange={e=>patch('restricted',e.target.checked)}/> Restringir à gestão geral, criador e responsável</label>
     <label>{selected?'Nova atualização no histórico':'Observação inicial'}<textarea rows={3} value={draft.update_note} onChange={e=>patch('update_note',e.target.value)} placeholder="Registre a conversa e os combinados"/></label>
     <button type="submit" className="cf-primary" disabled={saving}>{saving?'Salvando…':'Salvar acompanhamento'}</button>
    </form>
    {selected&&<section className="cf-history"><h3>Histórico</h3>{[...(selected.history||[])].reverse().map((h,i)=><article key={i}><small>{new Date(h.at).toLocaleString('pt-BR')} · {ownerName(h.by)}</small><strong>{h.stage}</strong>{h.note&&<p>{h.note}</p>}{h.next_action&&<p>Próxima ação: {h.next_action} · {dateLabel(h.due_date)}</p>}{h.outcome&&<p>Resultado: {h.outcome}</p>}</article>)}</section>}
   </aside></div>}
 </section>
}
