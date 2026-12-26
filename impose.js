// SPDX-License-Identifier: AGPL-3.0-or-later
import {hardcoverCaseGeometry} from './impose_pro.js'
import {detailed58} from './detail58.js'
import * as M from './node_modules/mupdf/dist/mupdf.js'
const pt=72/25.4
const nums=a=>a.map(v=>v.toFixed(5)).join(' ')
function box(o,key,fallback){
 const a=o.getInheritable(key)
 if(a.isNull())return fallback
 if(a.length!==4)throw Error('Invalid '+key)
 return [0,1,2,3].map(i=>a.get(i).asNumber())
}
function inset([l,b,r,t],s){return [l+s,b+s,r-s,t-s]}
function inside(a,b){return a[0]>=b[0]-.02&&a[1]>=b[1]-.02&&a[2]<=b[2]+.02&&a[3]<=b[3]+.02}
// Digital stock uses a symmetric non-printable border. Item sizes are finished sizes.
export function labelLayout(pages,opt){
 if(opt.grip||opt.bar){
  const top=opt.bar?9:0,bottom=opt.grip||0
  if(opt.bar&&opt.W<100)throw Error('The control strip needs 100 mm width.')
  const p=labelLayout(pages,{...opt,H:opt.H-top-bottom,bar:false,grip:0})
  p.my+=top*pt
  for(const dot of p.dots)dot.y+=bottom*pt
  return p
 }
 const {W,H,itemW,itemH,margin,spacing,shape,quantity,packing,fit}=opt
 const bleed=opt.bleed
 const vertical=opt.spacingY??spacing
 if(Math.min(spacing,vertical)<2*bleed)throw Error('Use at least '+(2*bleed)+' mm between cuts for this bleed.')
 if(bleed&&fit==='contain')throw Error('Choose Fill and crop to extend artwork into bleed.')
 const gap=spacing*pt,gapY=vertical*pt,edge=margin+bleed
 const radius=2.5,clearance=2,reserve=2*radius+clearance
 if(opt.dots&&Math.min(W,H)<2*margin+4*radius+clearance)throw Error('Increase sheet dimensions or reduce the margin for four 5 mm marks.')
 function capacity(turn){
  const w=turn?itemH:itemW,h=turn?itemW:itemH
  const count=(sheet,size,space)=>Math.max(0,Math.floor((sheet-2*edge+space+1e-6)/(size+space)))
  function grid(horizontal){
   const inset=opt.dots?reserve*2:0
   const cols=count(horizontal?W:W-inset,w,spacing),rows=count(horizontal?H-inset:H,h,vertical)
   return {cols,rows,turn,w:w*pt,h:h*pt,slots:cols*rows,horizontal}
  }
  const top=grid(true),side=grid(false)
  return side.slots>top.slots?side:top
 }
 const normal=capacity(false),rotated=capacity(true)
 const {cols,rows,turn,w,h,slots,horizontal}=opt.orientation==='rotate'||opt.orientation==='auto'&&rotated.slots>normal.slots?rotated:normal
 if(!slots)throw Error('No label fits. Check size, spacing, margins and orientation.')
 if(slots>10000)throw Error('More than 10,000 items per side. Reduce sheet size or increase item size.')
 const mx=(W*pt-cols*w-(cols-1)*gap)/2,my=(H*pt-rows*h-(rows-1)*gapY)/2
 const dots=[]
 if(opt.dots){
  const inset=(bleed+radius+clearance)*pt
  const align=(space,extent)=>Math.max((margin+radius)*pt,Math.min(space,(extent/2-radius-clearance/2)*pt))
  const dx=horizontal?align(mx,W):mx-inset
  const dy=horizontal?my-inset:align(my,H)
  for(const x of [dx,W*pt-dx])for(const y of [dy,H*pt-dy])dots.push({x,y,r:radius*pt})
 }
 const n=pages.length,sides=[]
 const custom=packing==='quantities',full=packing==='full',mixed=packing==='mix'||custom
 if(custom&&(opt.quantities?.length!==n||opt.quantities.some(v=>!Number.isSafeInteger(v)||v<0||v>200000)||!opt.quantities.some(Boolean)))throw Error('Enter '+n+' whole quantities, separated by commas. Use 0 to skip a design and include at least one positive quantity.')
 const copies=full?slots:quantity,total=custom?opt.quantities.reduce((sum,v)=>sum+v,0):n*copies
 const good=mixed?Math.ceil(total/slots):Math.ceil(copies/slots)*n
 if(total>200000||good>5000)throw Error('Split this run into smaller batches or use one full sheet per design.')
 let design=0,left=opt.quantities?.[0]
 for(let s=0;s<good;s++){
  if(custom){
   const side=[]
   while(side.length<slots&&design<n){
    if(!left){left=opt.quantities[++design];continue}
    side.push(design);left--
   }
   sides.push(side)
   continue
  }
  const per=Math.ceil(copies/slots),offset=(mixed?s:s%per)*slots
  const count=Math.min(slots,(mixed?total:copies)-offset)
  sides.push(Array.from({length:count},(_,j)=>mixed?(offset+j)%n:Math.floor(s/per)))
 }
 const waste=Math.ceil(good*opt.waste/100)
 const summary=cols+' × '+rows+' · '+slots+' per full sheet · '+(turn?'90° clockwise':'Upright')+'\n'+
  itemW+' × '+itemH+' mm · '+(custom?'Mixed quantities':copies+' per design')+' · '+total.toLocaleString()+' items\n'+
  good+' print sheets + '+waste+' extra = '+(good+waste)+' sheets of stock'
 return {pages,sides,w,h,mx,my,gap,gapY,dots,summary,cols,rows,turn,groups:[],good,waste,passes:1,blanks:slots*good-total,shape}
}
function outline(x,y,w,h,ellipse){
 if(!ellipse)return nums([x,y,w,h])+' re '
 const a=w/2,b=h/2,c=x+a,d=y+b,k=.5522847498
 return nums([c+a,d])+' m '+[[a,k*b,k*a,b,0,b],[-k*a,b,-a,k*b,-a,0],[-a,-k*b,-k*a,-b,0,-b],[k*a,-b,a,-k*b,a,0]].map(row=>nums(row.map((v,i)=>v+(i%2?d:c)))+' c').join(' ')+' h '
}
export function slotOrigin(plan,j){
 return [plan.mx+j%plan.cols*(plan.w+plan.gap),plan.my+Math.floor(j/plan.cols)*(plan.h+(plan.gapY??plan.gap))]
}
export function hitTestSlot(plan,sideLength,ptX,ptY){
 for(let j=0;j<sideLength;j++){
  const [x,y]=slotOrigin(plan,j)
  if(ptX>=x&&ptX<=x+plan.w&&ptY>=y&&ptY<=y+plan.h)return j
 }
 return -1
}
// Flip positions across the physical sheet edge. Never reflect the artwork.
export function partnerSlot(plan,j){
 const {cols,rows,mirrorRows}=plan
 const row=Math.floor(j/cols),col=j%cols
 return mirrorRows?(rows-1-row)*cols+col:row*cols+cols-1-col
}
export function outputSides(plan,selection,current){
 if(selection==='proof'){
  const front=current-current%2
  return [front,front+1]
 }
 const indices=plan.sides.map((_,i)=>i)
 if(selection==='front')return indices.filter(i=>i%2===0)
 if(selection==='back'||selection==='reverse'){
  const backs=indices.filter(i=>i%2===1)
  return selection==='reverse'?backs.reverse():backs
 }
 return indices
}
export function swapSlots(plan,sideIndex,fromSlot,toSlot){
 const side=plan?.sides?.[sideIndex]
 if(!side||fromSlot===toSlot||fromSlot<0||toSlot<0||fromSlot>=side.length||toSlot>=side.length)return false
 if(plan.paired){
  const other=plan.sides[sideIndex^1],a=partnerSlot(plan,fromSlot),b=partnerSlot(plan,toSlot)
  if(!other)return false
  const partner=other[a];other[a]=other[b];other[b]=partner
 }
 const tmp=side[fromSlot]
 side[fromSlot]=side[toSlot]
 side[toSlot]=tmp
 return true
}
function placement(plan,j,H){
 const [x,top]=slotOrigin(plan,j)
 return [x,H-top-plan.h]
}
export function cutGuides(opt,plan,options={}){
 const includeMarks=Boolean(options.includeMarks)
 const d=new M.PDFDocument(),W=(plan.cover65?plan.W:opt.W)*pt,bleedPt=(opt.bleed||0)*pt
 const dPlaced=plan.scale&&plan.scale!==1?bleedPt*plan.scale:bleedPt
 try{
  const cutCS=['Separation','CutContour','DeviceCMYK',{FunctionType:2,Domain:[0,1],C0:[0,0,0,0],C1:[0,1,0,0],N:1}]
  const regCS=['Separation','All','DeviceCMYK',{FunctionType:2,Domain:[0,1],C0:[0,0,0,0],C1:[1,1,1,1],N:1}]
  const creaseCS=['Separation','Crease','DeviceCMYK',{FunctionType:2,Domain:[0,1],C0:[0,0,0,0],C1:[1,0,0,0],N:1}]
  const cs={Cut:cutCS}
  if(includeMarks&&(opt.marks||opt.foldMarks))cs.Register=regCS
  if(includeMarks&&plan.cover65)cs.Crease=creaseCS
  const res={ColorSpace:cs}
  const indices=options.selected??plan.sides.keys()
  for(const n of indices){
   const side=plan.sides[n]
   if(!side)continue
   if(plan.duplex&&!includeMarks&&!options.selected&&n%2)continue
   const height=(plan.lengths?.[n]??(plan.cover65?plan.H:opt.H))*pt
   const sideIdx=n+(plan.previewStart||0)
   const isBack=(opt.book||opt.paired||!opt.mode)&&sideIdx%2===1
   const shiftX=isBack?(plan.backShiftX||0):0
   const shiftY=isBack?(plan.backShiftY||0):0
   const creepDepth=opt.book&&plan.depths?plan.depths[sideIdx]||0:0
   const creepShift=(plan.creepPt||0)*creepDepth
   const creepDelta=opt.book&&plan.creepPt?(plan.creepMode==='split'?(creepDepth-0.5)*plan.creepPt:creepShift):0
   let path=''
   let cuts=''
   const flipBack=isBack&&plan.duplexShort&&!opt.paired
   if(flipBack)path+='q -1 0 0 -1 '+nums([W,height])+' cm\n'
   path+='q /Cut CS 1 SCN 0.25 w\n'
   if(plan.cover65&&plan.trim){
    const [tx,ty,tr,tt]=plan.trim
    path+=outline(tx,ty,tr-tx,tt-ty,false)+'S\n'
   }else if(plan.contour){
    for(const r of plan.bins[n])for(const loop of r.loops??[r.path])path+=polygon57(r,height,loop)+'S\n'
   }else if(plan.circle){
    for(const r of plan.bins[n])path+=outline(r.x+shiftX,height-r.y-r.h-shiftY,r.w,r.h,true)+'S\n'
   }else if(plan.bins?.[n]){
    for(const [j,r] of plan.bins[n].entries()){
     let x=r.x+shiftX,y=height-r.y-r.h-shiftY
     if(opt.book&&creepDelta&&plan.creepMode!=='scale')x+=j===0?creepDelta:-creepDelta
     path+=outline(x,y,r.w,r.h,plan.shape==='oval')+'S\n'
     if(includeMarks&&opt.marks){
      if(plan.multi64&&r.trim64)cuts+=marksFor(...r.trim64,dPlaced,false,0)
      else cuts+=marksFor(x,y,r.w,r.h,dPlaced,opt.book||plan.offset62,plan.offset62?j%2:j)
     }
    }
   }else side.forEach((_,j)=>{
    let [x,y]=placement(plan,j,height)
    x+=shiftX;y-=shiftY
    if(opt.book&&creepDelta&&plan.creepMode!=='scale')x+=j===0?creepDelta:-creepDelta
    path+=outline(x,y,plan.w,plan.h,plan.shape==='oval')+'S\n'
    if(includeMarks&&opt.marks)cuts+=marksFor(x,y,plan.w,plan.h,dPlaced,opt.book||plan.offset62,plan.offset62?j%2:j)
   })
   path+='Q\n'
   if(flipBack)path+='Q\n'
   if(includeMarks){
    if(plan.cover65&&plan.trim){
     const [tx,ty,tr,tt]=plan.trim
     path+='q /Crease CS 1 SCN 0.35 w [4 3] 0 d\n'
     if(plan.case66){
      for(const a of plan.edges)path+=nums([a*pt,ty])+' m '+nums([a*pt,tt])+' l S\n'
      for(const b of [plan.start,plan.H-plan.start])path+=nums([tx,b*pt])+' m '+nums([tr,b*pt])+' l S\n'
     }else if(plan.scores){
      for(const [i,a] of plan.scores.entries()){
       if((i===0||i===3)&&plan.scores[0]===plan.scores[1])continue
       path+=nums([a,ty])+' m '+nums([a,tt])+' l S\n'
      }
     }
     path+='Q\n'
    }
    if(opt.foldMarks){
     path+='q /Register CS 1 SCN 0.35 w [3 3] 0 d '+nums([W/2,0])+' m '+nums([W/2,height])+' l S Q\n'
    }
    if(opt.marks){
     const cropBlock=flipBack?'q -1 0 0 -1 '+nums([W,height])+' cm\n'+cuts+'Q\n':cuts
     path+='q /Register CS 1 SCN 0.25 w\n'+cropBlock+target(3*pt,(height+((opt.grip||0)-(opt.bar?9:0))*pt)/2)+target(W-3*pt,(height+((opt.grip||0)-(opt.bar?9:0))*pt)/2)+'Q\n'
    }
    if((plan.circle||plan.contour)&&opt.dots56){
     path+='q 0 0 0 1 k\n'
     for(const x of [4*pt,W-4*pt])for(const y of [4*pt,height-4*pt])path+=outline(x-2.5*pt,y-2.5*pt,5*pt,5*pt,true)+'f\n'
     path+='Q\n'
    }
    if(plan.dots?.length){
     path+='q 0 0 0 1 k\n'
     for(const {x,y,r} of plan.dots)path+=outline(x-r,y-r,2*r,2*r,true)+'f\n'
     path+='Q\n'
    }
   }
   d.insertPage(-1,d.addPage([0,0,W,height],0,res,mirror61(path,W,opt)))
  }
  const buf=d.saveToBuffer('compress')
  try{return buf.asUint8Array().slice()}finally{buf.destroy()}
 }finally{d.destroy()}
}

