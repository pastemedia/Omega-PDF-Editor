import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {nestStocks,sheets,cutGuides} from '../impose.js'
const pt=72/25.4,d=new M.PDFDocument()
for(const path of ['5 7 m 80 132 l 147 7 l h f','0 0 100 50 re f','30 5 m 120 80 l 100 110 l 5 100 l h f','0 0 155 145 re f',''])
 d.insertPage(-1,d.addPage([0,0,155,145],0,{},path))
const base={mode:'nest',contour:true,margin:7,bleed:0,offset57:1,gap:2,rotate:true,quantities:[17,6,9,0,0],W:210,H:297}
for(const roll of [true,false])for(const offset57 of [0,1,4])for(const gap of [0,3]){
 const opt={...base,roll,offset57,gap}
 const [plan]=nestStocks(d,opt,[opt])
 assert.equal(plan.bins.flat().length,32)
 for(const [n,bin] of plan.bins.entries()){
  const xy=r=>r.path.map(([x,y])=>[x+r.x,y+r.y])
  for(const [i,r] of bin.entries()){
   const a=xy(r)
   for(const [x,y] of a)assert(x>=7*pt-.001&&x<=203*pt+.001&&y>=7*pt-.001&&y<=((plan.lengths?.[n]??297)-7)*pt+.001)
   for(const q of bin.slice(0,i)){
    const b=xy(q)
    const apart=points=>points.some(([x,y],j)=>{
     const [u,v]=points[(j+1)%points.length],len=Math.hypot(u-x,v-y)
     if(!len)return false
     const project=([s,t])=>(s*(v-y)-t*(u-x))/len
     const aa=a.map(project),bb=b.map(project)
     return Math.max(Math.min(...aa)-Math.max(...bb),Math.min(...bb)-Math.max(...aa))>=gap*pt-.001
    })
    assert(apart(a)||apart(b))
   }
  }
 }
 for(const bytes of [sheets(d,opt,plan),cutGuides(opt,plan)]){
  const pdf=new M.PDFDocument(bytes);assert.equal(pdf.countPages(),plan.sheetCount);pdf.destroy()
 }
}
for(const i of [3,4])assert.throws(()=>nestStocks(d,{...base,quantities:base.quantities.map((_,j)=>+(i===j))},[base]),/transparent/)
d.destroy()
console.log('12 contour layouts, clearance checks and invalid artwork passed')
