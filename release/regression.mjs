// SPDX-License-Identifier: AGPL-3.0-or-later
// Run with node release/regression.mjs from the application directory.
import * as M from 'mupdf'
import assert from 'node:assert/strict'
import {source,rewrite} from '../native.js'
import {convertPage} from '../colour.js'
import {documentChecks} from '../preflight.js'
import {profile} from '../proof.js'
const d=new M.PDFDocument()
d.insertPage(-1,d.addPage([0,0,180,180],0,{},'10 10 50 55 re 1 0 0 0 k 0 G B'))
const model=source(d,0),item=model.items[0]
assert.equal(item.type,'Path')
const opts={duplicate:true,mirror:true,scale:1,scaleY:.8,dx:120,dy:0,width:'',fill:'0 100 0 0',stroke:'0 0 0 100'}
assert.throws(()=>rewrite(d,0,model,item,{...opts,fill:'0 0 101 0'}))
rewrite(d,0,model,item,opts)
const updated=source(d,0)
assert.equal(updated.items.length,2)
assert(updated.s.includes('0.000000 1.000000 0.000000 0.000000 k 0.000000 0.000000 0.000000 1.000000 K'))
d.insertPage(-1,d.addPage([0,0,100,100],0,{},'/DeviceRGB cs 1 0 0 sc 0 0 50 50 re f q 0 g Q 0 1 0 scn 50 0 50 50 re f /DeviceRGB CS 0 0 1 SC 0 0 m 90 90 l S'))
assert.equal(convertPage(d,1),3)
assert(!source(d,1).s.includes('DeviceRGB'))
assert.throws(()=>profile(new Uint8Array(200),'invalid'))
const rows=[]
documentChecks(d,(...r)=>rows.push(r))
assert(rows.some(r=>r[1]==='Output intent'))
d.destroy()
console.log('Object, colour and preflight regression checks passed.')

import {originalWidth,fitRun} from '../flow.js'
const sample=new M.PDFDocument()
const font=sample.addObject({Type:'Font',Subtype:'Type1',BaseFont:'Helvetica',Encoding:'WinAnsiEncoding'})
sample.insertPage(-1,sample.addPage([0,0,300,300],0,{Font:{F:font}},'BT /F 12 Tf 30 250 Td [(WW) 100 (WW)] TJ ET'))
const page=sample.findPage(0),model29=source(sample,0),text=model29.items[0]
const width=originalWidth(page,model29,text)
assert(Math.abs(width-(4*.944-.1)*12*25.4/72)<.02)
const options={text:'iiiiiiii',widthMM:width,maxLines:1,align:1,leading:14,shrink:false}
assert(fitRun(page,model29,text,options).content.includes('TJ'))
options.text='WWWWW'
assert.throws(()=>fitRun(page,model29,text,options),/exceeds/)
options.shrink=true
assert(fitRun(page,model29,text,options).content.endsWith('/F 12.000000 Tf'))
options.text='WWWWWWWWWWWW'
assert.throws(()=>fitRun(page,model29,text,options),/exceeds/)
sample.destroy()
console.log('Measured fit, kerning, shrink and overflow checks passed.')

import {inspect,preview} from '../inspect.js'
const colours=new M.PDFDocument()
const helv=colours.addObject({Type:'Font',Subtype:'Type1',BaseFont:'Helvetica'})
colours.insertPage(-1,colours.addPage([0,0,150,150],0,{Font:{F:helv}},'BT /F 10 Tf 10 100 Td 0 0 0 1 k (K) Tj 0 0 0 rg (RGB) Tj .6 .4 .4 1 k (Rich) Tj 1 1 1 1 k (All) Tj ET'))
const inks=new Map()
inspect(colours.loadPage(0),1,inks)
const flags=[...inks.values()].map(row=>row.flag)
assert(flags.includes('RGB black text')&&flags.includes('Rich black')&&flags.includes('')&&flags.some(f=>f.includes('400%')))
let mapData
const ctx={createImageData(){return {data:new Uint8Array(16)}},putImageData(img){mapData=img.data}}
preview({getContext:()=>ctx},{getPixels:()=>[0,0,0,255,10,0,4,255,255,255,255,255,0,0,0,0]},6,300)
assert.deepEqual([...mapData],[33,106,208,255,215,118,5,255,205,42,53,255,255,255,255,255])
colours.destroy()
console.log('CMYK map and black text risk checks passed.')