export function layout(src,opt){
 const {book,bleed,trim,marks,W,H}=opt
 const labels=opt.mode==='labels'
 const ids=opt.ids??Array.from({length:src.countPages()},(_,i)=>i)
 const n=ids.length,pages=[],sides=[]
 if(!n)throw Error('Select at least one page.')
 let missing=0
 for(let i=0;i<n;i++){
 const o=src.findPage(ids[i])
 try{
 const media=box(o,'MediaBox'),crop=box(o,'CropBox',media)
 if(!media||!inside(crop,media))throw Error('Check page '+(ids[i]+1)+' media and crop boxes.')
 const unit=o.get('UserUnit').asNumber()
 if(unit&&unit!==1)throw Error('Nonstandard UserUnit on page '+(i+1))
 const explicit=box(o,'TrimBox')
 if(!explicit)missing++
 const cut=trim===null?(explicit||crop):inset(crop,trim*pt)
 const outer=labels?cut:inset(cut,-bleed*pt)
 if(!inside(outer,crop))throw Error('Page '+(ids[i]+1)+' lacks space for the requested bleed inside its crop. Reduce bleed or increase trim inset.')
 const [l,b,r,t]=cut,rot=((o.getInheritable('Rotate').asNumber()%360)+360)%360
 const matrix=({0:[1,0,0,1,-l,-b],90:[0,-1,1,0,-b,r],180:[-1,0,0,-1,r,t],270:[0,1,-1,0,t,-l]})[rot]
 const w=rot%180?t-b:r-l,h=rot%180?r-l:t-b
 if(!matrix||w<=0||h<=0)throw Error('Invalid trim or rotation on page '+(i+1))
 const offset=opt.pageAngles?.[ids[i]]??0
 if(![0,90,180,270].includes(offset))throw Error('Invalid page rotation.')
 const mixed=i>0&&(Math.abs(w-pages[0].w)>.05||Math.abs(h-pages[0].h)>.05)
 if(opt.mode!=="nest"&&!labels&&mixed&&!opt.scaleToFit&&!(offset%180&&Math.abs(h-pages[0].w)<=.05&&Math.abs(w-pages[0].h)<=.05))throw Error('Mixed trim sizes. Check page '+(ids[i]+1)+'.')
 pages.push({w,h,cut,outer,matrix,source:ids[i],offset,mixed})
 }finally{o.destroy()}
 }
 if(opt.mode==="nest")return pages
 if(labels)return labelLayout(pages,opt)
 const edge=(bleed+(marks?6:0))*pt
 const hasMarginOverride=opt.marginLeft!=null||opt.marginRight!=null||opt.marginTop!=null||opt.marginBottom!=null
 const mL=opt.marginLeft!=null?Math.max(0,opt.marginLeft)*pt:edge
 const mR=opt.marginRight!=null?Math.max(0,opt.marginRight)*pt:edge
 const mT=opt.marginTop!=null?Math.max(0,opt.marginTop)*pt:edge
 const mB=opt.marginBottom!=null?Math.max(0,opt.marginBottom)*pt:edge
 const baseGap=book?0:(2*(bleed+(marks?5:0))+(opt.extra||0))*pt
 const gap=book?0:(opt.gapX!=null?Math.max(0,opt.gapX)*pt:baseGap)
 const gapY=book?0:(opt.gapY!=null?Math.max(0,opt.gapY)*pt:gap)
 const pad=Math.max(0,(opt.padding||0)*pt)
 const grip=(opt.grip||0)*pt
 const bar=opt.bar?9*pt:0
 if(bar&&W<100)throw Error('The control strip requires at least 100 mm of sheet width.')
 // Paired repeat must register after either physical sheet flip.
 const reserveX=Math.max(mL,mR)+Math.abs(opt.backShiftX||0)*pt
 const reserveY=Math.max(mT+bar,mB+grip)+Math.abs(opt.backShiftY||0)*pt
 const availW=W*pt-(opt.paired?2*reserveX:mL+mR)
 const availH=H*pt-(opt.paired?2*reserveY:mT+mB+grip+bar)
 if(availW<=0||availH<=0)throw Error('Sheet margins, gripper and control strip leave no printable area.')
 const rawPageW=opt.pageW>0?opt.pageW*pt:0,rawPageH=opt.pageH>0?opt.pageH*pt:0
 const aspect=pages[0].h/pages[0].w
 const customW=rawPageW||(rawPageH?rawPageH/aspect:0)
 const customH=rawPageH||(rawPageW?rawPageW*aspect:0)
 const customBox=Boolean(customW>0&&customH>0)
 const rotInput=Number(opt.rotation)
 const baseRotation=book?0:([0,90,180,270].includes(rotInput)?rotInput:(opt.turn?90:0))
 const binding=opt.binding==='perfect'?'perfect':'saddle'
 const rtl=Boolean(opt.rtl)
 const creepMode=['inward','split','scale'].includes(opt.creepMode)?opt.creepMode:'inward'
 const backupMethod=['sheetwise','work-turn','work-tumble'].includes(opt.backupMethod)?opt.backupMethod:'sheetwise'
 const gridOrder=['lr-tb','rl-tb','tb-lr'].includes(opt.gridOrder)?opt.gridOrder:'lr-tb'
 const creepPt=Math.max(0,(opt.creep||0)*pt)
 const backShiftX=(opt.backShiftX||0)*pt
 const backShiftY=(opt.backShiftY||0)*pt
 const duplexShort=opt.duplexFlip==='short'||backupMethod==='work-tumble'
 function capacity(turn,rot=turn?90:0){
  const w=customBox?(turn?customH:customW):(turn?pages[0].h:pages[0].w)
  const h=customBox?(turn?customW:customH):(turn?pages[0].w:pages[0].h)
  const fit=(span,length,g)=>Math.max(0,Math.min(12,Math.floor((span+g+.01)/(length+g))))
  const cols=fit(availW,w,gap),rows=fit(availH,h,gapY)
  return {cols,rows,count:cols*rows,w,h,turn,rotation:rot}
 }
 const upright=capacity(false,baseRotation%180===0?baseRotation:0),turned=capacity(true,baseRotation%180===90?baseRotation:90)
 const best=turned.count>upright.count?turned:upright
 const choice=book?capacity(baseRotation%180===90,baseRotation):opt.auto?best:(baseRotation%180===90?turned:upright)
 const {turn,rotation}=choice
 const cols=book?2:opt.auto?choice.cols:opt.cols,rows=book?1:opt.auto?choice.rows:opt.rows
 let {w,h}=choice
 let scale=1
 if(opt.scaleToFit){
  if(!cols||!rows)throw Error('Enter at least 1 row and 1 column.')
  const cellW=(availW-(cols-1)*gap)/cols,cellH=(availH-(rows-1)*gapY)/rows
  if(cellW<=0||cellH<=0)throw Error('Sheet too small for the requested rows, columns, margins and gaps.')
  const rawW=w,rawH=h
  const ratio=Math.min(cellW/rawW,cellH/rawH)
  scale=customBox?Math.min(1,ratio):ratio
  w=rawW*scale;h=rawH*scale
 }else if(!cols||!rows||cols>choice.cols||rows>choice.rows){
  const suggestion=!book&&best.count?' Best fit: '+best.cols+' × '+best.rows+(best.turn?' rotated.':'.'):''
  throw Error('Sheet too small at 100%. Enable "Auto resize pages to fit rows × columns" or check gripper, bleed and marks.'+suggestion)
 }
 if(2*pad>=Math.min(w,h))throw Error('Inner padding is larger than the placed page size.')
 const mx=opt.paired||backupMethod==='work-turn'?(W*pt-cols*w-(cols-1)*gap)/2:mL+(availW-cols*w-(cols-1)*gap)/2
 const my=opt.paired||backupMethod==='work-tumble'?(H*pt-rows*h-(rows-1)*gapY)/2:bar+mT+(availH-rows*h-(rows-1)*gapY)/2
 const slots=cols*rows,groups=[],depths=[]
 const paired=Boolean(opt.paired)
 const common=opt.pairOrder==='common'
 if(paired&&(!['grid','stack','repeat'].includes(opt.mode)||n<2||(!common&&n%2)))throw Error('Choose complete front/back pairs or use a shared last page.')
 const items=paired?(common?n-1:n/2):n
 const mirrorRows=duplexShort?W<=H:W>H
 const backTurn=opt.backTurn===0||opt.backTurn===180?opt.backTurn:(duplexShort?180:0)
 function place(itemsOnSheet){
  if(!paired){sides.push(itemsOnSheet);return}
  const front=Array(slots).fill(-1),back=Array(slots).fill(-1)
  itemsOnSheet.forEach((id,j)=>{
   if(id<0||id>=items)return
   const split=opt.pairOrder==='split'
   front[j]=common||split?id:2*id
   back[partnerSlot({cols,rows,mirrorRows},j)]=common?n-1:split?id+items:2*id+1
  })
  sides.push(front,back)
 }
 if(book){
  const signature=opt.signature||Math.ceil(n/4)*4
  if(!Number.isInteger(signature)||signature<4||signature%4)throw Error('Signature size must be a multiple of four.')
  for(let start=0;start<n;start+=signature){
   const total=Math.ceil(Math.min(signature,n-start)/4)*4
   const sheetCount=Math.max(1,total/4)
   if(binding==='perfect'){
    for(let s=0;s<sheetCount;s++){
     const base=start+s*4
     sides.push([base+3,base],[base+1,base+2])
     groups.push(1+start/signature,1+start/signature)
     depths.push(0,0)
    }
   }else{
    for(let i=0;i<total/2;i+=2){
     const fL=rtl?start+i:start+total-1-i,fR=rtl?start+total-1-i:start+i
     const bL=rtl?start+total-2-i:start+1+i,bR=rtl?start+1+i:start+total-2-i
     sides.push([fL,fR],[bL,bR])
     groups.push(1+start/signature,1+start/signature)
     const dNorm=sheetCount>1?(i/2)/(sheetCount-1):0
     depths.push(dNorm,dNorm)
    }
   }
  }
 }else if(opt.mode==='repeat'){
  for(let i=0;i<items;i++)place(Array(slots).fill(i))
 }else{
  const batchSize=opt.mode==='stack'&&opt.cutStackBatch>0?Math.max(slots,Math.ceil(opt.cutStackBatch/slots)*slots):items
  for(let start=0;start<items;start+=batchSize){
   const chunk=Math.min(batchSize,items-start)
   const depth=Math.ceil(chunk/slots)
   for(let i=0;i<depth;i++){
    const arr=Array(slots)
    for(let j=0;j<slots;j++){
     const col=j%cols,row=Math.floor(j/cols)
     const seq=gridOrder==='rl-tb'?row*cols+(cols-1-col):gridOrder==='tb-lr'?col*rows+row:j
     const local=opt.mode==='stack'?seq*depth+i:i*slots+seq
     arr[j]=opt.cutStackBatch>0?(local<chunk?start+local:-1):start+local
    }
    place(arr)
   }
  }
 }
 const copies=opt.copies||1,passes=opt.mode==='repeat'?Math.ceil(copies/slots):copies
 const good=passes*sides.length/(book||opt.paired?2:1)
 const waste=Math.ceil(good*(opt.waste||0)/100)
 const blanks=opt.mode==='repeat'?0:sides.length*slots-(paired?items*2:n)
 const utilisation=100*w*h*slots/(W*H*pt*pt)
 const unit=opt.unit||'mm',uFactor=unit==='in'?1/72:unit==='cm'?1/(pt*10):1/pt
 const uFmt=v=>(v*uFactor).toFixed(unit==='in'?3:2)
 const rotLabel=rotation===0?'Upright':rotation+'° clockwise'
 const extras=[]
 if(book&&rtl)extras.push('RTL')
 if(book&&binding==='perfect')extras.push('Perfect-bound')
 if(book&&creepPt>0)extras.push('creep '+uFmt(creepPt)+' '+unit+(creepMode!=='inward'?' ('+creepMode+')':''))
 if(backupMethod!=='sheetwise')extras.push(backupMethod)
 if(backShiftX||backShiftY)extras.push('duplex '+uFmt(backShiftX)+'/'+uFmt(backShiftY)+' '+unit)
 if(duplexShort)extras.push('short-edge')
 const summary=cols+' × '+rows+' · '+rotLabel+' · '+(scale*100).toFixed(scale===1?0:1)+'% scale · '+sides.length+(sides.length===1?' side':' sides')+(extras.length?' · '+extras.join(' · '):'')+'\n'+
 (customBox?'Slot ':'Trim ')+uFmt(w)+' × '+uFmt(h)+' '+unit+(pad>0?' · pad '+uFmt(pad)+' '+unit:'')+(hasMarginOverride?' · custom margins':'')+' · '+utilisation.toFixed(1)+'% area · '+blanks+' blank positions\n'+
 good.toLocaleString()+' net sheets + '+waste.toLocaleString()+' extra = '+(good+waste).toLocaleString()+' sheets'+
 (opt.mode==='repeat'?' · '+(passes*slots-copies)+' surplus per design':'')+'\n'+
 missing+' pages without TrimBox · '+(opt.profile?'Assigning '+opt.profile.name:src.getTrailer().get('Root','OutputIntents').length?'Source output intent retained':'No output intent')
 return {paired,mirrorRows,backTurn,items,pages,sides,w,h,mx,my,gap,gapY,pad,customBox,summary,cols,rows,turn,rotation,scale,groups,depths,binding,rtl,creepPt,creepMode,backupMethod,backShiftX,backShiftY,duplexShort,gridOrder,good,waste,passes,blanks}
}
function placedAngle(plan,page){
 return ((plan.rotation??(plan.turn?90:0))+(page?.offset||0))%360
}
export function sheetCSV(plan,options){
 const {sides,cols,groups,pages,w,h,mx,my,gap,turn,passes}=plan
 const lines=['Side,Sheet,Face,Signature,Row,Column,Source_page,Clockwise_degrees,Left_mm,Top_mm,Trim_width_mm,Trim_height_mm,Run_repetitions,Stock_width_mm,Stock_height_mm,Gripper_mm,Control_strip,Bleed_mm,Gap_mm,Marks,Net_sheets,Extra_sheets,Shape,Vertical_gap_mm']
 sides.forEach((side,k)=>side.forEach((index,j)=>{
  const col=j%cols,row=Math.floor(j/cols)
  const back=options.paired&&k%2===1
  const [left,top]=slotOrigin(plan,j)
  const xy=back?[left+plan.backShiftX,top+plan.backShiftY]:[left,top]
  lines.push([k+1,(options.book||options.paired)?1+Math.floor(k/2):k+1,(options.book||options.paired)&&k%2?'Back':'Front',groups[k]||'',row+1,col+1,pages[index]?pages[index].source+1:'Blank',(placedAngle(plan,pages[index])+(back?plan.backTurn:0))%360,...[...xy,w,h].map(v=>(v/pt).toFixed(3)),passes,options.W,options.H,options.grip||0,options.bar?'Yes':'No',options.bleed,(gap/pt).toFixed(3),options.marks?'Yes':'No',plan.good,plan.waste,plan.shape||'rect',((plan.gapY??gap)/pt).toFixed(3)].join(','))
 }))
 return lines.join('\r\n')
}
function form(out,map,o,rect){
 const contents=o.get('Contents'),buf=new M.Buffer()
 function append(stream){
 if(stream.isNull())return
 if(!stream.isStream())throw Error('Unsupported page content stream.')
 const data=stream.readStream();buf.writeBuffer(data);buf.writeByte(10);data.destroy()
 }
 if(contents.isArray())for(let j=0;j<contents.length;j++)append(contents.get(j))
 else append(contents)
 const spec={Type:'XObject',Subtype:'Form',BBox:rect}
 const res=o.getInheritable('Resources')
 if(!res.isNull())spec.Resources=map.graftObject(res)
 if(!o.get('Group').isNull())spec.Group=map.graftObject(o.get('Group'))
 const obj=out.addStream(buf,spec);buf.destroy();return obj
}
function marksFor(x,y,w,h,d,book,j){
 let s=''
 function line(...a){s+=nums(a.slice(0,2))+' m '+nums(a.slice(2))+' l S\n'}
 for(const sign of [-1,1]){
 const a=sign===1?x+w:x
 for(const dir of [-1,1]){
 const b=dir===1?y+h:y
 if(!book||j===0&&sign===-1||j===1&&sign===1)line(a+sign*(d+pt),b,a+sign*(d+4*pt),b)
 if(!book||j===0||sign===1)line(a,b+dir*(d+pt),a,b+dir*(d+4*pt))
 }
 }
 return s
}
function target(x,y){
 const r=1.5*pt,k=.552285*r
 return 'q 1 0 0 1 '+nums([x,y])+' cm '+nums([-2*pt,0])+' m '+nums([2*pt,0])+' l 0 -5.669 m 0 5.669 l S '+nums([r,0])+' m '+[[r,k,k,r,0,r],[-k,r,-r,k,-r,0],[-r,-k,-k,-r,0,-r],[k,-r,r,-k,r,0]].map(v=>nums(v)+' c').join(' ')+' S Q\n'
}
// 5 mm DeviceCMYK patches in a dedicated 9 mm band at the top.
function controlStrip(W,H){
 let content='q\n'
 for(let k=0;k<4;k++)for(let j=0;j<4;j++){
  const ink=[0,0,0,0]
  ink[k]=1-j*.25
  const x=W/2+(-43+k*22+j*5)*pt
  content+=nums(ink)+' k '+nums([x,H-7*pt,5*pt,5*pt])+' re f\n'
 }
 return content+'Q\n'
}
export function sheets(src,opt,plan,baked=false,selected=null){
 const out=new M.PDFDocument(),map=out.newGraftMap()
 try{
 if(!baked)src.bake(true,true)
 const {pages,sides,w,h,mx,my,gap,cols,turn}=plan,{book,marks}=opt
 const cache=new Map(),forms60=new Map()
 const W=opt.W*pt,d=opt.bleed*pt
 const dPlaced=plan.scale&&plan.scale!==1?d*plan.scale:d
 const intents=src.getTrailer().get('Root','OutputIntents')
 if(opt.profile){
 const icc=out.addStream(opt.profile.bytes,{N:4,Alternate:'DeviceCMYK'})
 out.getTrailer().get('Root').put('OutputIntents',[{Type:'OutputIntent',S:'GTS_PDFX',OutputConditionIdentifier:out.newString('Custom'),Info:out.newString(opt.profile.name),DestOutputProfile:icc}])
 }else if(!intents.isNull())out.getTrailer().get('Root').put('OutputIntents',map.graftObject(intents))
 for(const outputIndex of selected??sides.keys()){
 const H=(plan.lengths?.[outputIndex]??opt.H)*pt
 const side=sides[outputIndex],sideIdx=outputIndex+(plan.previewStart||0)
 const isBack=(book||opt.paired||!opt.mode)&&sideIdx%2===1
 const shiftX=isBack?(plan.backShiftX||0):0
 const shiftY=isBack?(plan.backShiftY||0):0
 const creepDepth=book&&plan.depths?plan.depths[sideIdx]||0:0
 const creepShift=(plan.creepPt||0)*creepDepth
 const res={XObject:{}}
 let content='',cuts=''
 if(isBack&&plan.duplexShort&&!opt.paired){
  content+='q -1 0 0 -1 '+nums([W,H])+' cm\n'
 }
 if(!opt.only60)side.forEach((i,j)=>{
 const piece=plan.bins?.[outputIndex][j]
 const w=piece?.w??plan.w,h=piece?.h??plan.h
 let [x,y]=piece?[piece.x,H-piece.y-h]:placement(plan,j,H)
 x+=shiftX;y-=shiftY
 const creepDelta=book&&plan.creepPt?(plan.creepMode==='split'?(creepDepth-0.5)*plan.creepPt:creepShift):0
 if(book&&creepDelta&&plan.creepMode!=='scale'){
  x+=j===0?creepDelta:-creepDelta
 }
 if(marks&&plan.multi64){
  if(piece.trim64)cuts+=marksFor(...piece.trim64,dPlaced,false,0)
 }else if(marks)cuts+=marksFor(x,y,w,h,dPlaced,book||plan.offset62,plan.offset62?j%2:j)
 if(!pages[i])return
 const {matrix,outer}=pages[i]
 const [a,b,c,e,tx,ty]=matrix
 const rot=piece?.rot??(placedAngle(plan,pages[i])+(opt.paired&&isBack?plan.backTurn:0))%360,sideways=rot%180===90
 let m=rot===90?[b,-a,e,-c,ty,pages[i].w-tx]:rot===180?[-a,-b,-c,-e,pages[i].w-tx,pages[i].h-ty]:rot===270?[-b,a,-e,c,pages[i].h-ty,tx]:matrix.slice()
 if(plan.contour){
  // Convert clockwise top-left page rotation to PDF bottom-left coordinates.
  const {cos,sin,dx,dy}=piece,v=ty-pages[i].h
  m=[cos*a+sin*b,cos*b-sin*a,cos*c+sin*e,cos*e-sin*c,
     cos*tx+sin*v-dx,cos*v-sin*tx+dy+h]
 }
 else if(plan.shape){
  const pw=sideways?pages[i].h:pages[i].w,ph=sideways?pages[i].w:pages[i].h
  const scale=opt.fit==='contain'?Math.min(w/pw,h/ph):Math.max((w+2*d)/pw,(h+2*d)/ph)
  m=m.map(v=>v*scale)
  m[4]+=(w-pw*scale)/2;m[5]+=(h-ph*scale)/2
 }else if(pages[i].mixed||pages[i].offset%180||plan.customBox||(plan.pad||0)>0||(plan.scale&&plan.scale!==1)){
  const pw=sideways?pages[i].h:pages[i].w,ph=sideways?pages[i].w:pages[i].h
  const pad=plan.pad||0
  const innerW=Math.max(1,w-2*pad),innerH=Math.max(1,h-2*pad)
  const s=Math.min(innerW/pw,innerH/ph)
  m=m.map(v=>v*s)
  m[4]+=(w-pw*s)/2;m[5]+=(h-ph*s)/2
 }
 if(book&&creepDelta>0&&plan.creepMode==='scale'){
  const sx=Math.max(0.5,(w-creepDelta)/w)
  m[0]*=sx;m[2]*=sx
  if(j===0)m[4]+=w*(1-sx)
 }
 m[4]+=x+(piece?.shift63||0);m[5]+=y
 if(!cache.has(i))cache.set(i,form(out,map,src.findPage(pages[i].source),outer))
 res.XObject['P'+j]=cache.get(i)
 // §8 & §9.2 Asymmetric bleed clipping: 0 bleed at spine butt-join, full bleed on outer edges
 const clip=piece?.clip64?nums(piece.clip64)+' re W n ':plan.contour?polygon57(piece,H)+"W n ":plan.circle?outline(x-d,y-d,w+2*d,h+2*d,true)+'W n ':plan.shape
  ?outline(x-d,y-d,w+2*d,h+2*d,plan.shape==='oval')+'W n '
  :book||plan.offset62
   ?nums(j%2===0?[x-dPlaced,y-dPlaced,w+dPlaced,h+2*dPlaced]:[x,y-dPlaced,w+dPlaced,h+2*dPlaced])+' re W n '
   :''
 content+='q '+clip+nums(m)+' cm /P'+j+' Do Q\n'
 })
 if(isBack&&plan.duplexShort&&!opt.paired)content+='Q\n'
 if(opt.dieCut){
  res.ColorSpace={...(res.ColorSpace||{}),Cut:['Separation','CutContour','DeviceCMYK',{FunctionType:2,Domain:[0,1],C0:[0,0,0,0],C1:[0,1,0,0],N:1}]}
  if(isBack&&plan.duplexShort&&!opt.paired)content+='q -1 0 0 -1 '+nums([W,H])+' cm\n'
  content+='q /Cut CS 1 SCN 0.25 w\n'
  if(plan.contour){
   for(const r of plan.bins[outputIndex])for(const loop of r.loops??[r.path])content+=polygon57(r,H,loop)+'S\n'
  }else if(plan.circle){
   for(const r of plan.bins[outputIndex])content+=outline(r.x+shiftX,H-r.y-r.h-shiftY,r.w,r.h,true)+'S\n'
  }else if(plan.bins?.[outputIndex]){
   for(const [j,r] of plan.bins[outputIndex].entries()){
    let dx=r.x+shiftX,dy=H-r.y-r.h-shiftY
    if(book&&creepDelta&&plan.creepMode!=='scale')dx+=j===0?creepDelta:-creepDelta
    content+=outline(dx,dy,r.w,r.h,plan.shape==='oval')+'S\n'
   }
  }else side.forEach((_,j)=>{
   let [dx,dy]=placement(plan,j,H)
   dx+=shiftX;dy-=shiftY
   if(book&&creepDelta&&plan.creepMode!=='scale')dx+=j===0?creepDelta:-creepDelta
   content+=outline(dx,dy,plan.w,plan.h,plan.shape==='oval')+'S\n'
  })
  content+='Q\n'
  if(isBack&&plan.duplexShort&&!opt.paired)content+='Q\n'
 }
 if(book&&opt.collatingMarks&&isBack){
  const sigIdx=Math.max(0,(plan.groups?.[sideIdx]||1)-1)
  const ch=8*pt,cw=2*pt
  const cy=Math.max(20,H*0.72-sigIdx*ch)
  content+=`q 0 0 0 1 k ${(W/2-cw/2).toFixed(2)} ${cy.toFixed(2)} ${cw.toFixed(2)} ${ch.toFixed(2)} re f Q\n`
 }
 if(opt.foldMarks){
  if(!res.ColorSpace)res.ColorSpace={}
  if(!res.ColorSpace.Register)res.ColorSpace.Register=['Separation','All','DeviceCMYK',{FunctionType:2,Domain:[0,1],C0:[0,0,0,0],C1:[1,1,1,1],N:1}]
  content+='q /Register CS 1 SCN 0.35 w [3 3] 0 d '+nums([W/2,0])+' m '+nums([W/2,H])+' l S Q\n'
 }
 if(marks){
 res.ColorSpace={...(res.ColorSpace||{}),Register:['Separation','All','DeviceCMYK',{FunctionType:2,Domain:[0,1],C0:[0,0,0,0],C1:[1,1,1,1],N:1}]}
 const cropBlock=isBack&&plan.duplexShort&&!opt.paired?'q -1 0 0 -1 '+nums([W,H])+' cm\n'+cuts+'Q\n':cuts
 content+='q /Register CS 1 SCN 0.25 w\n'+cropBlock+target(3*pt,(H+((opt.grip||0)-(opt.bar?9:0))*pt)/2)+target(W-3*pt,(H+((opt.grip||0)-(opt.bar?9:0))*pt)/2)+'Q\n'
 }
 if(opt.slugLine){
  res.Font={...(res.Font||{}),Slug:{Type:'Font',Subtype:'Type1',BaseFont:'Helvetica',Encoding:'WinAnsiEncoding'}}
  const u=opt.unit||'in',uf=u==='in'?1/72:u==='cm'?1/(pt*10):1/pt
  const face=book||opt.paired?(isBack?'Back':'Front'):'Side '+(sideIdx+1)
  const sig=plan.groups?.[sideIdx]?' Sig '+plan.groups[sideIdx]:''
  const txt=`Omega Press | Sheet ${book||opt.paired?1+Math.floor(sideIdx/2):sideIdx+1} (${face}${sig}) | ${plan.cols}x${plan.rows} | ${plan.rotation??0}deg | ${(W*uf).toFixed(2)}x${(H*uf).toFixed(2)} ${u}`
  const safe=txt.replace(/[()\\]/g,'\\$&')
  content+=`q 0 0 0 0.7 k BT /Slug 6 Tf 1 0 0 1 18 6 Tm (${safe}) Tj ET Q\n`
 }
 if((plan.circle||plan.contour)&&opt.dots56){
  content+='q 0 0 0 1 k\n'
  for(const x of [4*pt,W-4*pt])for(const y of [4*pt,H-4*pt])content+=outline(x-2.5*pt,y-2.5*pt,5*pt,5*pt,true)+'f\n'
  content+='Q\n'
 }
 if(plan.dots?.length){
  content+='q 0 0 0 1 k\n'
  for(const {x,y,r} of plan.dots)content+=outline(x-r,y-r,2*r,2*r,true)+'f\n'
  content+='Q\n'
 }
 if(opt.bar)content+=controlStrip(W,H)
 if(opt.inks60){
  if(opt.only60){content='';res.XObject={}}
  content+=addPlates60(src,out,plan,outputIndex,H,res,opt.inks60,forms60)
 }
 if(plan.multi64&&opt.guide69){
  for(const r of plan.bins[outputIndex]){
   const y=H-r.y-r.h
   if(r.fold69!==r.spine69){
    content+='q 0.72 0.89 1 rg '+nums([Math.min(r.fold69,r.spine69),y,Math.abs(r.fold69-r.spine69),r.h])+' re f Q\n'
   }
   if(r.safe69!==r.spine69){
    content+='q 0.04 0.35 0.8 RG 0.7 w [4 3] 0 d '+nums([r.safe69,y])+' m '+nums([r.safe69,y+r.h])+' l S Q\n'
   }
  }
 }
 if(plan.case66){
  if(plan.fill)content='q '+nums(plan.fill.map(v=>v/100))+' k '+nums([0,0,W,H])+' re f Q\n'+content
  if(opt.guide65||plan.template)content+=caseGuide66(plan)
 }else if(plan.cover65&&opt.guide65)content+=coverGuide65(plan)
 const pg=out.addPage([0,0,W,H],0,res,mirror61(content,W,opt))
 if(plan.cover65){pg.put('TrimBox',plan.trim);pg.put('BleedBox',[0,0,W,H])}
 if(side.length===1&&!plan.shape&&!plan.bins){const rect=[mx,H-my-h,mx+w,H-my];pg.put('TrimBox',rect);pg.put('BleedBox',inset(rect,-dPlaced))}
 out.insertPage(-1,pg)
 }
 const buf=out.saveToBuffer('compress')
 try{return buf.asUint8Array().slice()}finally{buf.destroy()}
 }finally{map.destroy();out.destroy()}
}

