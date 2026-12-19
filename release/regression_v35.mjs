// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import * as M from '../node_modules/mupdf/dist/mupdf.js'
import {
 JOB_PRESETS,PRESS_SHEETS,suggestBestSheet,suggestLayout,tilePoster,calendarSheets,
 dutchCutLayout,dutchCutSheets,addCutContour,addMirrorBleed,transformPageContent,mirrorPages,
 splitSpreads,overlayPDF,parseCSV,applyVDP,insertBlanksEveryN,interleavePDFs,
 inspectPageBoxes,compressPDF
} from '../prepress.js'
import {layout} from '../impose.js'
import {
 listLayers,setLayerVisible,addLayer,comparePDFs,diffHighlightPDF,parseXLSX,xlsxToCSV,
 cropToBox,splitByBookmarks,splitByFileSize,rotateFiltered,triFoldMarksPDF,dutchCutMultiPDF
} from '../prepress_extra.js'
import {zipSync,strToU8} from '../archive/browser.js'

function makeDoc(pages=4,w=288,h=432){
 const d=new M.PDFDocument()
 const f=d.addSimpleFont(new M.Font('Helvetica'))
 for(let i=0;i<pages;i++){
  d.insertPage(-1,d.addPage([0,0,w,h],0,{Font:{F1:f}},`q 0.9 0.95 1 rg 0 0 ${w} ${h} re f Q BT /F1 16 Tf 30 200 Td (Doc Page ${i+1}) Tj ET`))
 }
 const b=d.saveToBuffer('compress'),bytes=b.asUint8Array().slice()
 b.destroy();d.destroy()
 return M.Document.openDocument(bytes,'application/pdf')
}

// 1. Presets, least-waste sheet & auto-suggestion
{
 assert.equal(JOB_PRESETS.length,11)
 assert.ok(PRESS_SHEETS.length>=8)
 const best=suggestBestSheet(88.9,50.8) // US business card
 assert.ok(best&&best.count>=10&&best.yieldPct>50)
 const d=makeDoc(8,288,432)
 try{
  const s=suggestLayout(d)
  assert.equal(s.preset,'booklet')
  assert.ok(s.bestSheet)
 }finally{d.destroy()}
 console.log('Presets, least-waste sheet and auto-suggestion passed.')
}

// 2. Poster Tiling (2x2)
{
 const d=makeDoc(1,400,600)
 try{
  const out=M.Document.openDocument(tilePoster(d,{cols:2,rows:2,overlapMm:10}),'application/pdf')
  assert.equal(out.countPages(),4)
  out.destroy()
 }finally{d.destroy()}
 console.log('Poster tiling (2x2 with overlap) passed.')
}

// 3. Top-Bound Wall Calendar
{
 const d=makeDoc(8,432,288)
 try{
  const out=M.Document.openDocument(calendarSheets(d,{wMm:304.8,hMm:457.2}),'application/pdf')
  assert.equal(out.countPages(),4)
  out.destroy()
 }finally{d.destroy()}
 console.log('Wall calendar imposition passed.')
}

// 4. Dutch Cut Gang Sheet Packer
{
 const res=dutchCutLayout([
  {id:'A',wMm:100,hMm:150,qty:4,lock:false},
  {id:'B',wMm:90,hMm:55,qty:6,lock:false}
 ],320,450,5,3)
 assert.equal(res.placed.length,10)
 assert.equal(res.overflow.length,0)
 assert.ok(res.utilisationPct>30)
 console.log(`Dutch cut gang sheet passed (yield=${res.utilisationPct}%, waste=${res.wastePct}%).`)
}

// 5. CutContour Sticker Spot Line
{
 const d=makeDoc(1,144,144)
 try{
  const rectOut=M.Document.openDocument(addCutContour(d,{borderMm:3,shape:'rect'}),'application/pdf')
  const ovalOut=M.Document.openDocument(addCutContour(d,{borderMm:3,shape:'oval'}),'application/pdf')
  assert.equal(rectOut.countPages(),1)
  assert.equal(ovalOut.countPages(),1)
  rectOut.destroy();ovalOut.destroy()
 }finally{d.destroy()}
 console.log('Sticker CutContour (rect & oval) passed.')
}

