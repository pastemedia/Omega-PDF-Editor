// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
function copy(d,src){
 const out=d.newDictionary()
 if(!src.isNull())src.forEach((v,k)=>out.put(k,v))
 return out
}
// The unit square's origin is bottom left. Map it into the displayed page
// before inverting the page transform for crop offsets and PDF rotation.
export function applyMark(d,pages,{x,y,width,angle,opacity,ratio,text,color,bytes}){
 const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
 const resources={ExtGState:{Fade:{Type:'ExtGState',ca:opacity,CA:opacity}}}
 let draw
 if(bytes){
  const image=new M.Image(bytes)
  try{resources.XObject={Art:d.addImage(image)}}finally{image.destroy()}
  draw='/Art Do'
 }else{
  const font=new M.Font('Helvetica-Bold')
  try{
   const advance=[...text].reduce((n,ch)=>n+font.advanceGlyph(font.encodeCharacter(ch)),0)
   if(!(advance>0&&Number.isFinite(advance)))throw Error('Watermark text has no printable width.')
   resources.Font={Mark:d.addSimpleFont(font)}
   const rgb=color.slice(1).match(/../g).map(h=>(parseInt(h,16)/255).toFixed(5)).join(' ')
   const encoded=new TextEncoder().encode(text)
   let hex='';for(let k=0;k<encoded.length;k++)hex+=encoded[k].toString(16).padStart(2,'0')
   draw=rgb+' rg BT /Mark 1 Tf '+(1/advance).toFixed(9)+' 0 0 0.8 0 0.22 Tm <'+hex+'> Tj ET'
  }finally{font.destroy()}
 }
 const form=d.addStream('q /Fade gs '+draw+' Q',{Type:'XObject',Subtype:'Form',BBox:[0,0,1,1],Resources:resources})
 const start=d.addStream('q\n',{})
 for(const i of pages){
  const page=d.loadPage(i)
  try{
   const obj=d.findPage(i),res=copy(d,obj.getInheritable('Resources')),xo=copy(d,res.get('XObject'))
   let name='OmegaMark'
   while(!xo.get(name).isNull())name+='X'
   xo.put(name,form);res.put('XObject',xo);obj.put('Resources',res)
   const [l,t,r,b]=page.getBounds(),w=(r-l)*width,h=w*ratio
   const m=M.Matrix.concat([w*c,w*s,h*s,-h*c,l+x*(r-l)-(w*c+h*s)/2,t+y*(b-t)+(h*c-w*s)/2],M.Matrix.invert(page.getTransform()))
   const contents=obj.get('Contents'),arr=d.newArray()
   arr.push(start)
   if(contents.isArray())contents.forEach(v=>arr.push(v))
   else if(!contents.isNull())arr.push(contents)
   arr.push(d.addStream('\nQ\nq '+m.map(v=>v.toFixed(7)).join(' ')+' cm /'+name+' Do Q\n',{}))
   obj.put('Contents',arr)
  }finally{page.destroy()}
 }
}
