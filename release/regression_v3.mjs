// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import * as M from '../node_modules/mupdf/dist/mupdf.js'
import {
 getMetadata,setMetadata,getDocStats,searchAllPages,
 insertBlankPage,duplicatePage,reversePages,rotateAllPages,applyHeadersFooters
} from '../reader.js'
import {annotate,deleteBookmark} from '../review.js'
import {enhanceGrayBytes,runEnhanceGray,setEnhanceModel} from '../enhance.js'
import {layout,sheets,hitTestSlot,swapSlots,slotOrigin} from '../impose.js'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')

function makeSamplePDF(){
 const d=new M.PDFDocument()
 const font=d.addSimpleFont(new M.Font('Helvetica'))
 const p1=d.addPage([0,0,595,842],0,{Font:{F1:font}},'BT /F1 16 Tf 50 750 Td (Omega Press PDF Invoice 2026) Tj ET')
 const p2=d.addPage([0,0,595,842],0,{Font:{F1:font}},'BT /F1 14 Tf 50 750 Td (Second Page Total Invoice 990) Tj ET')
 d.insertPage(-1,p1);d.insertPage(-1,p2)
 const buf=d.saveToBuffer('compress')
 const bytes=buf.asUint8Array().slice()
 buf.destroy();d.destroy()
 return M.Document.openDocument(bytes,'application/pdf')
}

// 1. Metadata & Stats
{
 const d=makeSamplePDF()
 try{
  setMetadata(d,{Title:'Audit Report',Author:'Omega Team',Subject:'PDF Test',Keywords:'omega,pdf,ai'})
  const m=getMetadata(d)
  assert.equal(m.Title,'Audit Report')
  assert.equal(m.Author,'Omega Team')
  assert.equal(m.Keywords,'omega,pdf,ai')
  const st=getDocStats(d)
  assert.equal(st.pages,2)
  assert.ok(st.words>=8,'Expected word count >= 8')
  assert.equal(st.encrypted,false)
 }finally{d.destroy()}
 console.log('Metadata and document stats checks passed.')
}

// 2. Search All Pages
{
 const d=makeSamplePDF()
 try{
  const hits=searchAllPages(d,'Invoice')
  assert.equal(hits.length,2)
  assert.equal(hits[0].page,0)
  assert.equal(hits[1].page,1)
  assert.ok(hits[0].snippet.includes('Invoice'))
 }finally{d.destroy()}
 console.log('Search all pages checks passed.')
}

// 3. Page Operations (Insert Blank, Duplicate, Reverse, Rotate All)
{
 const d=makeSamplePDF()
 try{
  insertBlankPage(d,0,400,600)
  assert.equal(d.countPages(),3)
  duplicatePage(d,0)
  assert.equal(d.countPages(),4)
  reversePages(d)
  assert.equal(d.countPages(),4)
  rotateAllPages(d,90)
  for(let i=0;i<d.countPages();i++){
   assert.equal(d.findPage(i).get('Rotate').asNumber(),90)
  }
 }finally{d.destroy()}
 console.log('Blank page, duplicate, reverse and rotate-all checks passed.')
}

// 4. Headers, Footers & Bates Numbering
{
 const d=makeSamplePDF()
 try{
  const n=applyHeadersFooters(d,[0,1],{
   headerCenter:'CONFIDENTIAL',
   footerLeft:'Page {page} of {pages}',
   footerRight:'{bates}',
   batesPrefix:'OMG-',
   batesStart:101,
   batesDigits:5,
   date:'2026-12-19',
   fontSize:10,
   marginMm:10,
   color:'#1e293b'
  })
  assert.equal(n,2)
  const hits=searchAllPages(d,'OMG-00102')
  assert.equal(hits.length,1)
  assert.equal(hits[0].page,1)
 }finally{d.destroy()}
 console.log('Headers, footers and Bates numbering checks passed.')
}

