// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'

const META_KEYS=['Title','Author','Subject','Keywords','Creator','Producer']

export function getMetadata(d){
 const info=d.getTrailer().get('Info')
 const out={}
 for(const k of META_KEYS){
  const v=info.isNull()?null:info.get(k)
  out[k]=v&&!v.isNull()?String(v.asString()||''):''
 }
 return out
}

export function setMetadata(d,meta){
 const trailer=d.getTrailer()
 if(trailer.get('Info').isNull())trailer.put('Info',d.newDictionary())
 const info=trailer.get('Info')
 for(const k of META_KEYS){
  if(Object.hasOwn(meta,k)){
   const val=String(meta[k]??'').trim()
   if(val)info.put(k,d.newString(val))
   else info.delete(k)
  }
 }
}

export function getDocStats(d){
 let words=0,chars=0,images=0,annotations=0,links=0
 const pages=d.countPages()
 for(let i=0;i<pages;i++){
  const p=d.loadPage(i)
  try{
   const st=p.toStructuredText('')
   try{
    const txt=st.asText()
    chars+=txt.length
    const trimmed=txt.trim()
    if(trimmed)words+=trimmed.split(/\s+/).length
   }finally{st.destroy()}
   annotations+=p.getAnnotations().length
   links+=p.getLinks().length
   const dev=new M.Device({fillImage(){images++}})
   try{p.runPageContents(dev,M.Matrix.identity);dev.close()}finally{dev.destroy()}
  }finally{p.destroy()}
 }
 let bookmarks=0
 const walk=list=>{for(const o of list||[]){bookmarks++;if(o.down)walk(o.down)}}
 walk(d.loadOutline())
 const encrypted=d.needsPassword()||!d.getTrailer().get('Encrypt').isNull()
 return {pages,words,chars,images,annotations,links,bookmarks,encrypted}
}

export function searchAllPages(d,query,maxMatches=200,options=''){
 const q=String(query||'').trim()
 if(!q)return []
 const results=[],n=d.countPages(),ql=q.toLowerCase()
 for(let i=0;i<n&&results.length<maxMatches;i++){
  const p=d.loadPage(i)
  let hits,st
  try{
   hits=p.search(q,options)
   if(!hits?.length)continue
   st=p.toStructuredText('')
   const raw=st.asText().replace(/\s+/g,' ')
   const low=options.includes("ignore-case")?raw.toLowerCase():raw
   let from=0
   for(let k=0;k<hits.length&&results.length<maxMatches;k++){
    const at=low.indexOf(options.includes("ignore-case")?ql:q,from)
    let snippet=q
    if(at>=0){
     const start=Math.max(0,at-28),end=Math.min(raw.length,at+q.length+36)
     snippet=(start>0?'…':'')+raw.slice(start,end)+(end<raw.length?'…':'')
     from=at+Math.max(1,q.length)
    }
    results.push({page:i,matchIndex:k,countOnPage:hits.length,snippet})
   }
  }finally{st?.destroy();p.destroy()}
 }
 return results
}

export function insertBlankPage(d,afterIndex,widthPt=595.28,heightPt=841.89){
 const at=Math.max(0,Math.min(d.countPages(),afterIndex+1))
 const pg=d.addPage([0,0,widthPt,heightPt],0,{},' ')
 d.insertPage(at,pg)
 return at
}

export function duplicatePage(d,index){
 const buf=d.saveToBuffer('compress')
 const copy=M.Document.openDocument(buf.asUint8Array().slice(),'application/pdf')
 buf.destroy()
 const map=d.newGraftMap()
 try{
  const src=copy.findPage(index)
  const grafted=map.graftObject(src)
  d.insertPage(index+1,grafted)
  return index+1
 }finally{map.destroy();copy.destroy()}
}

export function reversePages(d){
 const n=d.countPages()
 if(n<2)return
 const buf=d.saveToBuffer('compress')
 const src=M.Document.openDocument(buf.asUint8Array().slice(),'application/pdf')
 buf.destroy()
 for(let i=n-1;i>=0;i--)d.deletePage(i)
 const map=d.newGraftMap()
 try{
  for(let i=n-1;i>=0;i--)d.insertPage(-1,map.graftObject(src.findPage(i)))
 }finally{map.destroy();src.destroy()}
}

