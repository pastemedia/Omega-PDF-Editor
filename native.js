// SPDX-License-Identifier: AGPL-3.0-or-later
// Token offsets refer to decoded bytes. Never transcode the surrounding PDF data.
function operations(s){
 const ops=[],args=[]
 const lex=/[\x00\t\n\f\r ]+|%[^\r\n]*|\/[^\x00\t\n\f\r ()<>[\]{}/%]*|<<|>>|<[0-9a-fA-F\s]*>|[\[\]()]|[^\x00\t\n\f\r ()<>[\]{}/%]+/gy
 let i=0,depth=0
 while(i<s.length){
 lex.lastIndex=i
 const token=lex.exec(s)?.[0]
 if(!token)throw Error('Unsupported content syntax.')
 const start=i;i=lex.lastIndex
 if(/^[\s%\x00]/.test(token))continue
 if(token==='('){
 let n=1
 while(i<s.length&&n){const c=s[i++];if(c==='\\')i++;else if(c==='(')n++;else if(c===')')n--}
 if(n)throw Error('Incomplete PDF string.')
 }else if(token==='['||token==='<<')depth++
 else if(token===']'||token==='>>')depth--
 else if(!depth&&!/^[/<.+0-9-]|^(?:true|false|null)$/.test(token)){
 if(token==='BI')throw Error('Pages with inline image data are unsupported.')
 ops.push({op:token,start:args[0]?.start??start,args:args.splice(0),end:i})
 if(ops.length>150000)throw Error('This page is too complex to edit directly.')
 continue
 }
 args.push({v:s.slice(start,i),start})
 }
 if(depth||args.length)throw Error('Incomplete PDF content.')
 return ops
}
import {fitRun} from './flow.js'
import {codec,decodeRun,encodeRun} from './fonts.js'
function copyDict(d,o){
 const dict=d.newDictionary()
 o.forEach((v,k)=>dict.put(k,v))
 return dict
}
export function source(d,index){
 const page=d.findPage(index),res=page.getInheritable('Resources'),contents=page.get('Contents')
 let s=''
 function read(o){
 if(o.isNull())return
 const b=o.readStream()
 try{
 const data=b.asUint8Array()
 if(s.length+data.length>8000000)throw Error('Content exceeds 8 MB.')
 for(let i=0;i<data.length;i+=8192)s+=String.fromCharCode(...data.subarray(i,i+8192))
 s+='\n'
 }finally{b.destroy()}
 }
 if(contents.isArray())for(let i=0;i<contents.length;i++)read(contents.get(i))
 else read(contents)
 const ops=operations(s),items=[],stack=[],fonts=new Map()
 let font='',path=null,mode=0
 for(const o of ops){
 const {op,args,start,end}=o
 if(op==='q')stack.push([font,mode])
 if(op==='Q')[font,mode]=stack.pop()||['',0]
 if(op==='Tr')mode=Number(args[0]?.v)
 if(op==='Tf')font=args[0]?.v.slice(1)
 if((op==='Tj'||op==='TJ')&&mode<3){
 if(!fonts.has(font)){
 try{fonts.set(font,codec(res.get('Font',font)))}catch{fonts.set(font,null)}
 }
 const run=decodeRun(fonts.get(font),args,op)
 if(run)items.push({type:'Text',start,end,...run,label:run.codec.base+' · '+run.value,op})
 }
 if(op==='Do'){
 const key=args[0]?.v.slice(1),image=res.get('XObject',key)
 if(image.get('Subtype').asName()==='Image')items.push({type:'Image',start,end,label:key+' · '+image.get('Width').asNumber()+' × '+image.get('Height').asNumber()})
 }
 if(['m','re','l','c','v','y','h'].includes(op)){
 if(!path&&(op==='m'||op==='re'))path={start,nodes:[],settings:[]}
 if(path)path.nodes.push(o)
 }else if(path&&['k','K','g','G','rg','RG','w','J','j','M','d','cs','CS','sc','SC','scn','SCN','gs'].includes(op)){
 path.settings.push(s.slice(start,end))
 }else{
 if(path&&['S','s','f','F','f*','B','B*','b','b*'].includes(op)){
 items.push({type:'Path',...path,end,paint:op,label:path.nodes[0].op==='re'?'Rectangle':path.nodes.length+' segments'})
 }
 path=null
 }
 }
 return {items,s,ops}
}
export function rewrite(d,index,model,item,params){
 const {s}=model,{start,end,type}=item
 const page=d.findPage(index)
 let content=s.slice(start,end)
 if(params.remove)content=''
 else if(params.canvasMatrix){
 const m=params.canvasMatrix
 if(m.length!==6||!m.every(Number.isFinite))throw Error('Invalid canvas transform.')
 content='q '+m.map(v=>v.toFixed(8)).join(' ')+' cm '+content+' Q'
 }
 else if(type==='Text'&&params.measured){
 const fitted=fitRun(page,model,item,params)
 content=fitted.content
 params.summary=fitted.summary
 }
 else if(type==='Text'){
 const {wrap=0,leading=14,text,reset}=params
 if(!Number.isInteger(wrap)||wrap<0||wrap>500)throw Error('Choose a wrap length between 0 and 500.')
 const lines=[]
 for(let line of text.split(/\r?\n/)){
  while(wrap&&line.length>wrap){
   const split=line.lastIndexOf(' ',wrap)
   const at=split>0?split:wrap
   lines.push(line.slice(0,at))
   line=line.slice(at+(split>0?1:0))
  }
  lines.push(line)
 }
 if(lines.length>1&&!(leading>=.1&&leading<=2000))throw Error('Check line spacing.')
 const run=reset||lines.length>1?{...item,op:'Tj'}:item
 if(!text.length)throw Error('Enter text or select Remove.')
 content=lines.map(line=>line?encodeRun(run,line):'<> Tj').join(' 0 -'+Number(leading).toFixed(4)+' Td ')
 }else{
 const {dx,dy,scale,ink,width,node,points,image}=params
 if(![dx,dy,scale].every(Number.isFinite)||scale<=0||scale>100||Math.abs(dx)>100000||Math.abs(dy)>100000)throw Error('Check offset and scale.')
 let anchor=[0,0],style=''
 if(type==='Path'){
 anchor=item.nodes[0].args.slice(0,2).map(a=>Number(a.v))
 let replacement
 if(node>=0){
 const part=item.nodes[node]
 const values=points.trim().split(/[ ,]+/).map(Number)
 if(!points.trim()||values.length!==part.args.length||values.some(x=>!Number.isFinite(x)||Math.abs(x)>1000000))throw Error('Use '+part.args.length+' coordinates.')
 replacement=values.map(v=>v.toFixed(5)).join(' ')+' '+part.op
 }
 content=item.nodes.map((n,j)=>j===node?replacement:s.slice(n.start,n.end)).join(' ')+' '+item.paint
 if(ink)style=ink+' k '+ink+' K '
 for(const [input,op] of [[params.fill,'k'],[params.stroke,'K']]){
 if(!input?.trim())continue
 const values=input.trim().split(/[ ,]+/).map(Number)
 if(values.length!==4||values.some(v=>!Number.isFinite(v)||v<0||v>100))throw Error('Enter four CMYK percentages from 0 to 100.')
 style+=values.map(v=>(v/100).toFixed(6)).join(' ')+' '+op+' '
 }
 if(width!==''){
 if(!(Number(width)>0&&Number(width)<=500))throw Error('Check stroke width.')
 style+=Number(width).toFixed(4)+' w '
 }
 }else if(image){
 const res=copyDict(d,page.getInheritable('Resources')),xo=copyDict(d,res.get('XObject'))
 let key='OmegaReplacement'
 while(!xo.get(key).isNull())key+='X'
 xo.put(key,d.addImage(image));res.put('XObject',xo);page.put('Resources',res);content='/'+key+' Do'
 }
 const angle=params.angle??0
 if(!Number.isFinite(angle))throw Error('Enter a rotation angle.')
 const rad=angle*Math.PI/180,u=scale*Math.cos(rad),v=scale*Math.sin(rad)
 const [x,y]=anchor
 const height=params.scaleY??scale
 if(!(height>0&&height<=100))throw Error('Check vertical scale.')
 const sx=params.mirror?-1:1,sy=(params.vertical?-1:1)*height/scale
 const a=u*sx,b=v*sx,c=-v*sy,e=u*sy
 const m=[a,b,c,e,dx+x-a*x-c*y+(type==='Image'&&sx<0?u:0)+(type==='Image'&&sy<0?-c:0),
 dy+y-b*x-e*y+(type==='Image'&&sx<0?v:0)+(type==='Image'&&sy<0?-e:0)]
 content='q '+m.map(x=>x.toFixed(7)).join(' ')+' cm '+style+content+' Q'
 if(params.duplicate)content=s.slice(start,end)+' '+content
 }
 if(type==='Path'&&(!params.duplicate||params.remove))content=item.settings.join(' ')+' '+content
 const out=s.slice(0,start)+' '+content+' '+s.slice(end)
 const bytes=new Uint8Array(out.length)
 for(let k=0;k<out.length;k++)bytes[k]=out.charCodeAt(k)
 page.put('Contents',d.addStream(bytes,{}))
}
