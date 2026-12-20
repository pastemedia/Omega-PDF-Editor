import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {nestStocks,sheets} from '../impose.js'
const pt=72/25.4
let seed=53
const random=n=>(seed=seed*16807%2147483647)%n
const stocks=[{W:210,H:297},{W:297,H:420},{W:304.8,H:457.2}]
for(let run=0;run<40;run++){
 const src=new M.PDFDocument(),quantities=[]
 for(let i=0;i<6;i++){
  const w=20+random(115),h=16+random(110)
  const page=src.addPage([0,0,(w+6)*pt,(h+6)*pt],random(4)*90,{},'0 0 0 rg 1 1 12 12 re f')
  page.put('TrimBox',[3*pt,3*pt,(w+3)*pt,(h+3)*pt])
  src.insertPage(-1,page);quantities.push(random(18))
 }
 const opt={mode:'nest',quantities,bleed:random(4),margin:10,gap:9,marks:true,rotate:true}
 const plans=nestStocks(src,opt,stocks)
 const fixed=nestStocks(src,{...opt,rotate:false},stocks)
 assert(plans[0].paper<=fixed[0].paper)
 let last=0
 for(const plan of plans){
  assert(plan.paper>=last);last=plan.paper
  const totals=quantities.map(()=>0),pad=(opt.gap+2*opt.bleed)*pt-.001,m=(opt.margin+opt.bleed)*pt-.001
  for(const bin of plan.bins)for(const [j,r] of bin.entries()){
   const p=plan.pages[r.i]
   totals[p.source]++
   assert.equal(r.w,r.rot?p.h:p.w)
   assert.equal(r.h,r.rot?p.w:p.h)
   assert(r.x>=m&&r.y>=m&&r.x+r.w<=plan.W*pt-m&&r.y+r.h<=plan.H*pt-m)
   for(const q of bin.slice(0,j))assert(q.x+q.w+pad<=r.x||r.x+r.w+pad<=q.x||q.y+q.h+pad<=r.y||r.y+r.h+pad<=q.y)
  }
  assert.deepEqual(totals,quantities)
 }
 const plan=plans[0],out=new M.PDFDocument(sheets(src,{...opt,W:plan.W,H:plan.H},plan))
 assert.equal(out.countPages(),plan.bins.length)
 out.destroy()
 assert.throws(()=>nestStocks(src,opt,[{W:10,H:10}]))
 src.destroy()
}
console.log('40 mixed jobs passed')