// Actual-size rectangular nesting. Free regions are disjoint,
// so every split remains achievable with a straight cut.
export function nestStocks(src,opt,stocks){
 const {margin,gap,bleed,marks,rotate,quantities}=opt
 if(![margin,gap,bleed].every(v=>Number.isFinite(v)&&v>=0))throw Error('Enter non-negative millimetres.')
 if(marks&&(margin<10||gap<9))throw Error('For marks use at least 10 mm margin and 9 mm gap.')
 const duplex=!!opt.pair54,n=src.countPages()/(duplex?2:1)
 if(!Number.isInteger(n))throw Error('Two-sided nesting needs an even page count.')
 if(quantities.length!==n||quantities.some(n=>!Number.isSafeInteger(n)||n<0))throw Error('Enter one whole quantity per '+(duplex?'pair.':'page.'))
 const ids=quantities.flatMap((n,i)=>n?[i]:[])
 const count=quantities.reduce((a,b)=>a+b,0)
 if(!count||count>20000||ids.length>250)throw Error('Choose 1–20,000 pieces across up to 250 designs.')
 const splitInput=opt.pair54==='split'
 const fronts=ids.map(i=>duplex&&!splitInput?2*i:i)
 const backs=duplex?fronts.map(i=>i+(splitInput?n:1)):[]
 const pages=layout(src,{mode:'nest',trim:null,bleed,ids:fronts.concat(backs)})
 const designs=pages.slice(0,ids.length)
 const circle=!!opt.circle
 if(circle){
  if(marks)throw Error('Use corner dots for round stickers.')
  if(opt.dots56&&margin<7)throw Error('Use at least 7 mm margin for corner dots.')
  for(const p of pages)if(Math.abs(p.w-p.h)>.001)throw Error('Round stickers need square trim boxes. Check page '+(p.source+1)+'.')
 }
 if(duplex)designs.forEach((p,i)=>{
  const b=pages[i+ids.length]
  if(Math.abs(p.w-b.w)>.001||Math.abs(p.h-b.h)>.001)throw Error('Match trim size and orientation on pages '+(p.source+1)+' and '+(b.source+1)+'.')
 })
 const contour=!!opt.contour,cache57=new Map()
 const step=rotate?(opt.step59??180):360
 if(contour&&![360,180,90,45,30].includes(step))throw Error('Invalid rotation step.')
 // Try each direction with its opposite, plus mixed directions per row.
 const directions=Array.from({length:Math.max(1,180/step)},(_,i)=>i*step)
 if(step<180)directions.push(-1)
 if(contour){
  if(duplex||circle||marks||bleed)throw Error('Use single-sided contour mode with zero bleed.')
  if(opt.dots56&&margin<7)throw Error('Use 7 mm margin for corner dots.')
  if(!Number.isFinite(opt.offset57)||opt.offset57<0||opt.offset57>20)throw Error('Use an outward offset of 0–20 mm.')
  if(ids.length>40||count>2000)throw Error('Use up to 40 designs and 2,000 pieces for contour jobs.')
  let vertices=0
  for(const [i,p] of designs.entries()){
   p.trace=trace57(src,p,opt.offset57*pt,opt)
   vertices+=(p.trace.loops??[]).reduce((sum,a)=>sum+a.length,0)*quantities[ids[i]]
   if(vertices>1200000)throw Error('Too many cut vertices. Increase smoothing or reduce quantities.')
  }
 }
 const area=designs.reduce((a,p,i)=>a+(contour?p.trace.area:p.w*p.h)*quantities[ids[i]],0)
 const pad=(gap+2*bleed)*pt,start=(margin+bleed)*pt
 function pack(W,H,order,vertical,strategy,limit){
  const width=W*pt-2*start+pad,height=H*pt-2*start+pad
  const left=quantities.slice(),bins=[]
  let remaining=count,first=0
  while(remaining){
   if(bins.length>=limit)return null
   const free=[{x:start,y:start,w:width,h:height}],bin=[]
   while(free.length&&remaining){
    const r=free.pop()
    let best
    // Exhausted designs cannot return in later sheets of this trial.
    while(first<order.length&&!left[ids[order[first]]])first++
    for(let k=first;k<order.length;k++){
     const i=order[k]
     const p=pages[i]
     if(!left[ids[i]])continue
     for(let turn=0;turn<=(strategy?1:0);turn++){
      const w=turn?p.h:p.w,h=turn?p.w:p.h
      const dx=r.w-w-pad,dy=r.h-h-pad
      if(dx< -.001||dy< -.001)continue
      const capacity=strategy===2&&Math.floor((r.w+1e-6)/(w+pad))*Math.floor((r.h+1e-6)/(h+pad))
      const score=strategy===2?-Math.min(capacity,left[ids[i]]):Math.min(dx,dy)
      if(!best||score<best.score)best={i,w,h,dx,dy,score,rot:turn*90}
     }
     if(best)break
    }
    if(!best)continue
    const {i,w,h,dx,dy,rot}=best
    const parent=bin.length
    bin.push({i,w,h,rot,x:r.x,y:r.y,parent:r.parent,branch:r.branch,vertical:vertical?dx>dy:dx<=dy})
    remaining--;left[ids[i]]--
    const split=bin[parent].vertical
    if(dx>pad)free.push({parent,branch:"R",x:r.x+w+pad,y:r.y,w:dx,h:split?r.h:h+pad})
    if(dy>pad)free.push({parent,branch:"B",x:r.x,y:r.y+h+pad,w:split?w+pad:r.w,h:dy})
   }
   if(!bin.length)return null
   bins.push(bin)
  }
  return bins
 }
 // Stagger equal diameters. A change of diameter starts a fresh band.
 function roundPack(W,H,order,transpose){
  const width=(transpose?H:W)*pt-2*start,height=(transpose?W:H)*pt-2*start
  const bins=[]
  let bin=[],x=0,y=0,last=0,odd=false
  for(const i of order){
   const d=designs[i].w,pitch=d+pad
   if(d>width+.0001||d>height+.0001)return null
   for(let j=0;j<quantities[ids[i]];j++){
    if(last&&last!==d){
     y+=last+pad;x=0;odd=false
    }else if(x+d>width+.0001){
     odd=!odd
     x=odd?pitch/2:0
     if(x+d>width+.0001){x=0;odd=false;y+=pitch}
     else y+=pitch*Math.sqrt(3)/2
    }
    if(y+d>height+.0001){
     bins.push(bin);if(bins.length>=5000)return null
     bin=[];x=y=0;odd=false
    }
    bin.push({i,x:start+(transpose?y:x),y:start+(transpose?x:y),w:d,h:d,rot:0})
    last=d;x+=pitch
   }
  }
  bins.push(bin)
  return bins
 }
 const results=[]
 const roll=!!opt.roll
 if(roll&&duplex)throw Error('Roll nesting requires single-sided artwork.')
 for(const {name,W,H,rate} of stocks){
  if(rate!=null&&(!Number.isFinite(rate)||rate<0))throw Error('Check material prices.')
  if(opt.byCost&&rate==null)continue
  if(![W,H].every(v=>Number.isFinite(v)&&v>0&&v<=5080))throw Error('Check paper dimensions (up to 5080 mm).')
  let bins,lengths,total=Infinity
  for(const key of (contour?[p=>p.trace.h,p=>p.trace.area]:circle?[p=>p.w,p=>-p.w]:[p=>p.w*p.h,p=>Math.max(p.w,p.h)])){
   const order=designs.map((_,i)=>i).sort((a,b)=>key(pages[b])-key(pages[a]))
   for(const vertical of (contour?[true]:[true,false]))for(const strategy of (contour?directions:circle?[3,0]:rotate?[1,2,0]:[0])){
    const trial=contour?contourPack57(designs,ids,quantities,W,H,start,pad,strategy,order,cache57):strategy===3?roundPack(W,H,order,vertical):pack(W,H,order,vertical,strategy,bins&&!roll?bins.length-1:5000)
    if(trial){
     // Leave the same clearance at the trailing edge as at the feed edge.
     const sizes=roll?trial.map(bin=>Math.min(H,Math.ceil((bin.reduce((max,r)=>Math.max(max,r.y+r.h),0)+start)/pt*100-.02)/100)):null
     const used=roll?sizes.reduce((a,b)=>a+b,0):H*trial.length
     if(used<total||used===total&&trial.length<bins.length){
      bins=trial;lengths=sizes;total=used
     }
    }
    if(!roll&&bins?.length===1)break
   }
   if(!roll&&bins?.length===1)break
  }
  if(!bins)continue
  // Build detailed cut geometry only for selected placements, once per angle.
  if(contour)for(const bin of bins)for(const piece of bin){
   const {loops,turned}=designs[piece.i].trace
   if(!loops)continue
   const {rot,cos,sin,dx,dy}=piece
   if(!turned.has(rot))turned.set(rot,loops.map(loop=>loop.map(([x,y])=>
    [cos*x-sin*y-dx,sin*x+cos*y-dy])))
   piece.loops=turned.get(rot)
  }
  const paper=W*total
  const cost=rate==null?null:rate*(roll?total/1000:bins.length)
  const sheetCount=bins.length
  if(duplex){
   const mirrorX=(H>=W)!==(opt.flip54==='short')
   bins=bins.flatMap(front=>[front,front.map(r=>({...r,i:r.i+ids.length,
    x:mirrorX?W*pt-r.x-r.w:r.x,y:mirrorX?r.y:H*pt-r.y-r.h,
    rot:((mirrorX?0:180)-r.rot+360)%360}))])
  }
  results.push({name,W,H,contour,circle,roll,lengths,total,cost,pages,bins,sheetCount,duplex,sides:bins.map(b=>b.map(r=>r.i)),paper,count,usage:100*area*(circle?Math.PI/4:1)/(paper*pt*pt)})
 }
 if(!results.length&&opt.byCost)throw Error('Enter a price for at least one size that fits the artwork.')
 if(!results.length)throw Error('No layout fits within 5,000 sheets. Check trim sizes, margins and paper.')
 return results.sort((a,b)=>(opt.byCost?a.cost-b.cost:0)||a.paper-b.paper||a.bins.length-b.bins.length)
}

