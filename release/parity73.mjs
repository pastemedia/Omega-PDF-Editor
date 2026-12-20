import assert from 'node:assert/strict'
import * as M from 'mupdf'
import {stocks72,offset62} from '../impose.js'
const doc=new M.PDFDocument()
let compared=0
for(let n=1;n<=41;n++){
 doc.insertPage(-1,doc.addPage([0,0,411,567],0,{},''))
 if(![3,16,19,41].includes(n))continue
 const base={W:720,H:520,margin:15,gutter:12,marks:true,bleed:0,inks:2,setup:20,copies:503,limit:16,method:'sheetwise',rates63:[2,100,2000],colour70:new Set([0,n-1]),black71:200}
 for(const scheme64 of ['','auto','4pp','8pp','16pp','32pp','mixed']){
  for(const method of scheme64?['sheetwise']:['turn','tumble','sheetwise']){
   const opt={...base,scheme64,method,caliper63:scheme64?0:0.08,mill69:2,rtl:n%2===0}
   const rows=stocks72(doc,opt,[{W:640,H:450,price:1.5},{W:1000,H:700,price:3.8}],true)
   for(const row of rows){
    const full=()=>offset62(doc,{...opt,W:row.W,H:row.H,rates63:[row.price,100,2000]})
    if(row.error)assert.throws(full,e=>e.message===row.error)
    else{
     const {run,blanks}=full()
     assert.equal(blanks,row.blanks)
     for(const key of ['total','stock','plates','impressions','cmyk','k'])assert.equal(run[key],row[key])
    }
    compared++
   }
  }
 }
}
doc.destroy()
console.log(compared,'sheet estimates compared against full layout')
