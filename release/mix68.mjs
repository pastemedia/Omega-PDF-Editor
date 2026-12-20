import assert from 'node:assert/strict'
import * as M from 'mupdf'
import {offset62,fold64} from '../impose.js'
const d=new M.PDFDocument()
const opts={mode:'offset',W:720,H:520,margin:15,gutter:12,marks:true,bleed:0,inks:4,setup:20,copies:1000,limit:16,method:'sheetwise',scheme64:'mixed'}
assert.deepEqual(fold64(4).back,[4,1])
assert.deepEqual(fold64(4,true).back,[1,4])
for(let n=1;n<=67;n++){
 d.insertPage(-1,d.addPage([0,0,411,567],0,{},''))
 for(const rtl of [true,false]){
  const p=offset62(d,{...opts,rtl,rates63:[2,100,500]})
  assert.equal(p.blanks,(4-n%4)%4)
  const ids=[]
  let sheets=0
  for(let i=0;i<p.bins.length;i+=2){
   const t=p.info[i].section
   const pages=p.bins.slice(i,i+2).flatMap(bin=>bin.slice(0,t.size/2).map(r=>r.i))
   ids.push(...pages.filter(x=>x>=0).sort((a,b)=>a-b))
   assert.equal(p.info[i].first,ids.length-pages.filter(x=>x>=0).length+1)
   sheets+=Math.ceil(opts.copies/t.yieldPerSheet)
  }
  assert.deepEqual(ids,Array.from({length:n},(_,i)=>i))
  assert.equal(p.run.stock,sheets+40*p.sections)
  assert.equal(p.run.total,2*p.run.stock+800*p.sections+sheets)
  if(n===19){
   assert.equal(p.run.stock,1330)
   assert.equal(p.run.label,'1 × 16pp + 1 × 4pp')
   assert.equal(offset62(d,{...opts,scheme64:'16pp'}).run.stock,2080)
  }
 }
}
d.destroy()
console.log('134 signature plans passed')
