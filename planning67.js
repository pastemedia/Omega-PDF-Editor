// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'

// Match complete sheets, including their backs. Keep full precision to avoid
// grouping similar-looking forms that have different registration.
export function compare67(plans,rates){
 const {click,setup,press,extra}=rates
 if(![click,setup,press,extra].every(x=>Number.isFinite(x)&&x>=0&&x<=1e9)||!Number.isInteger(extra))
  throw Error('Enter all four press rates. Use whole sheets for setup waste and zero to omit a charge.')
 const quotes=[]
 for(const p of plans){
  if(p.roll||p.cost==null)continue
  const sides=p.duplex?2:1,groups=new Map()
  for(let i=0;i<p.bins.length;i+=sides){
   const key=JSON.stringify(p.bins.slice(i,i+sides).map(bin=>bin.map(
    ({i,x,y,w,h,rot})=>[i,x,y,w,h,rot]).sort()))
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(1+i/sides)
  }
  const forms=groups.size*sides
  for(const method of ['Digital','Offset']){
   if(!p.methods.includes(method))continue
   const offset=method==='Offset',stock=p.sheetCount+(offset?extra*groups.size:0)
   const paper=p.cost*stock/p.sheetCount,make=offset?setup*forms:0
   const impressions=stock*sides,printing=impressions*(offset?press/1000:click)
   const total=Math.round((paper+make+printing)*100)/100
   if(!Number.isSafeInteger(Math.round(total*100)))throw Error('Check paper prices and press rates.')
   quotes.push({...p,quote:{method,forms,stock,impressions,paper,make,printing,total,rates,
    waste:100-p.usage*p.sheetCount/stock,runs:[...groups.values()]}})
  }
 }
 if(!quotes.length)throw Error('Select a press for at least one priced sheet that fits.')
 return quotes.sort((a,b)=>a.quote.total-b.quote.total||a.quote.waste-b.quote.waste||a.sheetCount-b.sheetCount)
}

export function ticket67(filename,p,opt){
 const q=p.quote,r=q.rates,money=n=>n.toFixed(2)
 const lines=[filename,'',q.method+'   /   '+p.W+' x '+p.H+' mm   /   '+(p.duplex?'Duplex '+opt.flip54:'Simplex'),
  p.count+' finished pieces   |   '+p.sheetCount+' net sheets   |   '+q.stock+' gross   |   '+q.waste.toFixed(2)+'% waste',
  q.forms+' distinct form sides   |   '+q.impressions+' impressions including setup',
  'Margin '+opt.margin+' mm   /   Gap '+opt.gap+' mm   /   Bleed '+opt.bleed+' mm'+(opt.mirror61?'   /   MIRRORED':''),
  '', 'ESTIMATE    /    All amounts in the entered currency',
  'Stock per sheet '+Number((p.cost/p.sheetCount).toPrecision(10)),
  q.method==='Digital'?'Click per side '+r.click:'Setup per side '+r.setup+'   /   Per 1000 impressions '+r.press+'   /   Spare sheets per layout '+r.extra,
  'Paper '+money(q.paper)+'   +   Setup '+money(q.make)+'   +   Printing '+money(q.printing),
  'TOTAL   '+money(q.total)+'   /   Per piece '+(q.total/p.count).toFixed(4),
  'Excludes finishing and tax. Confirm stock, gripper and plate limits before printing.',
  '', 'DESIGN QUANTITIES    /    '+(p.duplex?'Pair order '+opt.pair54:'Source page order')]
 opt.quantities.forEach((n,i)=>{if(n)lines.push('Design '+(i+1)+'     x '+n)})
 lines.push('', 'REPEAT GROUPS    /    Physical sheet numbers in the imposed file',
  'Print all sheets once OR repeat the first sheet of each group by its count.')
 q.runs.forEach((run,i)=>lines.push('Group '+(i+1)+'   x '+run.length+'    Sheets '+run.join(', ')))
 const rows=lines.flatMap(line=>line.replace(/[^ -~]/g,'?').match(/.{1,82}/g)||[''])
 const d=new M.PDFDocument(),font=new M.Font('Courier')
 try{
  const res={Font:{F:d.addSimpleFont(font)}}
  for(let i=0;i<rows.length;i+=43){
   const draw=(s,y,size=10)=>'BT /F '+size+' Tf 42 '+y+' Td ('+s.replace(/[()\\]/g,c=>'\\'+c)+') Tj ET\n'
   let stream='0.04 0.29 0.55 rg '+draw('OMEGA PRESS   /   JOB TICKET                     '+(1+i/43)+' of '+Math.ceil(rows.length/43),786,13)+'0.1 g '
   rows.slice(i,i+43).forEach((s,j)=>stream+=draw(s,748-j*16))
   d.insertPage(-1,d.addPage([0,0,595,842],0,res,stream))
  }
  const buf=d.saveToBuffer('compress')
  try{return buf.asUint8Array().slice()}finally{buf.destroy()}
 }finally{font.destroy();d.destroy()}
}