export function rotateAllPages(d,delta=90){
 const n=d.countPages()
 for(let i=0;i<n;i++){
  const o=d.findPage(i)
  const cur=o.get('Rotate').asNumber()||0
  o.put('Rotate',(((cur+delta)%360)+360)%360)
 }
}

function pdfText(s){
 return String(s).replace(/[^\x20-\x7e]/g,'?').replace(/[()\\]/g,'\\$&')
}

function hexRgb(hex){
 if(typeof hex!=='string'||!/^#[0-9a-f]{6}$/i.test(hex))return [0.2,0.2,0.2]
 return [1,3,5].map(i=>+(parseInt(hex.slice(i,i+2),16)/255).toFixed(3))
}

export function applyHeadersFooters(d,pageIds,opts={}){
 const total=d.countPages()
 const fontSize=Math.max(6,Math.min(72,Number(opts.fontSize)||9))
 const marginPt=(Number(opts.marginMm)||10)*(72/25.4)
 const [r,g,b]=hexRgb(opts.color||'#334155')
 const dateStr=opts.date||new Date().toISOString().slice(0,10)
 const batesPrefix=String(opts.batesPrefix||'')
 const batesStart=Math.max(1,Math.floor(Number(opts.batesStart)||1))
 const batesDigits=Math.max(1,Math.min(12,Math.floor(Number(opts.batesDigits)||6)))
 const fontObj=d.addObject({Type:'Font',Subtype:'Type1',BaseFont:'Helvetica',Encoding:'WinAnsiEncoding'})
 let seq=0,applied=0
 for(const i of pageIds){
  if(i<0||i>=total)continue
  const bates=batesPrefix+String(batesStart+(seq++)).padStart(batesDigits,'0')
  const expand=tpl=>String(tpl||'')
   .replaceAll('{page}',String(i+1))
   .replaceAll('{pages}',String(total))
   .replaceAll('{date}',dateStr)
   .replaceAll('{bates}',bates)
  const parts=[
   ['hl',expand(opts.headerLeft)],['hc',expand(opts.headerCenter)],['hr',expand(opts.headerRight)],
   ['fl',expand(opts.footerLeft)],['fc',expand(opts.footerCenter)],['fr',expand(opts.footerRight)]
  ].filter(([,v])=>v.trim())
  if(!parts.length)continue
  const p=d.loadPage(i)
  try{
   const [x0,y0,x1,y1]=p.getBounds()
   const w=x1-x0,h=y1-y0
   const o=p.getObject()
   const res=o.getInheritable('Resources')
   const newRes=d.newDictionary()
   if(!res.isNull())res.forEach((v,k)=>newRes.put(k,v))
   const fonts=d.newDictionary()
   const oldFonts=newRes.get('Font')
   if(!oldFonts.isNull())oldFonts.forEach((v,k)=>fonts.put(k,v))
   let fkey='OmegaHF'
   while(!fonts.get(fkey).isNull())fkey+='X'
   fonts.put(fkey,fontObj)
   newRes.put('Font',fonts)
   o.put('Resources',newRes)
   const lines=[`q ${r} ${g} ${b} rg BT /${fkey} ${fontSize.toFixed(2)} Tf`]
   for(const [slot,text] of parts){
    const safe=pdfText(text)
    const approxW=text.length*fontSize*0.52
    const x=slot.endsWith('l')?x0+marginPt:slot.endsWith('r')?Math.max(x0+marginPt,x1-marginPt-approxW):x0+(w-approxW)/2
    const y=slot.startsWith('h')?h-marginPt-fontSize:marginPt
    lines.push(`1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${safe}) Tj`)
   }
   lines.push('ET Q\n')
   const inv=M.Matrix.invert(p.getTransform())
   const wrapped=`q ${inv.map(n=>n.toFixed(6)).join(' ')} cm\n${lines.join('\n')}Q\n`
   const stream=d.addStream(wrapped,{})
   const old=o.get('Contents')
   const arr=d.newArray()
   if(old.isArray())for(let j=0;j<old.length;j++)arr.push(old.get(j))
   else if(!old.isNull())arr.push(old)
   arr.push(stream)
   o.put('Contents',arr)
   applied++
  }finally{p.destroy()}
 }
 return applied
}
