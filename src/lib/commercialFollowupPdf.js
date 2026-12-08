import {jsPDF} from 'jspdf'
import {autoTable} from 'jspdf-autotable'
import {reportModel,pendingOf,actionsOf,dateLabel,localDay,countryNames,stages,dueState} from './commercialFollowupModel.js'
const BLACK=[28,24,21], ORANGE=[232,119,34], INK=[35,32,29], GREY=[115,107,99], LINE=[230,223,215], PAPER=[248,245,241], RED=[193,49,42]
const brl=v=>v==null?'Não informado':Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const shortMonth=m=>new Date(Number(m.slice(0,4)),Number(m.slice(5))-1,1).toLocaleDateString('pt-BR',{month:'long',year:'numeric'})
async function logo(){if(typeof Image==='undefined'||typeof document==='undefined')return null;try{const img=new Image();img.src=new URL('../assets/logo-nutrialle.png',import.meta.url).href;await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);return {src:c.toDataURL('image/png'),ratio:c.width/c.height}}catch{return null}}
export async function renderCommercialReport({rows,owners,today=localDay(),saveFile=true}){
 const model=reportModel(rows,owners,today),doc=new jsPDF({unit:'mm',format:'a4',compress:true,putOnlyUsedFonts:true}),brand=await logo()
 const txt=(v,x,y,size=9,color=INK,bold=false,align='left')=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(...color);doc.text(String(v),x,y,{align})}
 function header(label){doc.setFillColor(...BLACK);doc.rect(0,0,210,24,'F');if(brand){const w=Math.min(65,15*brand.ratio);doc.addImage(brand.src,'PNG',14,4+(15-w/brand.ratio)/2,w,w/brand.ratio)}else txt('NUTRIALLE',14,15,17,[255,255,255],true);txt('GESTÃO COMERCIAL',196,11,10,[255,255,255],true,'right');txt('RELATÓRIO INTERNO',196,17,7,[225,216,207],false,'right');doc.setFillColor(...ORANGE);doc.rect(0,24,210,.8,'F');txt(label,14,34,12,INK,true);txt('Emissão: '+dateLabel(today),196,34,8,GREY,false,'right')}
 function table(head,body,label,startY=40,columns={}){autoTable(doc,{startY,margin:{top:40,bottom:20,left:14,right:14},head:[head],body,theme:'grid',styles:{font:'helvetica',fontSize:8.5,cellPadding:3,lineColor:LINE,lineWidth:.15,overflow:'linebreak',valign:'top'},headStyles:{fillColor:BLACK,textColor:255,fontStyle:'bold'},alternateRowStyles:{fillColor:PAPER},columnStyles:columns,didDrawPage:()=>header(label)})}
 doc.setProperties({title:'Acompanhamento comercial - '+dateLabel(today),author:'Nutrialle Nutrição Animal'})
 header('01  Resumo executivo')
 txt('Todos os negócios abertos visíveis ao usuário, em todas as operações.',14,43,8.5,GREY)
 const cards=[['Negócios em aberto',model.open.length],['Ações pendentes',model.calendar.length],['Prazos vencidos',model.overdue],['Sem próxima ação',model.withoutAction]]
 cards.forEach(([l,v],i)=>{let x=14+i*46.5;doc.setFillColor(...PAPER);doc.setDrawColor(...LINE);doc.roundedRect(x,50,42.5,25,2,2,'FD');txt(v,x+4,62,20,i===2?RED:INK,true);txt(l,x+4,69,7.6,GREY)})
 txt('Negócios por etapa',14,86,11,INK,true)
 const counts=stages.slice(0,4).map(s=>[s,model.open.filter(r=>r.stage===s).length])
 counts.forEach(([s,n],i)=>{let y=95+i*10;txt(s,14,y,9);doc.setFillColor(...LINE);doc.roundedRect(84,y-3.2,94,4,1,1,'F');doc.setFillColor(...ORANGE);doc.rect(84,y-3.2,94*n/Math.max(1,model.open.length),4,'F');txt(n,196,y,9,INK,true,'right')})
 txt('Distribuição por responsável',14,141,11,INK,true)
 table(['Responsável','Negócios','Ações pendentes','Prazos vencidos'],model.groups.length?model.groups.map(g=>[g.name,g.rows.length,g.rows.reduce((s,r)=>s+pendingOf(r).length,0),g.rows.reduce((s,r)=>s+pendingOf(r).filter(a=>a.due_date<today).length,0)]):[['Nenhum negócio em aberto','0','0','0']],'01  Resumo executivo',146,{0:{cellWidth:80},1:{cellWidth:30},2:{cellWidth:36},3:{cellWidth:36}})
 if(model.open.length){
  doc.addPage()
  const body=[]
  for(const g of model.groups){body.push([{content:g.name+'  |  '+g.rows.length+' negócio(s)',colSpan:3,styles:{fillColor:[242,230,216],fontStyle:'bold',textColor:INK}}])
   let last=''
   for(const r of g.rows){
    if(r.stage!==last){body.push([{content:r.stage.toUpperCase(),colSpan:3,styles:{fillColor:PAPER,fontStyle:'bold',textColor:GREY}}]);last=r.stage}
    const lastNote=[...(r.history||[])].reverse().find(h=>h.note?.trim())?.note
    const all=actionsOf(r),pending=pendingOf(r)
    const moment=[r.context||'Contexto não informado.',lastNote?'Última atualização: '+lastNote:'',r.updated_at?'Atualizado em '+dateLabel(r.updated_at):''].filter(Boolean).join('\n\n')
    const next=pending.length?pending.map(a=>dateLabel(a.due_date)+' - '+dueState(a.due_date,today)+'\n'+a.title+(a.note?'\n'+a.note:'')).join('\n\n'):'Sem próxima ação pendente'
    body.push([r.title+'\n'+r.partner+'\n'+(countryNames[r.country_code]||r.country_code)+'\n'+r.category+'\nPrioridade: '+r.priority+'\nPotencial: '+brl(r.potential_brl),moment,next+'\n\nAções concluídas: '+all.filter(a=>a.status==='Concluída').length])
   }
  }
  table(['Negócio / cliente','Momento atual','Situações e prazos pendentes'],body,'02  Negócios por responsável e etapa',40,{0:{cellWidth:50},1:{cellWidth:62},2:{cellWidth:70}})
 }
 for(const m of model.months){
  doc.addPage();const label='03  Calendário | '+shortMonth(m);header(label)
  const year=Number(m.slice(0,4)),month=Number(m.slice(5,7))-1
  const start=(new Date(year,month,1).getDay()+6)%7,days=new Date(year,month+1,0).getDate(),entries=model.calendar.filter(a=>a.due_date.startsWith(m))
  const byDay={};for(const a of entries){const d=Number(a.due_date.slice(8,10));(byDay[d]??=[]).push(a)}
  const w=26,y=48;['SEG','TER','QUA','QUI','SEX','SÁB','DOM'].forEach((d,i)=>txt(d,14+i*w+w/2,y,8,GREY,true,'center'))
  const weeks=Math.ceil((start+days)/7)
  for(let i=0;i<weeks*7;i++){const day=i-start+1,x=14+(i%7)*w,yy=52+Math.floor(i/7)*12;const a=byDay[day]||[];doc.setDrawColor(...LINE);doc.setFillColor(...(a.length?PAPER:[255,255,255]));doc.rect(x,yy,w,12,'FD');if(day<1||day>days)continue;txt(day,x+2,yy+4.8,8,GREY,true);if(a.length)txt(a.length+(a.length>1?' ações':' ação'),x+2,yy+9.5,7.5,a.some(a=>a.state==='Vencido')?RED:ORANGE,true)}
  const endY=52+weeks*12+7;txt('Laranja: prazo atual/futuro  |  Vermelho: prazo vencido',14,endY,8,GREY)
  table(['Data / situação','Negócio / etapa','Responsável','Ação prevista'],entries.map(a=>[dateLabel(a.due_date)+'\n'+a.state,a.deal+'\n'+a.stage+'\n'+a.country,a.owner,a.title+(a.note?'\n'+a.note:'')]),label,endY+5,{0:{cellWidth:30},1:{cellWidth:52},2:{cellWidth:38},3:{cellWidth:62}})
 }
 if(!model.months.length){doc.addPage();header('03  Calendário');txt('Nenhum prazo pendente registrado.',14,45,10,GREY)}
 const pages=doc.getNumberOfPages()
 for(let i=1;i<=pages;i++){doc.setPage(i);doc.setDrawColor(...LINE);doc.line(14,279,196,279);txt('NUTRIALLE · NUTRIÇÃO ANIMAL | USO INTERNO',14,285,7,GREY,true);txt(i+' / '+pages,196,285,7,GREY,false,'right')}
 if(saveFile)doc.save('acompanhamento-comercial-'+today+'.pdf')
 return doc
}
