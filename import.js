// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'

const types={jpg:'jpeg',jpeg:'jpeg',jpe:'jpeg',jfif:'jpeg',png:'png',gif:'gif',bmp:'bmp',tif:'tiff',tiff:'tiff'}
export function openInput(bytes,name){
 const ext=name.split('.').pop().toLowerCase()
 if(ext==='pdf')return M.Document.openDocument(bytes,'application/pdf')
 const data=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),head=Array.from(data.subarray(0,4),n=>n.toString(16).padStart(2,'0')).join('')
 const type=types[ext]
 if(!type)throw Error('Choose a PDF, JPG, PNG, TIFF, BMP or GIF.')
 if(['49492b00','4d4d002b'].includes(head))throw Error('BigTIFF is export only. Open a classic TIFF instead.')
 if(!({jpeg:/^ffd8ff/,png:/^89504e47/,gif:/^47494638/,bmp:/^424d/,tiff:/^(49492a00|4d4d002a)/})[type].test(head))
  throw Error('Image data does not match the filename.')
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

const BROWSER_IMAGE_EXTS={webp:'image/webp',avif:'image/avif',svg:'image/svg+xml',ico:'image/x-icon',cur:'image/x-icon'}
export async function openInputAsync(bytes,name){
 const ext=(name.split('.').pop()||'').toLowerCase()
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
