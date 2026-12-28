// SPDX-License-Identifier: AGPL-3.0-or-later
// Comprehensive tests for streaming Classic TIFF & BigTIFF -> PDF import.
import assert from 'node:assert/strict'
import * as M from '../node_modules/mupdf/dist/mupdf.js'
import {zlibSync} from '../archive/browser.js'
import {openInput,openInputAsync} from '../import.js'
import {exportTIFF} from '../tiff.js'

function buildTiff({le=true,big=false,entries,extraChunks=[]}){
 const unit=big?8:4,entrySize=big?20:12,countBytes=big?8:2,hdrSize=big?16:8
 const typeSize={1:1,3:2,4:4,5:8,7:1,16:8}
 const sorted=[...entries].sort((a,b)=>a.id-b.id)
 let dataOff=hdrSize+countBytes+sorted.length*entrySize+unit
 // Align payload area to 8 bytes
 dataOff=Math.ceil(dataOff/8)*8
 const payloads=[]
 const resolved=[]
 for(const e of sorted){
  const sz=typeSize[e.type]
  const raw=new Uint8Array(e.values.length*sz)
  const v=new DataView(raw.buffer)
  if(e.type===1||e.type===7)raw.set(e.values)
  else if(e.type===3)e.values.forEach((n,i)=>v.setUint16(i*2,n,le))
  else if(e.type===4)e.values.forEach((n,i)=>v.setUint32(i*4,n,le))
  else if(e.type===16)e.values.forEach((n,i)=>v.setBigUint64(i*8,BigInt(n),le))
  else if(e.type===5)e.values.forEach(([num,den],i)=>{v.setUint32(i*8,num,le);v.setUint32(i*8+4,den,le)})
  if(raw.length<=unit)resolved.push({...e,inline:raw})
  else{
   const off=dataOff
   dataOff=Math.ceil((dataOff+raw.length)/8)*8
   payloads.push({off,bytes:raw})
   resolved.push({...e,off})
  }
 }
 const extraResolved=extraChunks.map(bytes=>{
  const off=dataOff
  dataOff=Math.ceil((dataOff+bytes.length)/8)*8
  return{off,bytes}
 })
 const buf=new Uint8Array(dataOff)
 const v=new DataView(buf.buffer)
 v.setUint16(0,le?0x4949:0x4d4d,false)
 v.setUint16(2,big?43:42,le)
 if(big){
  v.setUint16(4,8,le);v.setUint16(6,0,le)
  v.setBigUint64(8,BigInt(hdrSize),le)
 }else{
  v.setUint32(4,hdrSize,le)
 }
 let p=hdrSize
 if(big){v.setBigUint64(p,BigInt(resolved.length),le);p+=8}
 else{v.setUint16(p,resolved.length,le);p+=2}
 for(const e of resolved){
  v.setUint16(p,e.id,le)
  v.setUint16(p+2,e.type,le)
  if(big){
   v.setBigUint64(p+4,BigInt(e.values.length),le)
   if(e.inline)buf.set(e.inline,p+12)
   else v.setBigUint64(p+12,BigInt(e.off),le)
  }else{
   v.setUint32(p+4,e.values.length,le)
   if(e.inline)buf.set(e.inline,p+8)
   else v.setUint32(p+8,e.off,le)
  }
  p+=entrySize
 }
 if(big)v.setBigUint64(p,0n,le)
 else v.setUint32(p,0,le)
 for(const pl of payloads)buf.set(pl.bytes,pl.off)
 for(const ex of extraResolved)buf.set(ex.bytes,ex.off)
 return{bytes:buf,extraOffsets:extraResolved.map(x=>x.off)}
}

