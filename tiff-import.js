// SPDX-License-Identifier: AGPL-3.0-or-later
// Streaming Classic TIFF & BigTIFF -> PDF importer.
// Reads strips/tiles/bands incrementally from JS buffers, File/Blob slices,
// or async Range readers without loading the full TIFF into MuPDF WASM.
import * as M from './node_modules/mupdf/dist/mupdf.js'
import {zlibSync,unzlibSync,inflateSync} from './archive/browser.js'

const NEEDED_TAGS=new Set([
 254, // NewSubfileType
 256, // ImageWidth
 257, // ImageLength
 258, // BitsPerSample
 259, // Compression
 262, // PhotometricInterpretation
 273, // StripOffsets
 274, // Orientation
 277, // SamplesPerPixel
 278, // RowsPerStrip
 279, // StripByteCounts
 282, // XResolution
 283, // YResolution
 284, // PlanarConfiguration
 296, // ResolutionUnit
 317, // Predictor
 320, // ColorMap
 322, // TileWidth
 323, // TileLength
 324, // TileOffsets
 325, // TileByteCounts
 332, // InkSet
 338, // ExtraSamples
 347, // JPEGTables
 34675 // ICC Profile
])

const TYPE_SIZE={1:1,2:1,3:2,4:4,5:8,6:1,7:1,8:2,9:4,10:8,11:4,12:8,16:8,17:8,18:8}
const DEFAULT_MAX_WASM_BYTES=220*1024*1024
const BAND_TARGET_BYTES=16*1024*1024
const FLATE_CONCURRENCY=4
const MAX_PAGES=2000

async function compressFlateAsync(u8){
 if(typeof CompressionStream==='function'){
  try{
   const cs=new CompressionStream('deflate')
   const w=cs.writable.getWriter()
   const outP=new Response(cs.readable).arrayBuffer()
   w.write(u8)
   w.close()
   return new Uint8Array(await outP)
  }catch{}
 }
 return zlibSync(u8,{level:1})
}

async function decodeDeflateAsync(src){
 if(typeof DecompressionStream==='function'){
  try{
   const fmt=isZlibHeader(src)?'deflate':'deflate-raw'
   const ds=new DecompressionStream(fmt)
   const w=ds.writable.getWriter()
   const outP=new Response(ds.readable).arrayBuffer()
   w.write(src)
   w.close()
   return new Uint8Array(await outP)
  }catch{}
 }
 return decodeDeflate(src)
}

class UnsupportedTiffError extends Error{
 constructor(msg,big=false){
  super(msg)
  this.fallback=true
  this.big=big
 }
}

function makeSyncReader(bytes){
 const data=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes)
 return{
  sync:true,
  size:data.byteLength,
  read(off,len){
   if(off<0||off>=data.byteLength||len<=0)return new Uint8Array(0)
   return data.subarray(off,Math.min(data.byteLength,off+len))
  }
 }
}

function makeAsyncReader(source){
 if(source&&typeof source.read==='function'&&typeof source.size==='number'){
  return{sync:false,size:source.size,read:(off,len)=>source.read(off,len)}
 }
 if(typeof Blob!=='undefined'&&source instanceof Blob){
  return{
   sync:false,
   size:source.size,
   async read(off,len){
    const end=Math.min(source.size,off+len)
    if(off<0||off>=end)return new Uint8Array(0)
    return new Uint8Array(await source.slice(off,end).arrayBuffer())
   }
  }
 }
 const data=source instanceof Uint8Array?source:new Uint8Array(source)
 return{
  sync:false,
  size:data.byteLength,
  async read(off,len){
   if(off<0||off>=data.byteLength||len<=0)return new Uint8Array(0)
   return data.subarray(off,Math.min(data.byteLength,off+len))
  }
 }
}

function toView(u8){
 return new DataView(u8.buffer,u8.byteOffset,u8.byteLength)
}

function readSafeU64(v,off,le){
 const n=Number(v.getBigUint64(off,le))
 if(!Number.isSafeInteger(n))throw Error('TIFF offset exceeds supported safe integer range.')
 return n
}

function parseHeader(head,size){
 if(head.length<4)throw Error('Image data does not match the filename.')
 const v=toView(head)
 const order=v.getUint16(0,false)
 if(order!==0x4949&&order!==0x4d4d)throw Error('Image data does not match the filename.')
 const le=order===0x4949
 const magic=v.getUint16(2,le)
 if(magic===42){
  if(size<8||head.length<8)throw Error('Invalid or truncated TIFF file.')
  return{le,big:false,firstIfd:v.getUint32(4,le)}
 }
 if(magic===43){
  if(size<16||head.length<16)throw Error('Invalid or truncated BigTIFF file.')
  const offsetSize=v.getUint16(4,le)
  const zero=v.getUint16(6,le)
  if(offsetSize!==8||zero!==0)throw Error('Invalid or truncated BigTIFF file.')
  return{le,big:true,firstIfd:readSafeU64(v,8,le)}
 }
 throw Error('Image data does not match the filename.')
}

function decodeTagValues(bytes,type,count,le){
 const v=toView(bytes)
 if(type===7||type===1)return bytes.slice(0,count)
 const out=new Array(count)
 for(let i=0;i<count;i++){
  if(type===3)out[i]=v.getUint16(i*2,le)
  else if(type===4)out[i]=v.getUint32(i*4,le)
  else if(type===5){
   const num=v.getUint32(i*8,le),den=v.getUint32(i*8+4,le)
   out[i]=den?num/den:0
  }else if(type===16)out[i]=readSafeU64(v,i*8,le)
  else if(type===8)out[i]=v.getInt16(i*2,le)
  else if(type===9)out[i]=v.getInt32(i*4,le)
  else if(type===10){
   const num=v.getInt32(i*8,le),den=v.getInt32(i*8+4,le)
   out[i]=den?num/den:0
  }else if(type===11)out[i]=v.getFloat32(i*4,le)
  else if(type===12)out[i]=v.getFloat64(i*8,le)
  else out[i]=bytes[i]
 }
 return out
}

function parseIfdFromBuf(buf,le,big){
 const v=toView(buf)
 const unit=big?8:4
 const entrySize=big?20:12
 const countBytes=big?8:2
 if(buf.length<countBytes)throw Error('Truncated TIFF directory.')
 const numEntries=big?readSafeU64(v,0,le):v.getUint16(0,le)
 if(numEntries>10000)throw Error('TIFF directory has too many entries.')
 const needed=countBytes+numEntries*entrySize+unit
 if(buf.length<needed)return{need:needed}
 const rawEntries=[]
 let p=countBytes
 for(let i=0;i<numEntries;i++){
  const id=v.getUint16(p,le)
  const type=v.getUint16(p+2,le)
  const count=big?readSafeU64(v,p+4,le):v.getUint32(p+4,le)
  const valField=buf.subarray(p+4+unit,p+4+unit*2)
  p+=entrySize
  if(!NEEDED_TAGS.has(id))continue
  const sz=TYPE_SIZE[type]
  if(!sz)continue
  const byteLen=count*sz
  if(byteLen<=0)continue
  if(byteLen>128*1024*1024)continue
  if(byteLen<=unit){
   rawEntries.push({id,type,count,inline:valField.slice(0,byteLen)})
  }else{
   const fv=toView(valField)
   const offset=big?readSafeU64(fv,0,le):fv.getUint32(0,le)
   rawEntries.push({id,type,count,offset,byteLen})
  }
 }
 const nextIfd=big?readSafeU64(v,p,le):v.getUint32(p,le)
 return{rawEntries,nextIfd}
}

function buildIfd(rawEntries,payloads,le){
 const tags={}
 for(let i=0;i<rawEntries.length;i++){
  const e=rawEntries[i]
  const bytes=e.inline??payloads[i]
  if(!bytes||bytes.length<e.byteLen&&!e.inline)continue
  tags[e.id]=decodeTagValues(bytes,e.type,e.count,le)
 }
 return tags
}

