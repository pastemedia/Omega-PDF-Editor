import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {nestStocks,sheets,cutGuides} from '../impose.js'
const pt=72/25.4,src=new M.PDFDocument()
for(const d of [40,40,30,30,50,50]){
 const side=d*pt
 const p=src.addPage([0,0,side+20,side+20],0,{},'1 0 0 rg 0 0 300 300 re f')
 p.put('TrimBox',[10,10,10+side,10+side]);src.insertPage(-1,p)
}
for(const roll of [false,true])for(const pair54 of roll?['']:['','alternate'])for(const gap of [0,2])for(const bleed of [0,2]){
 const opt={mode:'nest',circle:true,roll,pair54,gap,bleed,margin:7,marks:false,dots56:true,quantities:pair54?[46,10,16]:[40,6,8,2,12,4],W:210,H:297}
 const [plan]=nestStocks(src,opt,[opt])
 const pdf=new M.PDFDocument(sheets(src,opt,plan)),cuts=new M.PDFDocument(cutGuides(opt,plan))
 assert.equal(cuts.countPages(),plan.sheetCount)
 assert.equal(pdf.countPages(),plan.bins.length)
 assert.equal(plan.bins.flat().length,pair54?144:72)
 for(const [i,bin] of plan.bins.entries()){
  const height=(plan.lengths?.[i]??297)*pt
  for(const [j,r] of bin.entries()){
   const edge=(7+bleed)*pt-.001
   assert(r.x>=edge&&r.y>=edge&&r.x+r.w<=210*pt-edge&&r.y+r.h<=height-edge)
   for(const q of bin.slice(0,j)){
    const delta=(r.w-q.w)/2
    assert(Math.hypot(r.x-q.x+delta,r.y-q.y+delta)>=(r.w+q.w)/2+(gap+2*bleed)*pt-.001)
   }
  }
 }
 cuts.destroy();pdf.destroy()
}
const opt={mode:'nest',gap:1,bleed:0,margin:5,quantities:[11,0,0,0,0,0],W:175,H:124}
const [grid]=nestStocks(src,opt,[opt])
const [round]=nestStocks(src,{...opt,circle:true},[opt])
assert.equal(grid.sheetCount,2);assert.equal(round.sheetCount,1)
console.log('12 circle jobs verified. Staggering fits 11 pieces on one sheet vs two.')
