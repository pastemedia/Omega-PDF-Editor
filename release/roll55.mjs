import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {nestStocks,sheets,cutSteps54} from '../impose.js'
const pt=72/25.4,d=new M.PDFDocument()
d.insertPage(-1,d.addPage([0,0,90*pt,100*pt],0,{},'0 0 0 rg 1 1 10 10 re f'))
const opt={mode:'nest',quantities:[5],margin:5,gap:0,bleed:0,rotate:false,roll:true}
const stocks=[{W:100,H:210,rate:20},{W:190,H:210,rate:2},{W:460,H:210}]
const [p]=nestStocks(d,opt,stocks.slice(0,1))
assert.deepEqual(p.lengths,[210,210,110])
assert.equal(p.total,530)
assert(Math.abs(p.cost-10.6)<1e-8)
const pdf=new M.PDFDocument(sheets(d,{...opt,W:p.W,H:p.H},p))
p.lengths.forEach((h,i)=>assert(Math.abs(pdf.loadPage(i).getBounds()[3]-h*pt)<.001))
assert.equal(cutSteps54(p).filter(x=>x.finished).length,5)
for(const roll of [true,false]){
 const plans=nestStocks(d,{...opt,roll,byCost:true},stocks)
 assert.equal(plans.length,2);assert.equal(plans[0].W,190)
 assert.equal(plans[0].cost,roll?.64:4)
}
assert.throws(()=>nestStocks(d,{...opt,byCost:true},stocks.slice(2)))
assert.throws(()=>nestStocks(d,{...opt,pair54:'split'},stocks))
pdf.destroy();d.destroy()
console.log('Panel lengths, PDF dimensions, cut sequence and material prices passed')