function one(tags,id,fallback){
 const a=tags[id]
 return a&&a.length?a[0]:fallback
}

function parseIfdsSync(reader,hdr){
 const all=[],seen=new Set()
 let off=hdr.firstIfd
 while(off&&all.length<MAX_PAGES){
  if(seen.has(off)||off>=reader.size)break
  seen.add(off)
  let buf=reader.read(off,Math.min(4096,reader.size-off))
  let parsed=parseIfdFromBuf(buf,hdr.le,hdr.big)
  if(parsed.need){
   buf=reader.read(off,Math.min(parsed.need,reader.size-off))
   parsed=parseIfdFromBuf(buf,hdr.le,hdr.big)
   if(parsed.need)throw Error('Truncated TIFF directory.')
  }
  const payloads=parsed.rawEntries.map(e=>e.inline?null:reader.read(e.offset,e.byteLen))
  all.push(buildIfd(parsed.rawEntries,payloads,hdr.le))
  off=parsed.nextIfd
 }
 const full=all.filter(t=>one(t,254,0)!==1)
 return full.length?full:all
}

async function parseIfdsAsync(reader,hdr){
 const all=[],seen=new Set()
 let off=hdr.firstIfd
 while(off&&all.length<MAX_PAGES){
  if(seen.has(off)||off>=reader.size)break
  seen.add(off)
  let buf=await reader.read(off,Math.min(4096,reader.size-off))
  let parsed=parseIfdFromBuf(buf,hdr.le,hdr.big)
  if(parsed.need){
   buf=await reader.read(off,Math.min(parsed.need,reader.size-off))
   parsed=parseIfdFromBuf(buf,hdr.le,hdr.big)
   if(parsed.need)throw Error('Truncated TIFF directory.')
  }
  const payloads=[]
  for(const e of parsed.rawEntries){
   payloads.push(e.inline?null:await reader.read(e.offset,e.byteLen))
  }
  all.push(buildIfd(parsed.rawEntries,payloads,hdr.le))
  off=parsed.nextIfd
 }
 const full=all.filter(t=>one(t,254,0)!==1)
 return full.length?full:all
}

// Fast TIFF 6.0 MSB-first LZW decoder (Clear=256, EOI=257, early-change).
function decodeLZW(src,expectedLen){
 const prefix=new Int32Array(4096)
 const suffix=new Uint8Array(4096)
 const stack=new Uint8Array(4096)
 const out=new Uint8Array(expectedLen>0?expectedLen:Math.min(64*1024*1024,src.length*4))
 let outPos=0
 let buf=out
 function emit(val){
  if(outPos>=buf.length){
   const next=new Uint8Array(Math.max(buf.length*2,outPos+65536))
   next.set(buf);buf=next
  }
  buf[outPos++]=val
 }
 let bitBuf=0,bitCount=0,bytePos=0
 const srcLen=src.length
 function readCode(width){
  while(bitCount<width){
   if(bytePos>=srcLen)return 257
   bitBuf=(bitBuf<<8)|src[bytePos++]
   bitCount+=8
  }
  bitCount-=width
  return (bitBuf>>>bitCount)&((1<<width)-1)
 }
 let codeSize=9,nextCode=258,oldCode=-1,firstByte=0
 while(true){
  const code=readCode(codeSize)
  if(code===257)break
  if(code===256){
   codeSize=9;nextCode=258;oldCode=-1
   continue
  }
  let sp=0
  if(code<256){
   stack[sp++]=code
   firstByte=code
  }else if(code<nextCode){
   let c=code
   while(c>=256){
    stack[sp++]=suffix[c]
    c=prefix[c]
    if(sp>=4096)throw Error('Corrupt LZW stream in TIFF.')
   }
   firstByte=c
   stack[sp++]=c
  }else if(code===nextCode&&oldCode>=0){
   stack[sp++]=firstByte
   let c=oldCode
   while(c>=256){
    stack[sp++]=suffix[c]
    c=prefix[c]
    if(sp>=4096)throw Error('Corrupt LZW stream in TIFF.')
   }
   firstByte=c
   stack[sp++]=c
  }else{
   break
  }
  for(let i=sp-1;i>=0;i--)emit(stack[i])
  if(oldCode>=0&&nextCode<4096){
   prefix[nextCode]=oldCode
   suffix[nextCode]=firstByte
   nextCode++
   if(codeSize<12&&nextCode===(1<<codeSize)-2)codeSize++
  }
  oldCode=code
  if(expectedLen>0&&outPos>=expectedLen)break
 }
 return expectedLen>0&&outPos===buf.length?buf:buf.subarray(0,outPos)
}

function decodePackBits(src,expectedLen){
 const out=new Uint8Array(expectedLen>0?expectedLen:src.length*2)
 let i=0,o=0
 while(i<src.length&&(expectedLen<=0||o<expectedLen)){
  let n=src[i++]
  if(n>127)n-=256
  if(n>=0){
   const len=n+1
   const end=Math.min(src.length,i+len)
   const copyLen=expectedLen>0?Math.min(end-i,expectedLen-o):end-i
   out.set(src.subarray(i,i+copyLen),o)
   i+=len;o+=copyLen
  }else if(n>-128){
   const run=1-n
   const val=src[i++]??0
   const fillLen=expectedLen>0?Math.min(run,expectedLen-o):run
   out.fill(val,o,o+fillLen)
   o+=fillLen
  }
 }
 return o===out.length?out:out.subarray(0,o)
}

function isZlibHeader(b){
 if(b.length<2)return false
 if((b[0]&0x0f)!==8)return false
 return (((b[0]<<8)|b[1])%31)===0
}

function decodeDeflate(src){
 if(isZlibHeader(src)){
  try{return unzlibSync(src)}catch{}
 }
 try{return inflateSync(src)}catch{}
 return unzlibSync(src)
}

function undoPredictor2(buf,width,rows,spp,bps,le){
 if(bps===8){
  const rowBytes=width*spp
  for(let y=0;y<rows;y++){
   const base=y*rowBytes
   for(let x=spp;x<rowBytes;x++){
    buf[base+x]=(buf[base+x]+buf[base+x-spp])&0xff
   }
  }
 }else if(bps===16){
  const rowBytes=width*spp*2
  const v=toView(buf)
  for(let y=0;y<rows;y++){
   const base=y*rowBytes
   for(let x=spp;x<width*spp;x++){
    const cur=base+x*2,prev=cur-spp*2
    v.setUint16(cur,(v.getUint16(cur,le)+v.getUint16(prev,le))&0xffff,le)
   }
  }
 }
 return buf
}

function convert16To8(buf,samples,le){
 const out=new Uint8Array(samples)
 const hiOffset=le?1:0
 for(let i=0;i<samples;i++)out[i]=buf[i*2+hiOffset]
 return out
}

function interleavePlanes(planes,width,rows,bps){
 const spp=planes.length
 if(bps===1){
  // Rare 1-bit planar: treat unsupported
  throw new UnsupportedTiffError('Planar 1-bit TIFF requires fallback decoder.')
 }
 const bpc=bps===16?2:1
 const out=new Uint8Array(width*rows*spp*bpc)
 const rowPlaneBytes=width*bpc
 const rowOutBytes=width*spp*bpc
 for(let y=0;y<rows;y++){
  const pOff=y*rowPlaneBytes
  const oBase=y*rowOutBytes
  for(let x=0;x<width;x++){
   const o=oBase+x*spp*bpc
   for(let s=0;s<spp;s++){
    const pl=planes[s]
    const i=pOff+x*bpc
    out[o+s*bpc]=pl[i]
    if(bpc===2)out[o+s*bpc+1]=pl[i+1]
   }
  }
 }
 return out
}

