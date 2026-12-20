import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {nestStocks,sheets,cutGuides} from '../impose.js'
const src=new M.PDFDocument()
src.insertPage(-1,src.addPage([0,0,100,100],0,{},'1 0 0 rg 5 5 m 50 90 l 85 5 l h f'))
const white={name:'White',kind:'white',tint:100,threshold:50,offset:-.15}
const varnish={...white,name:'Varnish',kind:'varnish',offset:0}
for(const roll of [false,true]){
 const opt={mode:'nest',contour:true,detail58:true,quantities:[10],roll,W:127,H:100,rotate:true,step59:45,gap:3,margin:8,dots56:true,offset57:1,bleed:0}
 const [plan]=nestStocks(src,opt,[opt])
 for(const mode of ['art','white','varnish','combined','cut']){
  const docs=[false,true].map(mirror61=>{
   const o={...opt,mirror61}
   if(mode==='combined')o.inks60=[white,varnish]
   if(mode==='white'||mode==='varnish'){o.only60=true;o.inks60=[mode==='white'?white:varnish]}
   return new M.PDFDocument(mode==='cut'?cutGuides(o,plan):sheets(src,o,plan))
  })
  for(let i=0;i<plan.sheetCount;i++){
   const pics=docs.map(d=>d.loadPage(i).toPixmap(M.Matrix.scale(2,2),M.ColorSpace.DeviceRGB,false))
   const [l,r]=pics.map(p=>p.getPixels()),w=pics[0].getWidth()
   let delta=0,changed=0
   for(let j=0;j<l.length;j++){
    const pixel=Math.floor(j/3)%w
    delta+=Math.abs(l[j]-r[j+(w-1-2*pixel)*3])
    changed+=Math.abs(l[j]-r[j])
   }
   assert(delta/l.length<1&&changed>delta)
   pics.forEach(p=>p.destroy())
  }
  docs.forEach(d=>d.destroy())
 }
}
src.destroy()
console.log('Mirrored sheets, rolls, standalone inks, artwork, combined plates and cutting passed')
