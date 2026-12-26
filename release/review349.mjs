// SPDX-License-Identifier: AGPL-3.0-or-later
// Regression checks for v3.49 review fixes:
// - cutGuides() side filtering, K-only registration dots, cover65/case66 Crease separation
// - sheets() dieCut option toggle
// - visible PDF signature stamp, Reason/Location metadata, verification, and trailing-byte tamper rejection
import assert from 'node:assert/strict'
import {execFileSync as run} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import * as M from '../node_modules/mupdf/dist/mupdf.js'
import {layout,cutGuides,sheets,cover65,case66} from '../impose.js'
import {signWindows} from '../review.js'
import {verifyFile} from '../verification.js'

const pt=72/25.4
const pageStream=d=>d.findPage(0).get('Contents').readStream().asString()

// 1. Sticker cutGuides with {includeMarks:true, selected:[0]} vs default cutGuides
const labels=new M.PDFDocument()
try{
 for(let i=0;i<2;i++)labels.insertPage(-1,labels.addPage([0,0,72,72],0,{},'0 1 0 0 k 0 0 72 72 re f'))
 const sticker={
  mode:'labels',W:210,H:297,margin:5,spacing:3,trim:null,bleed:1,
  itemW:40,itemH:40,orientation:'auto',shape:'oval',quantity:20,
  packing:'mix',waste:0,fit:'cover',dots:true,marks:true
 }
 const plan=layout(labels,sticker)
 assert(plan.sides.length>=2,'expected at least two sticker sides for side-filtering test')

 const plainBytes=cutGuides(sticker,plan)
 const plainDoc=M.Document.openDocument(plainBytes,'application/pdf')
 try{
  assert.equal(plainDoc.countPages(),plan.sides.length)
  assert.equal(plainDoc.findPage(0).get('Resources','ColorSpace','Cut',1).asName(),'CutContour')
  assert(!pageStream(plainDoc).includes('0 0 0 1 k'),'default cutGuides must omit K-only registration dots')
 }finally{plainDoc.destroy()}

 const markedBytes=cutGuides(sticker,plan,{includeMarks:true,selected:[0]})
 const markedDoc=M.Document.openDocument(markedBytes,'application/pdf')
 try{
  assert.equal(markedDoc.countPages(),1,'selected:[0] must emit only one side')
  assert.equal(markedDoc.findPage(0).get('Resources','ColorSpace','Cut',1).asName(),'CutContour')
  const s=pageStream(markedDoc)
  assert(s.includes('0 0 0 1 k'),'includeMarks with dots must emit K-only dots')
  assert.equal(s.split('0 0 0 1 k')[1].split('Q')[0].match(/h f/g)?.length,4,'expected 4 K-only corner dots')
 }finally{markedDoc.destroy()}

 // 2. sheets() dieCut:true vs dieCut:false
 const withDie=M.Document.openDocument(sheets(labels,{...sticker,dieCut:true},plan),'application/pdf')
 const withoutDie=M.Document.openDocument(sheets(labels,{...sticker,dieCut:false},plan),'application/pdf')
 try{
  assert.equal(withDie.findPage(0).get('Resources','ColorSpace','Cut',1).asName(),'CutContour')
  assert(withoutDie.findPage(0).get('Resources','ColorSpace','Cut').isNull(),'dieCut:false must omit CutContour')
 }finally{withDie.destroy();withoutDie.destroy()}
}finally{labels.destroy()}
console.log('cutGuides side filtering, K-only dots, and sheets dieCut toggle passed.')