function splitChannelsAndAlpha(raw,width,rows,spp,baseCh,extraSampleType,isRGB){
 const n=width*rows
 const main=new Uint8Array(n*baseCh)
 const hasAlpha=extraSampleType===1||extraSampleType===2
 const alpha=hasAlpha?new Uint8Array(n):null
 for(let i=0;i<n;i++){
  const si=i*spp,di=i*baseCh
  const a=hasAlpha?raw[si+baseCh]:255
  if(hasAlpha)alpha[i]=a
  if(extraSampleType===1&&isRGB&&a>0&&a<255){
   const inv=255/a
   for(let c=0;c<baseCh;c++)main[di+c]=Math.min(255,Math.round(raw[si+c]*inv))
  }else if(extraSampleType===1&&isRGB&&a===0){
   for(let c=0;c<baseCh;c++)main[di+c]=0
  }else{
   for(let c=0;c<baseCh;c++)main[di+c]=raw[si+c]
  }
 }
 return{main,alpha}
}

function expandPaletteToRGB(indices,width,rows,bps,lut8){
 const n=width*rows
 const out=new Uint8Array(n*3)
 const maxIdx=(lut8.length/3)|0
 if(bps===8){
  for(let i=0;i<n;i++){
   const k=indices[i]<maxIdx?indices[i]*3:0
   out[i*3]=lut8[k];out[i*3+1]=lut8[k+1];out[i*3+2]=lut8[k+2]
  }
 }else if(bps===1){
  const stride=Math.ceil(width/8)
  for(let y=0;y<rows;y++){
   for(let x=0;x<width;x++){
    const idx=(indices[y*stride+(x>>3)]>>(7-(x&7)))&1
    const k=idx<maxIdx?idx*3:0
    const o=(y*width+x)*3
    out[o]=lut8[k];out[o+1]=lut8[k+1];out[o+2]=lut8[k+2]
   }
  }
 }
 return out
}

function boxDownsample(src,srcW,rows,ch,scale){
 const dstW=Math.max(1,Math.ceil(srcW/scale))
 const dstH=Math.max(1,Math.ceil(rows/scale))
 const out=new Uint8Array(dstW*dstH*ch)
 if(scale===2&&(ch===4||ch===3)){
  const stride=srcW*ch
  const fullW=srcW>>1
  const fullH=rows>>1
  for(let dy=0;dy<fullH;dy++){
   const r0=(dy<<1)*stride,r1=r0+stride
   let o=dy*dstW*ch
   for(let dx=0;dx<fullW;dx++){
    const a=r0+dx*2*ch,b=a+ch,c=r1+dx*2*ch,d=c+ch
    out[o++]=(src[a]+src[b]+src[c]+src[d]+2)>>2
    out[o++]=(src[a+1]+src[b+1]+src[c+1]+src[d+1]+2)>>2
    out[o++]=(src[a+2]+src[b+2]+src[c+2]+src[d+2]+2)>>2
    if(ch===4)out[o++]=(src[a+3]+src[b+3]+src[c+3]+src[d+3]+2)>>2
   }
   if(srcW&1){
    const a=r0+fullW*2*ch,c=r1+fullW*2*ch
    for(let k=0;k<ch;k++)out[o++]=(src[a+k]+src[c+k]+1)>>1
   }
  }
  if(rows&1){
   const r0=fullH*2*stride
   let o=fullH*dstW*ch
   for(let dx=0;dx<fullW;dx++){
    const a=r0+dx*2*ch,b=a+ch
    for(let k=0;k<ch;k++)out[o++]=(src[a+k]+src[b+k]+1)>>1
   }
   if(srcW&1){
    const a=r0+fullW*2*ch
    for(let k=0;k<ch;k++)out[o++]=src[a+k]
   }
  }
  return{data:out,w:dstW,h:dstH}
 }
 const sums=new Uint32Array(ch)
 for(let dy=0;dy<dstH;dy++){
  const y0=dy*scale,y1=Math.min(rows,y0+scale)
  for(let dx=0;dx<dstW;dx++){
   const x0=dx*scale,x1=Math.min(srcW,x0+scale)
   sums.fill(0)
   let count=0
   for(let y=y0;y<y1;y++){
    const rowOff=y*srcW*ch
    for(let x=x0;x<x1;x++){
     const p=rowOff+x*ch
     for(let c=0;c<ch;c++)sums[c]+=src[p+c]
     count++
    }
   }
   const o=(dy*dstW+dx)*ch
   for(let c=0;c<ch;c++)out[o+c]=(sums[c]/count+0.5)|0
  }
 }
 return{data:out,w:dstW,h:dstH}
}

function jpegAdobeInverted(jpg){
 for(let i=0;i+14<jpg.length;i++){
  if(jpg[i]===0xff&&jpg[i+1]===0xee){
   const len=(jpg[i+2]<<8)|jpg[i+3]
   if(len>=14&&i+2+len<=jpg.length){
    if(jpg[i+4]===0x41&&jpg[i+5]===0x64&&jpg[i+6]===0x6f&&jpg[i+7]===0x62&&jpg[i+8]===0x65){
     return jpg[i+15]===2
    }
   }
  }
 }
 return false
}

function spliceJpeg(tables,strip){
 if(!tables||!tables.length)return strip
 let tEnd=tables.length
 if(tEnd>=2&&tables[tEnd-2]===0xff&&tables[tEnd-1]===0xd9)tEnd-=2
 let sStart=0
 if(strip.length>=2&&strip[0]===0xff&&strip[1]===0xd8)sStart=2
 const out=new Uint8Array(tEnd+(strip.length-sStart))
 out.set(tables.subarray(0,tEnd),0)
 out.set(strip.subarray(sStart),tEnd)
 return out
}

function orientationTransform(orient,w,h){
 switch(orient){
  case 2:return{pw:w,ph:h,ctm:[-1,0,0,1,w,0]}
  case 3:return{pw:w,ph:h,ctm:[-1,0,0,-1,w,h]}
  case 4:return{pw:w,ph:h,ctm:[1,0,0,-1,0,h]}
  case 5:return{pw:h,ph:w,ctm:[0,-1,-1,0,h,w]}
  case 6:return{pw:h,ph:w,ctm:[0,-1,1,0,0,w]}
  case 7:return{pw:h,ph:w,ctm:[0,1,1,0,0,0]}
  case 8:return{pw:h,ph:w,ctm:[0,1,-1,0,h,0]}
  default:return{pw:w,ph:h,ctm:null}
 }
}