import {inkSamples} from '../production.js'
const samples32=new Uint8Array(500*4)
for(let i=0;i<500;i+=30)samples32.fill(255,i*4,i*4+4)
assert.equal(inkSamples(samples32,500,72,400).length,0)
assert.equal(inkSamples(samples32,500,72,300).length,12)
const edge32=new Uint8Array(120)
edge32.set([255,255,255,20,255,255,255,70],27*4)
const peaks=inkSamples(edge32,30,72,300)
assert.equal(peaks.length,1)
assert.equal(peaks[0].x,28)
assert.equal(peaks[0].total,327.451)
console.log('Peak selection, limit and spacing passed.')

import {layout,sheets,sheetCSV} from '../impose.js'
const stock=new M.PDFDocument(),pt33=72/25.4
for(let i=0;i<10;i++)stock.insertPage(-1,stock.addPage([0,0,100*pt33,140*pt33],0,{},'0 1 0 0 k 0 0 10 10 re f'))
const config={W:450,H:320,marks:true,trim:null,bleed:0,book:false,mode:'stack',auto:true,grip:12,bar:true,copies:1000,waste:5}
const cutStack=layout(stock,config)
const sequence=cutStack.sides[0].flatMap((_,j)=>cutStack.sides.map(side=>side[j])).filter(i=>i<10)
assert.deepEqual(sequence,[0,1,2,3,4,5,6,7,8,9])
const booklet=layout(stock,{...config,book:true,mode:'book',signature:8})
assert.deepEqual(booklet.sides,[[7,0],[1,6],[5,2],[3,4],[11,8],[9,10]])
assert.equal(booklet.blanks,2)
assert.equal(booklet.good,3000)
assert.equal(booklet.waste,150)
assert.throws(()=>layout(stock,{...config,W:90}))
const repeat=layout(stock,{...config,mode:'repeat'})
assert(repeat.sides.every((side,i)=>side.every(n=>i===n)))
assert.equal(repeat.good,10*Math.ceil(config.copies/repeat.sides[0].length))
const single={...config,auto:false,turn:true,cols:1,rows:1}
for(const angle of [0,90,180,270]){
 const opts={...single,turn:false,mode:'grid',ids:[2,0],pageAngles:{2:angle}}
 const imposed=layout(stock,opts)
 const records=sheetCSV(imposed,opts).trim().split('\n').slice(1)
 assert.deepEqual(records.map(x=>Number(x.split(',')[7])),[angle,0])
 const output=M.Document.openDocument(sheets(stock,opts,imposed),'application/pdf')
 assert.equal(output.countPages(),2)
 output.destroy()
}
const one=layout(stock,single)
assert.equal(sheetCSV(one,single).split('\n').length,11)
const result33=M.Document.openDocument(sheets(stock,single,one),'application/pdf')
const page33=result33.loadPage(0),bounds33=page33.getBounds('TrimBox')
assert(Math.abs(bounds33[2]-bounds33[0]-140*pt33)<.01)
assert(Math.abs(bounds33[3]-bounds33[1]-100*pt33)<.01)
assert(Math.abs(bounds33[1]-one.my)<.01)
page33.destroy();result33.destroy();stock.destroy()
console.log('Imposition, signatures, quantities and rotated trim passed.')

import {cutGuides} from '../impose.js'
const labels=new M.PDFDocument()
for(let i=0;i<3;i++)labels.insertPage(-1,labels.addPage([0,0,72,72],0,{},'0 1 0 0 k 0 0 72 72 re f'))
const sticker={mode:'labels',W:210,H:297,margin:5,spacing:3,trim:null,bleed:0,itemW:38,itemH:38,orientation:'auto',shape:'oval',quantity:27,packing:'mix',waste:0,fit:'cover'}
for(const [W,H,capacity] of [[304.8,457.2,70],[292.1,457.2,60],[297,420,70],[210,297,28]]){
 const opt={...sticker,W,H},plan=layout(labels,opt)
 assert.equal(plan.cols*plan.rows,capacity)
 assert.equal(plan.sides.flat().length,81)
 const cuts=M.Document.openDocument(cutGuides(opt,plan),'application/pdf')
 assert.equal(cuts.countPages(),Math.ceil(81/capacity))
 assert.equal(cuts.findPage(0).get('Resources','ColorSpace','Cut',1).asName(),'CutContour')
 cuts.destroy()
}
assert.throws(()=>layout(labels,{...sticker,bleed:2}),/spacing|between cuts/)
assert.equal(layout(labels,{...sticker,packing:'exact',quantity:29}).sides.length,6)
assert(layout(labels,{...sticker,itemW:10,itemH:10}).rows>12)
const subset={...sticker,ids:[0,2],spacingY:6,quantity:32,W:304.8,H:457.2,bleed:1,dots:true}
const mixed=layout(labels,subset)
const records=sheetCSV(mixed,subset).trim().split('\n').slice(1).map(row=>row.split(','))
assert.equal(records.length,64)
assert.deepEqual([...new Set(records.map(row=>row[6]))],['1','3'])
assert(Math.abs(records[mixed.cols][9]-records[0][9]-44)<0.001)
assert.equal(+records[0].at(-1),6)
assert.throws(()=>layout(labels,{...subset,spacingY:1}))
labels.destroy()
console.log('Digital stocks, label quantities, gutters and cut paths passed.')

