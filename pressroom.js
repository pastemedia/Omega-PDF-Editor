// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
import {coverage} from './production.js'
import {documentChecks,pageChecks} from './preflight.js'

import {describeICC} from './icc76.js'
export {describeICC}

// Caller supplies a disposable copy. Only replace PDF/X intents, preserving other uses.
export function assignTarget(copy,target){
 if(!target?.bytes)throw Error('Choose a CMYK profile first.')
 const info=describeICC(target.bytes)
 const root=copy.getTrailer().get('Root'),old=root.get('OutputIntents'),arr=copy.newArray()
 const stream=copy.addStream(target.bytes,{N:4,Alternate:'DeviceCMYK'})
 arr.push(copy.addObject({Type:'OutputIntent',S:'GTS_PDFX',OutputConditionIdentifier:copy.newString('Custom'),Info:copy.newString(info.description||target.name),DestOutputProfile:stream}))
 for(let i=0;i<old.length;i++)if(old.get(i,'S').asName()!=='GTS_PDFX')arr.push(old.get(i))
 root.put('OutputIntents',arr)
 const buf=copy.saveToBuffer('compress,garbage=2')
 try{return buf.asUint8Array().slice()}finally{buf.destroy()}
}

export function comparePress(doc,index,profile){
 const p=doc.loadPage(index)
 let rgb,ink,proof
 try{
  const [x,y,r,b]=p.getBounds(),s=Math.min(2,1400/Math.max(r-x,b-y))
  rgb=p.toPixmap(M.Matrix.scale(s,s),M.ColorSpace.DeviceRGB,false)
  ink=p.toPixmap(M.Matrix.scale(s,s),profile?.space??M.ColorSpace.DeviceCMYK,false)
  proof=ink.convertToColorSpace(M.ColorSpace.DeviceRGB,false)
  return {width:ink.getWidth(),height:ink.getHeight(),original:rgb.getPixels().slice(),proof:proof.getPixels().slice(),ink:ink.getPixels().slice()}
 }finally{proof?.destroy();ink?.destroy();rgb?.destroy();p.destroy()}
}

export async function pressChecks(doc,target,cfg,progress){
 const rows=[],record=where=>(level,kind,msg)=>rows.push([where,level,kind,msg])
 const settings={...cfg,target:target?.bytes}
 try{documentChecks(doc,record('Document'),settings)}catch(e){record('Document')('Issue','Incomplete document scan',e.message)}
 for(let i=0;i<doc.countPages();i++){
  if(!await progress(i+1))return null
  const add=record(i+1)
  let p,scale
  try{
   p=doc.loadPage(i)
   const [x,y,r,b]=p.getBounds()
   scale=Math.min(cfg.dpi,Math.sqrt(3500000/((r-x)*(b-y)))*72)
   pageChecks(p,i+1,settings,add)
  }catch(e){add('Issue','Incomplete page scan',e.message)}
  finally{p?.destroy()}
  try{
   if(!(scale>0))throw Error('Invalid page dimensions.')
   const [,peak,hot,c,m,y,k,x,yPos]=coverage(doc,i,target?.space,cfg.limit,scale)
   add(peak>cfg.limit?'Issue':'Info','Rendered ink',Math.round(scale*10)/10+' ppi · Peak '+peak+'% at '+x+', '+yPos+' mm · '+hot+'% above '+cfg.limit+'% · Mean C/M/Y/K '+[c,m,y,k].join('/')+'%')
  }catch(e){add('Issue','Incomplete ink scan',e.message)}
 }
 return rows
}
