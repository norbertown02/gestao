import {jsPDF} from 'jspdf'
import {autoTable} from 'jspdf-autotable'
import {dateBR,isoLocal,reportMetrics,outcomeLabel,OUTCOMES} from './storeVisitModel.js'
const BLACK=[18,17,15],ORANGE=[232,101,30],INK=[34,32,29],GREY=[105,98,91],LINE=[229,224,218],PAPER=[248,246,243]
async function logo(){if(typeof Image==='undefined'||typeof document==='undefined')return null;try{const img=new Image();img.src=new URL('../assets/logo-nutrialle.png',import.meta.url).href;await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);return {src:c.toDataURL('image/png'),ratio:c.width/c.height}}catch{return null}}
const pct=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%'
export async function renderStoreVisitReport({store,start,end,rows,saveFile=true,issuedAt=isoLocal()}){
 if(!rows.length)throw Error('Selecione ao menos uma visita.')
 const doc=new jsPDF({unit:'mm',format:'a4',compress:true,putOnlyUsedFonts:true}),brand=await logo(),sum=reportMetrics(rows,issuedAt)
 const txt=(v,x,y,size=9,color=INK,bold=false,align='left')=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(...color);doc.text(String(v),x,y,{align})}
 function wrap(v,w,size=9,bold=false){doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);return doc.splitTextToSize(String(v),w)}
 function header(){doc.setFillColor(...BLACK);doc.rect(0,0,210,24,'F');if(brand){const w=Math.min(66,15*brand.ratio);doc.addImage(brand.src,'PNG',14,4+(15-w/brand.ratio)/2,w,w/brand.ratio)}else txt('NUTRIALLE',14,15,17,[255,255,255],true)
 txt('RELATÓRIO DE VISITAS',196,11,10,[255,255,255],true,'right');txt('ACOMPANHAMENTO DE PARCEIROS',196,17,7,[225,216,207],false,'right');doc.setFillColor(...ORANGE);doc.rect(0,24,210,.7,'F')
 txt('LOJA PARCEIRA',14,32,7,ORANGE,true);wrap(store.name||'Loja',182,12,true).slice(0,2).forEach((s,i)=>txt(s,14,38+i*5,12,INK,true));txt('Período: '+dateBR(start)+' a '+dateBR(end),14,50,8,GREY);txt('Emissão: '+dateBR(issuedAt),196,50,8,GREY,false,'right');doc.setDrawColor(...LINE);doc.line(14,54,196,54)
 }
 function section(title,y){txt(title,14,y,10,INK,true);doc.setFillColor(...ORANGE);doc.rect(14,y+2,12,.7,'F')}
 function donut(cx,cy,r){
  let angle=-Math.PI/2
  for(const o of sum.counts){if(!o.count)continue;const end=angle+2*Math.PI*o.count/sum.visits;const steps=Math.max(1,Math.ceil((end-angle)/(.045)));const path=[];let px=cx,py=cy
   for(let i=0;i<=steps;i++){const a=angle+(end-angle)*i/steps,x=cx+r*Math.cos(a),y=cy+r*Math.sin(a);path.push([x-px,y-py]);px=x;py=y}path.push([cx-px,cy-py]);doc.setFillColor(...o.color);doc.lines(path,cx,cy,[1,1],'F',true);angle=end
  }
  doc.setFillColor(255,255,255);doc.circle(cx,cy,r*.56,'F');txt(sum.visits,cx,cy+1,19,INK,true,'center');txt('visitas',cx,cy+7,8,GREY,false,'center')
 }
 header();doc.setProperties({title:'Relatório de visitas - '+store.name,author:'Nutrialle Nutrição Animal'})
 section('01  RESUMO EXECUTIVO',63)
 const cards=[['Visitas realizadas',sum.visits],['Propriedades atendidas',sum.farms],['Responsáveis envolvidos',sum.staff],['Visitas positivas',pct(sum.positivePct)]]
 cards.forEach(([label,value],i)=>{const x=14+i*46.5;doc.setFillColor(...PAPER);doc.setDrawColor(...LINE);doc.roundedRect(x,69,42.5,26,2,2,'FD');txt(value,x+4,81,19,INK,true);wrap(label,35,7.5).slice(0,2).forEach((l,j)=>txt(l,x+4,87+j*3.6,7.5,GREY))})
 section('02  RESULTADO DAS VISITAS',105)
 donut(43,137,23)
 sum.counts.forEach((o,i)=>{const y=121+i*12;doc.setFillColor(...o.color);doc.roundedRect(78,y-3,3.5,3.5,.7,.7,'F');txt(o.label,84,y,9,INK);txt(o.count+'  |  '+pct(100*o.count/sum.visits),196,y,9,INK,true,'right')})
 txt('Classificação registrada pela equipe; não representa pesquisa de satisfação.',14,168,7.5,GREY)
 section('03  OBJETIVOS DOS ATENDIMENTOS',181)
 const top=sum.objectives.slice(0,6);if(sum.objectives.length>6)top.push({label:'Outros objetivos',count:sum.objectives.slice(6).reduce((n,r)=>n+r.count,0)})
 top.forEach((o,i)=>{const y=190+i*8.4;const label=wrap(o.label,76,7.5).slice(0,2);label.forEach((l,j)=>txt(l,14,y-((label.length-1)*1.4)+j*3,7.5));doc.setFillColor(238,233,228);doc.roundedRect(94,y-3.2,79,3.6,1,1,'F');doc.setFillColor(...ORANGE);doc.rect(94,y-3.2,79*o.count/sum.visits,3.6,'F');txt(o.count+'  |  '+pct(100*o.count/sum.visits),196,y,8,INK,true,'right')})
 const yy=253;doc.setFillColor(...PAPER);doc.roundedRect(14,yy,182,15,2,2,'F');txt('Observações incluídas: '+sum.observations+' de '+sum.visits,18,yy+6,8.5,INK,true);txt('Retornos futuros registrados: '+sum.upcoming.length,18,yy+11,8,GREY)
 doc.addPage()
 const common={margin:{top:65,bottom:24,left:14,right:14},theme:'grid',styles:{font:'helvetica',fontSize:8.5,cellPadding:3,lineColor:LINE,lineWidth:.15,overflow:'linebreak',valign:'top'},headStyles:{fillColor:BLACK,textColor:255,fontStyle:'bold'},rowPageBreak:'avoid'}
 const body=rows.map(r=>[
  r.farm+(r.city?'\n'+r.city:'')+'\n'+dateBR(r.date),
  r.seller,
  r.purpose+'\n\nResultado: '+outcomeLabel(r.outcome)+'\nRetorno: '+(r.nextVisit?dateBR(r.nextVisit):'Não informado'),
  r.summary||'Sem observação compartilhada.'
 ])
 autoTable(doc,{...common,startY:65,head:[['Propriedade / data','Responsável','Objetivo / resultado','Observações da visita']],body,columnStyles:{0:{cellWidth:42,fontStyle:'bold'},1:{cellWidth:30},2:{cellWidth:48},3:{cellWidth:62}},didParseCell:({section,row,column,cell})=>{if(section==='body'&&column.index===2){const o=OUTCOMES.find(x=>x.key===rows[row.index]?.outcome);if(o)cell.styles.textColor=o.color}},didDrawPage:()=>{header();section('04  DETALHAMENTO DOS ATENDIMENTOS',60)}})
 let y=(doc.lastAutoTable?.finalY||65)+12
 if(y+30>273){doc.addPage();header();y=63}
 section('05  PRÓXIMOS ATENDIMENTOS',y)
 if(sum.upcoming.length){
 txt('Datas de retorno registradas nas visitas selecionadas.',14,y+7,8.5,GREY)
 const initialPage=doc.getNumberOfPages()
 autoTable(doc,{...common,startY:y+13,margin:{...common.margin,top:76},head:[['Retorno previsto','Propriedade / município','Responsável da visita']],body:sum.upcoming.map(r=>[dateBR(r.date),r.farm+(r.city?' / '+r.city:''),r.seller]),columnStyles:{0:{cellWidth:32},1:{cellWidth:100},2:{cellWidth:50}},didDrawPage:()=>{if(doc.getNumberOfPages()>initialPage){header();section('05  PRÓXIMOS ATENDIMENTOS',63);txt('Datas de retorno registradas nas visitas selecionadas.',14,70,8.5,GREY)}}})
 }else{txt('Nenhum retorno futuro registrado nas visitas selecionadas.',14,y+10,9,GREY)}
 const pages=doc.getNumberOfPages();for(let i=1;i<=pages;i++){doc.setPage(i);doc.setDrawColor(...LINE);doc.line(14,277,196,277);txt('NUTRIALLE · NUTRIÇÃO ANIMAL',14,283,7,GREY,true);txt(i+' / '+pages,196,283,7,GREY,false,'right');txt('Carteira vinculada à loja na data da emissão. Retornos são previsões, não confirmação de agenda.',14,288,6.5,GREY)}
 if(saveFile){const name=String(store.name||'loja').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/gi,'-').toLowerCase().slice(0,70);doc.save('visitas-'+name+'-'+start+'-'+end+'.pdf')}
 return doc
}
