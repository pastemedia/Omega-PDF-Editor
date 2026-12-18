// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
const percent=x=>Number((x*100).toFixed(2))+'%'
export function inspect(page,number,rows,limit=300,ppi=300,fonts=null){
 const seen=new Set()
 function states(resources,path,depth){
 if(depth>10||resources.isNull())return
 resources.get('ExtGState').forEach((state,key)=>{
 const stroke=state.get('OP'),fill=state.get('op')
 if(!stroke.asBoolean()&&!fill.asBoolean())return
 const desc='Stroke '+(stroke.asBoolean()?'on':stroke.isNull()?'inherited':'off')+' · fill '+((fill.isNull()?stroke:fill).asBoolean()?'on':'off')+' · OPM '+(state.get('OPM').isNull()?'inherited':state.get('OPM').asNumber())
 rows.set(JSON.stringify([number,path,key]),{number,kind:'Resource',type:'Overprint',name:path+key,detail:desc,count:1,flag:'Check usage'})
 })
 resources.get('XObject').forEach((x,k)=>{
 if(x.get('Subtype').asName()!=='Form'||seen.has(x.asIndirect()))return
 seen.add(x.asIndirect());states(x.get('Resources'),path+k+'/',depth+1)
 })
 }
 states(page.getObject().getInheritable('Resources'),'/',0)
 function record(kind,cs,color=[],extra='',low=false){
  const name=cs?.getName()||'Unknown'
  const type=cs?.isDeviceN()?'Spot / DeviceN':cs?.isRGB()?'RGB':cs?.isCMYK()?'CMYK':cs?.getType()||'Other'
  const values=color.map(x=>cs?.isLab()?x.toFixed(2):percent(x)).join(' / ')
  const key=JSON.stringify([number,kind,type,name,values,extra])
  if(rows.has(key)){rows.get(key).count++;return}
  if(rows.size>=50000)throw Error('Too many colours. Inspect a smaller document.')
  const flags=[]
  const text=kind==='Text'||kind==='Text stroke'
  if(type==='RGB'&&text&&color.length===3&&color.every(v=>v<.00001))flags.push('RGB black text')
  if(low)flags.push('Below '+ppi+' ppi')
  if(type==='CMYK'&&color.length===4){
   const ink=color.reduce((a,b)=>a+b,0)*100
   if(color.every(v=>v>=.99999))flags.push('Four-colour 400%')
   else if(color[3]>=.99999&&color.slice(0,3).some(v=>v>.00001))flags.push('Rich black')
   if(ink>limit+.001)flags.push('Over '+limit+'%')
  }
  if(type==='Spot / DeviceN'&&/(?:^|[ ,(\/])All(?:$|[ ),])/.test(name))flags.push('Registration /All')
  rows.set(key,{number,kind,type,name,components:Array.from(color),flag:flags.join(' · '),detail:values||extra||'—',count:1,low})
 }
 function used(t){if(fonts)t.walk({beginSpan(f){fonts.add(f.getName())}})}
 const dev=new M.Device({
  ignoreText:used,clipText:used,clipStrokeText:used,
  fillPath:(_,e,m,s,v)=>record('Fill',s,v),
  strokePath:(_,e,m,s,v)=>record('Stroke',s,v),
  fillText:(t,m,s,v)=>{used(t);record('Text',s,v)},
  strokeText:(t,e,m,s,v)=>{used(t);record('Text stroke',s,v)},
  fillImageMask:(_,m,s,v)=>record('Mask',s,v),
  fillShade:()=>record('Shading',null,[],'Uninspected'),
  fillImage(im,[a,b,c,d]){
   const x=im.getWidth()*72/Math.hypot(a,b),y=im.getHeight()*72/Math.hypot(c,d)
   record('Image',im.getColorSpace(),[],Math.round(x)+' × '+Math.round(y)+' ppi',Math.min(x,y)<ppi-.01)
  }
 })
 try{page.run(dev,M.Matrix.identity);dev.close()}finally{dev.destroy()}
}
export function preview(canvas,pix,mode,limit){
 const p=pix.getPixels(),ctx=canvas.getContext('2d')
 const out=mode?ctx.createImageData(canvas.width,canvas.height):null
 let peak=0,hot=0,kOnly=0,mixed=0,four=0
 for(let i=0;i<p.length;i+=4){
  const total=p[i]+p[i+1]+p[i+2]+p[i+3]
  peak=Math.max(peak,total)
  const high=total*100>limit*255
  if(high)hot++
  if(mode===6){
   let r=255-Math.round(total/17),g=r,b=r
   if(p[i+3]>=230){
    if(Math.min(p[i],p[i+1],p[i+2],p[i+3])>=253){four++;r=205;g=42;b=53}
    else if(Math.max(p[i],p[i+1],p[i+2])<=2){kOnly++;r=33;g=106;b=208}
    else {mixed++;r=215;g=118;b=5}
   }
   out.data[i]=r;out.data[i+1]=g;out.data[i+2]=b;out.data[i+3]=255
   continue
  }
  if(out){
   const v=mode===5?255-Math.round(total/5):255-p[i+mode-1]
   const red=mode===5&&high
   out.data[i]=red?243:v;out.data[i+1]=red?55:v;out.data[i+2]=red?44:v;out.data[i+3]=255
  }
 }
 if(out)ctx.putImageData(out,0,0)
 if(mode===6){
  const n=p.length/4
  return 'Blue '+percent(kOnly/n)+' · Orange '+percent(mixed/n)+' · Red '+percent(four/n)+' of preview'
 }
 return 'Peak '+percent(peak/255)+' · '+percent(hot/(p.length/4))+' of preview over limit'
}
