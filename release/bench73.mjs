import assert from 'node:assert/strict'
import * as M from 'mupdf'
import {stocks72} from '../impose.js'
const d=new M.PDFDocument()
for(let i=0;i<400;i++)d.insertPage(-1,d.addPage([0,0,210,280],0,{},''))
const o={W:720,H:520,margin:15,gutter:12,marks:true,bleed:0,inks:4,setup:20,copies:1000,limit:16,method:'sheetwise',scheme64:'auto',rates63:[2,100,2000],colour70:new Set([0,13,27,90,302]),black71:200}
let reads=0
const find=d.findPage.bind(d)
d.findPage=i=>{reads++;return find(i)}
const times=[]
for(let n=0;n<6;n++){
 reads=0
 const start=performance.now()
 const rows=stocks72(d,o,[{W:640,H:450,price:1.5},{W:1000,H:700,price:3.8}],true)
 assert.equal(reads,400)
 assert.deepEqual(rows.map(r=>r.total),[19415,20476,22614.2,23068,29612,31325])
 if(!n)console.log(rows.map(r=>r.total))
 else times.push(performance.now()-start)
}
console.log({reads,median:times.sort((a,b)=>a-b)[2]})
d.destroy()