function describePage(tags,big){
 const width=one(tags,256,0)
 const height=one(tags,257,0)
 if(!(width>0&&height>0))throw Error('TIFF page has invalid dimensions.')
 const compression=one(tags,259,1)
 if(![1,5,7,8,32773,32946].includes(compression)){
  throw new UnsupportedTiffError('TIFF compression '+compression+' is not supported by streaming importer.',big)
 }
 const photometric=one(tags,262,1)
 const spp=one(tags,277,1)
 const bpsArr=tags[258]||[8]
 const bps=bpsArr[0]
 if(bpsArr.some(b=>b!==bps)||![1,8,16].includes(bps)){
  throw new UnsupportedTiffError('TIFF bit depth ('+bpsArr.join(',')+') requires fallback decoder.',big)
 }
 const planar=one(tags,284,1)
 if(planar!==1&&planar!==2)throw new UnsupportedTiffError('Unsupported TIFF planar configuration.',big)
 const predictor=one(tags,317,1)
 if(predictor!==1&&predictor!==2){
  throw new UnsupportedTiffError('TIFF predictor '+predictor+' requires fallback decoder.',big)
 }
 if(photometric===5&&one(tags,332,1)!==1){
  throw new UnsupportedTiffError('Unsupported TIFF InkSet.',big)
 }
 let baseCS='DeviceGray',baseCh=1,decode=null
 if(photometric===0){baseCS='DeviceGray';baseCh=1;decode=[1,0]}
 else if(photometric===1){baseCS='DeviceGray';baseCh=1}
 else if(photometric===2){baseCS='DeviceRGB';baseCh=3}
 else if(photometric===3){
  baseCS='Indexed';baseCh=1
  if(bps!==1&&bps!==8)throw new UnsupportedTiffError('Palette bit depth '+bps+' requires fallback.',big)
 }else if(photometric===5){baseCS='DeviceCMYK';baseCh=4}
 else if(photometric===6&&compression===7){baseCS='DeviceRGB';baseCh=3}
 else throw new UnsupportedTiffError('TIFF photometric '+photometric+' requires fallback decoder.',big)
 if(bps===1&&(baseCh!==1||spp!==1||compression===7)){
  throw new UnsupportedTiffError('1-bit TIFF encoding requires fallback decoder.',big)
 }
 if(spp<baseCh)throw Error('TIFF SamplesPerPixel is smaller than color space channels.')
 const extraSamples=tags[338]||[]
 const extraType=spp>baseCh?(extraSamples[0]??0):0
 let lut8=null
 if(photometric===3){
  const cmap=tags[320]
  const nEntries=1<<bps
  if(!cmap||cmap.length<nEntries*3)throw Error('TIFF palette ColorMap missing or invalid.')
  lut8=new Uint8Array(nEntries*3)
  for(let i=0;i<nEntries;i++){
   lut8[i*3]=cmap[i]>>8
   lut8[i*3+1]=cmap[nEntries+i]>>8
   lut8[i*3+2]=cmap[nEntries*2+i]>>8
  }
 }
 const resUnit=one(tags,296,2)
 let dpiX=one(tags,282,0),dpiY=one(tags,283,0)
 if(resUnit===3){dpiX*=2.54;dpiY*=2.54}
 else if(resUnit===1){dpiX=72;dpiY=72}
 if(!(dpiX>0&&Number.isFinite(dpiX)))dpiX=72
 if(!(dpiY>0&&Number.isFinite(dpiY)))dpiY=72
 const orient=one(tags,274,1)
 const pageW=width*72/dpiX
 const pageH=height*72/dpiY
 const isTiled=Boolean(tags[322]&&tags[323]&&tags[324])
 const tileW=one(tags,322,0),tileH=one(tags,323,0)
 const tileOffsets=tags[324]||[],tileCounts=tags[325]||[]
 const rowsPerStrip=one(tags,278,height)
 const stripOffsets=tags[273]||[]
 const stripCounts=tags[279]||[]
 const jpegTables=tags[347]||null
 const icc=tags[34675]||null
 if(!isTiled&&!stripOffsets.length)throw Error('TIFF page is missing StripOffsets.')
 return{
  width,height,compression,photometric,spp,bps,planar,predictor,
  baseCS,baseCh,decode,extraType,lut8,dpiX,dpiY,orient,pageW,pageH,
  isTiled,tileW,tileH,tileOffsets,tileCounts,
  rowsPerStrip,stripOffsets,stripCounts,jpegTables,icc
 }
}

function makePageColorSpace(out,meta,scale){
 if(meta.photometric===3){
  if(scale>1)return 'DeviceRGB'
  const nEntries=1<<meta.bps
  return ['Indexed','DeviceRGB',nEntries-1,out.newByteString(meta.lut8)]
 }
 if(meta.icc&&meta.icc.length>=128&&[1,3,4].includes(meta.baseCh)){
  const iccRef=out.addStream(meta.icc,{N:meta.baseCh,Alternate:meta.baseCS})
  return ['ICCBased',iccRef]
 }
 return meta.baseCS
}

function decodeCompressedChunk(raw,compression,expectedBytes,width,rows,spp,bps,predictor,le){
 let decoded
 if(compression===1)decoded=raw
 else if(compression===5)decoded=decodeLZW(raw,expectedBytes)
 else if(compression===8||compression===32946)decoded=decodeDeflate(raw)
 else if(compression===32773)decoded=decodePackBits(raw,expectedBytes)
 else throw new UnsupportedTiffError('Unsupported TIFF compression '+compression+'.')
 if(predictor===2&&compression!==1){
  // Copy if subarray is read-only or shared before mutating in place
  decoded=new Uint8Array(decoded)
  undoPredictor2(decoded,width,rows,spp,bps,le)
 }
 return decoded
}

function estimateInitialScale(ifds,readerSize,maxWasmBytes,big){
 if(readerSize<=maxWasmBytes)return 1
 let anyDownsampleable=false
 for(const t of ifds){
  const comp=one(t,259,1),bps=(t[258]||[8])[0]
  if(comp!==1&&comp!==7&&bps>=8){anyDownsampleable=true;break}
 }
 if(!anyDownsampleable)return 1
 return Math.max(2,Math.ceil(Math.sqrt(readerSize/(maxWasmBytes*0.7))))
}

function addBandImage(out,data,w,h,cs,bpc,decode,filter,decodeParms,smask){
 const dict={Type:'XObject',Subtype:'Image',Width:w,Height:h,BitsPerComponent:bpc,ColorSpace:cs}
 if(decode)dict.Decode=decode
 if(smask)dict.SMask=smask
 const im=out.addStream(data,dict)
 im.put('Filter',filter)
 if(decodeParms)im.put('DecodeParms',decodeParms)
 return im
}

