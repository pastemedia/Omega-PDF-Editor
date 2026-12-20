import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {nestStocks,sheets,cutGuides} from '../impose.js'
const src=new M.PDFDocument()
for(const rotation of [0,90,180,270]){
 src.insertPage(-1,src.addPage([0,0,210,190],rotation,{},'0 0 1 rg 20 50 m 50 20 l 185 155 l 155 185 l h 45 45 10 10 re f*'))
}
for(const roll of [true,false])for(const step59 of [360,180,90,45,30]){
 const opt={roll,step59,mode:'nest',W:210,H:297,quantities:[7,6,4,3],margin:6,gap:2,rotate:step59!==360,contour:true,detail58:true,holes58:true,offset57:0.5,bleed:0}
 const [plan]=nestStocks(src,opt,[opt])
 assert.equal(plan.bins.flat().length,20)
 const [base]=nestStocks(src,{...opt,rotate:false},[opt])
 assert(plan.paper<=base.paper+.01)
 const d=new M.PDFDocument(sheets(src,opt,plan)),cuts=new M.PDFDocument(cutGuides(opt,plan))
 assert.equal(d.countPages(),cuts.countPages())
 for(const [n,bin] of plan.bins.entries()){
  const p=d.loadPage(n),pix=p.toPixmap(M.Matrix.scale(2,2),M.ColorSpace.DeviceRGB,false)
  for(const r of bin){
   assert.equal(r.rot%step59,0)
   assert.equal(r.loops.length,2)
   for(const [k,path] of r.loops.entries()){
    const x=2*(r.x+path.reduce((a,v)=>a+v[0],0)/path.length)
    const y=2*(r.y+path.reduce((a,v)=>a+v[1],0)/path.length)
    const red=pix.getPixels()[3*(Math.floor(y)*pix.getWidth()+Math.floor(x))]
    assert.equal(red,k?0:255)
   }
  }
  pix.destroy();p.destroy()
 }
 d.destroy();cuts.destroy()
}
src.destroy()
console.log('Five rotation settings, sheet and roll, four PDF orientations passed')
