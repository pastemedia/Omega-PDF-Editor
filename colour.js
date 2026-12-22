// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
import {source} from './native.js'
const rgb=M.ColorSpace.DeviceRGB,gray=M.ColorSpace.DeviceGray
function replace(d,i,s,changes){
 let result='',at=0
 for(const [start,end,value] of changes){result+=s.slice(at,start)+' '+value+' ';at=end}
 result+=s.slice(at)
 function toBytes(str){const out=new Uint8Array(str.length);for(let k=0;k<str.length;k++)out[k]=str.charCodeAt(k);return out}
 d.findPage(i).put('Contents',d.addStream(toBytes(result),{}))
}
function convert(colors,target){
 const input=new M.Pixmap(rgb,[0,0,colors.length,1],false)
 let output
 try{
 input.getPixels().set(colors.flat().map(x=>Math.round(255*Math.max(0,Math.min(1,x)))))
 output=input.convertToColorSpace(target,false)
 const values=output.getPixels().slice()
 return colors.map((_,i)=>Array.from(values.slice(i*4,i*4+4),x=>(x/255).toFixed(6)))
 }finally{output?.destroy();input.destroy()}
}
import {convertImages} from './production.js'
export function convertPage(d,i,target,options={}){
 const {black='profile',images=false,report=null}=options
 const {s,ops}=source(d,i)
 const res=d.findPage(i).getInheritable('Resources')
 if(!res.get('ColorSpace','DefaultRGB').isNull()||!res.get('ColorSpace','DefaultCMYK').isNull())throw Error('Custom default colour spaces.')
 const paints=[],spaces=[],state=[false,false],stack=[]
 for(const o of ops){
  const {op,args}=o,k=op===op.toUpperCase()?1:0
  if(op==='q')stack.push(state.slice())
  if(op==='Q'&&stack.length)[state[0],state[1]]=stack.pop()
  if(['rg','RG','G','g','K','k','cs','CS'].includes(op)){
   const name=args[0]?.v
   const device=op.toLowerCase()==='cs'&&(name==='/DeviceRGB'||(name?.startsWith('/')&&res.get('ColorSpace',name.slice(1)).asName()==='DeviceRGB'))
   if(device)spaces.push([o.start,o.end,'0 0 0 1 '+(k?'K':'k')])
   state[k]=op.toLowerCase()==='rg'||device
  }
  if(state[k]&&['rg','RG','SC','sc','SCN','scn'].includes(op))paints.push(o)
 }
 if(!paints.length&&!spaces.length&&!images)return 0
 const values=paints.map(o=>o.args.map(a=>Number(a.v)))
 if(values.some(a=>a.length!==3||!a.every(Number.isFinite)))throw Error('Invalid RGB values.')
 const inks=values.length?convert(values,target??M.ColorSpace.DeviceCMYK):[]
 let preserved=0
 values.forEach(([r,g,b],k)=>{
 if(r===g&&g===b&&(black==='neutral'||black==='black'&&r===0)){
 inks[k]=['0','0','0',(1-Math.min(1,Math.max(0,r))).toFixed(6)];preserved++
 }
 })
 const raster=images?convertImages(d,i,ops,target):{count:0,warnings:[]}
 const changes=paints.map((o,k)=>[o.start,o.end,inks[k].join(' ')+(o.op===o.op.toLowerCase()?' k':' K')])
 if(changes.length||spaces.length)replace(d,i,s,changes.concat(spaces).sort((a,b)=>a[0]-b[0]))
 if(raster.resources)d.findPage(i).put('Resources',raster.resources)
 if(report)report.push('Page '+(i+1)+' · '+paints.length+' RGB settings · '+preserved+' K-only · '+raster.count+' images',...raster.warnings)
 return (paints.length||spaces.length)+raster.count
}
export function review(d){
 const lines=[],intents=d.getTrailer().get('Root','OutputIntents')
 let profile=false
 for(let j=0;j<intents.length;j++)if(intents.get(j,'DestOutputProfile','N').asNumber()===4)profile=true
 lines.push(profile?'CMYK output profile present':'Check output intent · no four-channel profile found')
 for(let i=0;i<d.countPages();i++){
 const o=d.findPage(i),r=o.getInheritable('Resources'),issues=[]
 if(o.get('TrimBox').isNull()&&o.get('ArtBox').isNull())issues.push('Missing explicit trim or art box')
 if(o.get('BleedBox').isNull())issues.push('No explicit bleed box')
 const visited=new Set()
 function check(res,depth){
 if(depth>10){issues.push('Resource nesting exceeds scan depth');return}
 res.get('Font').forEach((f,key)=>{
 if(f.get('Subtype').asName()==='Type3')return
 const font=f.get('DescendantFonts').length?f.get('DescendantFonts',0):f
 if(!['FontFile','FontFile2','FontFile3'].some(k=>font.get('FontDescriptor',k).isStream()))issues.push('Check embedding · '+(f.get('BaseFont').asName()||key))
 })
 res.get('XObject').forEach(x=>{
 if(x.get('Subtype').asName()==='Form'&&!visited.has(x.asIndirect())){visited.add(x.asIndirect());check(x.get('Resources'),depth+1)}
 })
 }
 check(r,0)
 try{
 const {ops}=source(d,i)
 const count=ops.filter(o=>o.op==='rg'||o.op==='RG').length
 if(count)issues.push(count+' direct RGB colour settings')
 }catch(e){issues.push('Direct scan incomplete · '+e.message)}
 lines.push('Page '+(i+1)+'   '+([...new Set(issues)].join(' / ')||'No flags in these checks'))
 }
 return lines.join('\n')
}
export function spot(p,canvas,name){
 const [,,w,h]=p.getBounds(),z=Math.min(700/w,620/h)
 const pm=new M.Pixmap(gray,[0,0,Math.ceil(w*z),Math.ceil(h*z)],false);pm.clear(255)
 const pen=new M.DrawDevice(M.Matrix.identity,pm),names=new Set(),cb={}
 let unsupported=false
 for(const fn of ['fillPath','strokePath','fillText','strokeText','fillImageMask'])cb[fn]=(...args)=>{
 const [cs,values,alpha]=args.slice(-3)
 if(!cs.isDeviceN())return
 const raw=cs.getName()
 const labels=raw.startsWith('DeviceN(')?raw.slice(8,-1).split(',').slice(2):[raw]
 if(labels.length!==values.length){unsupported=true;return}
 labels.forEach((label,i)=>{
 if(!label||label==='None'||/[, ]None\)/.test(label))return
 names.add(label)
 if(label===(name||names.values().next().value)&&values[i]>0)pen[fn](...args.slice(0,-3),gray,[1-values[i]],alpha)
 })
 }
 for(const fn of ['clipPath','clipText','clipStrokeText','clipStrokePath','clipImageMask','popClip'])cb[fn]=(...args)=>{if(!unsupported)pen[fn](...args)}
 for(const fn of ['beginMask','beginTile'])cb[fn]=()=>{unsupported=true;return 0}
 const dev=new M.Device(cb)
 try{
 p.run(dev,M.Matrix.scale(z,z));dev.close();pen.close()
 if(unsupported)throw Error('Masks, tiling or ambiguous colourant names require a separate plate check.')
 canvas.width=pm.getWidth();canvas.height=pm.getHeight()
 const ctx=canvas.getContext('2d'),img=ctx.createImageData(canvas.width,canvas.height),px=pm.getPixels(),data=img.data
 for(let i=0,j=0;i<px.length;i++,j+=4){const v=px[i];data[j]=v;data[j+1]=v;data[j+2]=v;data[j+3]=255}
 ctx.putImageData(img,0,0)
 return [...names]
 }finally{dev.destroy();pen.destroy();pm.destroy()}
}
// Simulate direct opaque process paint by replaying one grayscale channel at a time.
export function simulate(d,i,canvas,knockout=false){
 const {s,ops}=source(d,i),res=d.findPage(i).getInheritable('Resources')
 const reject=()=>{throw Error('Simulation requires opaque, direct CMYK or gray paths and filled text. Forms, images, RGB, spots and complex effects are excluded.')}
 if(!res.get('ColorSpace','DefaultCMYK').isNull()||!d.findPage(i).get('Group').isNull())reject()
 const channels=[]
 for(let k=0;k<4;k++){
 let st={fill:k===3?1:0,stroke:k===3?1:0,op:false,OP:false,mode:0,fillCM:false,strokeCM:false}
 const stack=[],changes=k===3?[]:[[0,0,'1 g 1 G']]
 for(const {op,args,start,end} of ops){
 const v=args.map(a=>Number(a.v))
 if(op==='q')stack.push({...st})
 else if(op==='Q'){if(!stack.length)reject();st=stack.pop()}
 else if(op==='gs'){
 const g=res.get('ExtGState',args[0].v.slice(1))
 if(g.isNull())reject()
 g.forEach((_,key)=>{if(!['Type','op','OP','OPM'].includes(key))reject()})
 if(!g.get('OP').isNull())st.op=st.OP=g.get('OP').asBoolean()
 if(!g.get('op').isNull())st.op=g.get('op').asBoolean()
 if(!g.get('OPM').isNull())st.mode=g.get('OPM').asNumber()
 changes.push([start,end,''])
 }else if(['k','K','g','G'].includes(op)){
 const field=op===op.toLowerCase()?'fill':'stroke',cm=op.toLowerCase()==='k'
 st[field]=cm?v[k]:k===3?1-v[0]:0;st[field+'CM']=cm
 changes.push([start,end,(1-st[field]).toFixed(6)+(field==='fill'?' g':' G')])
 }else if(['f','f*','F','S','s','Tj','TJ'].includes(op)){
 const stroke=op==='S'||op==='s',field=stroke?'stroke':'fill'
 if(!knockout&&st[stroke?'OP':'op']&&(!st[field+'CM']||st.mode===1)&&st[field]===0){
 if(!st[field+'CM']&&k===3)continue
 changes.push([start,end,op==='Tj'||op==='TJ'?'3 Tr '+s.slice(start,end)+' 0 Tr':'n'])
 }
 }else if(!['cm','w','J','j','M','d','ri','i','m','l','c','v','y','h','re','W','W*','n','BT','ET','Tf','Td','TD','Tm','T*','TL','Tc','Tw','Tz','Ts'].includes(op))reject()
 }
 // Isolate each replacement in a fresh one-page PDF. Never rewrite
 // the source document or serialise the other pages just to render a plate.
 const tmp=new M.PDFDocument()
 let map,p,pix
 try{
  map=tmp.newGraftMap()
  map.graftPage(0,d,i)
  const unit=d.findPage(i).get('UserUnit').asNumber()
  if(unit)tmp.findPage(0).put('UserUnit',unit)
  replace(tmp,0,s,changes)
  p=tmp.loadPage(0)
  const [,,w,h]=p.getBounds(),z=Math.min(700/w,620/h)
  pix=p.toPixmap(M.Matrix.scale(z,z),gray,false,false)
  canvas.width=pix.getWidth();canvas.height=pix.getHeight()
  channels.push(pix.getPixels().slice())
 }finally{pix?.destroy();p?.destroy();map?.destroy();tmp.destroy()}
 }
 composite(canvas,channels,[true,true,true,true])
 return channels
}