function createBandEmitter(out,meta,cs,scale,state){
 const xObjects={}
 let bandIdx=0,streamOps=''
 const dstYScale=meta.pageH/meta.height
 const needsPending=scale>1&&meta.compression!==7&&!(meta.bps===1&&meta.photometric!==3)
 const mainCh=meta.photometric===3&&scale>1?3:meta.baseCh
 let pendingMain=null,pendingAlpha=null,pendingRows=0

 function emitFinal(mainBytes,alphaBytes,w,h,yStart,srcRows){
  let smask=null
  if(alphaBytes){
   const zAlpha=zlibSync(alphaBytes,{level:1})
   state.writtenBytes+=zAlpha.byteLength
   smask=addBandImage(out,zAlpha,w,h,'DeviceGray',8,null,'FlateDecode',null,null)
  }
  const zMain=zlibSync(mainBytes,{level:1})
  state.writtenBytes+=zMain.byteLength
  const im=addBandImage(out,zMain,w,h,cs,8,meta.decode,'FlateDecode',null,smask)
  const key='B'+(bandIdx++)
  xObjects[key]=im
  const drawH=srcRows*dstYScale
  const yPdf=meta.pageH-(yStart+srcRows)*dstYScale
  streamOps+='q '+meta.pageW.toFixed(4)+' 0 0 '+drawH.toFixed(4)+' 0 '+yPdf.toFixed(4)+' cm /'+key+' Do Q\n'
 }

 function pushDecoded(raw,yStart,rows,le){
  if(meta.bps===1&&meta.photometric!==3){
   // 1-bit Grayscale (WhiteIsZero or BlackIsZero) directly Flate-compressed
   const z=zlibSync(raw,{level:1})
   state.writtenBytes+=z.byteLength
   const im=addBandImage(out,z,meta.width,rows,cs,1,meta.decode,'FlateDecode',null,null)
   const key='B'+(bandIdx++)
   xObjects[key]=im
   const drawH=rows*dstYScale
   const yPdf=meta.pageH-(yStart+rows)*dstYScale
   streamOps+='q '+meta.pageW.toFixed(4)+' 0 0 '+drawH.toFixed(4)+' 0 '+yPdf.toFixed(4)+' cm /'+key+' Do Q\n'
   return
  }
  let buf=raw
  if(meta.bps===16)buf=convert16To8(buf,meta.width*rows*meta.spp,le)
  let main,alpha=null
  if(meta.photometric===3&&scale>1){
   main=expandPaletteToRGB(buf,meta.width,rows,meta.bps,meta.lut8)
  }else if(meta.spp>meta.baseCh){
   ;({main,alpha}=splitChannelsAndAlpha(buf,meta.width,rows,meta.spp,meta.baseCh,meta.extraType,meta.photometric===2))
  }else{
   main=buf
  }
  if(!needsPending){
   emitFinal(main,alpha,meta.width,rows,yStart,rows)
   return
  }
  // Combine with any leftover rows from previous band to align to scale
  let combMain=main,combAlpha=alpha,combRows=rows,combYStart=yStart
  if(pendingRows>0){
   combYStart=yStart-pendingRows
   combRows=pendingRows+rows
   combMain=new Uint8Array(combRows*meta.width*mainCh)
   combMain.set(pendingMain,0)
   combMain.set(main,pendingMain.length)
   if(alpha&&pendingAlpha){
    combAlpha=new Uint8Array(combRows*meta.width)
    combAlpha.set(pendingAlpha,0)
    combAlpha.set(alpha,pendingAlpha.length)
   }
   pendingMain=pendingAlpha=null;pendingRows=0
  }
  const rem=combRows%scale
  const usable=combRows-rem
  if(usable>0){
   const dMain=boxDownsample(combMain.subarray(0,usable*meta.width*mainCh),meta.width,usable,mainCh,scale)
   const dAlpha=combAlpha?boxDownsample(combAlpha.subarray(0,usable*meta.width),meta.width,usable,1,scale).data:null
   emitFinal(dMain.data,dAlpha,dMain.w,dMain.h,combYStart,usable)
  }
  if(rem>0){
   pendingRows=rem
   pendingMain=combMain.slice(usable*meta.width*mainCh)
   if(combAlpha)pendingAlpha=combAlpha.slice(usable*meta.width)
  }
 }

 function flush(){
  if(pendingRows>0){
   const dMain=boxDownsample(pendingMain,meta.width,pendingRows,mainCh,scale)
   const dAlpha=pendingAlpha?boxDownsample(pendingAlpha,meta.width,pendingRows,1,scale).data:null
   emitFinal(dMain.data,dAlpha,dMain.w,dMain.h,meta.height-pendingRows,pendingRows)
   pendingMain=pendingAlpha=null;pendingRows=0
  }
 }

 function pushPassthrough(bytes,yStart,rows,filter,decodeParms,decodeOverride){
  state.writtenBytes+=bytes.byteLength
  const im=addBandImage(out,bytes,meta.width,rows,cs,meta.bps,decodeOverride!==undefined?decodeOverride:meta.decode,filter,decodeParms,null)
  const key='B'+(bandIdx++)
  xObjects[key]=im
  const drawH=rows*dstYScale
  const yPdf=meta.pageH-(yStart+rows)*dstYScale
  streamOps+='q '+meta.pageW.toFixed(4)+' 0 0 '+drawH.toFixed(4)+' 0 '+yPdf.toFixed(4)+' cm /'+key+' Do Q\n'
 }

 return{xObjects,pushDecoded,pushPassthrough,flush,getOps:()=>streamOps}
}

function finalizePage(out,meta,emitter){
 emitter.flush()
 const tr=orientationTransform(meta.orient,meta.pageW,meta.pageH)
 let ops=emitter.getOps()
 if(tr.ctm)ops='q '+tr.ctm.map(n=>Number(n.toFixed(6))).join(' ')+' cm\n'+ops+'Q\n'
 const pg=out.addPage([0,0,tr.pw,tr.ph],0,{XObject:emitter.xObjects},ops)
 out.insertPage(-1,pg)
}

function checkBudget(state,scale,frac){
 if(state.writtenBytes>state.maxWasmBytes&&(scale===1||state.retries<3)){
  const estTotal=state.writtenBytes/Math.max(0.02,frac)
  const nextScale=Math.max(scale+1,Math.ceil(Math.sqrt(estTotal/(state.maxWasmBytes*0.7))))
  const err=new Error('RESTART_SCALE')
  err.restartScale=Math.min(16,nextScale)
  throw err
 }
}

function canFlatePassthrough(meta,scale){
 return scale===1&&meta.bps===8&&meta.planar===1&&meta.spp===meta.baseCh&&!meta.isTiled&&
  (meta.compression===8||meta.compression===32946)&&
  (meta.predictor===1||meta.predictor===2)
}

function copyTileIntoRow(tileBuf,tileW,tileH,rowBuf,imgW,actualTileH,tx,bpc,spp){
 const copyW=Math.min(tileW,imgW-tx)
 const copyBytes=copyW*spp*bpc
 const tileStride=tileW*spp*bpc
 const rowStride=imgW*spp*bpc
 for(let y=0;y<actualTileH;y++){
  const sOff=y*tileStride
  const dOff=y*rowStride+tx*spp*bpc
  if(sOff+copyBytes<=tileBuf.length)rowBuf.set(tileBuf.subarray(sOff,sOff+copyBytes),dOff)
 }
}

async function decodeCompressedChunkAsync(raw,compression,expectedBytes,width,rows,spp,bps,predictor,le){
 let decoded
 if(compression===1)decoded=raw
 else if(compression===5)decoded=decodeLZW(raw,expectedBytes)
 else if(compression===8||compression===32946)decoded=await decodeDeflateAsync(raw)
 else if(compression===32773)decoded=decodePackBits(raw,expectedBytes)
 else throw new UnsupportedTiffError('Unsupported TIFF compression '+compression+'.')
 if(predictor===2&&compression!==1){
  decoded=new Uint8Array(decoded)
  undoPredictor2(decoded,width,rows,spp,bps,le)
 }
 return decoded
}