// 6. Add Mirror Bleed (BleedMaker)
{
 const d=makeDoc(1,200,300)
 try{
  const out=M.Document.openDocument(addMirrorBleed(d,3,100),'application/pdf')
  const info=inspectPageBoxes(out,0,'mm')
  assert.equal(info.hasExplicitTrim,true)
  assert.equal(info.hasBleed,true)
  assert.ok(info.BleedBox.w>info.TrimBox.w+5.5)
  out.destroy()
 }finally{d.destroy()}
 console.log('Add mirror bleed (BleedMaker) passed.')
}

// 7. Shift / Nudge / Rotate / Scale Content
{
 const d=makeDoc(2,288,432)
 try{
  const out=M.Document.openDocument(transformPageContent(d,[0],{dxMm:5,dyMm:-3,angleDeg:2,scale:0.95}),'application/pdf')
  assert.equal(out.countPages(),2)
  out.destroy()
 }finally{d.destroy()}
 console.log('Shift/nudge/rotate/scale page content passed.')
}

// 8. Mirror / Flip Horizontal & Vertical
{
 const d=makeDoc(1,288,432)
 try{
  const h=M.Document.openDocument(mirrorPages(d,true),'application/pdf')
  const v=M.Document.openDocument(mirrorPages(d,false),'application/pdf')
  assert.equal(h.countPages(),1)
  assert.equal(v.countPages(),1)
  h.destroy();v.destroy()
 }finally{d.destroy()}
 console.log('Mirror / flip pages (H & V) passed.')
}

// 9. Split 2-Page Spreads into Single Pages
{
 const d=makeDoc(2,600,400)
 try{
  const out=M.Document.openDocument(splitSpreads(d),'application/pdf')
  assert.equal(out.countPages(),4)
  out.destroy()
 }finally{d.destroy()}
 console.log('Split spreads into single pages passed.')
}

// 10. Overlay PDF (Above & Behind)
{
 const a=makeDoc(2,288,432),b=makeDoc(1,288,432)
 try{
  const top=M.Document.openDocument(overlayPDF(a,b,{above:true}),'application/pdf')
  const bot=M.Document.openDocument(overlayPDF(a,b,{above:false}),'application/pdf')
  assert.equal(top.countPages(),2)
  assert.equal(bot.countPages(),2)
  top.destroy();bot.destroy()
 }finally{a.destroy();b.destroy()}
 console.log('Overlay PDF (above & behind) passed.')
}

// 11. Variable Data Printing (VDP) from CSV
{
 const csv='Name,TicketNo\n"Alice, A.",1001\nBob,1002\nCarol,1003\n'
 const parsed=parseCSV(csv)
 assert.equal(parsed.records.length,3)
 assert.equal(parsed.records[0].Name,'Alice, A.')
 const tpl=makeDoc(1,288,144)
 try{
  const out=M.Document.openDocument(applyVDP(tpl,csv,{template:'Hello {{Name}} #{{TicketNo}}',xMm:10,yMm:10,fontSize:12}),'application/pdf')
  assert.equal(out.countPages(),3)
  const p=out.loadPage(1),st=p.toStructuredText('')
  assert.ok(st.asText().includes('Bob #1002'))
  st.destroy();p.destroy();out.destroy()
 }finally{tpl.destroy()}
 console.log('VDP (CSV import + personalized PDF generation) passed.')
}

// 12. Insert Blanks Every N, Interleave PDFs & Compress
{
 const a=makeDoc(3,288,432),b=makeDoc(2,288,432)
 try{
  const blanks=M.Document.openDocument(insertBlanksEveryN(a,1),'application/pdf')
  assert.equal(blanks.countPages(),5)
  blanks.destroy()
  const inter=M.Document.openDocument(interleavePDFs(a,b),'application/pdf')
  assert.equal(inter.countPages(),5)
  inter.destroy()
  const comp=M.Document.openDocument(compressPDF(a,96,60),'application/pdf')
  assert.equal(comp.countPages(),3)
  comp.destroy()
 }finally{a.destroy();b.destroy()}
 console.log('Insert blanks every N, interleave PDFs and compress passed.')
}

