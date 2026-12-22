// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
import {zlibSync} from './archive/browser.js'

// Strips go first. Choose Classic TIFF or BigTIFF from actual compressed
// offsets, then append the directory and patch the reserved header.
function directory(start,frames,dpi,channels,icc,compressed,alpha,big=false,front=false){
 const unit=big?8:4,entry=big?20:12,countSize=big?8:2
 let length=0
 const chunks=[]
 function reserve(n){
  length=Math.ceil(length/8)*8
  const at=length
  length+=n
  return at
 }
 function put(v,p,n,size){
  if(size===8)v.setBigUint64(p,BigInt(n),true)
  else if(size===4)v.setUint32(p,n,true)
  else v.setUint16(p,n,true)
 }
 const dirs=frames.map(({width,height,rows,offsets,sizes})=>{
  // Classic RIP output has one page and a fixed tag count.
  const first=front?reserve(2+12*(14+Number(channels===4)+Number(!!icc))+4):null
  const tags=[]
  function tag(id,type,values){
   const size=({3:2,4:4,5:4,7:1,16:8})[type]
   const bytes=new Uint8Array(values.length*size),v=new DataView(bytes.buffer)
   if(size===1)bytes.set(values)
   else values.forEach((n,i)=>put(v,i*size,n,size))
   const item={id,type,count:type===5?1:values.length,bytes}
   if(bytes.length>unit){
    item.offset=reserve(bytes.length)
    chunks.push(item)
   }
   tags.push(item)
  }
  tag(256,4,[width]);tag(257,4,[height]);tag(258,3,Array(channels).fill(8))
  tag(259,3,[compressed?8:1]);tag(262,3,[alpha?2:channels===4?5:channels===3?2:1])
  tag(273,big?16:4,offsets);tag(274,3,[1]);tag(277,3,[channels])
  tag(278,4,[rows]);tag(279,4,sizes)
  tag(282,5,[dpi,1]);tag(283,5,[dpi,1]);tag(284,3,[1]);tag(296,3,[2])
  if(alpha)tag(338,3,[1])
  else if(channels===4)tag(332,3,[1])
  if(icc)tag(34675,7,icc)
  return {at:first??reserve(countSize+entry*tags.length+unit),tags}
 })
 if(!big&&start+length>=2**32)return directory(start,frames,dpi,channels,icc,compressed,alpha,true)
 const header=new Uint8Array(16),h=new DataView(header.buffer)
 put(h,0,0x4949,2);put(h,2,big?43:42,2)
 if(big)put(h,4,8,2)
 put(h,big?8:4,start+dirs[0].at,unit)
 const bytes=new Uint8Array(length),v=new DataView(bytes.buffer)
 for(const item of chunks)bytes.set(item.bytes,item.offset)
 dirs.forEach(({at,tags},i)=>{
  put(v,at,tags.length,countSize)
  let p=at+countSize
  for(const t of tags){
   put(v,p,t.id,2);put(v,p+2,t.type,2);put(v,p+4,t.count,unit)
   if(t.offset===undefined)bytes.set(t.bytes,p+4+unit)
   else put(v,p+4+unit,start+t.offset,unit)
   p+=entry
  }
  if(dirs[i+1])put(v,p,start+dirs[i+1].at,unit)
 })
 return {bytes,header,big}
}
export function printPixels(size,dpi){
 const width=Math.round(size.width*dpi),height=Math.round(size.height*dpi)
 if(![width,height].every(v=>Number.isSafeInteger(v)&&v>0))throw Error('Enter a positive width and height of at least one pixel.')
 return {width,height}
}
function customRender(page,width,height,space,alpha,fit,top,end,scale){
 const [x,y,r,b]=page.getBounds(),w=r-x,h=b-y
 let sx=width/w,sy=height/h
 if(fit!=='stretch')sx=sy=fit==='fill'?Math.max(sx,sy):Math.min(sx,sy)
 const m=scale?M.Matrix.scale(scale,scale):[sx,0,0,sy,(width-sx*w)/2-x*sx,(height-sy*h)/2-y*sy]
 const pm=new M.Pixmap(space,[0,top,width,end],alpha)
 let dev,clip
 try{
  pm.getPixels().fill(alpha||space.isCMYK()?0:255)
  dev=new M.DrawDevice(M.Matrix.identity,pm)
  clip=new M.Path();clip.rect(x,y,r,b)
  dev.clipPath(clip,false,m)
  page.run(dev,m)
  dev.popClip();dev.close()
  return pm
 }catch(e){pm.destroy();throw e}
 finally{dev?.destroy();clip?.destroy()}
}
function mirrorRows(pixels,width,channels){
 const stride=width*channels
 for(let row=0;row<pixels.length;row+=stride){
  for(let l=row,r=row+stride-channels;l<r;l+=channels,r-=channels){
   for(let k=0;k<channels;k++){
    const v=pixels[l+k];pixels[l+k]=pixels[r+k];pixels[r+k]=v
   }
  }
 }
}

