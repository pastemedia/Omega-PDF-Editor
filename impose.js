// SPDX-License-Identifier: AGPL-3.0-or-later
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
export function cutGuides(opt,plan){
 const d=new M.PDFDocument(),H=opt.H*pt
 try{
  const res={ColorSpace:{Cut:['Separation','CutContour','DeviceCMYK',{FunctionType:2,Domain:[0,1],C0:[0,0,0,0],C1:[0,1,0,0],N:1}]}}
  for(const side of plan.sides){
   let path='q /Cut CS 1 SCN 0.25 w\n'
   side.forEach((_,j)=>{path+=outline(...placement(plan,j,H),plan.w,plan.h,plan.shape==='oval')+'S\n'})
   d.insertPage(-1,d.addPage([0,0,opt.W*pt,H],0,res,path+'Q'))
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
 const o=src.findPage(ids[i]),media=box(o,'MediaBox'),crop=box(o,'CropBox',media)
 if(!media||!inside(crop,media))throw Error('Check page '+(ids[i]+1)+' media and crop boxes.')
 if(o.get('UserUnit').asNumber()&&o.get('UserUnit').asNumber()!==1)throw Error('Nonstandard UserUnit on page '+(i+1))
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
 if(!labels&&mixed&&!opt.scaleToFit&&!(offset%180&&Math.abs(h-pages[0].w)<=.05&&Math.abs(w-pages[0].h)<=.05))throw Error('Mixed trim sizes. Check page '+(ids[i]+1)+'.')
 pages.push({w,h,cut,outer,matrix,source:ids[i],offset,mixed})
 }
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
 const cache=new Map()
 const W=opt.W*pt,H=opt.H*pt,d=opt.bleed*pt
 const dPlaced=plan.scale&&plan.scale!==1?d*plan.scale:d
 const intents=src.getTrailer().get('Root','OutputIntents')
 if(opt.profile){
 const icc=out.addStream(opt.profile.bytes,{N:4,Alternate:'DeviceCMYK'})
 out.getTrailer().get('Root').put('OutputIntents',[{Type:'OutputIntent',S:'GTS_PDFX',OutputConditionIdentifier:out.newString('Custom'),Info:out.newString(opt.profile.name),DestOutputProfile:icc}])
 }else if(!intents.isNull())out.getTrailer().get('Root').put('OutputIntents',map.graftObject(intents))
 for(const outputIndex of selected??sides.keys()){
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
 side.forEach((i,j)=>{
 let [x,y]=placement(plan,j,H)
 x+=shiftX;y-=shiftY
 const creepDelta=book&&plan.creepPt?(plan.creepMode==='split'?(creepDepth-0.5)*plan.creepPt:creepShift):0
 if(book&&creepDelta&&plan.creepMode!=='scale'){
  x+=j===0?creepDelta:-creepDelta
 }
 if(marks)cuts+=marksFor(x,y,w,h,dPlaced,book,j)
 if(!pages[i])return
 const {matrix,outer}=pages[i]
 const [a,b,c,e,tx,ty]=matrix
 const rot=(placedAngle(plan,pages[i])+(opt.paired&&isBack?plan.backTurn:0))%360,sideways=rot%180===90
 let m=rot===90?[b,-a,e,-c,ty,pages[i].w-tx]:rot===180?[-a,-b,-c,-e,pages[i].w-tx,pages[i].h-ty]:rot===270?[-b,a,-e,c,pages[i].h-ty,tx]:matrix.slice()
 if(plan.shape){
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
 m[4]+=x;m[5]+=y
 if(!cache.has(i))cache.set(i,form(out,map,src.findPage(pages[i].source),outer))
 res.XObject['P'+j]=cache.get(i)
 // §8 & §9.2 Asymmetric bleed clipping: 0 bleed at spine butt-join, full bleed on outer edges
 const clip=plan.shape
  ?outline(x-d,y-d,w+2*d,h+2*d,plan.shape==='oval')+'W n '
  :book
   ?nums(j===0?[x-dPlaced,y-dPlaced,w+dPlaced,h+2*dPlaced]:[x,y-dPlaced,w+dPlaced,h+2*dPlaced])+' re W n '
   :''
 content+='q '+clip+nums(m)+' cm /P'+j+' Do Q\n'
 })
 if(isBack&&plan.duplexShort&&!opt.paired)content+='Q\n'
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
 content+='q /Register CS 1 SCN 0.25 w\n'+cuts+target(3*pt,(H+((opt.grip||0)-(opt.bar?9:0))*pt)/2)+target(W-3*pt,(H+((opt.grip||0)-(opt.bar?9:0))*pt)/2)+'Q\n'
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
 if(plan.dots?.length){
  content+='q 0 0 0 1 k\n'
  for(const {x,y,r} of plan.dots)content+=outline(x-r,y-r,2*r,2*r,true)+'f\n'
  content+='Q\n'
 }
 if(opt.bar)content+=controlStrip(W,H)
 const pg=out.addPage([0,0,W,H],0,res,content)
 if(side.length===1&&!plan.shape){const rect=[mx,H-my-h,mx+w,H-my];pg.put('TrimBox',rect);pg.put('BleedBox',inset(rect,-dPlaced))}
 out.insertPage(-1,pg)
 }
 const buf=out.saveToBuffer('compress')
 try{return buf.asUint8Array().slice()}finally{buf.destroy()}
 }finally{map.destroy();out.destroy()}
}
