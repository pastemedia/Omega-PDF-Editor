// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from 'mupdf'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {documentChecks} from '../preflight.js'
import {profile} from '../proof.js'
import {exportTIFF} from '../tiff.js'
const bytes=new Uint8Array(fs.readFileSync(process.argv[2]||'/usr/share/color/icc/ghostscript/default_cmyk.icc'))
const doc=new M.PDFDocument()
doc.insertPage(-1,doc.addPage([0,0,101,99],0,{},'0 1 0 0 k 0 0 50 50 re f'))
const target=profile(bytes,'Test')
let checked=false
await exportTIFF(doc,[0],'proof',72,(_,data)=>{
 const view=new DataView(data.buffer,data.byteOffset)
 const n=view.getUint16(8,true)
 for(let i=10;i<10+n*12;i+=12){
  if(view.getUint16(i,true)!==34675)continue
  const pos=view.getUint32(i+8,true)
  assert.equal(view.getUint32(i+4,true),bytes.length)
  assert.deepEqual(data.slice(pos,pos+bytes.length),bytes)
  checked=true
 }
},()=>{},{mode:'cmyk',rip:true,target})
assert.ok(checked)
target.space.destroy()
for(const invalid of [false,true]){
 const copy=bytes.slice()
 if(invalid)new DataView(copy.buffer).setUint32(136,copy.length+1)
 const intent={S:'GTS_PDFX',OutputConditionIdentifier:doc.newString('Test'),DestOutputProfile:doc.addStream(copy,{N:4})}
 doc.getTrailer().get('Root').put('OutputIntents',[intent])
 const messages=[]
 documentChecks(doc,(...row)=>messages.push(row),{target:bytes})
 assert.equal(messages.some(row=>row[1]==='ICC profile'),invalid)
 assert.equal(messages.some(row=>row[1]==='ICC comparison'),!invalid)
}
doc.destroy()
