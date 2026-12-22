// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from 'mupdf'
import {exportTIFF} from '../tiff.js'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const doc=new M.PDFDocument()
doc.insertPage(-1,doc.addPage([0,0,600,360],0,{},'1 0 0 rg 0 0 300 360 re f 0 0 1 rg 300 0 300 360 re f'))
for(const mode of ['rgb','cmyk']){
 const opts={mode,rip:true,compressed:true,combined:true,size:{width:60,height:36,fit:'fit'}}
 let output
 await exportTIFF(doc,[0],mode,72,(name,data)=>{
  assert.equal(name,mode+'-p001.tif')
  output=Buffer.from(data)
 },()=>{},opts)
 assert.equal(output.readUInt16LE(2),42)
 assert.equal(output.readUInt32LE(4),8)
 assert.equal(output.readUInt16LE(8),mode==='rgb'?14:15)
 if(process.argv[2])fs.writeFileSync(process.argv[2]+'/'+mode+'.tif',output)
 let pos=0,files=0
 const sink={begin(){pos=0;return true},write(data){
  assert.ok(Buffer.from(data).equals(output.subarray(pos,pos+data.length)))
  pos+=data.length
 },finish(header,big){
  assert.equal(big,false)
  assert.equal(pos,output.length)
  assert.ok(output.subarray(0,16).equals(Buffer.from(header)))
  files++
 },abort(){}}
 await exportTIFF(doc,[0,0],mode,72,null,()=>{},{...opts,sink})
 assert.equal(files,2)
 console.log(mode,output.length)
}
await assert.rejects(exportTIFF(doc,[0],'test',72,null,()=>{},{rip:true,size:{width:1000,height:1000}}),/capacity/)
doc.destroy()