function makeSimpleTiff({w,h,spp,bps=8,photo,comp=1,pred=1,dpi=72,orient=1,le=true,big=false,extra=null,icc=null,pixels,tiles=null}){
 const raw=pixels
 const rowsPerStrip=h
 let dataChunks=[raw]
 if(comp===8)dataChunks=[zlibSync(raw,{level:1})]
 const offsetType=big?16:4
 const countType=big?16:4
 // Reserve header & IFD first to compute exact chunk offsets
 const stub=buildTiff({
  le,big,
  entries:[
   {id:256,type:4,values:[w]},
   {id:257,type:4,values:[h]},
   {id:258,type:3,values:Array(spp).fill(bps)},
   {id:259,type:3,values:[comp]},
   {id:262,type:3,values:[photo]},
   {id:274,type:3,values:[orient]},
   {id:277,type:3,values:[spp]},
   ...(tiles?[
    {id:322,type:4,values:[tiles.tw]},
    {id:323,type:4,values:[tiles.th]},
    {id:324,type:offsetType,values:tiles.chunks.map(()=>0)},
    {id:325,type:countType,values:tiles.chunks.map(c=>c.length)}
   ]:[
    {id:273,type:offsetType,values:dataChunks.map(()=>0)},
    {id:278,type:4,values:[rowsPerStrip]},
    {id:279,type:countType,values:dataChunks.map(c=>c.length)}
   ]),
   {id:282,type:5,values:[[dpi,1]]},
   {id:283,type:5,values:[[dpi,1]]},
   {id:296,type:3,values:[2]},
   ...(pred!==1?[{id:317,type:3,values:[pred]}]:[]),
   ...(extra?[{id:338,type:3,values:extra}]:[]),
   ...(icc?[{id:34675,type:7,values:icc}]:[])
  ],
  extraChunks:tiles?tiles.chunks:dataChunks
 })
 return buildTiff({
  le,big,
  entries:[
   {id:256,type:4,values:[w]},
   {id:257,type:4,values:[h]},
   {id:258,type:3,values:Array(spp).fill(bps)},
   {id:259,type:3,values:[comp]},
   {id:262,type:3,values:[photo]},
   {id:274,type:3,values:[orient]},
   {id:277,type:3,values:[spp]},
   ...(tiles?[
    {id:322,type:4,values:[tiles.tw]},
    {id:323,type:4,values:[tiles.th]},
    {id:324,type:offsetType,values:stub.extraOffsets},
    {id:325,type:countType,values:tiles.chunks.map(c=>c.length)}
   ]:[
    {id:273,type:offsetType,values:stub.extraOffsets},
    {id:278,type:4,values:[rowsPerStrip]},
    {id:279,type:countType,values:dataChunks.map(c=>c.length)}
   ]),
   {id:282,type:5,values:[[dpi,1]]},
   {id:283,type:5,values:[[dpi,1]]},
   {id:296,type:3,values:[2]},
   ...(pred!==1?[{id:317,type:3,values:[pred]}]:[]),
   ...(extra?[{id:338,type:3,values:extra}]:[]),
   ...(icc?[{id:34675,type:7,values:icc}]:[])
  ],
  extraChunks:tiles?tiles.chunks:dataChunks
 }).bytes
}

function encodePredictor2(buf,w,h,spp){
 const out=buf.slice()
 const row=w*spp
 for(let y=0;y<h;y++){
  const base=y*row
  for(let x=row-1;x>=spp;x--)out[base+x]=(out[base+x]-out[base+x-spp])&0xff
 }
 return out
}

function encodeLZW(src){
 const bits=[]
 let codeSize=9,nextCode=258
 const writeCode=code=>{for(let b=codeSize-1;b>=0;b--)bits.push((code>>b)&1)}
 const dict=new Map()
 writeCode(256)
 let w=''
 for(let i=0;i<src.length;i++){
  const ch=String.fromCharCode(src[i])
  const wk=w+ch
  if(wk.length===1||dict.has(wk))w=wk
  else{
   writeCode(w.length===1?w.charCodeAt(0):dict.get(w))
   if(nextCode<4095){
    dict.set(wk,nextCode++)
    if(codeSize<12&&nextCode===(1<<codeSize)-1)codeSize++
   }else{
    writeCode(256);dict.clear();codeSize=9;nextCode=258
   }
   w=ch
  }
 }
 if(w.length)writeCode(w.length===1?w.charCodeAt(0):dict.get(w))
 writeCode(257)
 const out=new Uint8Array(Math.ceil(bits.length/8))
 for(let i=0;i<bits.length;i++)if(bits[i])out[i>>3]|=1<<(7-(i&7))
 return out
}

function encodePackBits(src){
 const out=[]
 let i=0
 while(i<src.length){
  let run=1
  while(i+run<src.length&&run<128&&src[i+run]===src[i])run++
  if(run>=2){
   out.push((257-run)&0xff,src[i])
   i+=run
  }else{
   let start=i
   while(i<src.length&&i-start<128){
    if(i+1<src.length&&src[i]===src[i+1])break
    i++
   }
   const len=i-start
   out.push(len-1)
   for(let j=start;j<i;j++)out.push(src[j])
  }
 }
 return new Uint8Array(out)
}

