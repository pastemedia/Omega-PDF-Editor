// SPDX-License-Identifier: AGPL-3.0-or-later
// Mathematical verification suite for the 12-page Printing Imposition Formulas & Logic PDF.
import assert from 'node:assert/strict'
import * as M from '../node_modules/mupdf/dist/mupdf.js'
import {
 OFFSET_SHEETS,BULK_FACTORS,paperCaliperMm,computeTotalCreepMm,perSheetCreepMm,
 bottlingAngleDeg,dutchCutOptimal,balanceGangRun,saddleStitchPagination,
 SIGNATURE_MATRICES,gatheredSignatures,signatureImposePDF,duplexCutAndStack,
 paperbackCoverGeometry,hardcoverCaseGeometry,asymmetricBleedClip,collatingMarkRect
} from '../impose_pro.js'
import {layout,sheets} from '../impose.js'

function makeBook(pages=16){
 const d=new M.PDFDocument(),f=d.addSimpleFont(new M.Font('Helvetica'))
 for(let i=0;i<pages;i++){
  d.insertPage(-1,d.addPage([0,0,288,432],0,{Font:{F1:f}},`BT /F1 18 Tf 40 200 Td (Page ${i+1}) Tj ET`))
 }
 const b=d.saveToBuffer('compress'),bytes=b.asUint8Array().slice()
 b.destroy();d.destroy()
 return M.Document.openDocument(bytes,'application/pdf')
}

// 1. Paper Caliper, Creep & Bottling (§5.1–5.3)
{
 const t=paperCaliperMm(100,BULK_FACTORS.uncoated)
 assert.ok(Math.abs(t-0.125)<1e-6)
 const c=computeTotalCreepMm(5,0.125,0.70)
 assert.ok(Math.abs(c-0.35)<1e-6)
 assert.equal(perSheetCreepMm(0,5,c,'inward'),0)
 assert.ok(Math.abs(perSheetCreepMm(4,5,c,'inward')-c)<1e-6)
 assert.ok(Math.abs(perSheetCreepMm(0,5,c,'split')+c/2)<1e-6)
 assert.ok(Math.abs(perSheetCreepMm(4,5,c,'split')-c/2)<1e-6)
 const theta=bottlingAngleDeg(2,210)
 assert.ok(theta>0.5&&theta<0.6)
 console.log('Paper caliper, creep modes (inward/split) and bottling angle passed.')
}

// 2. Closed-Form Dutch-Cut T-Cut Sheet Optimizer (§2.2)
{
 // 320 x 450 sheet, 100 x 140 item -> Dutch-Cut beats uniform or ties >= max(Y0,Y90)
 const res=dutchCutOptimal(320,450,100,140,0,0,0)
 assert.ok(res.best.yield>=Math.max(res.Y0,res.Y90))
 assert.ok(res.efficiencyPct>0&&res.efficiencyPct<=100)
 assert.ok(res.YDutchV>=res.Y0&&res.YDutchH>=res.Y0)
 console.log(`Dutch-Cut T-Cut optimizer passed (${res.best.method} = ${res.best.yield} up, ${res.efficiencyPct}% yield).`)
}

// 3. Gang-Run Impression Balancing (§2.4)
{
 const r=balanceGangRun([500,300,150,50],8,3,50)
 assert.equal(r.slots.reduce((a,b)=>a+b,0),8)
 assert.ok(r.netSheets<=170)
 assert.equal(r.grossSheets,Math.ceil(r.netSheets*1.03)+50)
 console.log(`Gang-run balancing passed (slots=[${r.slots}], net=${r.netSheets}, gross=${r.grossSheets}).`)
}

// 4. Saddle-Stitch LTR & RTL + Universal Checksum Invariant (§4.2)
{
 for(const rtl of [false,true]){
  const p=saddleStitchPagination(14,{rtl})
  assert.equal(p.Ppad,16)
  assert.equal(p.blanks,2)
  assert.equal(p.sheetCount,4)
  assert.ok(p.sheets.every(s=>s.checksumOk))
 }
 const rtl=saddleStitchPagination(8,{rtl:true})
 assert.deepEqual(rtl.sheets[0].front,[1,8])
 assert.deepEqual(rtl.sheets[0].back,[7,2])
 console.log('Saddle-stitch LTR & RTL checksum invariants passed.')
}