const markDoc=new M.PDFDocument()
markDoc.insertPage(-1,markDoc.addPage([0,0,100,100],0,{},'1 0 0 0 k 0 0 100 100 re f'))
for(const [W,H] of [[304.8,457.2],[292.1,457.2],[297,420],[210,297],[297,210]]){
 const opt={...sticker,W,H,dots:true,bleed:1,quantity:3}
 const plan=layout(markDoc,opt)
 assert.equal(plan.dots.length,4)
 for(const {x,y,r} of plan.dots){
  assert(Math.abs(r/pt33-2.5)<.0001)
  assert(Math.min(x,y,W*pt33-x,H*pt33-y)>=r+opt.margin*pt33-.001)
  assert(Math.max(plan.mx-Math.min(x,W*pt33-x),plan.my-Math.min(y,H*pt33-y))>=r+(opt.bleed+2)*pt33-.001)
 }
 const cut=M.Document.openDocument(cutGuides(opt,plan),'application/pdf')
 const printed=M.Document.openDocument(sheets(markDoc,opt,plan),'application/pdf')
 const stream=d=>d.findPage(0).get('Contents').readStream().asString()
 assert(!stream(cut).includes('0 0 0 1 k'))
 assert.equal(stream(printed).split('0 0 0 1 k').pop().match(/h f/g).length,4)
 cut.destroy();printed.destroy()
}
markDoc.destroy()
console.log('Four K-only marks, radius, spacing and cut isolation passed.')

import {exportTIFF} from '../tiff.js'
import {inflateSync} from 'node:zlib'
const tdoc=new M.PDFDocument()
for(const w of [33,47])tdoc.insertPage(-1,tdoc.addPage([0,0,w,35],0,{},'1 0 0 0 k 0 0 15 20 re f'))
for(const mode of ['rgb','gray','cmyk']){
 let bytes
 await exportTIFF(tdoc,[0,1],'test',600,(_,data)=>bytes=data,()=>{},{mode,combined:true})
 const v=new DataView(bytes.buffer),u32=o=>v.getUint32(o,true),u16=o=>v.getUint16(o,true)
 assert.equal(u16(2),42)
 let at=u32(4)
 for(let i=0;i<2;i++){
  const t={}
  for(let n=0;n<u16(at);n++){
   const pos=at+2+n*12
   t[u16(pos)]=u32(pos+8)
  }
  assert.equal(u32(t[282]),600)
  const page=tdoc.loadPage(i),pm=page.toPixmap(M.Matrix.scale(600/72,600/72),{rgb:M.ColorSpace.DeviceRGB,cmyk:M.ColorSpace.DeviceCMYK,gray:M.ColorSpace.DeviceGray}[mode],false,true)
  assert.equal(pm.getWidth(),t[256])
  assert.equal(pm.getHeight(),t[257])
  assert(inflateSync(bytes.subarray(t[273],t[273]+t[279])).equals(Buffer.from(pm.getPixels())))
  pm.destroy();page.destroy()
  at=u32(at+2+12*u16(at))
 }
 assert.equal(at,0)
}
{
 let bytes
 await exportTIFF(tdoc,[0],'transfer',100,(_,data)=>bytes=data,()=>{},
  {mode:'rgba',mirror:true,size:{width:2,height:1,fit:'stretch'}})
 const v=new DataView(bytes.buffer,bytes.byteOffset),at=v.getUint32(4,true),tags={}
 for(let i=0;i<v.getUint16(at,true);i++){
  const pos=at+2+12*i
  tags[v.getUint16(pos,true)]=v.getUint32(pos+8,true)
 }
 assert.deepEqual([tags[256],tags[257],tags[338]],[200,100,1])
 const pixels=inflateSync(bytes.subarray(tags[273],tags[273]+tags[279]))
 assert.equal(pixels[4*(80*200+10)+3],0)
 assert.equal(pixels[4*(80*200+190)+3],255)
}
tdoc.destroy()
console.log('Multipage TIFF resolution and lossless channel checks passed.')

