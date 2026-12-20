import assert from 'node:assert/strict'
import * as M from 'mupdf'
import {offset62,stocks72} from '../impose.js'
const d=new M.PDFDocument()
for(let i=0;i<16;i++)d.insertPage(-1,d.addPage([0,0,411,567],0,{},''))
const base={mode:'offset',W:720,H:520,margin:15,gutter:12,marks:true,bleed:0,inks:4,setup:20,copies:1000,limit:16,method:'sheetwise',scheme64:'auto',rates63:[2,100,2000],colour70:new Set([0]),black71:200}
const extra=[{W:640,H:450,price:1.5},{W:1000,H:700,price:3.8}]
for(const scheme64 of ['auto','mixed','16pp',''])for(const rates63 of [base.rates63,null]){
 const o={...base,scheme64,rates63}
 const rows=stocks72(d,o,extra,true)
 assert.equal(rows.length,6)
 const ok=rows.filter(r=>!r.error)
 for(const [i,r] of ok.entries()){
  const {run}=offset62(d,{...o,W:r.W,H:r.H,rates63:rates63?[r.price,100,2000]:null})
  assert.equal(run.stock,r.stock)
  assert.equal(run.total,r.total)
  assert.equal(run.cmyk,r.cmyk)
  const key=rates63?'total':'area'
  if(i)assert.ok(ok[i-1][key]<=r[key])
 }
}
assert.equal(stocks72(d,base,extra,true)[0].total,3430)
assert.ok(stocks72(d,base,[{W:90,H:90,price:1}],true).at(-1).error)
assert.equal(stocks72(d,base,[{W:520,H:720,price:2}],true).length,2)
assert.throws(()=>stocks72(d,base,[{W:520,H:720,price:3}],true))
d.destroy()