// Replay the packing tree on physical blocks. Each cut is measured from
// the current block's left or top edge, retaining the original orientation.
export function cutSteps54(plan){
 if(plan.contour||plan.circle)throw Error("Export circular cut paths instead.")
 const steps=[]
 for(let sheet=0;sheet<plan.sheetCount;sheet++){
  const bin=plan.bins[sheet*(plan.duplex?2:1)]
  const blocks=new Map([['root',{x:0,y:0,w:plan.W*pt,h:(plan.lengths?.[sheet]??plan.H)*pt,id:'Sheet'}]])
  let seq=0
  bin.forEach((r,index)=>{
   let block=blocks.get(index===0?'root':r.parent+r.branch)
   function cut(axis,edge,keepFar,branch){
    const size=axis==='x'?'w':'h',distance=edge-block[axis]
    if(distance< -.001||distance>block[size]+.001)throw Error('Cut outside block')
    if(distance<.001||block[size]-distance<.001)return
    const id=++seq
    const near={...block,[size]:distance,id:'N'+id}
    const far={...block,[axis]:edge,[size]:block[size]-distance,id:'F'+id}
    steps.push({sheet:sheet+1,id,block,axis,distance,near,far,piece:index+1,source:plan.pages[r.i].source+1})
    if(branch)blocks.set(index+branch,far)
    block=keepFar?far:near
   }
   const right=()=>cut('x',r.x+r.w,false,'R'),bottom=()=>cut('y',r.y+r.h,false,'B')
   if(r.vertical){right();bottom()}else{bottom();right()}
   cut('x',r.x,true);cut('y',r.y,true)
   if(steps.length&&steps.at(-1).sheet===sheet+1&&steps.at(-1).piece===index+1)steps.at(-1).finished=block.id
  })
 }
 return steps
}

