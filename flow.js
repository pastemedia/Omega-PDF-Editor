// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
import {encodeRun} from './fonts.js'

// Only reset the text matrix inside a self-contained text block.
export function textState(model,item){
 let state={scale:100,tc:0,tw:0,unit:1},matrix=1,prior=true
 const stack=[]
 for(let i=0;i<model.ops.length;i++){
  const {op,args,start}=model.ops[i],v=args.map(a=>Number(a.v))
  if(start===item.start){
   let next=i+1
   while(model.ops[next]?.op==='T*')next++
   if(prior||model.ops[next]?.op!=='ET')throw Error('Measured wrapping needs an independent text block. Use manual editing for linked runs.')
   if(!(state.size>0&&state.size<=2000&&state.scale>0&&state.unit>0&&matrix>0&&state.tc>=0&&state.tw>=0))throw Error('Unsupported scale, font size or spacing. Use manual editing.')
   return {...state,unit:state.unit*matrix}
  }
  if(op==='q')stack.push({...state})
  if(op==='Q')state=stack.pop()||{}
  if(op==='BT'){matrix=1;prior=false}
  if(['Tj','TJ',"'",'"'].includes(op))prior=true
  if(op==='Tm')matrix=uniform(v)
  if(op==='cm')state.unit*=uniform(v)
  if(op==='Tf'){state.font=args[0].v.slice(1);state.size=v[1]}
  if(op==='Tc')state.tc=v[0]
  if(op==='Tw')state.tw=v[0]
  if(op==='"'){state.tw=v[0];state.tc=v[1]}
  if(op==='Tz')state.scale=v[0]
  if(op==='gs')state.size=undefined
 }
 throw Error('Text selection changed.')
}
function uniform([a,b,c,d]){
 return Math.abs(a-d)<1e-6&&Math.abs(b+c)<1e-6?Math.hypot(a,b):0
}
function advances(font,codec,chars){
 const result=new Map(),wide=codec.width===4
 const descendant=wide?font.get('DescendantFonts',0):font
 const widths=descendant.get(wide?'W':'Widths'),first=font.get('FirstChar').asNumber()
 const ranges=[]
 if(wide){
  for(let i=0;i<widths.length;){
   const lo=widths.get(i++).asNumber(),entry=widths.get(i++)
   if(entry.isArray())ranges.push({lo,hi:lo+entry.length-1,entry})
   else ranges.push({lo,hi:entry.asNumber(),width:widths.get(i++).asNumber()})
  }
 }
 let standard
 try{
  if(!wide&&widths.isNull()&&/^(Helvetica|Times|Courier)(-|$)/.test(codec.base))standard=new M.Font(codec.base)
  for(const ch of new Set(chars)){
   if(ch==='\n')continue
   const hex=codec.reverse.get(ch)
   if(!hex)throw Error('Unavailable in this font map: '+ch)
   const code=parseInt(hex,16)
   let w
   if(wide){
    const range=ranges.find(r=>code>=r.lo&&code<=r.hi)
    w=range?(range.entry?range.entry.get(code-range.lo).asNumber():range.width):descendant.get('DW').isNull()?1000:descendant.get('DW').asNumber()
   }else if(standard)w=1000*standard.advanceGlyph(standard.encodeCharacter(ch))
   else if(code>=first&&code-first<widths.length)w=widths.get(code-first).asNumber()
   if(!(w>0&&w<=10000))throw Error('Missing or unsupported glyph width. Use manual editing.')
   result.set(ch,{em:w/1000,word:!wide&&code===32})
  }
 }finally{standard?.destroy()}
 return result
}
function wrap(text,limit,measure){
 const lines=[]
 for(const part of text.split('\n')){
  const chars=Array.from(part)
  if(!chars.length)lines.push({text:'',width:0})
  for(let i=0;i<chars.length;){
   let end=i,width=0,space=-1,before=0
   while(end<chars.length){
    const w=measure(chars[end])
    if(chars[end]===' '&&end>i){space=end;before=width}
    if(width+w>limit+1e-6)break
    width+=w;end++
   }
   if(end===i)return null
   const split=end<chars.length&&space>i
   lines.push({text:chars.slice(i,split?space:end).join(''),width:split?before:width})
   i=split?space+1:end
  }
 }
 return lines
}
function metrics(page,model,item,text){
 const s=textState(model,item)
 const font=page.getInheritable('Resources').get('Font',s.font)
 const widths=advances(font,item.codec,text)
 const unit=s.unit*(page.get('UserUnit').asNumber()||1)*25.4/72*s.scale/100
 const advance=(ch,size)=>{
  const metric=widths.get(ch)
  return metric.em*size+s.tc+(metric.word?s.tw:0)
 }
 return {s,unit,advance}
}
export function originalWidth(page,model,item){
 const {s,unit,advance}=metrics(page,model,item,item.value)
 let width=0
 for(const ch of item.value)width+=advance(ch,s.size)
 for(const n of item.layout)if(typeof n==='string')width-=Number(n)*s.size/1000
 const mm=Math.ceil(width*unit*100)/100
 if(!(mm>=1&&mm<=5000))throw Error('Original width is outside the supported range.')
 return mm
}
export function fitRun(page,model,item,params){
 const {widthMM,maxLines,align,leading,shrink}=params
 if(!(widthMM>=1&&widthMM<=5000&&Number.isInteger(maxLines)&&maxLines>=1&&maxLines<=500&&leading>=.1&&leading<=2000&&[0,1,2].includes(align)))throw Error('Check width, line count and spacing.')
 const text=params.text.replace(/\r\n?/g,'\n')
 if(!text.trim()||text.length>20000)throw Error('Enter 1 to 20,000 characters.')
 const {s,unit,advance}=metrics(page,model,item,text)
 const limit=widthMM/unit
 const layout=size=>wrap(text,limit,ch=>advance(ch,size))
 let size=s.size,lines=layout(size)
 const fits=rows=>rows&&rows.length<=maxLines
 if(!fits(lines)&&shrink&&size>6){
  let lo=12,hi=Math.floor(size*2)
  while(lo<=hi){
   const mid=Math.floor((lo+hi)/2),test=layout(mid/2)
   if(fits(test)){size=mid/2;lines=test;lo=mid+1}else hi=mid-1
  }
 }
 if(!fits(lines))throw Error('Text exceeds the width or line limit. Increase the box or allow shrinking.')
 const body=lines.map(row=>{
  if(!row.text)return '<> Tj'
  const value=encodeRun({...item,op:'Tj'},row.text)
  if(!align)return value
  const offset=(limit-row.width)*align/2
  return '['+(-1000*offset/size).toFixed(5)+' '+value.slice(0,-3)+'] TJ'
 }).join(' 0 -'+leading.toFixed(5)+' Td ')
 const command=n=>'/'+s.font+' '+n.toFixed(6)+' Tf'
 return {content:size===s.size?body:command(size)+' '+body+' '+command(s.size),
 summary:lines.length+(lines.length===1?' line · ':' lines · ')+size+' text units · widest line '+(Math.max(...lines.map(row=>row.width))*unit).toFixed(2)+' mm'+(lines.length>1&&leading<size?' · Check overlapping lines':'')}
}