function createAsyncBandEmitter(out,meta,cs,scale,state){
 const xObjects={}
 let bandIdx=0,streamOps=''
 const dstYScale=meta.pageH/meta.height
 const needsPending=scale>1&&meta.compression!==7&&!(meta.bps===1&&meta.photometric!==3)
 const mainCh=meta.photometric===3&&scale>1?3:meta.baseCh
 const queue=[]
 let pendingMain=null,pendingAlpha=null,pendingRows=0
 let probed=!(scale===1&&meta.compression!==7&&meta.width*meta.height*meta.baseCh>state.maxWasmBytes)

 async function flushOne(){
  if(!queue.length)return
  const item=queue.shift()
  const [zMain,zAlpha]=await Promise.all([item.pMain,item.pAlpha])
  let smask=null
  if(zAlpha){
   state.writtenBytes+=zAlpha.byteLength
   smask=addBandImage(out,zAlpha,item.w,item.h,'DeviceGray',8,null,'FlateDecode',null,null)
  }
  state.writtenBytes+=zMain.byteLength
  const im=addBandImage(out,zMain,item.w,item.h,cs,item.bpc,meta.decode,'FlateDecode',null,smask)
  const key='B'+(bandIdx++)
  xObjects[key]=im
  const drawH=item.srcRows*dstYScale
  const yPdf=meta.pageH-(item.yStart+item.srcRows)*dstYScale
  streamOps+='q '+meta.pageW.toFixed(4)+' 0 0 '+drawH.toFixed(4)+' 0 '+yPdf.toFixed(4)+' cm /'+key+' Do Q\n'
  if(!probed){
   probed=true
   const bandBytes=zMain.byteLength+(zAlpha?zAlpha.byteLength:0)
   const estPage=(bandBytes/Math.max(1,item.srcRows))*meta.height
   if(estPage>state.maxWasmBytes*1.15){
    const err=new Error('RESTART_SCALE')
    err.restartScale=Math.min(16,Math.max(2,Math.ceil(Math.sqrt(estPage/(state.maxWasmBytes*0.7)))))
    throw err
   }
  }
  checkBudget(state,scale,item.frac)
 }

 async function drain(){
  while(queue.length)await flushOne()
 }

 async function enqueue(mainBytes,alphaBytes,w,h,bpc,yStart,srcRows,frac){
  const pMain=compressFlateAsync(mainBytes)
  const pAlpha=alphaBytes?compressFlateAsync(alphaBytes):Promise.resolve(null)
  queue.push({pMain,pAlpha,w,h,bpc,yStart,srcRows,frac})
  if(!probed||queue.length>=FLATE_CONCURRENCY)await flushOne()
 }

 async function pushDecoded(raw,yStart,rows,le,frac){
  if(meta.bps===1&&meta.photometric!==3){
   await enqueue(raw,null,meta.width,rows,1,yStart,rows,frac)
   return
  }
  let buf=raw
  if(meta.bps===16)buf=convert16To8(buf,meta.width*rows*meta.spp,le)
  let main,alpha=null
  if(meta.photometric===3&&scale>1){
   main=expandPaletteToRGB(buf,meta.width,rows,meta.bps,meta.lut8)
  }else if(meta.spp>meta.baseCh){
   ;({main,alpha}=splitChannelsAndAlpha(buf,meta.width,rows,meta.spp,meta.baseCh,meta.extraType,meta.photometric===2))
  }else{
   main=buf
  }
  if(!needsPending){
   await enqueue(main,alpha,meta.width,rows,8,yStart,rows,frac)
   return
  }
  let combMain=main,combAlpha=alpha,combRows=rows,combYStart=yStart
  if(pendingRows>0){
   combYStart=yStart-pendingRows
   combRows=pendingRows+rows
   combMain=new Uint8Array(combRows*meta.width*mainCh)
   combMain.set(pendingMain,0)
   combMain.set(main,pendingMain.length)
   if(alpha&&pendingAlpha){
    combAlpha=new Uint8Array(combRows*meta.width)
    combAlpha.set(pendingAlpha,0)
    combAlpha.set(alpha,pendingAlpha.length)
   }
   pendingMain=pendingAlpha=null;pendingRows=0
  }
  const rem=combRows%scale
  const usable=combRows-rem
  if(usable>0){
   const dMain=boxDownsample(combMain.subarray(0,usable*meta.width*mainCh),meta.width,usable,mainCh,scale)
   const dAlpha=combAlpha?boxDownsample(combAlpha.subarray(0,usable*meta.width),meta.width,usable,1,scale).data:null
   await enqueue(dMain.data,dAlpha,dMain.w,dMain.h,8,combYStart,usable,frac)
  }
  if(rem>0){
   pendingRows=rem
   pendingMain=combMain.slice(usable*meta.width*mainCh)
   if(combAlpha)pendingAlpha=combAlpha.slice(usable*meta.width)
  }
 }

 async function flush(frac){
  if(pendingRows>0){
   const dMain=boxDownsample(pendingMain,meta.width,pendingRows,mainCh,scale)
   const dAlpha=pendingAlpha?boxDownsample(pendingAlpha,meta.width,pendingRows,1,scale).data:null
   await enqueue(dMain.data,dAlpha,dMain.w,dMain.h,8,meta.height-pendingRows,pendingRows,frac)
   pendingMain=pendingAlpha=null;pendingRows=0
  }
  await drain()
 }

 async function pushPassthrough(bytes,yStart,rows,filter,decodeParms,decodeOverride,frac){
  await drain()
  state.writtenBytes+=bytes.byteLength
  const im=addBandImage(out,bytes,meta.width,rows,cs,meta.bps,decodeOverride!==undefined?decodeOverride:meta.decode,filter,decodeParms,null)
  const key='B'+(bandIdx++)
  xObjects[key]=im
  const drawH=rows*dstYScale
  const yPdf=meta.pageH-(yStart+rows)*dstYScale
  streamOps+='q '+meta.pageW.toFixed(4)+' 0 0 '+drawH.toFixed(4)+' 0 '+yPdf.toFixed(4)+' cm /'+key+' Do Q\n'
  checkBudget(state,scale,frac)
 }

 return{xObjects,pushDecoded,pushPassthrough,flush,getOps:()=>streamOps}
}

