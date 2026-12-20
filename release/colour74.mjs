import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {simulate} from '../colour.js'
import {openInput} from '../import.js'
const d=new M.PDFDocument()
for(const content of ['0 0 100 100 re f','1 0 0 0 k 0 0 100 100 re f','0 g 0 0 100 100 re f']){
 d.insertPage(-1,d.addPage([0,0,100,100],0,{},content))
}
const cv={getContext:()=>({createImageData:(w,h)=>({data:new Uint8Array(w*h*4)}),putImageData(){}})}
const before=d.countObjects()
d.saveToBuffer=()=>{throw Error('Unexpected full document save')}
for(const i of [0,1,2]){
 const planes=simulate(d,i,cv)
 assert.deepEqual(planes.map(a=>a[Math.floor(a.length/2)]),i===1?[0,255,255,255]:[255,255,255,0])
}
assert.equal(d.countObjects(),before)
const page=d.loadPage(0),pm=page.toPixmap(M.Matrix.identity,M.ColorSpace.DeviceRGB,false)
const png=pm.asPNG()
pm.destroy();page.destroy();d.destroy()
const imported=openInput(png,'test.png')
const p=imported.loadPage(0),pix=p.toPixmap(M.Matrix.identity,M.ColorSpace.DeviceRGB,false)
assert.equal(pix.getPixels()[0],0)
pix.destroy();p.destroy();imported.destroy()
console.log('Default black, process cyan, explicit gray, isolated simulation and image import passed')
