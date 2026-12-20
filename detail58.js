// SPDX-License-Identifier: AGPL-3.0-or-later
import C from './clipper58.js'
C.Error=message=>{throw Error(message)}
const units=10000
function union(paths){
 const c=new C.Clipper(),out=[]
 c.StrictlySimple=false
 c.AddPaths(paths,C.PolyType.ptSubject,true)
 if(!c.Execute(C.ClipType.ctUnion,out,C.PolyFillType.pftNonZero,C.PolyFillType.pftNonZero))throw Error('Cannot resolve these outlines.')
 return out
}
// Douglas-Peucker on two open arcs, preserving the endpoints of each.
function simplify(path,tol){
 if(!tol||path.length<5)return path
 const a=path.concat(path[0]),last=path.length,mid=Math.floor(last/2)
 const keep=new Set([0,mid]),stack=[[0,mid],[mid,last]]
 while(stack.length){
  const [i,j]=stack.pop(),p=a[i],dx=a[j].X-p.X,dy=a[j].Y-p.Y
  let best=tol*tol,k=0
  for(let n=i+1;n<j;n++){
   const x=a[n].X-p.X,y=a[n].Y-p.Y
   const t=Math.min(1,Math.max(0,(x*dx+y*dy)/(dx*dx+dy*dy||1)))
   const d=(x-t*dx)**2+(y-t*dy)**2
   if(d>best){k=n;best=d}
  }
  if(k){keep.add(k);stack.push([i,k],[k,j])}
 }
 const result=path.filter((_,i)=>keep.has(i))
 return result.length>=3&&C.Clipper.Orientation(result)===C.Clipper.Orientation(path)?result:path
}
export function detailed58(pixels,w,h,s,p,offset,opt){
 const X=i=>Math.round(Math.min(p.w,i/s)*units),Y=i=>Math.round(Math.min(p.h,i/s)*units)
 const stride=w+1,edges=new Map(),delta=[1,stride,-1,-stride]
 const edge=(v,k)=>{
  edges.set(v,(edges.get(v)||0)|(1<<k))
  if(edges.size>120000)throw Error('Too many edges. Clean up speckles or use convex tracing.')
 }
 // Clockwise outer boundaries in top-left coordinates. At a diagonal
 // contact, turn right to keep separate islands on separate paths.
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*(y*w+x)+3
  if(!pixels[i])continue
  const v=y*stride+x
  if(!y||!pixels[i-4*w])edge(v,0)
  if(x===w-1||!pixels[i+4])edge(v+1,1)
  if(y===h-1||!pixels[i+4*w])edge(v+1+stride,2)
  if(!x||!pixels[i-4])edge(v+stride,3)
 }
 const rings=[]
 for(const start of edges.keys())while(edges.has(start)){
  const ring=[]
  let v=start,prev=-1
  do{
   const bits=edges.get(v)
   const k=[prev+1,prev,prev+3,prev+2].map(d=>d&3).find(d=>bits&(1<<d))
   if(k===undefined)throw Error('Incomplete alpha contour.')
   if(k!==prev)ring.push({X:X(v%stride),Y:Y(Math.floor(v/stride))})
   const remaining=bits^(1<<k)
   if(remaining)edges.set(v,remaining);else edges.delete(v)
   prev=k;v+=delta[k]
  }while(v!==start)
  rings.push(ring)
  if(rings.length>500)throw Error('Too many separate paths. Clean up the background.')
 }
 let paths=union(rings)
 if(paths.length>500)throw Error('Too many separate paths. Clean up the background.')
 if(offset){
  const engine=new C.ClipperOffset(2,units*0.025)
  engine.AddPaths(paths,C.JoinType.jtRound,C.EndType.etClosedPolygon)
  paths=[]
  engine.Execute(paths,offset*units)
 }
 const tolerance=Number(opt.smooth58||0)
 if(![0,0.05,0.15].includes(tolerance))throw Error('Invalid smoothing setting.')
 if(tolerance)paths=union(paths.map(a=>simplify(a,tolerance*72/25.4*units)))
 // A solid outer loop covers any islands inside a suppressed hole.
 if(!opt.holes58){
  const outer=paths.filter(a=>C.Clipper.Orientation(a))
  paths=outer.filter(a=>!outer.some(b=>b!==a&&C.Clipper.PointInPolygon(a[0],b)===1))
 }
 if(!paths.length)throw Error('No usable contours. Check the artwork.')
 paths.sort((a,b)=>Math.abs(C.Clipper.Area(a))-Math.abs(C.Clipper.Area(b)))
 return {area:paths.reduce((v,a)=>v+C.Clipper.Area(a),0)/units**2,
  loops:paths.map(a=>a.map(({X,Y})=>[X/units,Y/units]))}
}