// Coordinates in page points, measured from the visible top left.
function hull57(points){
 const sorted=points.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 function chain(list){
  const out=[]
  for(const p of list){
   while(out.length>=2){
    const a=out.at(-2),b=out.at(-1)
    if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break
    out.pop()
   }
   out.push(p)
  }
  out.pop();return out
 }
 return chain(sorted).concat(chain(sorted.reverse()))
}
function trace57(src,p,offset,opt){
 const page=src.loadPage(p.source)
 let pix
 try{
  const [l,t,r,b]=page.getBounds()
  if(Math.abs(r-l-p.w)>.01||Math.abs(b-t-p.h)>.01)throw Error('Use matching crop and trim boxes on page '+(p.source+1))
  const s=Math.min(4,1800/Math.max(p.w,p.h))
  pix=page.toPixmap([s,0,0,s,-l*s,-t*s],M.ColorSpace.DeviceRGB,true)
  const w=pix.getWidth(),h=pix.getHeight(),pixels=pix.getPixels(),pts=[]
  let clear=false
  for(let y=0;y<h;y++){
   let a=w,z=-1
   for(let x=0;x<w;x++){
    if(pixels[4*(y*w+x)+3]){a=Math.min(a,x);z=x}
    else clear=true
   }
   if(z>=0)for(const x of [a,z+1])for(const v of [y,y+1])pts.push([Math.min(p.w,x/s),Math.min(p.h,v/s)])
  }
  if(!clear||!pts.length)throw Error('Use artwork with a transparent background on page '+(p.source+1))
  const detail=opt.detail58?detailed58(pixels,w,h,s,p,offset,opt):null
  let path=hull57(detail?pts.concat(detail.loops.flat()):pts)
  if(offset&&!detail){
   // Circumscribed regular polygon preserves minimum outward clearance.
   const radius=offset/Math.cos(Math.PI/32)
   path=hull57(path.flatMap(([x,y])=>Array.from({length:32},(_,k)=>[x+radius*Math.cos(k*Math.PI/16),y+radius*Math.sin(k*Math.PI/16)])))
  }
  const xs=path.map(q=>q[0]),ys=path.map(q=>q[1]),dx=Math.min(...xs),dy=Math.min(...ys)
  const width=Math.max(...xs)-dx,height=Math.max(...ys)-dy
  const area=Math.abs(path.reduce((sum,[x,y],i)=>sum+x*path[(i+1)%path.length][1]-y*path[(i+1)%path.length][0],0))/2
  const step=opt.rotate?(opt.step59??180):360
  const variants=[]
  for(let rot=0;rot<360;rot+=step){
   const cos=+Math.cos(rot*Math.PI/180).toFixed(12),sin=+Math.sin(rot*Math.PI/180).toFixed(12)
   const turn=([x,y])=>[cos*x-sin*y,sin*x+cos*y]
   const points=path.map(turn),xs=points.map(q=>q[0]),ys=points.map(q=>q[1])
   const dx=Math.min(...xs),dy=Math.min(...ys)
   const local=([x,y])=>[x-dx,y-dy]
   variants.push({rot,cos,sin,dx,dy,w:Math.max(...xs)-dx,h:Math.max(...ys)-dy,
    path:points.map(local)})
  }
  return {area:detail?.area??area,w:width,h:height,variants,loops:detail?.loops,turned:new Map()}
 }finally{pix?.destroy();page.destroy()}
}
// Find the first horizontal translation separating two convex contours.
// A separating edge normal with the full requested gap is sufficient.
function separation57(a,b,gap){
 let best=a.w+gap
 for(const points of [a.path,b.path])for(let j=0;j<points.length;j++){
  const [x,y]=points[j],[u,v]=points[(j+1)%points.length]
  if(Math.abs(v-y)<1e-8)continue
  const slope=(x-u)/(v-y)
  let right=-Infinity,left=Infinity
  for(const [px,py] of a.path)right=Math.max(right,px+slope*py)
  for(const [px,py] of b.path)left=Math.min(left,px+slope*py)
  best=Math.min(best,right-left+gap*Math.hypot(1,slope))
 }
 return best
}
function contourPack57(designs,ids,quantities,W,H,start,gap,direction,order,cache){
 const bins=[],right=W*pt-start,bottom=H*pt-start
 let bin=[],row=[],y=start,height=0
 for(const i of order){
  const variants=designs[i].trace.variants.filter(v=>
   (direction<0||v.rot%180===direction)&&start+v.w<=right+.0001&&start+v.h<=bottom+.0001)
  if(!variants.length)return null
  function place(){
   let best,score=Infinity
   for(const v of variants){
    if(y+v.h>bottom+.0001)continue
    let x=row.at(-1)?.x??start
    for(const a of row){
     if(a.x+a.w+gap<=x)continue
     const key=[a.i,a.rot,i,v.rot].join(',')
     if(!cache.has(key))cache.set(key,separation57(a,v,gap))
     x=Math.max(x,a.x+cache.get(key))
    }
    if(x+v.w>right+.0001)continue
    const cost=(x+v.w-start)*Math.max(height,v.h)
    if(cost<score-.00001){score=cost;best={...v,x,y,i}}
   }
   return best
  }
  for(let n=0;n<quantities[ids[i]];n++){
   let piece=place()
   if(!piece){
    y+=height+gap;row=[];height=0
    piece=place()
    if(!piece){bins.push(bin);bin=[];y=start;piece=place()}
   }
   bin.push(piece);row.push(piece);height=Math.max(height,piece.h)
  }
 }
 bins.push(bin);return bins
}