// 13. Cut & Stack Batch Size
{
 const d=makeDoc(12,288,432)
 try{
  const plan=layout(d,{
   mode:'stack',unit:'in',book:false,auto:false,scaleToFit:true,cutStackBatch:4,
   cols:2,rows:2,W:457.2,H:304.8,bleed:0,trim:null,marks:false,grip:0,extra:0,copies:1,waste:0,bar:false
  })
  assert.equal(plan.sides.length,3)
  console.log('Cut & stack batch size passed.')
 }finally{d.destroy()}
}

// 14. Dutch Cut Gang Sheet PDF Export
{
 const d=makeDoc(2,180,108)
 try{
  const bytes=dutchCutSheets(d,{sheetWMm:304.8,sheetHMm:457.2,qtyPerPage:5})
  const out=M.Document.openDocument(bytes,'application/pdf')
  assert.ok(out.countPages()>=1)
  out.destroy()
  console.log('Dutch cut gang sheet PDF export passed.')
 }finally{d.destroy()}
}

// 15. HTML DOM ID & UI Binding Integrity Audit
{
 const rootDir=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
 const html=fs.readFileSync(path.join(rootDir,'index.html'),'utf8')
 const ids=new Map()
 for(const m of html.matchAll(/\bid=(?:"([^"]+)"|'([^']+)'|([^\s>]+))/g)){
  const id=m[1]||m[2]||m[3]
  ids.set(id,(ids.get(id)||0)+1)
 }
 const dupes=[...ids.entries()].filter(([,c])=>c>1)
 assert.deepEqual(dupes,[],'Duplicate HTML IDs found')
 const edit=fs.readFileSync(path.join(rootDir,'edit.js'),'utf8')
 const missing=[]
 for(const m of edit.matchAll(/\$\(['"]([^'"]+)['"]\)/g)){
  const id=m[1]
  if(id==='peakMarker32')continue
  if(!ids.has(id))missing.push(id)
 }
 assert.deepEqual([...new Set(missing)],[],'Missing DOM IDs referenced in edit.js')
 console.log(`HTML DOM & UI binding audit passed (${ids.size} unique IDs, 0 duplicates, 0 missing bindings).`)
}

// 16. PDF Layers (OCG): addLayer, listLayers & setLayerVisible
{
 const d=makeDoc(1,288,432)
 try{
  const i1=addLayer(d,'CutContour')
  const i2=addLayer(d,'ProofNotes')
  let layers=listLayers(d)
  assert.equal(layers.length,2)
  assert.equal(layers[i1].name,'CutContour')
  assert.equal(layers[i1].visible,true)
  setLayerVisible(d,i2,false)
  layers=listLayers(d)
  assert.equal(layers[i1].visible,true)
  assert.equal(layers[i2].visible,false)
  console.log('PDF Layers (OCG) add/list/toggle passed.')
 }finally{d.destroy()}
}

// 17. Compare Two PDFs & Visual Diff Highlight PDF
{
 const a=makeDoc(2,288,432)
 const b=makeDoc(2,288,432)
 try{
  const same=comparePDFs(a,b,48)
  assert.equal(same.changedPages,0)
  // Modify b page 2
  const d=new M.PDFDocument(),f=d.addSimpleFont(new M.Font('Helvetica'))
  d.insertPage(-1,d.addPage([0,0,288,432],0,{Font:{F1:f}},'BT /F1 24 Tf 40 200 Td (Modified) Tj ET'))
  d.insertPage(-1,d.addPage([0,0,288,432],0,{Font:{F1:f}},'BT /F1 24 Tf 40 200 Td (Changed Page 2) Tj ET'))
  const buf=d.saveToBuffer('compress'),c=M.Document.openDocument(buf.asUint8Array().slice(),'application/pdf')
  buf.destroy();d.destroy()
  const diff=comparePDFs(a,c,48)
  assert.equal(diff.changedPages,2)
  assert.equal(diff.pages[0].textChanged,true)
  const diffPdf=M.Document.openDocument(diffHighlightPDF(a,c,48),'application/pdf')
  assert.equal(diffPdf.countPages(),2)
  diffPdf.destroy();c.destroy()
  console.log('PDF file comparison and visual diff PDF passed.')
 }finally{a.destroy();b.destroy()}
}

