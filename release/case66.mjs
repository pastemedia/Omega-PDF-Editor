import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {case66,sheets} from '../impose.js'
const pt=72/25.4,src=new M.PDFDocument()
for(const [w,h] of [[143,216],[143,216],[15.5,216],[353.5,252]]){
 const p=src.addPage([0,0,(w+6)*pt,(h+6)*pt],0,{},'0 0 1 rg 0 0 1200 1200 re f')
 p.put('TrimBox',[3*pt,3*pt,(w+3)*pt,(h+3)*pt]);src.insertPage(-1,p)
}
const o={mode:'cover',blockW:148,blockH:210,joint:8,turn:18,square:3,board:2.5,bleed:3,caliper:.1,glue:.5,interior:199,front:1,back:2,fill:[0,0,0,25]}
for(const opt of [o,{...o,template:true},{...o,rtl:true,spinePage:3},{...o,front:4,wrap:true}]){
 const p=case66(src,opt)
 assert.deepEqual(p.edges,[21,164,172,187.5,195.5,338.5])
 assert.equal(p.H,258);assert.equal(p.W,359.5)
 if(opt.rtl)assert.deepEqual(p.bins[0].slice().sort((a,b)=>a.x-b.x).map(r=>r.i),[0,2,1])
 const pdf=new M.PDFDocument(sheets(src,{...opt,W:p.W,H:p.H},p,true))
 assert.equal(pdf.countPages(),1);pdf.destroy()
}
assert.equal(case66(src,{...o,hollow:true}).spine,14.25)
assert.equal(case66(src,{...o,strip:12}).spine,12)
for(const bad of [{turn:2},{joint:0},{strip:-1},{front:3},{bleed:-2},{wrap:true,front:4,bleed:5}])assert.throws(()=>case66(src,{...o,...bad}))
src.destroy()
console.log('Case geometry, board placement, wrap, template and input checks passed')