export async function exportTIFF(doc,ids,base,dpi,add,notify,options={}){
 const {mode='rgb',target=null,rip=false}=options
 const combined=!rip&&!!options.combined,compressed=!rip&&(options.compressed??true)
 if(rip&&!['rgb','cmyk'].includes(mode))throw Error('Flex RIP requires RGB or CMYK.')
 if(!Number.isInteger(dpi)||dpi<30||dpi>1200)throw Error('Unsupported TIFF resolution.')
 const alpha=mode==='rgba'
 const channels={rgba:4,rgb:3,cmyk:4,gray:1}[mode]
 if(!channels)throw Error('Select a TIFF colour mode.')
 const space=alpha?M.ColorSpace.DeviceRGB:channels===4?(target?.space??M.ColorSpace.DeviceCMYK):channels===3?M.ColorSpace.DeviceRGB:M.ColorSpace.DeviceGray
 const icc=mode==='cmyk'?target?.bytes:null
 const sink=options.sink,scale=dpi/72
 const groups=combined?[ids]:ids.map(id=>[id])
 for(const group of groups){
  const name=base+(combined?'':'-p'+String(group[0]+1).padStart(3,'0'))+(rip?'.tif':'.tiff')
  const frames=[],parts=[]
  let pos=0,w,h
  async function append(bytes){
   if(sink)await sink.write(bytes)
   else parts.push(bytes)
   pos+=bytes.length
  }
  if(sink&&!await sink.begin(name))throw Error('Cancelled.')
  try{
   let prefix
   if(!rip)await append(new Uint8Array(16))
   for(const i of group){
    const page=doc.loadPage(i)
    try{
     if(page.getAnnotations().some(a=>a.getType()==='Redact'))throw Error('Resolve redactions before exporting.')
     ;[,,w,h]=page.getBounds()
     const {width,height}=options.size?printPixels(options.size,dpi):
      {width:Math.ceil(w*scale-.001),height:Math.ceil(h*scale-.001)}
     if(!(width>0&&height>0)||Math.max(width,height)>=2**31||width*channels>=2**31)
      throw Error('Dimensions exceed the renderer coordinate range.')
     const rows=Math.min(height,Math.max(1,Math.floor(4194304/(width*channels))))
     const offsets=[],sizes=[]
     if(rip){
      // One contiguous strip on disk, rendered in bounded memory chunks.
      const length=width*height*channels
      const fail=()=>{throw Error('Flex RIP exceeds classic TIFF capacity. Choose standard TIFF for BigTIFF or split the artwork.')}
      if(length>=2**32)fail()
      const frame={width,height,rows:height,offsets:[0],sizes:[length]}
      const layout=()=>directory(8,[frame],dpi,channels,icc,false,false,false,true)
      frame.offsets[0]=8+layout().bytes.length
      if(frame.offsets[0]+length>=2**32)fail()
      const meta=layout()
      prefix=meta.header
      prefix.set(meta.bytes.subarray(0,8),8)
      await append(prefix)
      await append(meta.bytes.subarray(8))
     }else frames.push({width,height,rows,offsets,sizes})
     for(let y=0;y<height;y+=rows){
      notify('Page '+(i+1)+' · '+Math.floor(y*100/height)+'% · '+width+' × '+height+' px')
      // Native IPC already yields after every strip.
      if(!sink||y===0)await new Promise(r=>setTimeout(r,0))
      const end=Math.min(height,y+rows)
      const pm=customRender(page,width,height,space,alpha,options.size?.fit,y,end,options.size?null:scale)
      let data
      try{
       const raw=pm.getPixels()
       if(options.mirror)mirrorRows(raw,width,channels)
       data=compressed?zlibSync(new Uint8Array(raw.buffer,raw.byteOffset,raw.byteLength),{level:6}):new Uint8Array(raw)
      }finally{pm.destroy()}
      if(!rip){offsets.push(pos);sizes.push(data.length)}
      await append(data)
      if(!rip&&pos%8)await append(new Uint8Array(8-pos%8))
     }
    }finally{page.destroy()}
   }
   const {bytes,header,big}=rip?{header:prefix,big:false}:directory(pos,frames,dpi,channels,icc,compressed,alpha)
   if(!rip)await append(bytes)
   notify('Saving '+(big?'BigTIFF':'TIFF'))
   if(sink)await sink.finish(header,big)
   else{
    parts[0]=header
    const out=new Uint8Array(pos)
    let at=0
    for(const part of parts){out.set(part,at);at+=part.length}
    add(name,out,w,h)
   }
  }catch(e){if(sink)await sink.abort();throw e}
 }
}