// 5. Gathered Signatures + Penultimate Fractional Rule + 4/8/12/16/32pp PDF (§4.3–4.4)
{
 const sigs=gatheredSignatures(40,16) // 40 = 16 + 8 (penultimate!) + 16
 assert.deepEqual(sigs.map(s=>s.size),[16,8,16])
 assert.equal(sigs[1].fractional,true)
 assert.equal(Object.keys(SIGNATURE_MATRICES).length,5)
 const book=makeBook(16)
 try{
  const out=M.Document.openDocument(signatureImposePDF(book,{sigSize:16,collatingMarks:true}),'application/pdf')
  assert.equal(out.countPages(),2)
  out.destroy()
 }finally{book.destroy()}
 console.log('Multi-fold signatures (4/8/12/16/32pp) & penultimate fractional rule passed.')
}

// 6. Duplex Cut-and-Stack (Long-Edge & Short-Edge) (§6.2)
{
 const dLong=duplexCutAndStack(8,2,2,{flip:'long'})
 assert.equal(dLong.depth,2)
 assert.deepEqual(dLong.sheets[0].front,[1,5,9,13].map(v=>v<=16?v:0))
 assert.equal(dLong.sheets[0].backFlip180,false)
 const dShort=duplexCutAndStack(8,2,2,{flip:'short'})
 assert.equal(dShort.sheets[0].backFlip180,true)
 console.log('Duplex Cut-and-Stack (long-edge & short-edge) passed.')
}

// 7. Paperback Cover Spine & Hardcover Case Geometry (§7.1–7.2)
{
 const pb=paperbackCoverGeometry({pages:200,textGsm:80,bulkFactor:1.25,glueMm:0.5,trimWMm:148,trimHMm:210,bleedMm:3,hingeMm:7})
 assert.equal(pb.spineMm,10.5)
 assert.equal(pb.wrapWMm,312.5)
 assert.equal(pb.wrapHMm,216)
 const hc=hardcoverCaseGeometry({spineMm:pb.spineMm,trimWMm:148,trimHMm:210,overhangMm:3,boardMm:2.5,jointMm:8,turnInMm:18})
 assert.equal(hc.boardHMm,216)
 assert.equal(hc.boardWMm,143)
 assert.equal(hc.caseSpineMm,15.5)
 console.log('Paperback cover spine & hardcover case geometry passed.')
}

// 8. Asymmetric Bleed Clipping, Collating Marks & Offset Sheets (§8, §9.2, §10)
{
 const clip=asymmetricBleedClip(100,50,200,300,9,{right:0})
 assert.deepEqual(clip,[91,41,300,359])
 const cm0=collatingMarkRect(900,0),cm1=collatingMarkRect(900,1)
 assert.ok(cm1.y<cm0.y)
 assert.ok(OFFSET_SHEETS.length>=11)
 console.log('Asymmetric bleed clip, stepped collating marks & offset sheets passed.')
}

// 9. impose.js Integration: RTL + Anamorphic Scale Creep + Work-and-Turn + Collating Marks
{
 const book=makeBook(8)
 try{
  const opt={
   mode:'book',unit:'in',book:true,auto:false,scaleToFit:true,rtl:true,
   creep:2.5,creepMode:'scale',backupMethod:'work-turn',collatingMarks:true,
   signature:8,cols:2,rows:1,W:450,H:320,bleed:3,trim:3,marks:true,grip:0,extra:0,copies:1,waste:0,bar:false
  }
  const plan=layout(book,opt)
  assert.equal(plan.rtl,true)
  assert.equal(plan.creepMode,'scale')
  assert.equal(plan.backupMethod,'work-turn')
  assert.deepEqual(plan.sides[0],[0,7])
  const out=M.Document.openDocument(sheets(book,opt,plan),'application/pdf')
  assert.equal(out.countPages(),4)
  out.destroy()
  console.log('impose.js RTL + anamorphic creep + Work-and-Turn + spine bleed clip + collating marks passed.')
 }finally{book.destroy()}
}
