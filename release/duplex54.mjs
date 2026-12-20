import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {nestStocks,sheets,cutSteps54} from '../impose.js'
const pt=72/25.4,eq=(a,b)=>assert(Math.abs(a-b)<.001)
let turns=0
for(const pair54 of ['alternate','split'])for(const flip54 of ['long','short'])for(const W of [210,297])for(const gap of [0,4,9]){
 const H=507-W,src=new M.PDFDocument()
 for(const i of pair54==='split'?[0,1,2,0,1,2]:[0,0,1,1,2,2]){
  const w=[90,50,77][i]*pt,h=[49,60,29][i]*pt
  src.insertPage(-1,src.addPage([0,0,w,h],0,{},'0 0 0 rg 0 0 20 10 re f'))
 }
 const opt={W,H,mode:'nest',pair54,flip54,margin:gap?10:0,gap,bleed:0,marks:gap===9,rotate:true,quantities:[23,0,17]}
 const [plan]=nestStocks(src,opt,[{W,H}]),mx=(H>W)===(flip54==='long')
 const out=new M.PDFDocument(sheets(src,opt,plan))
 assert.equal(out.countPages(),plan.sheetCount*2)
 for(let i=0;i<plan.bins.length;i+=2)plan.bins[i].forEach((r,j)=>{
  const b=plan.bins[i+1][j]
  eq(b.x,mx?W*pt-r.x-r.w:r.x);eq(b.y,mx?r.y:H*pt-r.y-r.h)
  assert.equal(plan.pages[b.i].source-plan.pages[r.i].source,pair54==='split'?3:1)
  assert.equal((b.rot+r.rot)%360,mx?0:180)
  if(r.rot)turns++
 })
 let current=0,blocks,finished=0
 for(const step of cutSteps54(plan)){
  if(current!==step.sheet){current=step.sheet;blocks=new Map([['Sheet',{x:0,y:0,w:W*pt,h:H*pt}]])}
  const a=blocks.get(step.block.id)
  assert(a);blocks.delete(step.block.id)
  const axis=step.axis,size=axis==='x'?'w':'h',d=step.distance
  assert(d>0&&d<a[size])
  blocks.set(step.near.id,{...a,[size]:d})
  blocks.set(step.far.id,{...a,[size]:a[size]-d,[axis]:a[axis]+d})
  if(step.finished){
   const piece=plan.bins[2*(current-1)][step.piece-1]
   for(const k of ['x','y','w','h'])eq(blocks.get(step.finished)[k],piece[k])
   blocks.delete(step.finished);finished++
  }
 }
 assert.equal(finished,40)
 assert.throws(()=>nestStocks(src,{...opt,pair54:pair54==='split'?'alternate':'split',quantities:[1,1,1]},[{W,H}]),/trim size/)
 out.destroy();src.destroy()
}
assert(turns>0)
console.log('24 duplex jobs and 960 finished blocks verified')
