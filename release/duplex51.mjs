import assert from 'node:assert/strict'
import * as M from 'mupdf'
import {layout,sheets,sheetCSV} from '../impose.js'
const d=new M.PDFDocument(),pt=72/25.4
for(let i=0;i<8;i++)d.insertPage(-1,d.addPage([0,0,90*pt,50*pt],0,{},'1 0 0 rg 5 8 22 11 re f'))
const base={mode:'repeat',paired:true,ids:[0,1,2,3],W:304.8,H:457.2,auto:true,trim:null,marks:true,bleed:0,grip:12,bar:true,marginLeft:8,marginRight:12,backShiftX:1,backShiftY:-1,copies:500,waste:5,duplexFlip:'short'}
const p=layout(d,base)
assert.equal(p.good,2*Math.ceil(500/(p.cols*p.rows)))
assert.equal(p.waste,Math.ceil(p.good*.05))
assert.throws(()=>layout(d,{...base,ids:[0,1,2]}),/pairs/)
assert.ok(Math.abs(2*p.mx+p.cols*p.w+(p.cols-1)*p.gap-base.W*pt)<.001)
assert.ok(Math.abs(2*p.my+p.rows*p.h+(p.rows-1)*p.gapY-base.H*pt)<.001)
assert.ok(p.my>=19*pt)
assert.match(sheetCSV(p,base),/2,1,Back,/)
const pixels=(bytes,i)=>{
 const pdf=M.Document.openDocument(bytes,'application/pdf')
 const page=pdf.loadPage(i),pix=page.toPixmap(M.Matrix.scale(.4,.4),M.ColorSpace.DeviceRGB,false)
 const data=pix.getPixels().slice()
 pix.destroy();page.destroy();pdf.destroy()
 return data
}
for(const o of [base,{...base,ids:[0,1,2,3,4,5,6,7],mode:'book',paired:false,book:true,signature:8,creep:1,collatingMarks:true}]){
 const plan=layout(d,o),full=sheets(d,o,plan,true)
 for(const i of [1,3]){
  const proof=sheets(d,o,{...plan,sides:[plan.sides[i]],previewStart:i},true)
  assert.deepEqual(pixels(proof,0),pixels(full,i))
 }
}
const labels=layout(d,{...base,mode:'labels',paired:false,shape:'rect',packing:'full',margin:5,spacing:3,itemW:35,itemH:25,dots:true,orientation:'auto',fit:'cover'})
assert.ok(labels.my>=9*pt)
for(const dot of labels.dots)assert.ok(dot.y-dot.r>=12*pt&&dot.y+dot.r<=(base.H-9)*pt)
d.destroy()
console.log('Paired stock, gripper, label guides and front/back preview checks passed')
