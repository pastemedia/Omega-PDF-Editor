import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {offset62,sheets} from '../impose.js'
const d=new M.PDFDocument(),pt=72/25.4
for(let i=0;i<37;i++)d.insertPage(-1,d.addPage([0,0,145*pt,200*pt],0,{},'0 0 0 rg 15 15 30 30 re f'))
const base={mode:'offset',W:720,H:520,margin:15,gutter:12,marks:true,bleed:0,inks:4,setup:10,copies:501}
for(const rtl of [true,false])for(const method of ['sheetwise','turn','tumble'])for(const limit of [0,4,8,12,16,24,32]){
 const o={...base,method,rtl,limit},p=offset62(d,o)
 assert.equal(p.blanks,3);assert.equal(p.run.plates,method==='sheetwise'?80:40)
 assert.equal(p.run.net,1260);assert.equal(p.run.stock,1260+p.run.forms*10)
 const counts=Array(37).fill(0)
 for(let i=0;i<p.bins.length;i++){
  const side=p.bins[i],reverse=p.duplex?p.bins[i^1]:side
  for(const r of side){
   if(r.i>=0)counts[r.i]+=p.duplex?1:2
   const x=method==='tumble'?r.x:o.W*pt-r.x-r.w
   const y=method==='tumble'?o.H*pt-r.y-r.h:r.y
   const mate=reverse.find(a=>Math.abs(a.x-x)<.001&&Math.abs(a.y-y)<.001)
   assert(mate&&mate.reverse!==r.reverse)
   if(r.i>=0)assert.equal(mate.i,(r.i^1)>=37?-1:r.i^1)
   assert.equal(Math.abs(r.rot-mate.rot),method==='tumble'?180:0)
  }
 }
 assert(counts.every(n=>n===4))
 const pdf=new M.PDFDocument(sheets(d,o,p,true))
 assert.equal(pdf.countPages(),p.run.forms);pdf.destroy()
}
d.destroy()
console.log('42 offset layouts verified')