export function renderedPlates(doc,index,canvas,space=M.ColorSpace.DeviceCMYK){
 const page=doc.loadPage(index)
 let pm
 try{
  const [,,w,h]=page.getBounds(),z=Math.min(2,1600/Math.max(w,h))
  pm=page.toPixmap(M.Matrix.scale(z,z),space,false,true)
  canvas.width=pm.getWidth();canvas.height=pm.getHeight()
  const pixels=pm.getPixels()
  return [0,1,2,3].map(k=>{
   const plate=new Uint8Array(pixels.length/4)
   for(let i=0;i<plate.length;i++)plate[i]=255-pixels[4*i+k]
   return plate
  })
 }finally{pm?.destroy();page.destroy()}
}
export function composite(canvas,planes,enabled,space=M.ColorSpace.DeviceCMYK){
 const {width,height}=canvas,pm=new M.Pixmap(space,[0,0,width,height],false)
 let out
 try{
  const px=pm.getPixels(),[p0,p1,p2,p3]=planes,[e0,e1,e2,e3]=enabled
  for(let p=0,j=0;p<width*height;p++,j+=4){
   px[j]=e0?255-p0[p]:0
   px[j+1]=e1?255-p1[p]:0
   px[j+2]=e2?255-p2[p]:0
   px[j+3]=e3?255-p3[p]:0
  }
  out=pm.convertToColorSpace(rgb,false)
  const colors=out.getPixels(),ctx=canvas.getContext('2d'),img=ctx.createImageData(width,height)
  for(let i=0,j=0;i<colors.length;i+=3,j+=4){
   img.data[j]=colors[i];img.data[j+1]=colors[i+1];img.data[j+2]=colors[i+2];img.data[j+3]=255
  }
  ctx.putImageData(img,0,0)
 }finally{out?.destroy();pm.destroy()}
}
