// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
import {openTiffSync,openTiffAsync} from './tiff-import.js'

const types={jpg:'jpeg',jpeg:'jpeg',jpe:'jpeg',jfif:'jpeg',png:'png',gif:'gif',bmp:'bmp',tif:'tiff',tiff:'tiff'}
const FALLBACK_MAX_BYTES=128*1024*1024

function replayWithMuPDF(data,ext){
 // Replay the image document into PDF without screen rasterization. The
 // decoder supplies page bounds, orientation and individual TIFF frames.
 const source=M.Document.openDocument(data,'image.'+ext)
 let buffer,writer
 try{
  const count=source.countPages()
  if(!count)throw Error('Image has no readable pages.')
  buffer=new M.Buffer()
  writer=new M.DocumentWriter(buffer,'pdf','compress')
  for(let i=0;i<count;i++){
   const p=source.loadPage(i)
   let device
   try{
    device=writer.beginPage(p.getBounds())
    p.run(device,M.Matrix.identity)
    device.close()
    writer.endPage()
   }finally{device?.destroy();p.destroy()}
  }
  writer.close()
  return M.Document.openDocument(buffer,'application/pdf')
 }finally{writer?.destroy();buffer?.destroy();source.destroy()}
}

export function openInput(bytes,name){
 const ext=(name.split('.').pop()||'').toLowerCase()
 if(ext==='pdf')return M.Document.openDocument(bytes,'application/pdf')
 const data=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),head=Array.from(data.subarray(0,4),n=>n.toString(16).padStart(2,'0')).join('')
 const type=types[ext]
 if(!type)throw Error('Choose a PDF, JPG, PNG, TIFF, BMP or GIF.')
 if(type==='tiff'){
  if(!/^(49492a00|4d4d002a|49492b00|4d4d002b)$/.test(head))
   throw Error('Image data does not match the filename.')
  try{
   return openTiffSync(data,name)
  }catch(e){
   if(e?.fallback&&!e.big&&data.byteLength<=FALLBACK_MAX_BYTES){
    return replayWithMuPDF(data,ext)
   }
   throw e
  }
 }
 if(!({jpeg:/^ffd8ff/,png:/^89504e47/,gif:/^47494638/,bmp:/^424d/})[type].test(head))
  throw Error('Image data does not match the filename.')
 return replayWithMuPDF(data,ext)
}

const BROWSER_IMAGE_EXTS={webp:'image/webp',avif:'image/avif',svg:'image/svg+xml',ico:'image/x-icon',cur:'image/x-icon'}
export async function openInputAsync(source,name,onProgress=null,opts={}){
 const ext=(name.split('.').pop()||'').toLowerCase()
 if(ext==='tif'||ext==='tiff'){
  try{
   return await openTiffAsync(source,name,onProgress,opts)
  }catch(e){
   if(e?.fallback&&!e.big){
    const size=typeof source?.size==='number'?source.size:source?.byteLength??Infinity
    if(size<=FALLBACK_MAX_BYTES){
     let data
     if(typeof Blob!=='undefined'&&source instanceof Blob)data=new Uint8Array(await source.arrayBuffer())
     else if(source&&typeof source.read==='function')data=await source.read(0,size)
     else data=source instanceof Uint8Array?source:new Uint8Array(source)
     return replayWithMuPDF(data,ext)
    }
    throw Error(e.message+' File is too large ('+(size/1048576).toFixed(0)+' MB) for fallback decoder.')
   }
   throw e
  }
 }
 const bytes=(typeof Blob!=='undefined'&&source instanceof Blob)?await source.arrayBuffer():source
 if(!BROWSER_IMAGE_EXTS[ext])return openInput(bytes,name)
 if(typeof Image==='undefined'||typeof document==='undefined')throw Error('Format .'+ext+' requires the desktop or browser renderer.')
 const blob=new Blob([bytes],{type:BROWSER_IMAGE_EXTS[ext]})
 const url=URL.createObjectURL(blob)
 try{
  const img=await new Promise((resolve,reject)=>{
   const el=new Image()
   el.onload=()=>resolve(el)
   el.onerror=()=>reject(Error('Could not decode .'+ext+' image.'))
   el.src=url
  })
  const w=img.naturalWidth||img.width||512,h=img.naturalHeight||img.height||512
  const cv=document.createElement('canvas');cv.width=w;cv.height=h
  const ctx=cv.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h)
  const pngBlob=await new Promise(resolve=>cv.toBlob(resolve,'image/png'))
  cv.width=cv.height=0
  if(!pngBlob)throw Error('PNG conversion failed for .'+ext)
  const pngBytes=await pngBlob.arrayBuffer()
  return openInput(pngBytes,name.replace(/\.[^.]+$/,'')+'.png')
 }finally{URL.revokeObjectURL(url)}
}
