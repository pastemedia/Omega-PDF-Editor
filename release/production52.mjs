import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {layout,sheets,partnerSlot,swapSlots,outputSides,sheetCSV} from '../impose.js'
const d=new M.PDFDocument()
for(let i=0;i<26;i++)d.insertPage(-1,d.addPage([0,0,120,90],0,{},'0 0 0 rg 10 12 '+(i+1)+' 12 re f'))
const base={mode:'grid',trim:null,bleed:0,marks:true,paired:true,cols:3,rows:2,W:210,H:297,waste:5,copies:3,grip:12,bar:true}
for(const mode of ['grid','stack','repeat'])for(const pairOrder of ['alternate','split','common'])for(const duplexFlip of ['long','short'])for(const landscape of [true,false]){
 const o={...base,mode,pairOrder,duplexFlip,...(landscape?{W:297,H:210}:{})}
 const p=layout(d,o)
 assert.equal(partnerSlot(p,0),(landscape===(duplexFlip==='long'))?3:2)
 const fronts=p.sides.filter((_,i)=>i%2===0)
 assert.equal(p.good,fronts.length*p.passes)
 if(mode!=='repeat'){
  const items=(mode==='stack'?fronts[0].flatMap((_,j)=>fronts.map(f=>f[j])):fronts.flat()).filter(x=>x>=0)
  assert.deepEqual(items,Array.from({length:pairOrder==='common'?25:13},(_,j)=>pairOrder==='alternate'?2*j:j))
 }
 assert(swapSlots(p,1,0,4))
 for(let i=0;i<p.sides.length;i+=2)p.sides[i].forEach((id,j)=>{
  const expected=id<0?-1:pairOrder==='common'?25:pairOrder==='split'?id+13:id+1
  assert.equal(p.sides[i+1][partnerSlot(p,j)],expected)
 })
 assert.match(sheetCSV(p,o),/2,1,Back/)
}
for(const o of [base,{...base,book:true,mode:'book',paired:false,signature:8,creep:1,duplexFlip:'short'}]){
 const p=layout(d,o)
 const full=M.Document.openDocument(sheets(d,o,p,true),'application/pdf')
 const render=(doc,i)=>{
  const page=doc.loadPage(i),pm=page.toPixmap(M.Matrix.scale(.5,.5),M.ColorSpace.DeviceRGB,false)
  const bytes=pm.getPixels().slice();pm.destroy();page.destroy();return bytes
 }
 for(const part of ['proof','front','back','reverse']){
  const ids=outputSides(p,part,3)
  const pdf=M.Document.openDocument(sheets(d,o,p,true,ids),'application/pdf')
  assert.equal(pdf.countPages(),ids.length)
  ids.forEach((k,i)=>assert.deepEqual(render(pdf,i),render(full,k)))
  pdf.destroy()
 }
 full.destroy()
}
const labels={...base,mode:'labels',paired:false,ids:[4,0,3],packing:'quantities',quantities:[12,0,37],shape:'rect',itemW:55,itemH:45,fit:'cover',margin:6,spacing:3,dots:true}
const plan=layout(d,labels)
assert.deepEqual(plan.sides.flat(),[...Array(12).fill(0),...Array(37).fill(2)])
assert.throws(()=>layout(d,{...labels,quantities:[0,0,0]}))
assert.throws(()=>layout(d,{...labels,quantities:[1,2]}))
d.destroy()
console.log('36 duplex combinations, linked swaps, proof and split PDF renders, and label quantities passed')
