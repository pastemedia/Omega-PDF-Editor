import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {nestStocks,cutGuides,sheets} from '../impose.js'
const src=new M.PDFDocument()
src.insertPage(-1,src.addPage([0,0,100,100],0,{},'10 10 m 90 10 l 90 90 l 60 90 l 60 60 l 40 60 l 40 90 l 10 90 l h 20 20 10 10 re f*'))
const base={W:210,H:297,mode:'nest',contour:true,detail58:true,margin:5,gap:2,bleed:0,rotate:true,quantities:[10]}
for(const holes58 of [true,false])for(const smooth58 of [0,.05,.15])for(const offset57 of [0,1,3]){
 const opt={...base,holes58,smooth58,offset57}
 const [plan]=nestStocks(src,opt,[opt])
 const loops=plan.bins[0][0].loops
 assert.equal(loops.length,holes58&&offset57<2?2:1)
 if(!offset57){
  assert.equal(loops.at(-1).length,8)
  assert.equal(plan.pages[0].trace.area,holes58?5700:5800)
 }
 const pdf=new M.PDFDocument(cutGuides(opt,plan)),print=new M.PDFDocument(sheets(src,opt,plan))
 assert.equal(pdf.countPages(),print.countPages())
 pdf.destroy();print.destroy()
}
src.destroy()
console.log('18 concave and hole cases passed')
