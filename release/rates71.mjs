import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {offset62} from '../impose.js'
const d=new M.PDFDocument()
for(let i=0;i<16;i++)d.insertPage(-1,d.addPage([0,0,411,567],0,{},''))
const base={mode:'offset',W:720,H:520,margin:15,gutter:12,marks:true,bleed:0,inks:4,setup:20,copies:1000,limit:16,method:'sheetwise',scheme64:'auto',rates63:[2,100,2000],colour70:new Set([0])}
assert.equal(offset62(d,base).run.key,'16pp')
const p=offset62(d,{...base,black71:200})
console.table(p.alternatives.map(({key,cmyk,k,total})=>({key,cmyk,k,total})))
assert.equal(p.run.key,'mixed')
assert.equal(p.run.total,3990)
for(const method of ['sheetwise','turn','tumble'])for(const scheme64 of method==='sheetwise'?['','auto','mixed','4pp','8pp','16pp']:['']){
 for(const black71 of [0,200,2000,4500])for(const colour70 of [new Set(),new Set([0,6,15]),new Set(Array.from({length:16},(_,i)=>i))]){
  const {run,info,duplex}=offset62(d,{...base,method,scheme64,black71,colour70})
  let c=0,k=0
  for(const v of info){
   const hits=(v.section?.passes??run.passes)*(duplex?1:2)
   if(v.ink70==='K')k+=hits
   else c+=hits
  }
  assert.deepEqual([run.cmyk,run.k,run.impressions],[c,k,c+k])
  assert.equal(run.costs[2],(c*2000+k*black71)/1000)
 }
}
for(const black71 of [-1,NaN,Infinity])assert.throws(()=>offset62(d,{...base,black71}))
d.destroy()