function polygon57(piece,height,path=piece.path){
 return path.map(([x,y],j)=>nums([piece.x+x,height-piece.y-y])+(j?' l ':' m ')).join('')+'h '
}

// Generate a binary spot mask from the original design, independent of
// contour simplification. Cache the vector paths once per design and ink.
function plate60(src,p,ink){
 const {name,offset,threshold,tint}=ink
 if(!/^[A-Za-z][A-Za-z0-9_.-]{0,39}$/.test(name))throw Error('Use a short spot name starting with a letter, without spaces.')
 if(!Number.isFinite(offset)||Math.abs(offset)>3||!(threshold>=1&&threshold<=100)||!(tint>=1&&tint<=100))throw Error('Use an edge adjustment from −3 to 3 mm and percentages from 1 to 100.')
 const key=[ink.kind,offset,threshold].join(':')
 p.masks60??=new Map()
 if(p.masks60.has(key))return p.masks60.get(key)
 const page=src.loadPage(p.source)
 let pix
 try{
  const [l,t]=page.getBounds(),s=Math.min(6,2400/Math.max(p.w,p.h))
  pix=page.toPixmap([s,0,0,s,-l*s,-t*s],M.ColorSpace.DeviceRGB,true)
  const pixels=pix.getPixels(),limit=Math.ceil(255*threshold/100)
  let visible=false
  for(let j=3;j<pixels.length;j+=4){
   if(pixels[j]<limit)pixels[j]=0
   else visible=true
  }
  if(!visible)throw Error('No ink remains at this opacity threshold.')
  const {loops}=detailed58(pixels,pix.getWidth(),pix.getHeight(),s,p,offset*pt,{holes58:true,smooth58:0})
  const data=loops.map(loop=>loop.map(([x,y],j)=>nums([x,p.h-y])+(j?' l ':' m ')).join('')+'h ').join('')+'f*\n'
  if(p.masks60.size>=4)p.masks60.clear()
  p.masks60.set(key,data)
  return data
 }catch(e){throw Error(name+' · Page '+(p.source+1)+' · '+e.message)}
 finally{pix?.destroy();page.destroy()}
}
function addPlates60(src,out,plan,n,H,res,inks,forms){
 if(!plan.contour||!inks.length)throw Error('Select transparent artwork for spot output.')
 const names=inks.map(k=>k.name.toLowerCase())
 if(new Set(names).size!==names.length||names.some(k=>['none','all','cyan','magenta','yellow','black','cutcontour'].includes(k)))throw Error('Use distinct spot names that do not match process or cutting plates.')
 res.ColorSpace??={}
 res.ExtGState={OmegaOP:{Type:'ExtGState',OP:true,op:true,OPM:1}}
 let content=''
 for(const [k,ink] of inks.entries()){
  const id='OmegaInk'+k
  const alternate=ink.kind==='white'?[1,0,0,0]:[0,1,0,0]
  res.ColorSpace[id]=['Separation',ink.name,'DeviceCMYK',{FunctionType:2,Domain:[0,1],C0:[0,0,0,0],C1:alternate,N:1}]
  for(const r of plan.bins[n]){
   const page=plan.pages[r.i],ref=id+'P'+r.i
   if(!forms.has(ref)){
    const mask=plate60(src,page,ink),pad=3*pt
    forms.set(ref,out.addStream(mask,{Type:'XObject',Subtype:'Form',BBox:[-pad,-pad,page.w+pad,page.h+pad],Resources:{}}))
   }
   res.XObject[ref]=forms.get(ref)
   const {cos,sin,dx,dy}=r
   const matrix=[cos,-sin,sin,cos,r.x-dx-sin*page.h,H-r.y+dy-cos*page.h]
   const clip=(r.loops??[r.path]).map(loop=>polygon57(r,H,loop)).join('')
   content+='q '+clip+'W* n /OmegaOP gs /'+id+' cs '+(ink.tint/100).toFixed(4)+' scn '+nums(matrix)+' cm /'+ref+' Do Q\n'
  }
 }
 return content
}

// Reflect the entire finished sheet, including spot plates and registration.
function mirror61(content,width,opt){
 if(!opt.mirror61)return content
 if(!opt.contour)throw Error('Mirror requires transparent artwork.')
 return 'q -1 0 0 1 '+width.toFixed(6)+' 0 cm\n'+content+'\nQ'
}

