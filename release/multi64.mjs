import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {offset62,sheets} from '../impose.js'
const d=new M.PDFDocument()
for(let i=0;i<37;i++)d.insertPage(-1,d.addPage([0,0,200,260],0,{},'0 0 1 rg 5 235 10 10 re f'))
const base={mode:'offset',W:720,H:520,margin:15,gutter:12,marks:true,bleed:0,inks:4,setup:10,copies:501,limit:16,method:'sheetwise'}
for(const rtl of [false,true])for(const size of [8,16,32]){
 const o={...base,rtl,scheme64:size+'pp'},p=offset62(d,o)
 assert.equal(p.sections,Math.ceil(37/size))
 assert.equal(p.run.plates,p.sections*8)
 const {cols,rows}=p.run.fold
 // Independently follow individual panels, tracking their layer number.
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  let i=x,j=y,layers=1,layer=0,top=true,up=true,width=cols,height=rows
  for(const axis of ({8:'yx',16:'xyx',32:'yxyx'})[size]){
   const left=rtl?width>2:width===2
   const moves=axis==='y'?j<height/2:left?i<width/2:i>=width/2
   if(moves){layer=layers-1-layer;top=!top;if(axis==='y')up=!up}
   else layer+=layers
   layers*=2
   if(axis==='y'){height/=2;j=moves?height-1-j:j-height}
   else{width/=2;i=left?(moves?width-1-i:i-width):(moves?2*width-1-i:i)}
  }
  const a=p.bins[0][y*cols+x],b=p.bins[1][y*cols+cols-1-x]
  assert.equal(a.i,2*layer+Number(!top));assert.equal(b.i,2*layer+Number(top))
  assert.equal(a.rot,up?0:180);assert.equal(a.rot,b.rot)
 }
 const out=new M.PDFDocument(sheets(d,o,p,true))
 assert.equal(out.countPages(),p.sections*2)
 for(let side=0;side<p.bins.length;side++){
  const pg=out.loadPage(side),pix=pg.toPixmap(M.Matrix.identity,M.ColorSpace.DeviceRGB,false)
  for(const r of p.bins[side]){
   const x=Math.floor(r.x+(r.rot?r.w-10:10)),y=Math.floor(r.y+(r.rot?r.h-20:20))
   assert.equal(pix.getPixels()[(y*pix.getWidth()+x)*3],r.i<0?255:0)
  }
  pix.destroy();pg.destroy()
 }
 out.destroy()
}
const auto=offset62(d,{...base,scheme64:'auto',rates63:[2,100,500]})
assert.equal(auto.run.total,Math.min(...auto.alternatives.map(a=>a.total)))
assert.throws(()=>offset62(d,{...base,scheme64:'32pp',W:200,H:200}))
d.destroy()
console.log('8/16/32 left and right folding, blank placement, PDF orientation and cost ranking passed')