function sampleRGB(doc,pageIdx=0,x=0.5,y=0.5){
 const p=doc.loadPage(pageIdx)
 try{
  const [x0,y0,x1,y1]=p.getBounds()
  const pm=p.toPixmap(M.Matrix.identity,M.ColorSpace.DeviceRGB,false)
  try{
   const px=pm.getPixels(),pw=pm.getWidth(),ph=pm.getHeight()
   const sx=Math.min(pw-1,Math.max(0,Math.floor(x*pw)))
   const sy=Math.min(ph-1,Math.max(0,Math.floor(y*ph)))
   const o=(sy*pw+sx)*3
   return[px[o],px[o+1],px[o+2]]
  }finally{pm.destroy()}
 }finally{p.destroy()}
}

function near(a,b,tol=10){
 return a.every((v,i)=>Math.abs(v-b[i])<=tol)
}

// 1. Classic uncompressed single-strip Flex RIP RGB & CMYK (with ICC profile)
{
 const w=16,h=12
 const rgb=new Uint8Array(w*h*3)
 for(let i=0;i<w*h;i++){rgb[i*3]=240;rgb[i*3+1]=20;rgb[i*3+2]=30}
 const d1=openInput(makeSimpleTiff({w,h,spp:3,photo:2,comp:1,dpi:72,pixels:rgb}),'rip-rgb.tif')
 try{
  assert.equal(d1.countPages(),1)
  const p=d1.loadPage(0);assert.deepEqual(p.getBounds(),[0,0,w,h]);p.destroy()
  assert(near(sampleRGB(d1),[240,20,30]),'RGB pixel mismatch')
 }finally{d1.destroy()}

 const cmyk=new Uint8Array(w*h*4)
 for(let i=0;i<w*h;i++){cmyk[i*4]=255;cmyk[i*4+1]=0;cmyk[i*4+2]=0;cmyk[i*4+3]=0}
 const fakeIcc=new Uint8Array(128)
 fakeIcc.set([0x43,0x4d,0x59,0x4b],16)
 const d2=openInput(makeSimpleTiff({w,h,spp:4,photo:5,comp:1,dpi:144,pixels:cmyk,icc:fakeIcc}),'rip-cmyk.tif')
 try{
  const p=d2.loadPage(0)
  assert.deepEqual(p.getBounds(),[0,0,w*72/144,h*72/144])
  p.destroy()
  const cs=d2.findPage(0).get('Resources','XObject','B0','ColorSpace')
  assert.equal(cs.get(0).asName(),'ICCBased')
 }finally{d2.destroy()}
}
console.log('1. Uncompressed RGB & CMYK (with ICC) passed.')

// 2. Multi-page Deflate TIFF (from exportTIFF) + Deflate with Predictor=2
{
 const src=new M.PDFDocument()
 src.insertPage(-1,src.addPage([0,0,72,36],0,{},'1 0 0 rg 0 0 72 36 re f'))
 src.insertPage(-1,src.addPage([0,0,72,36],0,{},'0 0 1 rg 0 0 72 36 re f'))
 await exportTIFF(src,[0,1],'multi',72,(name,data)=>{
  const d=openInput(data,name)
  try{
   assert.equal(d.countPages(),2)
   assert(near(sampleRGB(d,0),[255,0,0],15))
   assert(near(sampleRGB(d,1),[0,0,255],15))
  }finally{d.destroy()}
 },()=>{},{mode:'rgb',combined:true,compressed:true})
 src.destroy()

 const w=12,h=10,rgb=new Uint8Array(w*h*3)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=(y*w+x)*3;rgb[o]=x*20;rgb[o+1]=y*24;rgb[o+2]=128}
 const dPred=openInput(makeSimpleTiff({w,h,spp:3,photo:2,comp:8,pred:2,pixels:encodePredictor2(rgb,w,h,3)}),'pred2.tif')
 try{
  assert(near(sampleRGB(dPred,0,0.5,0.5),[rgb[(5*w+6)*3],rgb[(5*w+6)*3+1],128],5))
 }finally{dPred.destroy()}
}
console.log('2. Multi-page Deflate & Predictor=2 passed.')