// 18. Excel .xlsx Parser & xlsxToCSV for VDP
{
 const ss='<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Name</t></si><si><t>Badge</t></si><si><t>Alice</t></si><si><t>Bob</t></si></sst>'
 const sh='<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>101</v></c></row><row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3" t="inlineStr"><is><t>202</t></is></c></row></sheetData></worksheet>'
 const xlsx=zipSync({'xl/sharedStrings.xml':strToU8(ss),'xl/worksheets/sheet1.xml':strToU8(sh)})
 const parsed=parseXLSX(xlsx)
 assert.deepEqual(parsed.headers,['Name','Badge'])
 assert.equal(parsed.records.length,2)
 assert.equal(parsed.records[0].Name,'Alice')
 assert.equal(parsed.records[0].Badge,'101')
 assert.equal(parsed.records[1].Badge,'202')
 const csv=xlsxToCSV(xlsx)
 assert.ok(csv.includes('Alice,101'))
 console.log('Excel .xlsx VDP parser and xlsxToCSV passed.')
}

// 19. One-click Crop to TrimBox / BleedBox
{
 const d=makeDoc(1,300,400)
 try{
  d.findPage(0).put('TrimBox',[20,20,280,380])
  const n=cropToBox(d,'TrimBox')
  assert.equal(n,1)
  const info=inspectPageBoxes(d,0,'pt')
  const mb=d.findPage(0).get('MediaBox')
  assert.equal(mb.get(2).asNumber()-mb.get(0).asNumber(),260)
  assert.equal(mb.get(3).asNumber()-mb.get(1).asNumber(),360)
  assert.ok(info)
  console.log('One-click crop to TrimBox passed.')
 }finally{d.destroy()}
}

// 20. Split by Bookmarks & Split by File Size
{
 const d=makeDoc(4,288,432)
 try{
  const it=d.outlineIterator()
  it.insert({title:'Sec 1',uri:'#page=1',open:false})
  it.insert({title:'Sec 2',uri:'#page=3',open:false})
  it.destroy()
  const bmParts=splitByBookmarks(d,'doc')
  assert.equal(bmParts.length,2)
  const sizeParts=splitByFileSize(d,1024,'doc')
  assert.ok(sizeParts.length>=1)
  console.log('Split by bookmarks and split by file size passed.')
 }finally{d.destroy()}
}

// 21. Filtered Rotation (odd / even / portrait / landscape)
{
 const d=makeDoc(4,288,432)
 try{
  const changed=rotateFiltered(d,'even',90)
  assert.equal(changed,2)
  assert.equal(d.findPage(0).get('Rotate').asNumber()||0,0)
  assert.equal(d.findPage(1).get('Rotate').asNumber(),90)
  assert.equal(d.findPage(3).get('Rotate').asNumber(),90)
  console.log('Filtered page rotation (even/odd/orientation) passed.')
 }finally{d.destroy()}
}

// 22. Tri-Fold Marks (tucked panel) & Multi-File Dutch Cut Gang Sheet
{
 const a=makeDoc(1,792,612),b=makeDoc(1,252,144)
 try{
  const tri=M.Document.openDocument(triFoldMarksPDF(a,{tuckMm:2,marginMm:8}),'application/pdf')
  assert.equal(tri.countPages(),1)
  tri.destroy()
  const multi=M.Document.openDocument(dutchCutMultiPDF([{doc:a,qty:1},{doc:b,qty:3}],{sheetWMm:457.2,sheetHMm:304.8}),'application/pdf')
  assert.ok(multi.countPages()>=1)
  multi.destroy()
  console.log('Tri-fold tucked panel marks and multi-file Dutch Cut gang sheet passed.')
 }finally{a.destroy();b.destroy()}
}