// 3. cover65 and case66 cutGuides with CutContour and Crease separations
const coverSrc=new M.PDFDocument()
try{
 const cw=140*pt,ch=210*pt,bleedPt=3*pt
 for(let i=0;i<2;i++){
  const pg=coverSrc.addPage([0,0,cw+2*bleedPt,ch+2*bleedPt],0,{},'0 0 0 0 k')
  pg.put('TrimBox',[bleedPt,bleedPt,cw+bleedPt,ch+bleedPt])
  pg.put('BleedBox',[0,0,cw+2*bleedPt,ch+2*bleedPt])
  coverSrc.insertPage(-1,pg)
 }
 const softPlan=cover65(coverSrc,{
  front:1,back:2,spinePage:null,interior:120,caliper:0.1,glue:0.5,
  measured:null,hinge:4,bleed:3,rtl:false,wrap:false
 })
 const softCut=M.Document.openDocument(cutGuides({bleed:3,marks:false},softPlan,{includeMarks:true}),'application/pdf')
 try{
  assert.equal(softCut.findPage(0).get('Resources','ColorSpace','Cut',1).asName(),'CutContour')
  assert.equal(softCut.findPage(0).get('Resources','ColorSpace','Crease',1).asName(),'Crease')
  assert(pageStream(softCut).includes('/Crease CS 1 SCN'))
 }finally{softCut.destroy()}

 const hardPlan=case66(coverSrc,{
  blockW:140,blockH:210,board:2,joint:7,square:3,turn:15,bleed:3,
  interior:120,caliper:0.1,glue:0.5,measured:null,
  front:1,back:2,spinePage:null,rtl:false,wrap:false,template:true
 })
 const hardCut=M.Document.openDocument(cutGuides({bleed:3,marks:false},hardPlan,{includeMarks:true}),'application/pdf')
 try{
  assert.equal(hardCut.findPage(0).get('Resources','ColorSpace','Cut',1).asName(),'CutContour')
  assert.equal(hardCut.findPage(0).get('Resources','ColorSpace','Crease',1).asName(),'Crease')
  assert(pageStream(hardCut).includes('/Crease CS 1 SCN'))
 }finally{hardCut.destroy()}
}finally{coverSrc.destroy()}
console.log('cover65 and case66 CutContour + Crease cutGuides passed.')

// 4. Visible digital signature stamp, Reason/Location, verifyFile(), and trailing-byte tamper rejection
const cwd=mkdtempSync(tmpdir()+'/omega-review349-')
try{
 run('openssl','req -x509 -newkey rsa:2048 -nodes -subj /CN=OmegaTest -keyout key.pem -out test.pem -days 1'.split(' '),{cwd,stdio:'ignore'})
 const sigDoc=new M.PDFDocument()
 try{
  sigDoc.insertPage(-1,sigDoc.addPage([0,0,400,500],0,{},''))
  const pdf=await signWindows(sigDoc,'test',(op,id,input)=>{
   assert.equal(op,'sign')
   return run('openssl','cms -sign -binary -md sha256 -signer test.pem -inkey key.pem -outform DER'.split(' '),{cwd,input})
  },{
   visible:true,page:1,position:'br',reason:'Approved',location:'India',signerName:'Omega (Test)'
  })
  const parsed=M.Document.openDocument(pdf,'application/pdf')
  try{
   const annots=parsed.findPage(0).get('Annots')
   assert.equal(annots.length,1)
   const w=annots.get(0)
   const rect=[0,1,2,3].map(i=>w.get('Rect',i).asNumber())
   assert(rect[2]>rect[0]&&rect[3]>rect[1],'visible signature widget must have non-zero Rect')
   assert(!w.get('AP','N').isNull(),'visible signature widget must have normal appearance stream')
   const v=w.get('V')
   assert.equal(v.get('Reason').asString(),'Approved')
   assert.equal(v.get('Location').asString(),'India')
  }finally{parsed.destroy()}

  const result=await verifyFile(pdf)
  assert.equal(result.name,'OmegaTest')
  assert.equal(result.count,1)
  assert.equal(result.coversWholeFile,true)
  assert(result.der.byteLength>0)

  await assert.rejects(verifyFile(new Uint8Array([...pdf,32])),/complete current file/i)
 }finally{sigDoc.destroy()}
}finally{rmSync(cwd,{recursive:true,force:true})}
console.log('Visible signature stamp, metadata, verification, and tamper rejection passed.')
