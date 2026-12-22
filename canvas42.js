// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
import {source,rewrite} from './native.js'

function pathBox(nodes,m){
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
 for(const {op,args} of nodes){
  const v=args.map(a=>Number(a.v))
  if(op==='re'){v[2]+=v[0];v[3]+=v[1];v.push(v[0],v[3],v[2],v[1])}
  for(let k=0;k<v.length;k+=2){
   const x=m[0]*v[k]+m[2]*v[k+1]+m[4],y=m[1]*v[k]+m[3]*v[k+1]+m[5]
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
  }
 }
 return [x0,y0,x1,y1]
}
export function canvasModel(doc,index,page){
 const model=source(doc,index),lines=new Map(),counts=new Map(),items=new Map()
 for(const it of model.items){
  items.set(it.start,it)
  if(it.type==='Text')counts.set(it.value,1+(counts.get(it.value)||0))
 }
 if(counts.size){
  const st=page.toStructuredText('preserve-whitespace')
  let line
  try{st.walk({
   beginLine(box,mode,dir){line={box,size:0,text:'',horizontal:!mode&&dir[0]>.999}},
   onChar(ch,origin,font,size){line.text+=ch;line.size=Math.max(line.size,size)},
   endLine(){lines.set(line.text,lines.has(line.text)?null:line)}
  })}finally{st.destroy()}
 }
 let matrix=page.getTransform(),block=null
 const stack=[]
 for(const op of model.ops){
  if(op.op==='q')stack.push(matrix)
  if(op.op==='Q')matrix=stack.pop()||page.getTransform()
  if(op.op==='cm'){
   const values=op.args.map(x=>Number(x.v))
   if(values.length!==6||!values.every(Number.isFinite))throw Error('Invalid object transform.')
   matrix=M.Matrix.concat(values,matrix)
  }
  if(op.op==='BT')block={start:op.start,shows:0}
  if(block&&['Tj','TJ',"'",'"'].includes(op.op))block.shows++
  if(block&&op.op==='ET'){block.end=op.end;block=null}
  const item=items.get(op.start)
  if(!item||Math.abs(matrix[0]*matrix[3]-matrix[1]*matrix[2])<1e-10)continue
  item.ctm=matrix
  if(item.type==='Image')item.box=M.Rect.transform([0,0,1,1],matrix)
  if(item.type==='Path')item.box=pathBox(item.nodes,matrix)
  if(item.type==='Text'){
   const line=lines.get(item.value)
   if(line&&counts.get(item.value)===1&&item.value.trim()){
    item.box=line.box;item.size=line.size;item.horizontal=line.horizontal;item.block=block
   }
  }
 }
 model.hits=model.items.filter(i=>i.box?.every(Number.isFinite)&&i.box[2]>=i.box[0]&&i.box[3]>=i.box[1])
 return model
}
function toBytes(str){
 const out=new Uint8Array(str.length)
 for(let i=0;i<str.length;i++)out[i]=str.charCodeAt(i)
 return out
}
export function transformCanvas(d,index,model,item,dx,dy,scale=1){
 if(![dx,dy,scale].every(Number.isFinite)||scale<.02||scale>50)throw Error('Check the size and position.')
 const ctm=item.ctm
 if(!ctm||Math.abs(ctm[0]*ctm[3]-ctm[1]*ctm[2])<1e-10)throw Error('Object transform is not invertible.')
 const [l,t]=item.box
 const screen=[scale,0,0,scale,dx+l*(1-scale),dy+t*(1-scale)]
 const local=M.Matrix.concat(M.Matrix.concat(ctm,screen),M.Matrix.invert(ctm))
 if(item.type!=='Text')return rewrite(d,index,model,item,{canvasMatrix:local})
 const block=item.block
 if(!block?.end||block.shows!==1||scale!==1)throw Error('Only isolated text lines can be moved.')
 const {s}=model
 const move=sign=>' 1 0 0 1 '+(sign*local[4]).toFixed(7)+' '+(sign*local[5]).toFixed(7)+' cm '
 const out=s.slice(0,block.start)+move(1)+s.slice(block.start,block.end)+move(-1)+s.slice(block.end)
 d.findPage(index).put('Contents',d.addStream(toBytes(out),{}))
}