// One folded folio per press job. Cut repeats apart before folding.
// Colour ranges are zero-based source indices. One colour page requires
// process plates for the whole form, including combined turn/tumble forms.
export function offset62(src,o){
 const colour=o.colour70
 const p=planOffset70(src,colour?{...o,inks:4}:o)
 if(colour){
  const counts=[0,0]
  p.info.forEach((v,i)=>{
   const c=Number(p.bins[i].some(r=>colour.has(r.i)))
   v.ink70=c?'CMYK':'K'
   v.index70=++counts[c]
  })
  if(counts[0]+4*counts[1]!==p.run.plates)throw Error('Check form plate counts.')
  p.counts70=counts
 }
 return p
}
// A K form needs one plate. Each process form adds three more.
// Count impressions at each section's own repeat yield before aggregation.
function process71(o,plates,forms,passes){
 return o.colour70?(plates-forms)/3*passes:0
}
function estimate71(o,stock,plates,impressions,cmyk){
 const rates=o.rates63,k=o.colour70?impressions-cmyk:0
 if(!rates)return {cmyk,k,costs:null,total:null}
 const kRate=o.black71??rates[2]
 const costs=[stock*rates[0],plates*rates[1],((impressions-k)*rates[2]+k*kRate)/1000]
 return {cmyk,k,costs,total:Math.round(costs.reduce((a,b)=>a+b,0)*100)/100}
}
function planOffset70(src,o,comparison=null){
 const count=src.countPages()
 if(o.colour70){
  for(const i of o.colour70)if(!Number.isInteger(i)||i<0||i>=count)throw Error('Check colour page numbers.')
 }
 if(o.colour70&&o.black71!=null&&(!Number.isFinite(o.black71)||o.black71<0||o.black71>1e8))
  throw Error('Check the black press rate.')
 const {W,H,margin,gutter,bleed,marks,copies,inks,setup,limit,method,rtl}=o
 if(![W,H].every(v=>Number.isFinite(v)&&v>0&&v<=5080)||![margin,gutter,bleed].every(v=>Number.isFinite(v)&&v>=0))throw Error('Check sheet and clearance dimensions.')
 if(![copies,inks,setup,limit].every(Number.isSafeInteger)||copies<1||copies>1e7||inks<1||inks>16||setup<0||setup>100000||limit%4||limit<0||limit>32)throw Error('Check run size, inks and section length.')
 if(margin<bleed+(marks?8:0)||gutter<2*bleed+(marks?9:0))throw Error('Increase margin or gap for bleed and marks.')
 // A comparison owns its own geometry. It returns before creep can
 // mutate the outer boxes or any press-form placements are generated.
 const pages=comparison?.pages??layout(src,{mode:'nest',trim:null,bleed})
 if(comparison)comparison.pages=pages
 const {w,h}=pages[0],n=pages.length
 if(pages.some(p=>Math.abs(p.w-w)>.01||Math.abs(p.h-h)>.01))throw Error('Use matching trim sizes and page orientations for folded work.')
 const gap=gutter*pt,cols=Math.floor(((W-2*margin)*pt+gap+.001)/(2*w+gap)),rows=Math.floor(((H-2*margin)*pt+gap+.001)/(h+gap))
 const folios=Math.ceil(n/4),sections=limit?Math.ceil(folios/(limit/4)):1
 const {caliper63=0,factor63=1,safe63=0,rates63=null}=o
 if(![caliper63,factor63,safe63].every(v=>Number.isFinite(v)&&v>=0)||caliper63>2||factor63>2||safe63*pt>=w)
  throw Error('Check thickness, creep factor and spine clearance.')
 const peak63=(Math.ceil(folios/sections)-1)*caliper63*factor63
 if((peak63+safe63)*pt>=w||peak63>10)throw Error('Excessive creep. Check stock or use smaller sections.')
 if(rates63&&(!Array.isArray(rates63)||rates63.length!==3||!rates63.every(v=>Number.isFinite(v)&&v>=0&&v<=1e8)))
  throw Error('Enter all three rates. Use zero for costs you want to exclude.')
 if(o.scheme64)return multi64(pages,o,!!comparison)
 let short63=false
 let separate70=0,combined70=0
 if(o.colour70){
  let first=0
  for(let sig=1;sig<=sections;sig++){
   const size=4*(Math.floor(folios/sections)+(sig<=folios%sections?1:0))
   for(let f=0;f<size/4;f++){
    const a=first+2*f,b=first+size-1-2*f
    const front=o.colour70.has(a)||o.colour70.has(b)
    const back=o.colour70.has(a+1)||o.colour70.has(b-1)
    separate70+=(front?4:1)+(back?4:1)
    combined70+=front||back?4:1
   }
   first+=size
  }
 }
 const alternatives=['sheetwise','turn','tumble'].map(key=>{
  const across=key==='turn'?cols-cols%2:cols,down=key==='tumble'?rows-rows%2:rows
  if(across<=0||down<=0)return null
  const yieldPerSheet=across*down,passes=Math.ceil(copies/yieldPerSheet)
  const forms=folios*(key==='sheetwise'?2:1)
  const plates=o.colour70?(key==='sheetwise'?separate70:combined70):forms*inks,net=folios*passes,stock=net+forms*setup,impressions=2*net
  const cmyk=process71(o,plates,forms,passes*(key==='sheetwise'?1:2))
  return {key,across,down,yieldPerSheet,passes,forms,plates,net,stock,impressions,...estimate71(o,stock,plates,impressions,cmyk)}
 }).filter(Boolean)
 if(rates63)alternatives.sort((a,b)=>a.total-b.total||a.stock-b.stock)
 const run=alternatives.find(a=>a.key===method)
 if(!run)throw Error(method==='turn'?'Work-and-turn needs two spreads across. Increase width or use sheetwise.':method==='tumble'?'Work-and-tumble needs two spreads down. Increase height or use sheetwise.':'No spread fits. Increase sheet size or swap width and height.')
 if(run.yieldPerSheet*folios>100000)throw Error('Too many placements. Use a smaller sheet or split the job.')
 if(comparison)return {run,blanks:folios*4-n}
 const {across,down}=run
 const left=(W*pt-across*(2*w+gap)+gap)/2,top=(H*pt-down*(h+gap)+gap)/2
 const bins=[],info=[],duplex=method==='sheetwise'
 let start=0
 for(let sig=1;sig<=sections;sig++){
  const size=4*(Math.floor(folios/sections)+(sig<=folios%sections?1:0))
  for(let f=0;f<size/4;f++){
   const creep=f*caliper63*factor63
   const near=start+2*f,far=start+size-1-2*f
   const front=[far,near],back=[near+1,far-1]
   if(rtl){front.reverse();back.reverse()}
   // Keep trim and marks fixed. Allow additional source image at the fore-edge.
   if(creep)for(const pair of [front,back])pair.forEach((id,j)=>{
    if(id>=n)return
    const p=pages[id],o=src.findPage(p.source),crop=box(o,'CropBox',box(o,'MediaBox'))
    const [a,,c]=p.matrix
    const sign=j?1:-1
    const index=a? (a*sign>0?2:0):(c*sign>0?3:1)
    const extra=creep*pt,dir=index<2?-1:1
    const available=Math.max(0,(crop[index]-p.outer[index])*dir)
    if(available+.001<extra)short63=true
    p.outer[index]+=dir*Math.min(extra,available)
   })
   for(let face=0;face<(duplex?2:1);face++){
    const bin=[]
    for(let row=0;row<down;row++)for(let col=0;col<across;col++){
     const inverted=method==='tumble'&&row>=down/2
     const reverse=!!face||inverted||(method==='turn'&&col>=across/2)
     const pair=inverted?[...back].reverse():reverse?back:front
     pair.forEach((id,j)=>bin.push({i:id<n?id:-1,x:left+col*(2*w+gap)+j*w,y:top+row*(h+gap),w,h,rot:inverted?180:0,shift63:(j?-1:1)*creep*pt,reverse}))
    }
    bins.push(bin)
    info.push({sig,creep,first:start+1,last:Math.min(start+size,n),folio:f+1,folds:size/4,front,back,face:duplex?(face?'Back':'Front'):'Both'})
   }
  }
  start+=size
 }
 return {offset62:true,peak63,short63,pages,W,H,duplex,bins,sides:bins.map(b=>b.map(r=>r.i)),info,run,alternatives,sections,blanks:folios*4-n,sheetCount:folios}
}

// Start with front face up. Each moving half lands on top in reverse
// stack order. Flipping over a horizontal crease also reverses the head.
export function fold64(size,rtl=false){
 const steps={4:'L',8:'TL',16:'RTL',32:'TRTL'}[size]
 if(!steps)throw Error('Choose a 4, 8, 16 or 32 page signature.')
 const cols=size<=8?2:4,rows=size/(2*cols)
 let grid=Array.from({length:rows},(_,y)=>Array.from({length:cols},(_,x)=>[{x,y,back:false,down:false}]))
 const names=[]
 for(let step of steps){
  if(rtl&&step!=='T')step=step==='R'?'L':'R'
  names.push({T:'Top down',R:'Right to left',L:'Left to right'}[step])
  const h=grid.length,w=grid[0].length
  grid=Array.from({length:step==='T'?h/2:h},(_,y)=>
   Array.from({length:step==='T'?w:w/2},(_,x)=>{
    const a=step==='T'?h/2+y:y,b=step==='L'?w/2+x:x
    const moving=grid[step==='T'?h-1-a:a][step==='T'?b:w-1-b]
    return moving.slice().reverse().map(v=>({...v,back:!v.back,down:step==='T'?!v.down:v.down})).concat(grid[a][b])
   }))
 }
 const front=[],back=[]
 grid[0][0].forEach(({x,y,back:reverse,down},j)=>{
  const sign=down?-1:1
  front[y*cols+x]=sign*(2*j+1+Number(reverse))
  back[y*cols+cols-1-x]=sign*(2*j+2-Number(reverse))
 })
 return {cols,rows,front,back,names}
}

function multi64(pages,o,summaryOnly=false){
 const {W,H,margin,gutter,bleed,copies,inks,setup,rtl,rates63}=o
 const {w,h}=pages[0],gap=gutter*pt,n=pages.length
 if(o.method!=='sheetwise'||o.caliper63)throw Error('Multi-fold uses sheetwise forms without creep.')
 const mill=(o.mill69??0)*pt,inset=(o.inset69??0)*pt
 if(![mill,inset].every(v=>Number.isFinite(v)&&v>=0&&v<w))
  throw Error('Enter non-negative milling and safe inset values smaller than the page width.')
 const pitch=w+mill
 const alternatives=[],types=[]
 function plates70(type,start){
  if(!o.colour70)return inks*2
  return ['front','back'].reduce((sum,face)=>sum+(type.fold[face].some(v=>o.colour70.has(start+Math.abs(v)-1))?4:1),0)
 }
 function totals(net,sections,plates,cmyk){
  const forms=2*sections,stock=net+setup*forms,impressions=net*2
  return {sections,forms,net,stock,plates,impressions,...estimate71(o,stock,plates,impressions,cmyk)}
 }
 const rank=(a,b)=>(rates63?(a.stock-b.stock)*rates63[0]+(a.plates-b.plates)*rates63[1]+a.costs[2]-b.costs[2]:0)||a.stock-b.stock||a.plates-b.plates||a.blanks-b.blanks
 for(const size of [32,16,8,4]){
  const fold=fold64(size,rtl),width=pitch*fold.cols,height=h*fold.rows
  const across=Math.floor(((W-2*margin)*pt+gap+.001)/(width+gap))
  const down=Math.floor(((H-2*margin)*pt+gap+.001)/(height+gap))
  if(across<1||down<1)continue
  const yieldPerSheet=across*down,passes=Math.ceil(copies/yieldPerSheet),sections=Math.ceil(n/size)
  const type={size,fold,width,height,across,down,yieldPerSheet,passes}
  types.push(type)
  let plates=0
  for(let start=0;start<n;start+=size)plates+=plates70(type,start)
  alternatives.push({key:size+'pp',...type,...totals(passes*sections,sections,plates,process71(o,plates,sections*2,passes)),blanks:sections*size-n})
 }
 if(!types.length)throw Error('Signature does not fit. Swap sheet dimensions or increase the sheet size.')
 // Each additional section has independent forms and make-ready. Keep a
 // predecessor per four-page block, then gather larger sections first.
 const blocks=Math.ceil(n/4),best=[{net:0,sections:0,plates:0,cmyk:0}]
 for(let i=1;i<=blocks;i++){
  for(const type of types){
   const prev=best[i-type.size/4]
   if(!prev)continue
   const added=plates70(type,i*4-type.size)
   const cmyk=prev.cmyk+process71(o,added,2,type.passes)
   const option={...totals(prev.net+type.passes,prev.sections+1,prev.plates+added,cmyk),type,blanks:blocks*4-n}
   if(!best[i]||rank(option,best[i])<0)best[i]=option
  }
 }
 const parts=[]
 for(let i=blocks;i>0;){
  const {type}=best[i]
  parts.push(type)
  i-=type.size/4
 }
 // Preserve the costed page boundaries when colour varies by section.
 if(o.colour70)parts.reverse()
 else parts.sort((a,b)=>b.size-a.size)
 const summary=types.map(t=>[t,parts.filter(v=>v===t).length]).filter(([,count])=>count)
 const mix=summary.length===1?alternatives.find(a=>a.size===parts[0].size):
  {...best[blocks],key:'mixed',parts,label:summary.map(([t,count])=>count+' × '+t.size+'pp').join(' + ')}
 if(mix.parts)alternatives.push(mix)
 alternatives.sort(rank)
 const run=o.scheme64==='auto'?alternatives[0]:o.scheme64==='mixed'?mix:alternatives.find(r=>r.key===o.scheme64)
 if(!run)throw Error('Signature does not fit. Try Auto, swap sheet dimensions or increase the sheet size.')
 const {sections}=run,sequence=run.parts||Array(sections).fill(run)
 if(sequence.reduce((sum,t)=>sum+t.yieldPerSheet*t.size,0)>200000)throw Error('Too many placements. Split this job.')
 if(summaryOnly)return {run,blanks:run.blanks}
 const bins=[],info=[],d=bleed*pt
 let start=0
 for(const [k,section] of sequence.entries()){
  const {size,fold,width,height,across,down}=section
  const left=(W*pt-across*(width+gap)+gap)/2,top=(H*pt-down*(height+gap)+gap)/2
  for(const face of ['front','back']){
   const bin=[]
   for(let r=0;r<down;r++)for(let c=0;c<across;c++){
    const X=left+c*(width+gap),Y=top+r*(height+gap)
    fold[face].forEach((v,index)=>{
     const id=start+Math.abs(v)-1,j=index%fold.cols,l=Math.floor(index/fold.cols)
     // Final spine folds pair columns 0/1 and 2/3 on either face.
     const x=X+j*pitch+(j%2?mill:0),y=Y+l*h
     const edge=j%2?x:x+w,dir=j%2?-1:1
     const dl=j?0:d,dr=j===fold.cols-1?d:0,dt=l?0:d,db=l===fold.rows-1?d:0
     bin.push({i:id<n?id:-1,x,y,w,h,rot:v<0?180:0,
      spine69:edge,fold69:edge+dir*mill,safe69:edge-dir*inset,
      clip64:[x-dl,H*pt-y-h-db,w+dl+dr,h+dt+db],
      trim64:index===0?[X,H*pt-Y-height,width,height]:null})
    })
   }
   bins.push(bin)
   info.push({sig:k+1,section,first:start+1,last:Math.min(n,start+size),folio:1,folds:1,creep:0,face:face==='front'?'Front':'Back'})
  }
  start+=size
 }
 return {offset62:true,multi64:true,peak63:0,pages,W,H,duplex:true,bins,sides:bins.map(b=>b.map(r=>r.i)),info,run,alternatives,sections,blanks:run.blanks,sheetCount:sections}
}