// 5. Extended Annotations & Bookmark Delete
{
 const d=makeSamplePDF()
 try{
  annotate(d,0,[40,40,180,90],'FreeText','Review note','', '#0b63db')
  annotate(d,0,[60,120,220,170],'Stamp','APPROVED','','#0f9d58')
  annotate(d,0,[80,200,200,260],'Square','','','#e11d48')
  annotate(d,0,[240,200,320,280],'Circle','','','#e11d48')
  annotate(d,0,[80,300,280,300],'Line','','','#334155')
  annotate(d,0,null,'Ink','Sig',[[[50,350],[80,360],[120,340]]], '#0b63db')
  const p=d.loadPage(0)
  const types=p.getAnnotations().map(a=>a.getType())
  p.destroy()
  for(const t of ['FreeText','Stamp','Square','Circle','Line','Ink']){
   assert.ok(types.includes(t),'Missing annotation type '+t)
  }
  annotate(d,0,null,'Bookmark','Chapter 1')
  assert.equal(d.loadOutline().length,1)
  assert.equal(deleteBookmark(d,0,'Chapter 1'),true)
 }finally{d.destroy()}
 console.log('Extended annotations (FreeText, Stamp, Square, Circle, Line, Ink) and bookmark delete passed.')
}

// 6. GPU-Trained DocEnhanceNet Offline Inference Check
{
 const raw=await fs.readFile(path.join(root,'models','doc_enhance.json'),'utf8')
 const model=JSON.parse(raw)
 assert.equal(model.name,'DocEnhanceNet')
 assert.equal(model.layers.length,3)
 setEnhanceModel(model)
 const w=32,h=32
 const degraded=new Uint8Array(w*h)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  // Darkened gray background (190) with dim text stroke (90)
  degraded[y*w+x]=(y>=12&&y<=18&&x>=6&&x<=26)?90:190
 }
 const out=enhanceGrayBytes(degraded,w,h,model)
 assert.equal(out.length,w*h)
 const bgMean=out[0]
 const inkMean=out[15*w+15]
 assert.ok(Number.isFinite(bgMean)&&Number.isFinite(inkMean))
 assert.ok(bgMean>inkMean,'Enhanced background must stay brighter than ink')
 assert.ok(bgMean-inkMean>=100,'Expected strong contrast preserved/enhanced')
 const fOut=runEnhanceGray(new Float32Array(w*h).fill(0.5),w,h,model)
 assert.ok(fOut.every(v=>v>=0&&v<=1&&Number.isFinite(v)))
 console.log(`DocEnhanceNet offline JS inference passed (bg=${bgMean}, ink=${inkMean}, contrast=${bgMean-inkMean}).`)
}

// 7. Imposition Auto Resize Pages to Fit Rows x Columns
{
 const d=makeSamplePDF()
 try{
  // Without scaleToFit: 4x4 A4 pages on A3 should throw
  assert.throws(()=>layout(d,{mode:'grid',book:false,auto:false,scaleToFit:false,turn:false,cols:4,rows:4,W:297,H:420,bleed:0,trim:null,marks:true,grip:0,extra:0,copies:1,waste:0,bar:false}),/too small at 100%/)
  // With scaleToFit: should automatically scale down proportionally to fit 4x4 on A3
  const opt={mode:'grid',book:false,auto:false,scaleToFit:true,turn:false,cols:4,rows:4,W:297,H:420,bleed:0,trim:null,marks:true,grip:0,extra:0,copies:1,waste:0,bar:false}
  const plan=layout(d,opt)
  assert.equal(plan.cols,4)
  assert.equal(plan.rows,4)
  assert.ok(plan.scale>0&&plan.scale<1,'Expected downscale factor between 0 and 1')
  assert.ok(plan.summary.includes('% scale'))
  const outBytes=sheets(d,opt,plan)
  const outDoc=M.Document.openDocument(outBytes,'application/pdf')
  assert.equal(outDoc.countPages(),1)
  outDoc.destroy()
  // Also test booklet mode with scaleToFit
  const bookOpt={mode:'book',book:true,auto:false,scaleToFit:true,turn:false,signature:4,cols:2,rows:1,W:297,H:210,bleed:0,trim:null,marks:false,grip:0,extra:0,copies:1,waste:0,bar:false}
  const bookPlan=layout(d,bookOpt)
  assert.ok(bookPlan.scale>0&&bookPlan.scale<1,'Expected booklet auto-resize scale < 1')
  console.log(`Imposition auto-resize passed (grid 4x4 scale=${(plan.scale*100).toFixed(1)}%, booklet scale=${(bookPlan.scale*100).toFixed(1)}%).`)
 }finally{d.destroy()}
}