async function importPages(reader,hdr,ifds,name,scale,isAsync,onProgress,maxWasmBytes,retries){
 const out=new M.PDFDocument()
 const state={writtenBytes:0,maxWasmBytes,retries}
 let lastYield=Date.now()
 try{
  const totalPages=ifds.length
  for(let pi=0;pi<totalPages;pi++){
   const meta=describePage(ifds[pi],hdr.big)
   const cs=makePageColorSpace(out,meta,scale)
   const emitter=createAsyncBandEmitter(out,meta,cs,scale,state)
   const bpcBytes=meta.bps===16?2:1
   const isPacked1=meta.bps===1
   const sampleRowBytes=(sppCount)=>isPacked1?Math.ceil(meta.width/8):meta.width*sppCount*bpcBytes
   const pageBase=pi/totalPages
   const pageSpan=1/totalPages
   const maybeYield=async(frac,label)=>{
    if(!isAsync)return
    const now=Date.now()
    if(now-lastYield>=16||frac===1){
     lastYield=now
     onProgress?.(label)
     await new Promise(r=>setTimeout(r,0))
    }
   }
   const label=y=>`Opening ${name} · Page ${pi+1}/${totalPages} (${Math.min(99,Math.round(y*100/meta.height))}%)`+(scale>1?` · 1/${scale}×`:'')

   if(meta.isTiled){
    if(meta.compression===7)throw new UnsupportedTiffError('JPEG-tiled TIFF requires fallback decoder.',hdr.big)
    const tilesX=Math.ceil(meta.width/meta.tileW)
    const tilesY=Math.ceil(meta.height/meta.tileH)
    const expectedTileBytes=meta.planar===2
     ?sampleRowBytes(1)*meta.tileH
     :sampleRowBytes(meta.spp)*meta.tileH
    const tileStridePx=isPacked1?Math.ceil(meta.tileW/8):meta.tileW*meta.spp*bpcBytes
    const imgStridePx=sampleRowBytes(meta.spp)
    for(let ty=0;ty<tilesY;ty++){
     const yStart=ty*meta.tileH
     const actualH=Math.min(meta.tileH,meta.height-yStart)
     const rowBuf=new Uint8Array(imgStridePx*actualH)
     for(let tx=0;tx<tilesX;tx++){
      if(meta.planar===2){
       const planes=[]
       for(let s=0;s<meta.spp;s++){
        const idx=s*(tilesX*tilesY)+ty*tilesX+tx
        const off=meta.tileOffsets[idx],cnt=meta.tileCounts[idx]
        const raw=await reader.read(off,cnt)
        planes.push(await decodeCompressedChunkAsync(raw,meta.compression,sampleRowBytes(1)*meta.tileH,meta.tileW,meta.tileH,1,meta.bps,meta.predictor,hdr.le))
       }
       copyTileIntoRow(interleavePlanes(planes,meta.tileW,meta.tileH,meta.bps),meta.tileW,meta.tileH,rowBuf,meta.width,actualH,tx*meta.tileW,bpcBytes,meta.spp)
      }else{
       const idx=ty*tilesX+tx
       const off=meta.tileOffsets[idx],cnt=meta.tileCounts[idx]
       const raw=await reader.read(off,cnt)
       const dec=await decodeCompressedChunkAsync(raw,meta.compression,expectedTileBytes,meta.tileW,meta.tileH,meta.spp,meta.bps,meta.predictor,hdr.le)
       if(isPacked1){
        const copyW=Math.ceil(Math.min(meta.tileW,meta.width-tx*meta.tileW)/8)
        const dByte=Math.floor(tx*meta.tileW/8)
        for(let ry=0;ry<actualH;ry++){
         rowBuf.set(dec.subarray(ry*tileStridePx,ry*tileStridePx+copyW),ry*imgStridePx+dByte)
        }
       }else{
        copyTileIntoRow(dec,meta.tileW,meta.tileH,rowBuf,meta.width,actualH,tx*meta.tileW,bpcBytes,meta.spp)
       }
      }
     }
     const frac=pageBase+pageSpan*((yStart+actualH)/meta.height)
     await emitter.pushDecoded(rowBuf,yStart,actualH,hdr.le,frac)
     await maybeYield(yStart+actualH,label(yStart+actualH))
    }
   }else if(meta.planar===2){
    const stripsPerPlane=Math.floor(meta.stripOffsets.length/meta.spp)
    if(!stripsPerPlane)throw Error('TIFF planar strip offsets missing.')
    const planeRowBytes=sampleRowBytes(1)
    for(let sIdx=0;sIdx<stripsPerPlane;sIdx++){
     const yStart=sIdx*meta.rowsPerStrip
     if(yStart>=meta.height)break
     const rows=Math.min(meta.rowsPerStrip,meta.height-yStart)
     if(meta.compression===1){
      const bandRows=Math.max(scale,Math.floor(BAND_TARGET_BYTES/(planeRowBytes*meta.spp)))
      for(let dy=0;dy<rows;dy+=bandRows){
       const bh=Math.min(bandRows,rows-dy)
       const planes=[]
       for(let s=0;s<meta.spp;s++){
        const off=meta.stripOffsets[s*stripsPerPlane+sIdx]+dy*planeRowBytes
        const len=bh*planeRowBytes
        planes.push(await reader.read(off,len))
       }
       const frac=pageBase+pageSpan*((yStart+dy+bh)/meta.height)
       await emitter.pushDecoded(interleavePlanes(planes,meta.width,bh,meta.bps),yStart+dy,bh,hdr.le,frac)
       await maybeYield(yStart+dy+bh,label(yStart+dy+bh))
      }
     }else{
      const planes=[]
      for(let s=0;s<meta.spp;s++){
       const idx=s*stripsPerPlane+sIdx
       const off=meta.stripOffsets[idx],cnt=meta.stripCounts[idx]||rows*planeRowBytes
       const raw=await reader.read(off,cnt)
       planes.push(await decodeCompressedChunkAsync(raw,meta.compression,rows*planeRowBytes,meta.width,rows,1,meta.bps,meta.predictor,hdr.le))
      }
      const frac=pageBase+pageSpan*((yStart+rows)/meta.height)
      await emitter.pushDecoded(interleavePlanes(planes,meta.width,rows,meta.bps),yStart,rows,hdr.le,frac)
      await maybeYield(yStart+rows,label(yStart+rows))
     }
    }
   }else{
    // Chunky (PlanarConfiguration === 1) strips
    const rowBytes=sampleRowBytes(meta.spp)
    const numStrips=meta.stripOffsets.length
    const flatePass=canFlatePassthrough(meta,scale)
    const bandTarget=Math.max(scale,Math.floor(BAND_TARGET_BYTES/rowBytes))
    const bandRowsAligned=scale>1?Math.max(scale,bandTarget-(bandTarget%scale)):bandTarget
    for(let sIdx=0;sIdx<numStrips;sIdx++){
     const yStart=sIdx*meta.rowsPerStrip
     if(yStart>=meta.height)break
     const rows=Math.min(meta.rowsPerStrip,meta.height-yStart)
     const off=meta.stripOffsets[sIdx]
     const expected=rows*rowBytes
     const cnt=meta.stripCounts[sIdx]||(meta.compression===1?expected:0)
     if(meta.compression===1){
      // Crucial for 750 MB+ single-strip uncompressed TIFFs: read in ~16 MB bands with 4-way parallel Flate!
      for(let dy=0;dy<rows;dy+=bandRowsAligned){
       const bh=Math.min(bandRowsAligned,rows-dy)
       const raw=await reader.read(off+dy*rowBytes,bh*rowBytes)
       const frac=pageBase+pageSpan*((yStart+dy+bh)/meta.height)
       await emitter.pushDecoded(raw,yStart+dy,bh,hdr.le,frac)
       await maybeYield(yStart+dy+bh,label(yStart+dy+bh))
      }
      continue
     }
     if(!cnt)throw Error('TIFF strip byte count missing.')
     const raw=await reader.read(off,cnt)
     const frac=pageBase+pageSpan*((yStart+rows)/meta.height)
     if(meta.compression===7){
      const jpg=spliceJpeg(meta.jpegTables,raw)
      const inv=meta.photometric===5&&jpegAdobeInverted(jpg)
      await emitter.pushPassthrough(jpg,yStart,rows,'DCTDecode',null,inv?[1,0,1,0,1,0,1,0]:undefined,frac)
     }else if(flatePass&&isZlibHeader(raw)){
      const parms=meta.predictor===2?{Predictor:2,Colors:meta.spp,BitsPerComponent:8,Columns:meta.width}:null
      await emitter.pushPassthrough(raw,yStart,rows,'FlateDecode',parms,undefined,frac)
     }else{
      const dec=await decodeCompressedChunkAsync(raw,meta.compression,expected,meta.width,rows,meta.spp,meta.bps,meta.predictor,hdr.le)
      await emitter.pushDecoded(dec,yStart,rows,hdr.le,frac)
     }
     await maybeYield(yStart+rows,label(yStart+rows))
    }
   }
   await emitter.flush(pageBase+pageSpan)
   const tr=orientationTransform(meta.orient,meta.pageW,meta.pageH)
   let ops=emitter.getOps()
   if(tr.ctm)ops='q '+tr.ctm.map(n=>Number(n.toFixed(6))).join(' ')+' cm\n'+ops+'Q\n'
   const pg=out.addPage([0,0,tr.pw,tr.ph],0,{XObject:emitter.xObjects},ops)
   out.insertPage(-1,pg)
  }
  if(scale>1){
   out._importNote=`Large TIFF (${(reader.size/1048576).toFixed(0)} MB) scaled 1/${scale}× to fit memory (exact physical dimensions preserved).`
  }
  return out
 }catch(e){
  out.destroy()
  throw e
 }
}

export function openTiffSync(bytes,name='image.tif',opts={}){
 const reader=makeSyncReader(bytes)
 const maxWasmBytes=opts.maxWasmBytes??DEFAULT_MAX_WASM_BYTES
 const hdr=parseHeader(reader.read(0,Math.min(16,reader.size)),reader.size)
 const ifds=parseIfdsSync(reader,hdr)
 if(!ifds.length)throw Error('Image has no readable pages.')
 let scale=estimateInitialScale(ifds,reader.size,maxWasmBytes,hdr.big)
 for(let attempt=0;attempt<4;attempt++){
  try{
   // Call synchronous path via helper without awaiting microtasks
   return importPagesSync(reader,hdr,ifds,name,scale,maxWasmBytes,attempt)
  }catch(e){
   if(e?.message==='RESTART_SCALE'&&e.restartScale>scale&&attempt<3){
    scale=e.restartScale;continue
   }
   throw e
  }
 }
}