// 3. LZW (Compression=5) + Predictor=2
{
 const w=16,h=12,rgb=new Uint8Array(w*h*3)
 for(let i=0;i<w*h;i++){rgb[i*3]=30;rgb[i*3+1]=200;rgb[i*3+2]=50}
 const encoded=encodeLZW(encodePredictor2(rgb,w,h,3))
 const d=openInput(makeSimpleTiff({w,h,spp:3,photo:2,comp:5,pred:2,pixels:encoded}),'lzw.tif')
 try{assert(near(sampleRGB(d),[30,200,50]))}finally{d.destroy()}
}
console.log('3. LZW + Predictor=2 passed.')

// 4. PackBits (Compression=32773)
{
 const w=16,h=12,rgb=new Uint8Array(w*h*3)
 for(let i=0;i<w*h;i++){rgb[i*3]=200;rgb[i*3+1]=120;rgb[i*3+2]=40}
 const d=openInput(makeSimpleTiff({w,h,spp:3,photo:2,comp:32773,pixels:encodePackBits(rgb)}),'packbits.tif')
 try{assert(near(sampleRGB(d),[200,120,40]))}finally{d.destroy()}
}
console.log('4. PackBits passed.')

// 5. 16-bit/channel RGB TIFF (LE and BE)
for(const le of [true,false]){
 const w=8,h=8,buf=new Uint8Array(w*h*3*2),v=new DataView(buf.buffer)
 for(let i=0;i<w*h;i++){
  v.setUint16(i*6,0x5011,le)
  v.setUint16(i*6+2,0xb022,le)
  v.setUint16(i*6+4,0x2033,le)
 }
 const d=openInput(makeSimpleTiff({w,h,spp:3,bps:16,photo:2,le,pixels:buf}),'16bit.tif')
 try{assert(near(sampleRGB(d),[0x50,0xb0,0x20],3))}finally{d.destroy()}
}
console.log('5. 16-bit RGB (LE & BE) passed.')

// 6. RGB + Alpha (ExtraSamples=[2]) and WhiteIsZero (Photometric=0)
{
 const w=8,h=8,rgba=new Uint8Array(w*h*4)
 for(let i=0;i<w*h;i++){rgba[i*4]=10;rgba[i*4+1]=220;rgba[i*4+2]=30;rgba[i*4+3]=128}
 const dA=openInput(makeSimpleTiff({w,h,spp:4,photo:2,extra:[2],pixels:rgba}),'alpha.tif')
 try{
  const im=dA.findPage(0).get('Resources','XObject','B0')
  assert(!im.get('SMask').isNull(),'expected SMask for ExtraSamples alpha')
 }finally{dA.destroy()}

 const gray=new Uint8Array(w*h).fill(255) // WhiteIsZero: 255 -> black
 const dW=openInput(makeSimpleTiff({w,h,spp:1,photo:0,pixels:gray}),'wiz.tif')
 try{assert(near(sampleRGB(dW),[0,0,0],5))}finally{dW.destroy()}
}
console.log('6. RGB+Alpha SMask & WhiteIsZero passed.')

// 7. Tiled TIFF with non-multiple dimensions (40x35, tile 16x16)
{
 const w=40,h=35,tw=16,th=16,chunks=[]
 for(let ty=0;ty<Math.ceil(h/th);ty++){
  for(let tx=0;tx<Math.ceil(w/tw);tx++){
   const t=new Uint8Array(tw*th*3)
   for(let i=0;i<tw*th;i++){t[i*3]=tx*100;t[i*3+1]=ty*100;t[i*3+2]=200}
   chunks.push(t)
  }
 }
 const dT=openInput(makeSimpleTiff({w,h,spp:3,photo:2,comp:1,tiles:{tw,th,chunks}}),'tiled.tif')
 try{
  assert(near(sampleRGB(dT,0,0.1,0.1),[0,0,200],5))
  assert(near(sampleRGB(dT,0,0.9,0.95),[200,200,200],5))
 }finally{dT.destroy()}
}
console.log('7. Tiled TIFF (40x35, 16x16 tiles) passed.')

// 8. Real BigTIFF (64-bit offsets) + truncated BigTIFF error
{
 const w=12,h=10,rgb=new Uint8Array(w*h*3)
 for(let i=0;i<w*h;i++){rgb[i*3]=15;rgb[i*3+1]=95;rgb[i*3+2]=245}
 const dB=openInput(makeSimpleTiff({w,h,spp:3,photo:2,comp:1,big:true,pixels:rgb}),'big.tif')
 try{assert(near(sampleRGB(dB),[15,95,245],5))}finally{dB.destroy()}
 assert.throws(()=>openInput(new Uint8Array([73,73,43,0]),'oversize.tif'),/BigTIFF/)
}
console.log('8. Real BigTIFF & truncated BigTIFF guard passed.')

