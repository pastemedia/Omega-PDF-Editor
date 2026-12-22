// SPDX-License-Identifier: AGPL-3.0-or-later
import {describeICC} from './pressroom.js'
import * as M from './node_modules/mupdf/dist/mupdf.js'
export function profile(bytes,name){
 const tag=i=>String.fromCharCode(...bytes.subarray(i,i+4))
 if(bytes.length<132||tag(36)!=='acsp'||tag(16)!=='CMYK'||tag(12)!=='prtr'||new DataView(bytes.buffer,bytes.byteOffset,bytes.length).getUint32(0)!==bytes.length)throw Error('Select a valid CMYK output printer ICC profile.')
 const info=describeICC(bytes)
 M.enableICC()
 const space=new M.ColorSpace(bytes,name)
 if(!space.isCMYK()){space.destroy();throw Error('Unsupported CMYK profile.')}
 return {space,bytes,name,info}
}
export async function proof(src,indices,dpi,target,plates,notify,press=false){
 const out=new M.PDFDocument()
 try{
 let cs='DeviceCMYK',pixels=0
 if(press){
 if(!target||plates)throw Error('Load a CMYK printer profile before exporting a press copy.')
 const profile=out.addStream(target.bytes,{N:4,Alternate:'DeviceCMYK'})
 out.getTrailer().get('Root').put('OutputIntents',[{Type:'OutputIntent',S:'GTS_PDFX',OutputConditionIdentifier:out.newString('Custom'),Info:out.newString(target.name),DestOutputProfile:profile}])
 }else if(target&&!plates)cs=['ICCBased',out.addStream(target.bytes,{N:4,Alternate:'DeviceCMYK'})]
 for(const i of indices){
 notify('Rendering page '+(i+1)+'…')
 await new Promise(resolve=>setTimeout(resolve,0))
 const p=src.loadPage(i)
 let pm
 try{
 const [,,w,h]=p.getBounds(),scale=dpi/72
 const area=Math.ceil(w*scale)*Math.ceil(h*scale)
 pixels+=area
 if(area>24000000||pixels>48000000)throw Error('Proof exceeds memory limit. Choose fewer pages or a lower resolution.')
 pm=p.toPixmap(M.Matrix.scale(scale,scale),target?.space??M.ColorSpace.DeviceCMYK,false)
 const width=pm.getWidth(),height=pm.getHeight()
 const plane=new Uint8Array(width*height*(plates?1:4))
 if(!plates)plane.set(pm.getPixels())
 for(let k=0;k<(plates?4:1);k++){
 // MuPDF copies the stream on insertion. Reacquire WASM views after allocations.
 if(plates){
  const data=pm.getPixels()
  for(let j=0;j<plane.length;j++)plane[j]=255-data[4*j+k]
 }
 const im=out.addStream(plane,{Type:'XObject',Subtype:'Image',Width:width,Height:height,BitsPerComponent:8,ColorSpace:plates?'DeviceGray':cs})
 const pg=out.addPage([0,0,w,h],0,{XObject:{Proof:im}},'q '+w.toFixed(5)+' 0 0 '+h.toFixed(5)+' 0 0 cm /Proof Do Q')
 if(press){
 const obj=p.getObject()
 if(!obj.get('TrimBox').isNull()&&!obj.get('ArtBox').isNull())throw Error('Choose one finished boundary on page '+(i+1)+'.')
 const readBox=name=>{
 const [l,t,r,b]=p.getBounds(name)
 if(!(l>=-.01&&t>=-.01&&r<=w+.01&&b<=h+.01&&l<r&&t<b))throw Error('Page '+(i+1)+' has a '+name+' outside the visible page. Review crop settings.')
 return [l,h-b,r,h-t]
 }
 const trim=!obj.get('TrimBox').isNull()?readBox('TrimBox'):!obj.get('ArtBox').isNull()?readBox('ArtBox'):null
 if(!trim)throw Error('Set a TrimBox or ArtBox on page '+(i+1)+' before export.')
 pg.put('TrimBox',trim)
 if(!obj.get('BleedBox').isNull()){
 const bleed=readBox('BleedBox')
 if(bleed.some((v,k)=>k<2?v>trim[k]+.01:v<trim[k]-.01))throw Error('Bleed does not contain trim on page '+(i+1)+'.')
 pg.put('BleedBox',bleed)
 }
 }
 out.insertPage(-1,pg)
 }
 }finally{pm?.destroy();p.destroy()}
 }
 const buf=out.saveToBuffer('compress')
 try{return buf.asUint8Array().slice()}finally{buf.destroy()}
 }finally{out.destroy()}
}

export function outputIntents(doc){
 const arr=doc.getTrailer().get('Root','OutputIntents'),choices=[]
 for(let i=0;i<arr.length;i++){
  const entry=arr.get(i),stream=entry.get('DestOutputProfile')
  if(!stream.isStream()||stream.get('N').asNumber()!==4)continue
  const label=entry.get('OutputConditionIdentifier').asString()||'Unnamed'
  const info=entry.get('Info').asString()
  const name=[label,info].filter(Boolean).join(' · ').replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,120)
  choices.push({index:i,name})
 }
 return choices
}
export function embeddedProfile(doc,index){
 const choice=outputIntents(doc).find(v=>v.index===index)
 if(!choice)throw Error('Choose an embedded CMYK output intent.')
 const stream=doc.getTrailer().get('Root','OutputIntents',index,'DestOutputProfile')
 if(stream.get('Length').asNumber()>16777216)throw Error('ICC profile exceeds 16 MB.')
 const buf=stream.readStream()
 try{
  const data=buf.asUint8Array()
  if(data.length>16777216)throw Error('ICC profile exceeds 16 MB.')
  return profile(data.slice(),'PDF · '+choice.name)
 }finally{buf.destroy()}
}
