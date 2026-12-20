// Exercise the actual 4.75 GB raster path without storing the entire file.
import * as M from 'mupdf'
import {exportTIFF} from '../tiff.js'
import assert from 'node:assert/strict'
const d=new M.PDFDocument()
d.insertPage(-1,d.addPage([0,0,110,10],0,{},'1 0 0 rg 0 0 55 10 re f 0 0 1 rg 55 0 55 10 re f'))
let length=0,last,finished=false
const sink={
 async begin(){return true},
 async write(data){
  if(data.length>100000){
   assert.equal(data[0],255)
   assert.equal(data.at(-1),255)
  }
  length+=data.length
  last=data
 },
 async finish(header,big){
  assert.ok(big)
  const head=new DataView(header.buffer),dir=new DataView(last.buffer)
  assert.equal(head.getUint16(2,true),43)
  const base=length-last.length,ifd=Number(head.getBigUint64(8,true))-base
  const n=Number(dir.getBigUint64(ifd,true)),tags=new Map()
  for(let i=0;i<n;i++){
   const p=ifd+8+i*20
   tags.set(dir.getUint16(p,true),{count:Number(dir.getBigUint64(p+4,true)),offset:Number(dir.getBigUint64(p+12,true))-base})
  }
  const offsets=tags.get(273),sizes=tags.get(279)
  let end=16
  for(let i=0;i<offsets.count;i++){
   assert.equal(Number(dir.getBigUint64(offsets.offset+i*8,true)),end)
   end+=dir.getUint32(sizes.offset+i*4,true)
  }
  assert.equal(end,base)
  assert.equal(end-16,132000*12000*3)
  console.log(length,offsets.count)
  finished=true
 },
 async abort(){}
}
await exportTIFF(d,[0],'large',100,null,()=>{},{size:{width:1320,height:120,fit:'stretch'},compressed:false,sink})
assert.ok(finished)
d.destroy()
