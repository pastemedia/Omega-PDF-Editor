import assert from 'node:assert/strict'
import * as M from 'mupdf'
import {offset62} from '../impose.js'
const src=new M.PDFDocument(),pt=72/25.4
for(let i=0;i<37;i++)src.insertPage(-1,src.addPage([0,0,200,260],0,{},''))
const base={mode:'offset',W:720,H:520,margin:15,gutter:12,marks:true,bleed:0,inks:4,setup:10,copies:501,limit:16,method:'sheetwise',mill69:3,inset69:6,scheme64:'mixed'}
const close=(a,b)=>assert.ok(Math.abs(a-b)<.001)
for(const rtl of [true,false])for(const scheme64 of ['4pp','8pp','16pp','32pp','mixed']){
 const p=offset62(src,{...base,rtl,scheme64})
 for(const [i,bin] of p.bins.entries()){
  const t=p.info[i].section
  close(t.width/t.fold.cols,200+3*pt)
  for(let j=0;j<bin.length;j+=2){
   const a=bin[j],b=bin[j+1]
   close(a.fold69,b.fold69)
   close(b.x-a.x-a.w,6*pt)
   close(a.safe69,a.x+a.w-6*pt)
   close(b.safe69,b.x+6*pt)
   for(const r of [a,b]){
    close(r.w,200)
    if(r.i>=0)assert.equal(r.spine69===r.x,((r.i%2===0)!==rtl)!==(r.rot===180))
   }
  }
 }
}
const narrow={...base,W:175,scheme64:'4pp'}
assert.throws(()=>offset62(src,narrow),/does not fit/)
assert.ok(offset62(src,{...narrow,mill69:0}))
for(const mill69 of [-1,Infinity,NaN,100])assert.throws(()=>offset62(src,{...base,mill69}))
src.destroy()
console.log('Milling geometry and fit passed')