// Outside wrap only. All source art stays at its original scale.
export function cover65(src,o){
 const {front,back,spinePage,interior,caliper,glue,measured,hinge,bleed,rtl,wrap}=o
 if(![hinge,bleed].every(v=>Number.isFinite(v)&&v>=0))throw Error('Enter non-negative hinge and bleed dimensions.')
 if(measured==null&&(!Number.isSafeInteger(interior)||interior<1||interior>100000||!Number.isFinite(caliper)||caliper<=0||!Number.isFinite(glue)||glue<0))throw Error('Enter final interior page count, sheet thickness and glue allowance.')
 const spine=measured??(Math.ceil(interior/2)*caliper+glue)
 if(!Number.isFinite(spine)||spine<=0||spine>300)throw Error('Check spine width (up to 300 mm).')
 const ids=wrap?[front]:[front,back,...(spinePage==null?[]:[spinePage])]
 if(ids.some(i=>!Number.isInteger(i)||i<1||i>src.countPages()))throw Error('Choose valid source page numbers.')
 if(new Set(ids).size!==ids.length)throw Error('Choose distinct cover and spine pages.')
 const pages=layout(src,{mode:'nest',ids:ids.map(i=>i-1),trim:null,bleed:0})
 const s=spine*pt,d=bleed*pt,h=pages[0].h,w=wrap?(pages[0].w-s)/2:pages[0].w
 if(w<=0||hinge*pt>=w)throw Error('Check hinge and spine against cover width.')
 if(!wrap&&(Math.abs(pages[1].w-w)>.01||Math.abs(pages[1].h-h)>.01))throw Error('Match front and back trim sizes and orientation.')
 if(pages[2]&&(Math.abs(pages[2].w-s)>.01||Math.abs(pages[2].h-h)>.01))throw Error('Spine artwork must match '+spine.toFixed(3)+' × '+(h/pt).toFixed(3)+' mm.')
 const width=2*w+s+2*d,height=h+2*d
 if(Math.max(width,height)>5080*pt)throw Error('Cover exceeds 5080 mm.')
 const bin=[]
 function panel(i,x,left,right){
  const p=pages[i],page=src.findPage(p.source),crop=box(page,'CropBox',box(page,'MediaBox'))
  const [a,,c]=p.matrix
  // Extend only exposed edges, mapping visible directions into PDF coordinates.
  const allowances=[-a,-c,a,c].map(v=>v===0?d:v<0?left:right)
  p.outer=p.cut.map((v,k)=>v+(k<2?-1:1)*allowances[k])
  if(!inside(p.outer,crop))throw Error('Page '+(p.source+1)+' needs more source bleed outside TrimBox. Reduce bleed or supply extended art.')
  bin.push({i,x,y:d,w:p.w,h:p.h,rot:0,clip64:[x-left,0,p.w+left+right,height]})
 }
 if(wrap)panel(0,d,d,d)
 else{
  panel(rtl?0:1,d,d,0)
  if(pages[2])panel(2,d+w,0,0)
  panel(rtl?1:0,d+w+s,0,d)
 }
 return {cover65:true,pages,bins:[bin],sides:[bin.map(r=>r.i)],W:width/pt,H:height/pt,sheetCount:1,
  spine,panel:w/pt,trim:[d,d,width-d,height-d],scores:[d+w-hinge*pt,d+w,d+w+s,d+w+s+hinge*pt],
  blank:!wrap&&!pages[2],order:wrap?'Existing wrap':rtl?'Front · Spine · Back':'Back · Spine · Front'}
}
function coverGuide65(plan){
 const [x,y,r,t]=plan.trim
 let lines='q 0.6 w 0 1 0 0 K '+nums([x,y,r-x,t-y])+' re S\n'
 for(const [i,a] of plan.scores.entries()){
  if((i===0||i===3)&&plan.scores[0]===plan.scores[1])continue
  lines+=(i===0||i===3?'1 0 0 0 K [4 3] 0 d ':'0 1 0 0 K [] 0 d ')+nums([a,y])+' m '+nums([a,t])+' l S\n'
 }
 return lines+'Q\n'
}

// Case dimensions in mm. Turn-ins belong inside TrimBox. Press bleed is extra.
export function case66(src,o){
 const {blockW,blockH,board,joint,square,turn,bleed,interior,caliper,glue,measured,front,back,spinePage,rtl,wrap,template}=o
 if(![blockW,blockH,board,joint,square,turn,bleed].every(Number.isFinite)||
    Math.min(blockW,blockH,board,joint)<=0||Math.min(square,bleed)<0||turn<=board||joint>=blockW+square)
  throw Error('Check block size, board and joint. Turn-in must exceed board thickness.')
 if(measured==null&&(!Number.isSafeInteger(interior)||interior<1||interior>100000||!(caliper>0)||!Number.isFinite(glue)||glue<0))throw Error('Enter the final interior count, paper thickness and glue allowance.')
 const block=measured??Math.ceil(interior/2)*caliper+glue
 if(!Number.isFinite(block)||block<=0||block>300)throw Error('Check the book block thickness.')
 const geometry=hardcoverCaseGeometry({spineMm:block,trimWMm:blockW,trimHMm:blockH,overhangMm:square,boardMm:board,jointMm:joint,turnInMm:turn,hollowBack:o.hollow})
 const panel=geometry.boardWMm,height=geometry.boardHMm,spine=o.strip??geometry.caseSpineMm
 if(!Number.isFinite(spine)||spine<=0||spine>350||Math.min(panel,height)<=0)throw Error('Check the case spine and board dimensions.')
 const start=bleed+turn,L=start+panel,R=L+joint,end=R+spine,right=end+joint
 const W=right+panel+start,H=height+2*start
 if(Math.max(W,H)>5080)throw Error('Case exceeds 5080 mm.')
 const ids=template?[]:wrap?[front]:[front,back,...(spinePage==null?[]:[spinePage])]
 if(ids.some(i=>!Number.isInteger(i)||i<1||i>src.countPages())||new Set(ids).size!==ids.length)throw Error('Choose distinct, valid artwork page numbers.')
 const pages=template?[]:layout(src,{mode:'nest',ids:ids.map(i=>i-1),trim:null,bleed:wrap?bleed:0})
 const bin=[]
 function add(i,x,y,w,h){
  const p=pages[i]
  if(Math.abs(p.w-w*pt)>.06||Math.abs(p.h-h*pt)>.06)
   throw Error('Page '+ids[i]+' needs a trim size of '+w.toFixed(3)+' × '+h.toFixed(3)+' mm. Check the assembly template.')
  bin.push({i,x:x*pt,y:y*pt,w:p.w,h:p.h,rot:0})
 }
 if(!template){
  if(wrap)add(0,bleed,bleed,W-2*bleed,H-2*bleed)
  else{
   add(rtl?0:1,start,start,panel,height)
   add(rtl?1:0,right,start,panel,height)
   if(pages[2])add(2,R,start,spine,height)
  }
 }
 if(!template&&!wrap&&(!Array.isArray(o.fill)||o.fill.length!==4||o.fill.some(v=>!Number.isFinite(v)||v<0||v>100)))throw Error('Enter CMYK percentages between 0 and 100.')
 return {cover65:true,case66:true,template,block,spine,panel,height,W,H,pages,bins:[bin],sides:[bin.map(r=>r.i)],sheetCount:1,
  trim:[bleed,bleed,W-bleed,H-bleed].map(v=>v*pt),edges:[start,L,R,end,right,W-start],start,
  fill:template||wrap?null:o.fill,order:template?'Hardcover template':wrap?'Existing case wrap':rtl?'Front · Joint · Spine · Joint · Back':'Back · Joint · Spine · Joint · Front'}
}
function caseGuide66(plan){
 const [x,y,r,t]=plan.trim
 let s='q 0.7 w 0 1 0 0 K '+nums([x,y,r-x,t-y])+' re S\n'
 for(const j of [0,2,4]){
  const left=plan.edges[j],width=plan.edges[j+1]-left
  s+=(j===2?'0 1 0 0 K ':'1 0 0 0 K ')+nums([left*pt,plan.start*pt,width*pt,plan.height*pt])+' re S\n'
 }
 s+='[4 3] 0 d 1 0 0 0 K '
 for(const a of plan.edges)s+=nums([a*pt,y])+' m '+nums([a*pt,t])+' l S\n'
 for(const b of [plan.start,plan.H-plan.start])s+=nums([x,b*pt])+' m '+nums([r,b*pt])+' l S\n'
 return s+'Q\n'
}

// Keep only the run summary for each sheet, so the preview stays independent.
export function stocks72(src,opt,extra,rotate){
 const rows=[],seen=new Map(),comparison={}
 const active={W:opt.W,H:opt.H,price:opt.rates63?.[0]}
 for(const [index,sheet] of [active,...extra].entries()){
  const {price}=sheet
  if(![sheet.W,sheet.H].every(x=>Number.isFinite(x)&&x>0&&x<=5080))
   throw Error('Enter a width and height in mm for each sheet.')
  if(opt.rates63&&(!Number.isFinite(price)||price<0||price>1e8))
   throw Error('Enter a valid price for each sheet.')
  for(const turned of rotate?[false,true]:[false]){
   const [W,H]=turned?[sheet.H,sheet.W]:[sheet.W,sheet.H]
   const key=W+'x'+H
   if(seen.has(key)){
    if(seen.get(key)!==price)throw Error('Use one price per sheet size.')
    continue
   }
   seen.set(key,price)
   const row={W,H,index,price,turned}
   rows.push(row)
   try{
    const rates63=opt.rates63?[price,...opt.rates63.slice(1)]:null
    const {run,blanks}=planOffset70(src,{...opt,W,H,rates63,inks:opt.colour70?4:opt.inks},comparison)
    Object.assign(row,{layout:run.label||run.key,blanks,stock:run.stock,area:W*H*run.stock/1e6,
     plates:run.plates,cmyk:run.cmyk,k:run.k,impressions:run.impressions,total:run.total})
   }catch(e){row.error=e.message}
  }
 }
 return rows.sort((a,b)=>Number(!!a.error)-Number(!!b.error)||a.total-b.total||a.area-b.area||a.stock-b.stock)
}