// 8. Custom Page Size Inside Imposition Sheet, Margins, Padding & Independent Gaps
{
 const d=makeSamplePDF()
 try{
  const opt={
   mode:'grid',book:false,auto:false,scaleToFit:false,turn:false,
   cols:2,rows:2,W:300,H:400,
   pageW:100,pageH:140,
   marginLeft:15,marginRight:15,marginTop:20,marginBottom:20,
   padding:5,gapX:12,gapY:18,
   bleed:0,trim:null,marks:true,grip:0,extra:0,copies:1,waste:0,bar:false
  }
  const plan=layout(d,opt)
  assert.equal(plan.customBox,true)
  assert.equal(plan.cols,2)
  assert.equal(plan.rows,2)
  assert.ok(Math.abs(plan.w-(100*72/25.4))<0.05)
  assert.ok(Math.abs(plan.h-(140*72/25.4))<0.05)
  assert.ok(Math.abs(plan.gap-(12*72/25.4))<0.05)
  assert.ok(Math.abs(plan.gapY-(18*72/25.4))<0.05)
  assert.ok(Math.abs(plan.pad-(5*72/25.4))<0.05)
  assert.ok(plan.summary.includes('Slot 100.00 × 140.00 mm'))
  assert.ok(plan.summary.includes('pad 5.00 mm'))
  assert.ok(plan.summary.includes('custom margins'))
  const outBytes=sheets(d,opt,plan)
  const outDoc=M.Document.openDocument(outBytes,'application/pdf')
  assert.equal(outDoc.countPages(),1)
  outDoc.destroy()
  // Guard: padding >= half slot dimension throws
  assert.throws(()=>layout(d,{...opt,padding:60}),/padding is larger/i)
  console.log('Custom imposition page size, margins, padding and gaps passed.')
 }finally{d.destroy()}
}

// 9. Imposition Drag-and-Drop Slot Hit-Testing & Swapping
{
 const d=makeSamplePDF()
 try{
  const opt={
   mode:'grid',book:false,auto:false,scaleToFit:true,turn:false,
   cols:2,rows:1,W:420,H:297,bleed:0,trim:null,marks:false,grip:0,extra:0,copies:1,waste:0,bar:false
  }
  const plan=layout(d,opt)
  assert.deepEqual(plan.sides[0],[0,1])
  const [x0,y0]=slotOrigin(plan,0),[x1,y1]=slotOrigin(plan,1)
  assert.equal(hitTestSlot(plan,2,x0+10,y0+10),0)
  assert.equal(hitTestSlot(plan,2,x1+10,y1+10),1)
  assert.equal(hitTestSlot(plan,2,-5,-5),-1)
  assert.equal(swapSlots(plan,0,0,1),true)
  assert.deepEqual(plan.sides[0],[1,0])
  assert.equal(swapSlots(plan,0,0,0),false)
  assert.equal(swapSlots(plan,0,0,99),false)
  const outBytes=sheets(d,opt,plan)
  const outDoc=M.Document.openDocument(outBytes,'application/pdf')
  assert.equal(outDoc.countPages(),1)
  outDoc.destroy()
  console.log('Imposition drag-and-drop hitTestSlot and swapSlots passed.')
 }finally{d.destroy()}
}

// 10. Custom Page Size Width-Only, Height-Only & Inches Display
{
 const d=makeSamplePDF()
 try{
  // Width-only in inches (4 in = 101.6 mm), proportional height computed automatically
  const optW={
   mode:'grid',unit:'in',book:false,auto:false,scaleToFit:false,turn:false,
   cols:2,rows:1,W:304.8,H:457.2,pageW:101.6,pageH:0,
   padding:3.175,bleed:0,trim:null,marks:true,grip:0,extra:0,copies:1,waste:0,bar:false
  }
  const planW=layout(d,optW)
  assert.equal(planW.customBox,true)
  assert.ok(Math.abs(planW.w-(4*72))<0.1,'Width should be 4 in')
  assert.ok(planW.h>planW.w,'Proportional height should match portrait page')
  assert.ok(planW.summary.includes('Slot 4.000 ×'))
  assert.ok(planW.summary.includes('in'))
  // Height-only
  const planH=layout(d,{...optW,pageW:0,pageH:127})
  assert.equal(planH.customBox,true)
  assert.ok(Math.abs(planH.h-(5*72))<0.1,'Height should be 5 in')
  // Custom box with scaleToFit respects exact size when it already fits (scale === 1)
  const planFit=layout(d,{...optW,pageW:101.6,pageH:127,scaleToFit:true})
  assert.equal(planFit.scale,1)
  console.log('Width-only, height-only custom size and inches display passed.')
 }finally{d.destroy()}
}

