import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {nestStocks,sheets} from '../impose.js'
const d=new M.PDFDocument()
d.insertPage(-1,d.addPage([0,0,100,100],0,{ExtGState:{Soft:{Type:'ExtGState',ca:.3}}},'10 10 40 80 re f /Soft gs 50 10 40 80 re f'))
const opt={mode:'nest',contour:true,detail58:true,quantities:[1],W:75,H:75,rotate:false,gap:2,margin:6,offset57:2,bleed:0}
const [plan]=nestStocks(d,opt,[opt])
const ink={name:'White',kind:'white',offset:0,tint:100,threshold:50}
function test(change){
 const bytes=sheets(d,{...opt,only60:true,inks60:[{...ink,...change}]},plan,true)
 const doc=new M.PDFDocument(bytes),p=doc.loadPage(0),pix=p.toPixmap(M.Matrix.scale(3,3),M.ColorSpace.DeviceRGB,false)
 try{
  const a=pix.getPixels();let area=0
  for(let i=0;i<a.length;i+=3)area+=255-a[i]
  return area
 }finally{pix.destroy();p.destroy();doc.destroy()}
}
const base=test({})
assert(base>0)
assert(test({offset:-1})<base&&test({offset:1})>base)
assert(test({threshold:15})>base*1.8)
assert(test({tint:45})<base)
assert.throws(()=>test({offset:4}))
assert.throws(()=>test({name:'Black'}))
assert.throws(()=>sheets(d,{...opt,inks60:[ink,ink]},plan,true),/distinct/)
d.destroy()
console.log('White choke, spread, opacity, tint and invalid spot names passed')