// 9. Orientation 6 (90° CW) swaps page width & height
{
 const w=24,h=12,rgb=new Uint8Array(w*h*3).fill(180)
 const dO=openInput(makeSimpleTiff({w,h,spp:3,photo:2,orient:6,pixels:rgb}),'orient6.tif')
 try{
  const p=dO.loadPage(0)
  assert.deepEqual(p.getBounds(),[0,0,h,w])
  p.destroy()
 }finally{dO.destroy()}
}
console.log('9. Orientation 6 dimension swap passed.')

// 10. Virtual 750 MB uncompressed CMYK TIFF via async Range reader (zero 750 MB allocation!)
{
 const w=16000,h=12288,spp=4
 const rawBytes=w*h*spp // 786,432,000 bytes (~750 MiB)
 const headerOnly=buildTiff({
  le:true,big:false,
  entries:[
   {id:256,type:4,values:[w]},
   {id:257,type:4,values:[h]},
   {id:258,type:3,values:[8,8,8,8]},
   {id:259,type:3,values:[1]},
   {id:262,type:3,values:[5]},
   {id:273,type:4,values:[512]},
   {id:277,type:3,values:[4]},
   {id:278,type:4,values:[h]},
   {id:279,type:4,values:[rawBytes]},
   {id:282,type:5,values:[[150,1]]},
   {id:283,type:5,values:[[150,1]]},
   {id:296,type:3,values:[2]}
  ]
 }).bytes
 const totalSize=512+rawBytes
 const virtualReader={
  size:totalSize,
  async read(offset,length){
   const end=Math.min(totalSize,offset+length)
   const out=new Uint8Array(Math.max(0,end-offset))
   if(offset<headerOnly.length){
    out.set(headerOnly.subarray(offset,Math.min(headerOnly.length,end)),0)
   }
   // Leave pixel bytes as 0 (pure white CMYK), filling a small magenta stripe at top
   if(offset<512+w*4*2){
    const start=Math.max(0,512-offset)
    for(let i=start;i+3<out.length;i+=4){out[i]=0;out[i+1]=255;out[i+2]=0;out[i+3]=0}
   }
   return out
  }
 }
 let progressCalls=0
 const d750=await openInputAsync(virtualReader,'banner-750mb.tif',()=>{progressCalls++})
 try{
  assert.equal(d750.countPages(),1)
  assert(progressCalls>0,'expected progress callbacks during 750 MB import')
  const p=d750.loadPage(0)
  const [x0,y0,x1,y1]=p.getBounds()
  assert(Math.abs(x1-x0-w*72/150)<0.1,'physical width mismatch')
  assert(Math.abs(y1-y0-h*72/150)<0.1,'physical height mismatch')
  const pm=p.toPixmap(M.Matrix.scale(0.05,0.05),M.ColorSpace.DeviceRGB,false)
  assert(pm.getWidth()>0&&pm.getHeight()>0)
  pm.destroy();p.destroy()
 }finally{d750.destroy()}
 console.log('10a. Virtual 750 MB uncompressed CMYK TIFF passed (progress updates:',progressCalls,').')

 // 10b. Automatic memory-cap downsampling on noisy data
 const nw=200,nh=200,nRaw=new Uint8Array(nw*nh*3)
 let seed=123456789
 for(let i=0;i<nRaw.length;i++){seed=(seed*1664525+1013904223)>>>0;nRaw[i]=(seed>>>24)&0xff}
 const noisy=makeSimpleTiff({w:nw,h:nh,spp:3,photo:2,comp:1,dpi:72,pixels:nRaw})
 const dDown=await openInputAsync(noisy,'noisy.tif',null,{maxWasmBytes:32*1024})
 try{
  assert(dDown._importNote&&dDown._importNote.includes('scaled'),'expected downsampling importNote')
  const p=dDown.loadPage(0)
  assert.deepEqual(p.getBounds(),[0,0,nw,nh])
  p.destroy()
 }finally{dDown.destroy()}
 console.log('10b. Automatic memory-budget downsampling passed.')
}
