// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'

function clone(d,dict){
 const copy=d.newDictionary()
 dict.forEach((v,key)=>copy.put(key,v))
 return copy
}
// Replace only page-local image bindings. Shared image streams are never modified.
export function convertImages(d,index,ops,target){
 const page=d.findPage(index),res=page.getInheritable('Resources'),xo=res.get('XObject')
 const keys=new Set(ops.filter(o=>o.op==='Do').map(o=>o.args[0].v.slice(1)))
 const warnings=[],images=clone(d,xo)
 let count=0,area=0
 for(const key of keys){
 const obj=xo.get(key)
 if(obj.get('Subtype').asName()!=='Image'||obj.get('ColorSpace').asName()!=='DeviceRGB')continue
 const w=obj.get('Width').asNumber(),h=obj.get('Height').asNumber()
 if(w*h+area>24000000||w<=0||h<=0||obj.get('BitsPerComponent').asNumber()!==8||
 ['Mask','SMask','Alternates','OPI','OC','Decode','SMaskInData','F'].some(k=>!obj.get(k).isNull())){
 warnings.push('Left image '+key+' unchanged (mask, encoding, size or extra properties).');continue
 }
 area+=w*h
 const im=d.loadImage(obj)
 let pm,ink
 try{
 pm=im.toPixmap()
 if(pm.getNumberOfComponents()!==3||pm.getWidth()!==w||pm.getHeight()!==h)throw Error('Unexpected RGB sample format.')
 ink=pm.convertToColorSpace(target??M.ColorSpace.DeviceCMYK,false)
 if(ink.getNumberOfComponents()!==4)throw Error('Unexpected CMYK sample format.')
 const spec={Type:'XObject',Subtype:'Image',Width:w,Height:h,BitsPerComponent:8,ColorSpace:'DeviceCMYK'}
 for(const k of ['Interpolate','Intent'])if(!obj.get(k).isNull())spec[k]=obj.get(k)
 images.put(key,d.addStream(new Uint8Array(ink.getPixels().slice().buffer),spec))
 count++
 }finally{ink?.destroy();pm?.destroy();im.destroy()}
 }
 if(count){
 const next=clone(d,res);next.put('XObject',images)
 return {count,warnings,resources:next}
 }
 return {count,warnings}
}
export function coverage(d,i,target,limit,dpi,measure){
 const p=d.loadPage(i)
 let pm
 try{
 const [,,w,h]=p.getBounds(),s=dpi/72
 if(Math.ceil(w*s)*Math.ceil(h*s)>24000000)throw Error('Page too large. Lower the scan resolution.')
 pm=p.toPixmap(M.Matrix.scale(s,s),target??M.ColorSpace.DeviceCMYK,false)
 const pixels=pm.getPixels(),n=pixels.length/4
 let peak=0,hot=0,at=0
 const sum=[0,0,0,0]
 for(let j=0;j<pixels.length;j+=4){
 const total=pixels[j]+pixels[j+1]+pixels[j+2]+pixels[j+3]
 if(total>peak){peak=total;at=j/4}
 if(total*100>limit*255)hot++
 for(let k=0;k<4;k++)sum[k]+=pixels[j+k]
 }
 if(measure)measure(w*25.4/72,h*25.4/72,sum.map(v=>v/(255*n)),hot?inkSamples(pixels,pm.getWidth(),dpi,limit):[])
 const pct=v=>Number((100*v).toFixed(3))
 return [i+1,pct(peak/255),pct(hot/n),...sum.map(v=>pct(v/(255*n))),...[(at%pm.getWidth())+.5,Math.floor(at/pm.getWidth())+.5].map(v=>Number((v*25.4/dpi).toFixed(2)))]
 }finally{pm?.destroy();p.destroy()}
}

// One maximum per 10 mm cell, then suppress nearby peaks across cell borders.
export function inkSamples(pixels,width,dpi,limit){
 const step=Math.round(10*dpi/25.4),cols=Math.ceil(width/step)
 const cells=new Map()
 for(let i=0,j=0;i<pixels.length;i+=4,j++){
  const sum=pixels[i]+pixels[i+1]+pixels[i+2]+pixels[i+3]
  if(sum*100<=limit*255)continue
  const x=j%width,y=Math.floor(j/width),key=Math.floor(y/step)*cols+Math.floor(x/step)
  const old=cells.get(key)
  if(!old||sum>old.sum)cells.set(key,{sum,x,y,i})
 }
 const result=[]
 for(const p of [...cells.values()].sort((a,b)=>b.sum-a.sum||a.i-b.i)){
  if(result.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<step))continue
  const inks=Array.from(pixels.subarray(p.i,p.i+4),v=>+(100*v/255).toFixed(3))
  result.push({x:p.x,y:p.y,inks,total:+(100*p.sum/255).toFixed(3)})
  if(result.length===12)break
 }
 return result
}

export function inkDetail(doc,sample,dpi,target,limit,highlight,canvas){
 const page=doc.loadPage(sample.page-1)
 let pm,device,rgb
 try{
  const scale=dpi/72
  const [,,w,h]=page.getBounds(),W=Math.ceil(w*scale),H=Math.ceil(h*scale)
  const size=Math.round(48*dpi/25.4)
  const left=Math.max(0,Math.min(sample.x-Math.floor(size/2),W-size))
  const top=Math.max(0,Math.min(sample.y-Math.floor(size/2),H-size))
  const box=[left,top,Math.min(W,left+size),Math.min(H,top+size)]
  pm=new M.Pixmap(target??M.ColorSpace.DeviceCMYK,box,false)
  pm.getPixels().fill(0)
  device=new M.DrawDevice(M.Matrix.identity,pm)
  page.run(device,M.Matrix.scale(scale,scale))
  device.close()
  rgb=pm.convertToColorSpace(M.ColorSpace.DeviceRGB,false)
  const px=pm.getPixels(),colors=rgb.getPixels(),ctx=canvas.getContext('2d')
  canvas.width=pm.getWidth();canvas.height=pm.getHeight()
  const img=ctx.createImageData(canvas.width,canvas.height)
  for(let i=0,j=0;i<px.length;i+=4,j+=3){
   const over=highlight&&(px[i]+px[i+1]+px[i+2]+px[i+3])*100>limit*255
   img.data[i]=over?245:colors[j];img.data[i+1]=over?54:colors[j+1]
   img.data[i+2]=over?65:colors[j+2];img.data[i+3]=255
  }
  ctx.putImageData(img,0,0)
  const x=sample.x-left+.5,y=sample.y-top+.5
  for(const [color,width] of [['white',4],['#162538',2]]){
   ctx.beginPath();ctx.arc(x,y,Math.max(5,canvas.width/30),0,Math.PI*2)
   ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
  }
 }finally{device?.destroy();pm?.destroy();rgb?.destroy();page.destroy()}
}
