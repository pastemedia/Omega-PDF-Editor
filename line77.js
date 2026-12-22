// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'

// Use the page content only. FreeText annotations have a separate editor.
function lines(page){
 const list=[],st=page.toStructuredText('preserve-whitespace')
 let line
 try{st.walk({
  beginLine(box,mode,dir){line={box,value:'',horizontal:!mode&&dir[0]>.9999}},
  onChar(ch,origin,font,size,quad,color){
   if(!line.origin){
    const family=font.isMono()?'Courier':font.isSerif()?'Times':'Helvetica'
    const style=(font.isBold()?'Bold':'')+(font.isItalic()?(family==='Times'?'Italic':'Oblique'):'')
    const face=family+(style?'-'+style:family==='Times'?'-Roman':'')
    Object.assign(line,{origin,face,size,color})
   }
   line.value+=ch
  },
  endLine(){if(line.value.trim())list.push(line)}
 })}finally{st.destroy()}
 return list
}
export function includeLines(page,model){
 const native=new Map(model.hits.filter(i=>i.type==='Text').map(i=>[i.value.trim(),i]))
 for(const line of lines(page)){
  if(!line.horizontal||!line.size)continue
  const item=native.get(line.value.trim())
  if(item)item.line=line
  else model.hits.push({...line,line,type:'Text',substitute:true,label:'Replace line · '+line.face})
 }
}
function characters(list){
 return list.flatMap(l=>Array.from(l.value.replace(/\s/g,''))).sort().join('')
}
// WinAnsiEncoding (Windows-1252) extras beyond ASCII / Latin-1.
const win1252={0x20ac:0x80,0x201a:0x82,0x0192:0x83,0x201e:0x84,0x2026:0x85,0x2020:0x86,0x2021:0x87,0x02c6:0x88,0x2030:0x89,0x0160:0x8a,0x2039:0x8b,0x0152:0x8c,0x017d:0x8e,0x2018:0x91,0x2019:0x92,0x201c:0x93,0x201d:0x94,0x2022:0x95,0x2013:0x96,0x2014:0x97,0x02dc:0x98,0x2122:0x99,0x0161:0x9a,0x203a:0x9b,0x0153:0x9c,0x017e:0x9e,0x0178:0x9f}
function encodeLatin(text){
 const out=[],bad=[]
 for(const ch of text){
  const code=ch.codePointAt(0)
  const byte=(code>=0x20&&code<=0x7e)||(code>=0xa0&&code<=0xff)?code:win1252[code]
  if(byte===undefined){if(!bad.includes(ch))bad.push(ch)}
  else out.push(byte.toString(16).padStart(2,'0'))
 }
 if(bad.length)throw Error('Unsupported character(s) for substitute Latin font: '+bad.slice(0,5).join(' '))
 return out.join('')
}
export function replaceLine(d,index,line,text){
 const hex=text?encodeLatin(text):''
 const p=d.loadPage(index)
 try{
  if(p.getAnnotations().some(a=>a.getType()==='Redact'))throw Error('Resolve pending redactions first.')
  const all=lines(p)
  const matches=all.filter(l=>l.value===line.value&&l.box.every((v,i)=>Math.abs(v-line.box[i])<.01))
  if(matches.length!==1)throw Error('Cannot isolate this line safely.')
  const rest=all.filter(l=>l!==matches[0])
  const [l,t,r,b]=line.box
  const y=line.origin[1]-.25*line.size
  if(!(l<r&&t<y&&y<b))throw Error('Unsupported text baseline.')
  const region=[l,y-.02*line.size,r,y+.02*line.size]
  if(rest.some(({box:[x,a,u,v]})=>x<r&&u>l&&a<region[3]&&v>region[1]))
   throw Error('Overlapping text. Select a different line.')
  const links=p.getLinks()
  try{
   if([...links,...p.getWidgets(),...p.getAnnotations()].some(obj=>{
    const [x,a,u,v]=obj.getBounds()
    return x<r&&u>l&&a<region[3]&&v>region[1]
   }))throw Error('This line overlaps a link, form or annotation. Original preserved.')
  }finally{for(const link of links)link.destroy()}
  const expected=characters(rest)
  const red=p.createAnnotation('Redact')
  red.setRect(region);red.update()
  p.applyRedactions(false,0,0,0)
  if(characters(lines(p))!==expected)throw Error('Could not isolate this line. Original preserved.')
  if(!text)return
  const font=new M.Font(line.face)
  try{
   const width=Array.from(text,ch=>font.advanceGlyph(font.encodeCharacter(ch))*line.size).reduce((a,b)=>a+b,0)
   const left=line.origin[0]
   let limit=p.getBounds()[2]
   for(const {box:[x,a,,v]} of rest)if(x>=r&&a<y&&v>y)limit=Math.min(limit,x)
   if(limit<=left)throw Error('Too long for the available space. Shorten this line.')
   const scale=width>0?Math.min(1,(limit-left)/width):1
   if(!(scale>=.55))throw Error('Too long for the available space. Shorten this line.')
   const obj=d.findPage(index)
   function clone(dict){
    const out=d.newDictionary()
    if(dict.isDictionary())dict.forEach((value,key)=>out.put(key,value))
    return out
   }
   const res=clone(obj.getInheritable('Resources')),fonts=clone(res.get('Font'))
   let n=1
   while(!fonts.get('Omega'+n).isNull())n++
   fonts.put('Omega'+n,d.addSimpleFont(font,'Latin'))
   res.put('Font',fonts);obj.put('Resources',res)
   const m=M.Matrix.concat([scale,0,0,-1,...line.origin],M.Matrix.invert(p.getTransform()))
   const nums=values=>values.map(v=>v.toFixed(6)).join(' ')
   const color=line.color||[0],ink=nums(color)+' '+({1:'g',3:'rg',4:'k'}[color.length]||'g')
   const stream=s=>d.addStream(new TextEncoder().encode(s),{})
   const old=obj.get('Contents'),parts=[stream('q\n')]
   if(old.isArray())old.forEach(o=>parts.push(o))
   else if(old.isStream())parts.push(old)
   parts.push(stream('\nQ q '+ink+' BT /Omega'+n+' '+line.size.toFixed(5)+' Tf '+nums(m)+' Tm <'+hex+'> Tj ET Q\n'))
   obj.put('Contents',parts)
  }finally{font.destroy()}
 }finally{p.destroy()}
}
