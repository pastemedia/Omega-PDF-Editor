import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {cover65,sheets} from '../impose.js'
const pt=72/25.4
for(const rot of [0,90,180,270]){
 const d=new M.PDFDocument()
 for(const width of [148,148,10.5,306.5]){
  const w=(rot%180?210:width)*pt,h=(rot%180?width:210)*pt
  const p=d.addPage([0,0,w+20,h+20],rot,{},'0 0 1 rg 0 0 1000 1000 re f')
  p.put('TrimBox',[10,10,w+10,h+10]);d.insertPage(-1,p)
 }
 const base={mode:'cover',front:1,back:2,interior:199,caliper:.1,glue:.5,bleed:3,hinge:7}
 for(const opt of [base,{...base,rtl:true},{...base,spinePage:3},{...base,wrap:true,front:4}]){
  const plan=cover65(d,opt)
  assert.equal(plan.spine,10.5);assert(Math.abs(plan.W-312.5)<.001)
  const pdf=new M.PDFDocument(sheets(d,{...opt,W:plan.W,H:plan.H},plan,true))
  const page=pdf.loadPage(0),px=page.toPixmap(M.Matrix.identity,M.ColorSpace.DeviceRGB,false)
  assert.equal(px.getPixels()[(300*px.getWidth()+443)*3],plan.blank?255:0)
  for(const x of [3,420,470,880])assert.equal(px.getPixels()[(1*px.getWidth()+x)*3],0)
  px.destroy();page.destroy();pdf.destroy()
 }
 assert.throws(()=>cover65(d,{...base,bleed:5}))
 assert.throws(()=>cover65(d,{...base,measured:12,spinePage:3}))
 d.destroy()
}
console.log('16 cover layouts, bleed, spine and mismatch checks passed')
