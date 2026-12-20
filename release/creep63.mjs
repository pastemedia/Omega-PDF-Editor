import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {offset62,sheets} from '../impose.js'
const pt=72/25.4
for(const rotation of [0,90,180,270]){
 const src=new M.PDFDocument()
 for(let i=0;i<37;i++){
  const p=src.addPage([0,0,300,300],rotation,{},'0 0 1 rg 10 10 280 280 re f')
  p.put('TrimBox',[20,20,280,280]);src.insertPage(-1,p)
 }
 const o={mode:'offset',W:450,H:300,method:'turn',copies:1000,inks:4,setup:20,margin:15,gutter:14,bleed:2,marks:true,limit:16,caliper63:.2,factor63:.75,rates63:[5,200,400]}
 for(const method of ['sheetwise','turn','tumble']){
  const opt={...o,method},p=offset62(src,opt)
  assert.equal(p.short63,false)
  assert(Math.abs(p.peak63-.45)<1e-6)
  assert.equal(p.sections,3)
  assert.equal(p.alternatives[0].total,23500)
  for(const [i,v] of p.info.entries()){
   assert(Math.abs(v.creep-(v.folio-1)*.15)<1e-6)
   p.bins[i].forEach((r,j)=>assert(Math.abs(r.shift63-v.creep*pt*(j%2?-1:1))<1e-6))
  }
  const out=new M.PDFDocument(sheets(src,opt,p,true));assert.equal(out.countPages(),p.run.forms);out.destroy()
 }
 assert.throws(()=>offset62(src,{...o,rates63:[-1,0,1]}))
 assert.throws(()=>offset62(src,{...o,caliper63:10}))
 src.destroy()
}
console.log('Four rotations, three press methods, creep resets, coverage and cost checks passed')
