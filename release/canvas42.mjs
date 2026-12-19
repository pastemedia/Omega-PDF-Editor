// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from '../node_modules/mupdf/dist/mupdf.js'
import {canvasModel,transformCanvas} from '../canvas42.js'
import assert from 'node:assert/strict'
for(const rotation of [0,90,180,270]){
 const d=new M.PDFDocument()
 const font=d.addObject({Type:'Font',Subtype:'Type1',BaseFont:'Helvetica',Encoding:'WinAnsiEncoding'})
 d.insertPage(-1,d.addPage([0,0,420,520],rotation,{Font:{F1:font}},'q 1.2 0 0 1.5 15 10 cm 50 70 75 45 re f Q BT /F1 18 Tf 60 270 Td (Single) Tj ET BT /F1 14 Tf 60 215 Td (Repeat) Tj ET BT /F1 14 Tf 60 190 Td (Repeat) Tj ET'))
 function read(){
  const page=d.loadPage(0)
  try{return canvasModel(d,0,page)}finally{page.destroy()}
 }
 for(const type of ['Path','Text']){
  const model=read()
  assert.equal(model.hits.length,2)
  const item=model.hits.find(i=>i.type===type),[x,y,r,b]=item.box,scale=type==='Text'?1:1.25
  transformCanvas(d,0,model,item,12,-7,scale)
  const [a,c,e,f]=read().hits.find(i=>i.type===type).box
  assert(Math.abs(a-x-12)<.01&&Math.abs(c-y+7)<.01)
  assert(Math.abs(e-a-(r-x)*scale)<.01&&Math.abs(f-c-(b-y)*scale)<.01)
 }
 d.destroy()
}
console.log('Canvas transforms and ambiguous text checks passed at all four page rotations.')