// 11. Page Rotation (0/90/180/270) in Imposition
{
 const d=makeSamplePDF()
 try{
  for(const rot of [0,90,180,270]){
   const opt={
    mode:'grid',unit:'in',book:false,auto:false,scaleToFit:true,rotation:rot,turn:rot%180===90,
    cols:2,rows:1,W:457.2,H:304.8,bleed:0,trim:null,marks:false,grip:0,extra:0,copies:1,waste:0,bar:false
   }
   const plan=layout(d,opt)
   assert.equal(plan.rotation,rot)
   assert.equal(plan.turn,rot%180===90)
   const outBytes=sheets(d,opt,plan)
   const outDoc=M.Document.openDocument(outBytes,'application/pdf')
   assert.equal(outDoc.countPages(),1)
   outDoc.destroy()
  }
  console.log('Imposition 0/90/180/270 page rotations passed.')
 }finally{d.destroy()}
}

// 12. PDFPress Full Prepress Imposition: Creep, Perfect-Bound, Duplex, Fold Lines, Slug Line & Grid Order
{
 const d=new M.PDFDocument()
 const f=d.addSimpleFont(new M.Font('Helvetica'))
 for(let i=0;i<8;i++)d.insertPage(-1,d.addPage([0,0,288,432],0,{Font:{F1:f}},`BT /F1 18 Tf 40 200 Td (Page ${i+1}) Tj ET`))
 const buf=d.saveToBuffer('compress');const src=M.Document.openDocument(buf.asUint8Array().slice(),'application/pdf')
 buf.destroy();d.destroy()
 try{
  // Saddle-stitch booklet with creep, fold line, slug line, duplex shift & short-edge flip
  const bookOpt={
   mode:'book',unit:'in',book:true,auto:false,scaleToFit:true,binding:'saddle',creep:3,
   signature:8,cols:2,rows:1,W:304.8,H:457.2,bleed:0,trim:null,marks:true,foldMarks:true,slugLine:true,
   duplexFlip:'short',backShiftX:1.5,backShiftY:-1,grip:0,extra:0,copies:1,waste:0,bar:false
  }
  const bookPlan=layout(src,bookOpt)
  assert.equal(bookPlan.sides.length,4)
  assert.equal(bookPlan.depths[0],0)
  assert.equal(bookPlan.depths[2],1)
  assert.ok(bookPlan.summary.includes('creep'))
  assert.ok(bookPlan.summary.includes('short-edge'))
  const bookPdf=M.Document.openDocument(sheets(src,bookOpt,bookPlan),'application/pdf')
  assert.equal(bookPdf.countPages(),4)
  const slugHits=searchAllPages(bookPdf,'Omega Press')
  assert.ok(slugHits.length>=4,'Expected slug line on all 4 imposed sides')
  bookPdf.destroy()

  // Perfect-bound signatures (sequential 4-page sections)
  const perfPlan=layout(src,{...bookOpt,binding:'perfect',creep:0})
  assert.deepEqual(perfPlan.sides[0],[3,0])
  assert.deepEqual(perfPlan.sides[1],[1,2])
  assert.deepEqual(perfPlan.sides[2],[7,4])
  assert.deepEqual(perfPlan.sides[3],[5,6])
  assert.ok(perfPlan.summary.includes('Perfect-bound'))

  // Grid reading order: rl-tb and tb-lr
  const rlPlan=layout(src,{mode:'grid',unit:'in',book:false,auto:false,scaleToFit:true,gridOrder:'rl-tb',cols:2,rows:2,W:457.2,H:304.8,bleed:0,trim:null,marks:false,grip:0,extra:0,copies:1,waste:0,bar:false})
  assert.deepEqual(rlPlan.sides[0],[1,0,3,2])
  const tbPlan=layout(src,{mode:'grid',unit:'in',book:false,auto:false,scaleToFit:true,gridOrder:'tb-lr',cols:2,rows:2,W:457.2,H:304.8,bleed:0,trim:null,marks:false,grip:0,extra:0,copies:1,waste:0,bar:false})
  assert.deepEqual(tbPlan.sides[0],[0,2,1,3])

  console.log('PDFPress full prepress imposition (creep, perfect-bound, duplex, fold, slug, order) passed.')
 }finally{src.destroy()}
}
