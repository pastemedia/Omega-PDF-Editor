// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
function dictionary(d,source){
 const copy=d.newDictionary()
 source.forEach((v,k)=>copy.put(k,v))
 return copy
}
function attach(d,p,bytes){
 const text=M.Document.openDocument(new Uint8Array(bytes),'application/pdf')
 try{
 const obj=text.findPage(0),stream=obj.get('Contents')
 const box=obj.getInheritable('MediaBox')
 const [,,w,h]=p.getBounds(),sx=w/box.get(2).asNumber(),sy=h/box.get(3).asNumber()
 const buf=stream.readStream()
 let form
 try{form=d.addStream(buf,{Type:'XObject',Subtype:'Form',BBox:d.graftObject(box),Resources:d.graftObject(obj.getInheritable('Resources'))})}finally{buf.destroy()}
 const o=p.getObject(),res=dictionary(d,o.getInheritable('Resources')),xo=dictionary(d,res.get('XObject'))
 let key='OmegaOCR'
 while(!xo.get(key).isNull())key+='X'
 xo.put(key,form);res.put('XObject',xo);o.put('Resources',res)
 const matrix=M.Matrix.concat([sx,0,0,-sy,0,h],M.Matrix.invert(p.getTransform()))
 const old=o.get('Contents'),arr=d.newArray()
 arr.push(d.addStream('q '+matrix.map(x=>x.toFixed(8)).join(' ')+' cm /'+key+' Do Q\n',{}))
 if(old.isArray())for(let j=0;j<old.length;j++)arr.push(old.get(j))
 else if(!old.isNull())arr.push(old)
 o.put('Contents',arr)
 }finally{text.destroy()}
}
export async function recognize(d,pages,notify,language='eng',useAiPreclean=false){
 const base=new URL('./ocr/',import.meta.url).href
 const worker=await Tesseract.createWorker(language.split('+'),1,{workerPath:base+'worker.min.js',workerBlobURL:false,corePath:base+'tesseract-core-lstm.wasm.js',langPath:base,cacheMethod:'none'})
 let enhancer=null
 if(useAiPreclean){
  try{
   const mod=await import('./enhance.js')
   const model=await mod.loadEnhanceModel()
   enhancer={fn:mod.enhanceGrayBytes,model}
  }catch{enhancer=null}
 }
 let count=0
 try{
 for(const i of pages){
 notify('Reading page '+(i+1)+(enhancer?' (AI cleaned)':'')+'…')
 const p=d.loadPage(i)
 try{
 const st=p.toStructuredText('')
 try{if(st.asText().trim())continue}finally{st.destroy()}
 const [,,w,h]=p.getBounds(),z=Math.min(300/72,Math.sqrt((enhancer?2500000:10000000)/(w*h)))
 const pm=p.toPixmap(M.Matrix.scale(z,z),M.ColorSpace.DeviceGray,false,false)
 let png
 try{
  if(enhancer){
   const clean=enhancer.fn(pm.getPixels(),pm.getWidth(),pm.getHeight(),enhancer.model)
   const tmp=new M.Pixmap(M.ColorSpace.DeviceGray,[0,0,pm.getWidth(),pm.getHeight()],false)
   try{tmp.getPixels().set(clean);png=tmp.asPNG()}finally{tmp.destroy()}
  }else png=pm.asPNG()
 }finally{pm.destroy()}
 const {data}=await worker.recognize(new Blob([png],{type:'image/png'}),{pdfTextOnly:true},{text:true,pdf:true})
 if(data.text.trim()){attach(d,p,data.pdf);count++}
 }finally{p.destroy()}
 }
 return count
 }finally{await worker.terminate()}
}