function importPagesSync(reader,hdr,ifds,name,scale,maxWasmBytes,retries){
 const out=new M.PDFDocument()
 const state={writtenBytes:0,maxWasmBytes,retries}
 try{
  const totalPages=ifds.length
  for(let pi=0;pi<totalPages;pi++){
   const meta=describePage(ifds[pi],hdr.big)
   const cs=makePageColorSpace(out,meta,scale)
   const emitter=createBandEmitter(out,meta,cs,scale,state)
   const bpcBytes=meta.bps===16?2:1
   const isPacked1=meta.bps===1
   const sampleRowBytes=(sppCount)=>isPacked1?Math.ceil(meta.width/8):meta.width*sppCount*bpcBytes
   const pageBase=pi/totalPages
   const pageSpan=1/totalPages
   if(meta.isTiled){
    if(meta.compression===7)throw new UnsupportedTiffError('JPEG-tiled TIFF requires fallback decoder.',hdr.big)
    const tilesX=Math.ceil(meta.width/meta.tileW)
    const tilesY=Math.ceil(meta.height/meta.tileH)
    const expectedTileBytes=sampleRowBytes(meta.spp)*meta.tileH
    const tileStridePx=isPacked1?Math.ceil(meta.tileW/8):meta.tileW*meta.spp*bpcBytes
    const imgStridePx=sampleRowBytes(meta.spp)
    for(let ty=0;ty<tilesY;ty++){
     const yStart=ty*meta.tileH
     const actualH=Math.min(meta.tileH,meta.height-yStart)
     const rowBuf=new Uint8Array(imgStridePx*actualH)
     for(let tx=0;tx<tilesX;tx++){
      if(meta.planar===2){
       const planes=[]
       for(let s=0;s<meta.spp;s++){
        const idx=s*(tilesX*tilesY)+ty*tilesX+tx
        const raw=reader.read(meta.tileOffsets[idx],meta.tileCounts[idx])
        planes.push(decodeCompressedChunk(raw,meta.compression,sampleRowBytes(1)*meta.tileH,meta.tileW,meta.tileH,1,meta.bps,meta.predictor,hdr.le))
       }
       copyTileIntoRow(interleavePlanes(planes,meta.tileW,meta.tileH,meta.bps),meta.tileW,meta.tileH,rowBuf,meta.width,actualH,tx*meta.tileW,bpcBytes,meta.spp)
      }else{
       const idx=ty*tilesX+tx
       const raw=reader.read(meta.tileOffsets[idx],meta.tileCounts[idx])
       const dec=decodeCompressedChunk(raw,meta.compression,expectedTileBytes,meta.tileW,meta.tileH,meta.spp,meta.bps,meta.predictor,hdr.le)
       if(isPacked1){
        const copyW=Math.ceil(Math.min(meta.tileW,meta.width-tx*meta.tileW)/8)
        const dByte=Math.floor(tx*meta.tileW/8)
        for(let ry=0;ry<actualH;ry++){
         rowBuf.set(dec.subarray(ry*tileStridePx,ry*tileStridePx+copyW),ry*imgStridePx+dByte)
        }
       }else{
        copyTileIntoRow(dec,meta.tileW,meta.tileH,rowBuf,meta.width,actualH,tx*meta.tileW,bpcBytes,meta.spp)
       }
      }
     }
     emitter.pushDecoded(rowBuf,yStart,actualH,hdr.le)
     checkBudget(state,scale,pageBase+pageSpan*((yStart+actualH)/meta.height))
    }
   }else if(meta.planar===2){
    const stripsPerPlane=Math.floor(meta.stripOffsets.length/meta.spp)
    if(!stripsPerPlane)throw Error('TIFF planar strip offsets missing.')
    const planeRowBytes=sampleRowBytes(1)
    for(let sIdx=0;sIdx<stripsPerPlane;sIdx++){
     const yStart=sIdx*meta.rowsPerStrip
     if(yStart>=meta.height)break
     const rows=Math.min(meta.rowsPerStrip,meta.height-yStart)
     if(meta.compression===1){
      const bandRows=Math.max(scale,Math.floor(BAND_TARGET_BYTES/(planeRowBytes*meta.spp)))
      for(let dy=0;dy<rows;dy+=bandRows){
       const bh=Math.min(bandRows,rows-dy)
       const planes=[]
       for(let s=0;s<meta.spp;s++){
        planes.push(reader.read(meta.stripOffsets[s*stripsPerPlane+sIdx]+dy*planeRowBytes,bh*planeRowBytes))
       }
       emitter.pushDecoded(interleavePlanes(planes,meta.width,bh,meta.bps),yStart+dy,bh,hdr.le)
       checkBudget(state,scale,pageBase+pageSpan*((yStart+dy+bh)/meta.height))
      }
     }else{
      const planes=[]
      for(let s=0;s<meta.spp;s++){
       const idx=s*stripsPerPlane+sIdx
       const raw=reader.read(meta.stripOffsets[idx],meta.stripCounts[idx]||rows*planeRowBytes)
       planes.push(decodeCompressedChunk(raw,meta.compression,rows*planeRowBytes,meta.width,rows,1,meta.bps,meta.predictor,hdr.le))
      }
      emitter.pushDecoded(interleavePlanes(planes,meta.width,rows,meta.bps),yStart,rows,hdr.le)
      checkBudget(state,scale,pageBase+pageSpan*((yStart+rows)/meta.height))
     }
    }
   }else{
    const rowBytes=sampleRowBytes(meta.spp)
    const numStrips=meta.stripOffsets.length
    const flatePass=canFlatePassthrough(meta,scale)
    const bandTarget=Math.max(scale,Math.floor(BAND_TARGET_BYTES/rowBytes))
    const bandRowsAligned=scale>1?Math.max(scale,bandTarget-(bandTarget%scale)):bandTarget
    for(let sIdx=0;sIdx<numStrips;sIdx++){
     const yStart=sIdx*meta.rowsPerStrip
     if(yStart>=meta.height)break
     const rows=Math.min(meta.rowsPerStrip,meta.height-yStart)
     const off=meta.stripOffsets[sIdx]
     const expected=rows*rowBytes
     const cnt=meta.stripCounts[sIdx]||(meta.compression===1?expected:0)
     if(meta.compression===1){
      for(let dy=0;dy<rows;dy+=bandRowsAligned){
       const bh=Math.min(bandRowsAligned,rows-dy)
       emitter.pushDecoded(reader.read(off+dy*rowBytes,bh*rowBytes),yStart+dy,bh,hdr.le)
       checkBudget(state,scale,pageBase+pageSpan*((yStart+dy+bh)/meta.height))
      }
      continue
     }
     if(!cnt)throw Error('TIFF strip byte count missing.')
     const raw=reader.read(off,cnt)
     if(meta.compression===7){
      const jpg=spliceJpeg(meta.jpegTables,raw)
      const inv=meta.photometric===5&&jpegAdobeInverted(jpg)
      emitter.pushPassthrough(jpg,yStart,rows,'DCTDecode',null,inv?[1,0,1,0,1,0,1,0]:undefined)
     }else if(flatePass&&isZlibHeader(raw)){
      const parms=meta.predictor===2?{Predictor:2,Colors:meta.spp,BitsPerComponent:8,Columns:meta.width}:null
      emitter.pushPassthrough(raw,yStart,rows,'FlateDecode',parms)
     }else{
      const dec=decodeCompressedChunk(raw,meta.compression,expected,meta.width,rows,meta.spp,meta.bps,meta.predictor,hdr.le)
      emitter.pushDecoded(dec,yStart,rows,hdr.le)
     }
     checkBudget(state,scale,pageBase+pageSpan*((yStart+rows)/meta.height))
    }
   }
   finalizePage(out,meta,emitter)
  }
  if(scale>1){
   out._importNote=`Large TIFF (${(reader.size/1048576).toFixed(0)} MB) scaled 1/${scale}× to fit memory (exact physical dimensions preserved).`
  }
  return out
 }catch(e){
  out.destroy()
  throw e
 }
}

export async function openTiffAsync(source,name='image.tif',onProgress=null,opts={}){
 const reader=makeAsyncReader(source)
 const maxWasmBytes=opts.maxWasmBytes??DEFAULT_MAX_WASM_BYTES
 const head=await reader.read(0,Math.min(16,reader.size))
 const hdr=parseHeader(head,reader.size)
 const ifds=await parseIfdsAsync(reader,hdr)
 if(!ifds.length)throw Error('Image has no readable pages.')
 let scale=estimateInitialScale(ifds,reader.size,maxWasmBytes,hdr.big)
 for(let attempt=0;attempt<4;attempt++){
  try{
   return await importPages(reader,hdr,ifds,name,scale,true,onProgress,maxWasmBytes,attempt)
  }catch(e){
   if(e?.message==='RESTART_SCALE'&&e.restartScale>scale&&attempt<3){
    scale=e.restartScale
    onProgress?.(`Large TIFF (${(reader.size/1048576).toFixed(0)} MB) · re-importing at 1/${scale}× to fit memory…`)
    continue
   }
   throw e
  }
 }
}
