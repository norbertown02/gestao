import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/useAuth'
import { IconPlus, IconCalendar, IconClock, IconList, IconColumns, IconSearch, IconX, IconFileTypePdf } from '@tabler/icons-react'
import './CommercialFollowups.css'
import {actionsOf,pendingOf} from '../lib/commercialFollowupModel'
import {renderCommercialReport} from '../lib/commercialFollowupPdf'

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
const newAction=()=>({id:crypto.randomUUID(),title:'',due_date:localDay(1),status:'Pendente',note:''})
const actionStatuses=['Pendente','Concluída','Cancelada']
function fromRow(row) { return Object.fromEntries(fields.map(k=>[k,row[k] ?? (k==='farm_id'?null:'')])) }
export default function CommercialFollowups() {
 const {user}=useAuth()
 const [rows,setRows]=useState([]),[owners,setOwners]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[saving,setSaving]=useState(false)
 const [country,setCountry]=useState('BR'),[view,setView]=useState('list'),[search,setSearch]=useState(''),[status,setStatus]=useState('active'),[owner,setOwner]=useState('all'),[deadline,setDeadline]=useState('all')
 const [draft,setDraft]=useState(null),[selected,setSelected]=useState(null),[farmQuery,setFarmQuery]=useState(''),[farms,setFarms]=useState([]),[farmError,setFarmError]=useState('')
 const [exporting,setExporting]=useState(false)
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
 const overdue=r=>pendingOf(r).some(a=>a.due_date<today)
 const upcoming=r=>pendingOf(r).some(a=>a.due_date>=today&&a.due_date<=nextWeek)
 const displayed=scoped.filter(r=>{
   const s=search.trim().toLocaleLowerCase('pt-BR')
   return (!s||[r.title,r.partner,r.context,...actionsOf(r).flatMap(a=>[a.title,a.note])].some(v=>String(v||'').toLocaleLowerCase('pt-BR').includes(s))) &&
   (status==='all'||status==='active'&&!closed(r)||r.stage===status) &&
   (owner==='all'||r.owner_id===(owner==='mine'?user.id:owner)) &&
   (deadline==='all'||deadline==='overdue'&&overdue(r)||deadline==='week'&&upcoming(r))
 }).sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999')||b.updated_at.localeCompare(a.updated_at))
 function open(row) {setSelected(row||null);setDraft(row?{...fromRow(row),actions:actionsOf(row).map(a=>({...a,id:a.id.startsWith('legacy-')?crypto.randomUUID():a.id}))}:{...blank(user.id,country==='all'?'BR':country),actions:[newAction()]});setFarmQuery('');setError('')}
 function patch(k,v){setDraft(d=>({...d,[k]:v,...(k==='country_code'?{farm_id:null}:{})}))}
 function editAction(id,k,v){setDraft(d=>({...d,actions:d.actions.map(a=>a.id===id?{...a,[k]:v}:a)}))}
 function removeNewAction(id){setDraft(d=>({...d,actions:d.actions.filter(a=>a.id!==id)}))}
 const existingAction=id=>selected?.actions?.some(a=>a.id===id)||Boolean(selected&&!Array.isArray(selected.actions)&&actionsOf(selected).length&&draft?.actions?.[0]?.id===id)
 async function exportReport(){if(exporting)return;setExporting(true);setError('');try{await renderCommercialReport({rows,owners,today})}catch(e){setError('Não foi possível gerar o relatório: '+e.message)}finally{setExporting(false)}}
 async function save(e){
   e.preventDefault();if(saving)return
   setSaving(true);setError('')
   try{
     const actions=draft.actions.map(a=>({...a,title:a.title.trim(),note:(a.note||'').trim()}))
     if(actions.some(a=>!a.title||!a.due_date))throw new Error('Preencha o título e o prazo de cada ação.')
     const pending=actions.filter(a=>a.status==='Pendente').sort((a,b)=>a.due_date.localeCompare(b.due_date))
     const payload={...draft,actions,title:draft.title.trim(),partner:draft.partner.trim(),next_action:pending[0]?.title||'',outcome:draft.outcome.trim(),due_date:pending[0]?.due_date||null,potential_brl:draft.potential_brl===''?null:Number(draft.potential_brl)}
     if(!payload.title||!payload.partner||(closed(payload)&&!payload.outcome))throw new Error('Preencha o título, cliente e, ao encerrar, o resultado final.')
     if(closed(payload)&&pending.length)throw new Error('Conclua ou cancele todas as ações pendentes antes de encerrar o negócio.')
     const q=selected?supabase.from('commercial_followups').update(payload).eq('id',selected.id).eq('updated_at',selected.updated_at):supabase.from('commercial_followups').insert(payload)
     const {data,error:e}=await q.select('id').single()
     if(e||!data)throw new Error(e?.message||'O assunto foi alterado por outro usuário. Reabra para atualizar.')
     setDraft(null);setSelected(null);await load()
   }catch(e){setError('Não foi possível salvar: '+e.message)}finally{setSaving(false)}
 }
 function metric(label,value,action){return <button type="button" className="cf-metric" onClick={action}><small>{label}</small><strong>{value}</strong></button>}
 function card(r,a=null){const pending=pendingOf(r);const first=a||pending[0];return <button key={a?r.id+'-'+a.id:r.id} type="button" className={'cf-item'+(overdue(r)?' cf-overdue':'')} onClick={()=>open(r)}>
   <div className="cf-item-head"><strong>{r.title}</strong><span className="cf-tag">{r.stage}</span></div>
   <small>{r.partner} · {r.category}{r.restricted?' · Restrito':''}</small>
   <p>{closed(r)?r.outcome:first?.title||'Sem próxima ação pendente'}</p>
   <div className="cf-item-foot"><span>{ownerName(r.owner_id)}</span><span className={first?.due_date<today?'cf-danger':''}>{first?.due_date<today?'Vencido · ':''}{dateLabel(first?.due_date)}</span></div>
   <div className="cf-item-foot"><span>{r.priority} · {pending.length} pendência(s)</span>{r.potential_brl!=null&&<span>{money(r.potential_brl)}</span>}</div>
 </button>}
 const agenda=displayed.flatMap(r=>pendingOf(r).filter(a=>deadline==='all'||deadline==='overdue'&&a.due_date<today||deadline==='week'&&a.due_date>=today&&a.due_date<=nextWeek).map(a=>({r,a}))).sort((x,y)=>x.a.due_date.localeCompare(y.a.due_date))
 return <section className="cf-page">
   <header className="cf-header"><div><span className="cf-eyebrow">COMERCIAL / RELACIONAMENTO</span><h1>Acompanhamento comercial</h1><p>Negociações, compromissos e próximas ações — sem depender de uma cotação.</p></div><div className="cf-header-actions"><button className="cf-secondary" onClick={exportReport} disabled={loading||exporting} title="Exportar todos os negócios abertos visíveis, de todas as operações"><IconFileTypePdf size={19}/>{exporting?'Gerando PDF…':'PDF de todos em aberto'}</button><button className="cf-primary" onClick={()=>open(null)}><IconPlus size={18}/> Novo assunto</button></div></header>
   <div className="cf-country">{[['BR','Brasil'],['AO','Angola'],['OUTRO','Outros'],['all','Todos']].map(([k,v])=><button key={k} className={country===k?'cf-active':''} onClick={()=>setCountry(k)}>{v}</button>)}</div>
   <div className="cf-metrics">{metric('Em andamento',active.length,()=>{setStatus('active');setDeadline('all')})}{metric('Prazos vencidos',active.flatMap(pendingOf).filter(a=>a.due_date<today).length,()=>{setStatus('active');setDeadline('overdue')})}{metric('Próximos 7 dias',active.flatMap(pendingOf).filter(a=>a.due_date>=today&&a.due_date<=nextWeek).length,()=>{setStatus('active');setDeadline('week')})}{metric('Potencial informado',money(active.reduce((s,r)=>s+Number(r.potential_brl||0),0)),()=>{setStatus('active');setDeadline('all')})}</div>
   <div className="cf-toolbar">
    <label className="cf-search"><IconSearch size={18}/><input aria-label="Buscar assuntos" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar assunto ou cliente"/></label>
    <select aria-label="Etapa" value={status} onChange={e=>setStatus(e.target.value)}><option value="active">Em aberto e andamento</option><option value="all">Todas as etapas</option>{stages.map(s=><option key={s}>{s}</option>)}</select>
    <select aria-label="Responsável" value={owner} onChange={e=>setOwner(e.target.value)}><option value="all">Todos responsáveis</option><option value="mine">Minhas pendências</option>{owners.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
    <select aria-label="Prazo" value={deadline} onChange={e=>setDeadline(e.target.value)}><option value="all">Todos os prazos</option><option value="overdue">Vencidos</option><option value="week">Próximos 7 dias</option></select>
    <div className="cf-switch"><button title="Lista" aria-label="Lista" className={view==='list'?'cf-active':''} onClick={()=>setView('list')}><IconList size={19}/></button><button title="Kanban" aria-label="Kanban" className={view==='board'?'cf-active':''} onClick={()=>{setView('board');setStatus('all')}}><IconColumns size={19}/></button><button title="Agenda" aria-label="Agenda" className={view==='agenda'?'cf-active':''} onClick={()=>{setView('agenda');setStatus('active')}}><IconCalendar size={19}/></button></div>
   </div>
   {error&&!draft&&<div role="alert" className="cf-alert">{error} <button onClick={load}>Tentar novamente</button></div>}
   {loading?<div className="cf-empty">Carregando acompanhamentos…</div>:!displayed.length?<div className="cf-empty"><IconClock size={30}/><h3>{rows.length?'Nenhum assunto nos filtros':'Nenhum acompanhamento cadastrado'}</h3><p>{rows.length?'Altere os filtros para consultar outros assuntos.':'Cadastre uma conversa, parceria ou negociação e defina a próxima ação.'}</p><button className="cf-primary" onClick={()=>open(null)}>Novo acompanhamento</button></div>:view==='board'?<div className="cf-board">{stages.map(s=><section key={s}><h3>{s} <span>{displayed.filter(r=>r.stage===s).length}</span></h3>{displayed.filter(r=>r.stage===s).map(r=>card(r))}</section>)}</div>:view==='agenda'?<div className="cf-agenda">{!agenda.length&&<div className="cf-empty">Nenhum prazo pendente nos filtros.</div>}{[...new Set(agenda.map(x=>x.a.due_date))].map(day=><section key={day}><h3>{dateLabel(day)} · {agenda.filter(x=>x.a.due_date===day).length} ação(ões)</h3><div className="cf-list">{agenda.filter(x=>x.a.due_date===day).map(({r,a})=>card(r,a))}</div></section>)}</div>:<div className="cf-list">{displayed.map(r=>card(r))}</div>}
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
     {closed(draft)&&<label>Resultado ou motivo da perda *<textarea required rows={3} value={draft.outcome} onChange={e=>patch('outcome',e.target.value)}/></label>}
     <section className="cf-action-section"><div className="cf-action-head"><div><h3>Situações e prazos</h3><small>Adicione quantas ações precisar. Conclua ou cancele cada uma separadamente.</small></div><button type="button" className="cf-secondary" onClick={()=>setDraft(d=>({...d,actions:[...d.actions,newAction()]}))}><IconPlus size={16}/> Adicionar</button></div>
     {!draft.actions.length&&<p className="cf-action-empty">Nenhuma ação registrada. Você pode incluir uma quando houver um próximo compromisso.</p>}
     {draft.actions.map((a,i)=><article className="cf-action" key={a.id}><div className="cf-action-head"><strong>Ação {i+1}</strong>{!existingAction(a.id)&&<button type="button" className="cf-small" onClick={()=>removeNewAction(a.id)}>Remover</button>}<span className={'cf-tag'+(a.status==='Pendente'&&a.due_date<today?' cf-danger':'')}>{a.status==='Pendente'&&a.due_date<today?'Vencida':a.status}</span></div><label>Situação / ação *<input required maxLength={300} value={a.title} onChange={e=>editAction(a.id,'title',e.target.value)} placeholder="Ex.: Receber retorno do cliente"/></label><div className="cf-fields"><label>Prazo *<input required type="date" value={a.due_date} onChange={e=>editAction(a.id,'due_date',e.target.value)}/></label><label>Status da ação<select value={a.status} onChange={e=>editAction(a.id,'status',e.target.value)}>{actionStatuses.map(s=><option key={s}>{s}</option>)}</select></label></div><label>Observações / resultado<textarea rows={2} maxLength={10000} value={a.note||''} onChange={e=>editAction(a.id,'note',e.target.value)} placeholder="Detalhes da situação, evolução ou motivo de cancelamento"/></label></article>)}</section>
     <label>Potencial estimado em reais (opcional)<input type="number" min="0" step="0.01" value={draft.potential_brl} onChange={e=>patch('potential_brl',e.target.value)} placeholder="R$ 0,00"/></label>
     <label className="cf-check"><input type="checkbox" checked={draft.restricted} onChange={e=>patch('restricted',e.target.checked)}/> Restringir à gestão geral, criador e responsável</label>
     <label>{selected?'Nova atualização no histórico':'Observação inicial'}<textarea rows={3} value={draft.update_note} onChange={e=>patch('update_note',e.target.value)} placeholder="Registre a conversa e os combinados"/></label>
     <button type="submit" className="cf-primary" disabled={saving}>{saving?'Salvando…':'Salvar acompanhamento'}</button>
    </form>
    {selected&&<section className="cf-history"><h3>Histórico</h3>{[...(selected.history||[])].reverse().map((h,i)=><article key={i}><small>{new Date(h.at).toLocaleString('pt-BR')} · {ownerName(h.by)}</small><strong>{h.stage}</strong>{h.note&&<p>{h.note}</p>}{Array.isArray(h.actions)?h.actions.map(a=><p key={a.id}>{a.status} · {dateLabel(a.due_date)} · {a.title}{a.note?' — '+a.note:''}</p>):h.next_action&&<p>Próxima ação: {h.next_action} · {dateLabel(h.due_date)}</p>}{h.outcome&&<p>Resultado: {h.outcome}</p>}</article>)}</section>}
   </aside></div>}
 </section>
}
