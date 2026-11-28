import {jsPDF} from 'jspdf'
import {autoTable} from 'jspdf-autotable'
import {dateBR,totals} from './storeVisitModel.js'
const BLACK=[18,17,15],ORANGE=[232,101,30],INK=[34,32,29],GREY=[105,98,91]
async function logo(){if(typeof Image==='undefined'||typeof document==='undefined')return null;try{const img=new Image();img.src=new URL('../assets/logo-nutrialle.png',import.meta.url).href;await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);return {src:c.toDataURL('image/png'),ratio:c.width/c.height}}catch{return null}}
export async function renderStoreVisitReport({store,start,end,rows,saveFile=true}){
 if(!rows.length)throw Error('Selecione ao menos uma visita.')
 const doc=new jsPDF({unit:'mm',format:'a4',compress:true,putOnlyUsedFonts:true}),brand=await logo(),sum=totals(rows)
 const txt=(v,x,y,size=9,color=INK,bold=false,align='left')=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(...color);doc.text(String(v),x,y,{align})}
 function header(){doc.setFillColor(...BLACK);doc.rect(0,0,210,24,'F');if(brand){const w=Math.min(66,15*brand.ratio);doc.addImage(brand.src,'PNG',14,4+(15-w/brand.ratio)/2,w,w/brand.ratio)}else txt('NUTRIALLE',14,15,17,[255,255,255],true)
 txt('RELATÓRIO DE VISITAS',196,11,10,[255,255,255],true,'right');txt('ACOMPANHAMENTO DE PARCEIROS',196,17,7,[225,216,207],false,'right');doc.setFillColor(...ORANGE);doc.rect(0,24,210,.7,'F')
 txt('LOJA PARCEIRA',14,32,7,ORANGE,true);doc.setFont('helvetica','bold');doc.setFontSize(12);const name=doc.splitTextToSize(store.name||'Loja',182).slice(0,2);name.forEach((s,i)=>txt(s,14,38+i*5,12,INK,true));txt('Período: '+dateBR(start)+' a '+dateBR(end),14,50,8,GREY)
 }
 doc.setProperties({title:'Relatório de visitas - '+store.name,author:'Nutrialle Nutrição Animal'})
 const body=[]
 let previous=null
 for(const r of rows){if(r.farmId!==previous){previous=r.farmId;body.push([{content:r.farm+(r.city?' | '+r.city:''),colSpan:3,styles:{fillColor:[245,241,236],textColor:INK,fontStyle:'bold',fontSize:9,cellPadding:3}}])}
 body.push([dateBR(r.date),r.seller,r.purpose])
 if(r.summary)body.push([{content:'Relato: '+r.summary,colSpan:3,styles:{fontSize:8,textColor:GREY,cellPadding:{top:2,right:3,bottom:4,left:3}}}])
 }
 autoTable(doc,{startY:67,margin:{top:55,bottom:24,left:14,right:14},head:[['Data da visita','Responsável Nutrialle','Objetivo da visita']],body,theme:'grid',styles:{font:'helvetica',fontSize:8.5,cellPadding:3,lineColor:[229,224,218],lineWidth:.15,overflow:'linebreak'},headStyles:{fillColor:BLACK,textColor:255,fontStyle:'bold'},columnStyles:{0:{cellWidth:29},1:{cellWidth:52},2:{cellWidth:101}},rowPageBreak:'avoid',didDrawPage:({pageNumber})=>{header();if(pageNumber===1){txt(sum.visits+' visitas realizadas  |  '+sum.farms+' propriedades atendidas',14,60,11,INK,true)}}})
 const pages=doc.getNumberOfPages();for(let i=1;i<=pages;i++){doc.setPage(i);doc.setDrawColor(222,216,210);doc.line(14,277,196,277);txt('NUTRIALLE · NUTRIÇÃO ANIMAL',14,283,7,GREY,true);txt(i+' / '+pages,196,283,7,GREY,false,'right');txt('Carteira vinculada à loja na data da emissão.',14,288,6.5,GREY)}
 if(saveFile){const name=String(store.name||'loja').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/gi,'-').toLowerCase().slice(0,70);doc.save('visitas-'+name+'-'+start+'-'+end+'.pdf')}
 return doc
}