// Keep channel buffers independent and keep pending redactions out of conversions.
import {proof as makeProof} from '../proof.js'
import {rasterRedact} from '../review.js'
import {convert} from '../convert.js'
{
 const src=new M.PDFDocument()
 src.insertPage(-1,src.addPage([0,0,72,72],0,{},'1 0 0 0 k 0 0 72 72 re f'))
 const plates=M.Document.openDocument(await makeProof(src,[0],72,null,true,()=>{}),'application/pdf')
 assert.equal(plates.countPages(),4)
 for(let i=0;i<4;i++){
  const page=plates.loadPage(i),pm=page.toPixmap(M.Matrix.identity,M.ColorSpace.DeviceGray,false)
  assert.equal(pm.getPixels()[100],i?255:0)
  pm.destroy();page.destroy()
 }
 plates.destroy()
 const page=src.loadPage(0),mark=page.createAnnotation('Redact')
 mark.setRect([10,10,40,40]);mark.update();page.update();page.destroy()
 for(const format of ['png','jpg','docx','xlsx','tiff','pdf','extract'])
  await assert.rejects(convert(src,[0],'private',format,72,90,()=>assert.fail('Unexpected output'),()=>{},{}),/redaction/i)
 const safe=M.Document.openDocument(rasterRedact(src),'application/pdf')
 const p=safe.loadPage(0),pm=p.toPixmap(M.Matrix.identity,M.ColorSpace.DeviceRGB,false)
 assert.equal(p.getAnnotations().length,0)
 assert.deepEqual(Array.from(pm.getPixels().slice(3*20*73,3*20*73+3)),[0,0,0])
 pm.destroy();p.destroy();safe.destroy();src.destroy()
}
{
 const src=new M.PDFDocument()
 src.insertPage(-1,src.addPage([0,0,72,72],0,{},'0 1 0 rg 0 0 72 72 re f'))
 let writes=0,aborted=0,finished=0
 const sink={begin:()=>true,write(){if(++writes===3)throw Error('Disk full')},abort(){aborted++},finish(){finished++}}
 await assert.rejects(exportTIFF(src,[0],'large',100,null,()=>{},{size:{width:20,height:20,fit:'fit'},sink}),/Disk full/)
 assert.deepEqual([aborted,finished],[1,0])
 src.destroy()
}
console.log('Process plates, pending redactions, raster removal and interrupted TIFF checks passed.')

import {openInput} from '../import.js'
{
 const src=new M.PDFDocument()
 src.insertPage(-1,src.addPage([0,0,72,36],0,{},'1 0 0 rg 0 0 36 36 re f'))
 const p=src.loadPage(0)
 for(const ext of ['png','jpg']){
  const pm=p.toPixmap(M.Matrix.scale(2,2),M.ColorSpace.DeviceRGB,ext==='png')
  pm.setResolution(144,144)
  const imported=openInput(ext==='png'?pm.asPNG():pm.asJPEG(94),'page.'+ext)
  const q=imported.loadPage(0)
  assert.deepEqual(q.getBounds(),[0,0,72,36])
  q.destroy();imported.destroy();pm.destroy()
 }
 p.destroy()
 await exportTIFF(src,[0,0],'sheet',144,(name,data)=>{
  const imported=openInput(data,name)
  assert.equal(imported.countPages(),2)
  const q=imported.loadPage(1)
  assert.deepEqual(q.getBounds(),[0,0,72,36])
  q.destroy();imported.destroy()
 },()=>{},{mode:'cmyk',combined:true})
 assert.throws(()=>openInput(new Uint8Array([73,73,43,0]),'oversize.tif'),/BigTIFF/)
 src.destroy()
}
console.log('JPG, PNG and multipage CMYK TIFF import checks passed.')

import {cropToSelection} from '../crop.js'
for(const angle of [0,90,180,270]){
 const source=new M.PDFDocument()
 source.insertPage(-1,source.addPage([20,30,620,830],angle,{},'0 0 1 rg 0 0 620 830 re f'))
 const o=source.findPage(0)
 o.put('CropBox',[30,40,610,820]);o.put('UserUnit',2)
 o.put('TrimBox',[35,45,605,815]);o.put('BleedBox',[30,40,610,820])
 const p=source.loadPage(0)
 cropToSelection(p,[15,25,415,225])
 const buf=source.saveToBuffer()
 const reopened=M.Document.openDocument(buf.asUint8Array().slice(),'application/pdf')
 const result=reopened.loadPage(0)
 for(const key of ['MediaBox','CropBox','TrimBox','BleedBox'])assert.deepEqual(result.getBounds(key),[0,0,400,200])
 result.destroy();reopened.destroy();buf.destroy();p.destroy();source.destroy()
}
console.log('Selected-area physical page boxes and rotation checks passed.')
