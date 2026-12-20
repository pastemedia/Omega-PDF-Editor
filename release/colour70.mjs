import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {offset62} from '../impose.js'
const d=new M.PDFDocument()
const base={mode:'offset',W:720,H:520,margin:15,gutter:12,marks:true,bleed:0,inks:4,setup:10,copies:501,limit:16,method:'sheetwise',rates63:[1,300,250]}
for(let n=1;n<=37;n++){
 d.insertPage(-1,d.addPage([0,0,200,260],0,{},''))
 for(const method of ['turn','tumble','sheetwise'])for(const scheme64 of method==='sheetwise'?['','4pp','8pp','16pp','32pp','mixed','auto']:['']){
  const colour70=new Set(Array.from({length:n},(_,i)=>i).filter(i=>(i*n+1)%7<2))
  const p=offset62(d,{...base,method,scheme64,colour70,rtl:n%2===0})
  const plates=p.bins.reduce((v,bin)=>v+(bin.some(r=>colour70.has(r.i))?4:1),0)
  assert.equal(p.run.plates,plates)
  assert.equal(p.run.costs[1],300*plates)
  for(const a of p.alternatives){
   const o=offset62(d,{...base,method:scheme64?method:a.key,scheme64:scheme64?a.key:'',colour70,rtl:n%2===0})
   assert.equal(o.run.plates,a.plates)
  }
 }
}
d.destroy()
console.log('333 colour plans with alternatives passed')
