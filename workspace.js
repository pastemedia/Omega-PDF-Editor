// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
import {openInput} from './import.js'
const $=id=>document.getElementById(id)

const shapes={
 folder:'M3 7V5a1.5 1.5 0 0 1 1.5-1.5h5l2 2.5h8A1.5 1.5 0 0 1 21 7.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z M3 9.5h18',
 clock:'M3 12a9 9 0 1 0 2.6-6.4 M3 4v5h5 M12 7v5l3.2 2',
 grid:'M4 4h6.5v6.5H4z M13.5 4H20v6.5h-6.5z M4 13.5h6.5V20H4z M13.5 13.5H20V20h-6.5z',
 pages:'M8 3.5h11A1.5 1.5 0 0 1 20.5 5v12a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 17V5A1.5 1.5 0 0 1 8 3.5z M4 7.5v12A1.5 1.5 0 0 0 5.5 21H16',
 print:'M6.5 8V3.5h11V8 M6.5 17H4a1.5 1.5 0 0 1-1.5-1.5v-6A1.5 1.5 0 0 1 4 8h16a1.5 1.5 0 0 1 1.5 1.5v6A1.5 1.5 0 0 1 20 17h-2.5 M6.5 14h11v6.5h-11z M17 11h.01',
 save:'M12 3.5v11.5 M7.5 10.5 12 15l4.5-4.5 M4 16.5v2A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-2',
 fit:'M3.5 9V5A1.5 1.5 0 0 1 5 3.5h4 M15 3.5h4A1.5 1.5 0 0 1 20.5 5v4 M20.5 15v4a1.5 1.5 0 0 1-1.5 1.5h-4 M9 20.5H5A1.5 1.5 0 0 1 3.5 19v-4 M8.5 8.5h7v7h-7z',
 fitWidth:'M3.5 5v14 M20.5 5v14 M7 12h10 M9.8 9.2 7 12l2.8 2.8 M14.2 9.2 17 12l-2.8 2.8',
 hand:'M18 11V7.5a1.5 1.5 0 0 0-3 0V11 M15 10V5.5a1.5 1.5 0 0 0-3 0V10 M12 10V6.5a1.5 1.5 0 0 0-3 0V12.5l-1.8-1.8a1.5 1.5 0 0 0-2.1 2.1l4.2 4.7A5 5 0 0 0 13 19.5h2a4.5 4.5 0 0 0 4.5-4.5v-4a1.5 1.5 0 0 0-1.5-1.5',
 moon:'M20.2 14.4A8.4 8.4 0 0 1 9.6 3.8a8.4 8.4 0 1 0 10.6 10.6Z',
 expand:'M15 3.5h5.5V9 M9 3.5H3.5V9 M3.5 15v5.5H9 M20.5 15v5.5H15 M14.5 9.5l6-6 M3.5 3.5l6 6 M3.5 20.5l6-6 M20.5 20.5l-6-6',
 find:'M16.5 10.5a6 6 0 1 1-12 0 6 6 0 0 1 12 0 M15 15l5.5 5.5',
 searchDoc:'M14 2.5H6.5A1.5 1.5 0 0 0 5 4v16a1.5 1.5 0 0 0 1.5 1.5h6 M14 2.5v5h5 M17.2 18.7a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6Z M19.4 19.4l2.1 2.1',
 keyboard:'M7.5 7.5a2 2 0 1 1 2 2h-2v-2Zm9 0a2 2 0 1 0-2 2h2v-2Zm-9 9a2 2 0 1 0 2-2h-2v2Zm9 0a2 2 0 1 1-2-2h2v2ZM9.5 9.5h5v5h-5z',
 edit:'M4 16.5 16.8 3.7a1.5 1.5 0 0 1 2.1 0l1.4 1.4a1.5 1.5 0 0 1 0 2.1L7.5 20 3.5 20.5z M14.5 6l3.5 3.5',
 note:'M4 4.5h16A1.5 1.5 0 0 1 21.5 6v10a1.5 1.5 0 0 1-1.5 1.5H9l-5 3.5V6A1.5 1.5 0 0 1 4 4.5z M8 9.5h8 M8 13h5',
 label:'M3.5 4h9.5l7.8 7.8a1.5 1.5 0 0 1 0 2.1l-6.9 6.9a1.5 1.5 0 0 1-2.1 0L4 13z M9.5 9a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0',
 ink:'M12 2.5C9 7.3 5.5 10.2 5.5 14a6.5 6.5 0 0 0 13 0c0-3.8-3.5-6.7-6.5-11.5z M9.2 14.2a2.8 2.8 0 0 0 2.8 2.8',
 check:'M12 3 4.5 5.8v5.8c0 4.8 4.6 7.8 7.5 8.9 2.9-1.1 7.5-4.1 7.5-8.9V5.8z M8.5 12l2.5 2.6 4.8-5.2',
 layout:'M3.5 4.5A1.5 1.5 0 0 1 5 3h14a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 19 21H5a1.5 1.5 0 0 1-1.5-1.5z M12 3v18 M3.5 12h17',
 toolbox:'M8.5 6.5V4.8A1.3 1.3 0 0 1 9.8 3.5h4.4a1.3 1.3 0 0 1 1.3 1.3v1.7 M3.5 7.5h17A1.5 1.5 0 0 1 22 9v10a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 19V9a1.5 1.5 0 0 1 1.5-1.5z M2 12.5h20 M10 12.5v2h4v-2',
 sparkles:'M11.5 3l1.8 4.4 4.4 1.8-4.4 1.8-1.8 4.4-1.8-4.4-4.4-1.8 4.4-1.8z M18.5 14.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z',
 infoCircle:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 16v-4.2 M12 8.2h.01',
 merge:'M4 3.5h10.5v5 M4 3.5v12.5h4 M9.5 9.5H20V21H9.5z M12.2 15.2h5.1 M14.75 12.65v5.1',
 file:'M5.5 2.5h8.5l5 5V20a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 20V4a1.5 1.5 0 0 1 1.5-1.5z M13.5 2.5V8H19 M8.5 12.5h7 M8.5 16h4.5',
 blankPage:'M5.5 2.5h8.5l5 5V20a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 20V4a1.5 1.5 0 0 1 1.5-1.5z M13.5 2.5V8H19 M11.5 11.5v5.5 M8.75 14.25h5.5',
 copy:'M8.5 8h10A1.5 1.5 0 0 1 20 9.5v10a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 7 19.5v-10A1.5 1.5 0 0 1 8.5 8z M4.5 16H4V4.5A1.5 1.5 0 0 1 5.5 3H15v1',
 swap:'M7.5 17V4.5 M4 8l3.5-3.5L11 8 M16.5 7v12.5 M13 16l3.5 3.5L20 16',
 rotate:'M3.5 11a8.5 8.5 0 1 1 2.2 6.8 M3.5 4.5v5.5H9',
 bin:'M3.5 6h17 M9 6V3.5h6V6 M6.2 6l.9 14a1.5 1.5 0 0 0 1.5 1.4h6.8a1.5 1.5 0 0 0 1.5-1.4L17.8 6 M10 10.5v6.5 M14 10.5v6.5',
 left:'M14.5 5.5 8 12l6.5 6.5',right:'M9.5 5.5 16 12l-6.5 6.5',up:'M5.5 14.5 12 8l6.5 6.5',down:'M5.5 9.5 12 16l6.5-6.5',
 plus:'M5 12h14 M12 5v14',minus:'M5 12h14',close:'M6.5 6.5l11 11 M17.5 6.5l-11 11',
 sort:'M3.5 5.5h10.5 M3.5 10.5h7.5 M3.5 15.5h4.5 M17 6v13.5 M13.5 16l3.5 3.5 3.5-3.5',
 photo:'M4.5 4.5h15A1.5 1.5 0 0 1 21 6v12a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V6a1.5 1.5 0 0 1 1.5-1.5z M3.5 16.8l5.5-5.5 4.8 4.8 2.8-2.8 4 4 M16.5 8.5a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 0 1 2.4 0',
 lock:'M6.5 11h11A1.5 1.5 0 0 1 19 12.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-7A1.5 1.5 0 0 1 6.5 11z M8 11V7.5a4 4 0 0 1 8 0V11',
 sliders:'M4 6.5h16 M4 12h16 M4 17.5h16 M8.5 4.5v4 M15.5 10v4 M10.5 15.5v4',
 tag:'M4.5 9.5h15 M4.5 14.5h15 M10 3.5l-2 17 M16 3.5l-2 17',
 calendar:'M4.5 5.5h15A1.5 1.5 0 0 1 21 7v12.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5V7a1.5 1.5 0 0 1 1.5-1.5z M16 3v4 M8 3v4 M3 10h18',
 layers:'M12 3.5 2.5 8.2 12 13l9.5-4.8z M2.5 13l9.5 4.8 9.5-4.8 M2.5 17.2 12 22l9.5-4.8',
 scissors:'M6 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M6 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M19.5 4.5 8 16 M14.2 14.2l5.3 5.3 M8 8l3.8 3.8',
 crop:'M6.5 2.5v13A2 2 0 0 0 8.5 17.5h13 M2.5 6.5h13a2 2 0 0 1 2 2v13',
 refresh:'M20.5 11.5A8.5 8.5 0 0 0 5.8 5.7L3.5 8 M3.5 3.5V8H8 M3.5 12.5a8.5 8.5 0 0 0 14.7 5.8l2.3-2.3 M20.5 20.5V16H16',
 external:'M14 3.5h6.5V10 M20.5 3.5l-9.5 9.5 M17.5 13v5.5A1.5 1.5 0 0 1 16 20H5.5A1.5 1.5 0 0 1 4 18.5V8a1.5 1.5 0 0 1 1.5-1.5H11'
}

export function icon(name){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
 for(const [key,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.75,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(key,value)
 path.setAttribute('d',shapes[name]||shapes.file);svg.append(path);return svg
}

export function polish(){
 const groups={
  folder:'open browse add42 merge',
  clock:'recent',
  grid:'utilities',
  pages:'pages tabs42 tabExtract42 tbJumpPages',
  save:'save extract downloadUpdateBtn',
  print:'exportMenu production',
  merge:'combineStart42 combinePages42 combineTools42 create42 insert41',
  left:'left',right:'right',up:'up42',down:'down42',
  sort:'sort42',
  rotate:'turn rotAll resetOrder47',
  bin:'remove remove42 delete41 burn forget',
  check:'labOpen verifyOpen tbJumpPreflight',
  layout:'impose tbJumpImpose',
  toolbox:'toolboxOpen',
  ink:'inspect',
  label:'digital34',
  find:'info',
  edit:'modify directOpen signOpen',
  note:'reviewMode',
  infoCircle:'aboutBtn propsOpen',
  sparkles:'enhancePage autoSuggestBtn',
  blankPage:'addBlank',
  copy:'dupPage flat',
  swap:'revPages swap33 arrange47',
  tag:'hfOpen tbJumpHF',
  lock:'protect',
  sliders:'optimize leastWasteBtn best47',
  refresh:'checkUpdateBtn recognize',
  external:'openReleasesBtn',
  crop:'keep45'
 }
 for(const [shape,ids] of Object.entries(groups))for(const id of ids.split(' ')){
  const el=$(id)
  if(!el)continue
  el.classList.add('withIcon')
  if(!el.querySelector('svg'))el.prepend(icon(shape))
 }
 const iconOnly=[
  ['prev','left','Previous page'],
  ['next','right','Next page'],
  ['minus','minus','Zoom out'],
  ['plus','plus','Zoom in'],
  ['fit','fit','Fit page · Ctrl+0'],
  ['fitWidth','fitWidth','Fit width · Ctrl+2'],
  ['handTool','hand','Hand pan tool · H or Space+Drag'],
  ['nightRead','moon','Night reading mode (display only)'],
  ['fullscreenBtn','expand','Fullscreen reading · F11'],
  ['find','find','Find next · Enter'],
  ['searchAllBtn','searchDoc','Search all pages · Ctrl+Shift+F'],
  ['shortcutsBtn','keyboard','Keyboard shortcuts · ?']
 ]
 for(const [id,shape,label] of iconOnly){
  const el=$(id)
  if(!el)continue
  el.title=label;el.setAttribute('aria-label',label);el.replaceChildren(icon(shape))
 }
 for(const [id,hint] of Object.entries({
  open:'Open files · Ctrl+O',
  save:'Save As · Ctrl+Shift+S',
  exportMenu:'Export or print · Ctrl+P',
  pages:'Organize, extract and combine pages',
  query:'Find text · Ctrl+F',
  num:'Page number',
  aboutBtn:'About Omega Press & GitHub updates'
 })){
  const el=$(id)
  if(el){el.title=hint;el.setAttribute('aria-label',hint)}
 }
 // Add subtle SF-style icons to Toolbox cards
 const tbIcons=[
  ['tbRunPoster','grid'],['tbRunCal','calendar'],['tbRunDutch','layout'],['tbRunBleed','crop'],
  ['tbRunCut','scissors'],['tbRunNudge','fit'],['tbSplitSpreads','layout'],
  ['tbRunOverlay','layers'],['tbRunCompress','save'],['tbRunVdp','tag'],['tbInspectBoxes','find'],
  ['tbLoadLayers','layers'],['tbRunDiff','searchDoc'],['tbRunCropBox','crop'],['tbSplitBm','scissors'],
  ['tbRunSig','pages'],['tbCalcCover','layout'],['tbCalcGang','sliders']
 ]
 for(const [btnId,shape] of tbIcons){
  const h=$(btnId)?.closest('.tbCard')?.querySelector('h3')
  if(h&&!h.querySelector('svg')){h.classList.add('withIconTitle');h.prepend(icon(shape))}
 }
}

function pixels(d,index,width,height){
 const p=d.loadPage(index)
 let pm
 try{
  const [x,y,r,b]=p.getBounds(),s=Math.min(width/(r-x),height/(b-y))
  pm=p.toPixmap(M.Matrix.scale(s,s),M.ColorSpace.DeviceRGB,true)
  return new ImageData(pm.getPixels().slice(),pm.getWidth(),pm.getHeight())
 }finally{pm?.destroy();p.destroy()}
}

function paint(container,data,w,h){
 const c=document.createElement('canvas')
 c.width=data.width;c.height=data.height
 const scale=Math.min(w/c.width,h/c.height)
 c.style.width=Math.max(1,Math.round(c.width*scale))+'px'
 c.style.height=Math.max(1,Math.round(c.height*scale))+'px'
 const ctx=c.getContext('2d')
 ctx.imageSmoothingEnabled=true
 ctx.putImageData(data,0,0)
 container.replaceChildren(c)
}

// Share at most 48 double-resolution previews between the two page browsers.
let owner=null
const cache=new Map()

export function seedPreview(docRef,pageIndex,sourceCanvas){
 if(!docRef||!sourceCanvas||!sourceCanvas.width||!sourceCanvas.height)return
 if(owner!==docRef){owner=docRef;cache.clear()}
 if(cache.has(pageIndex))return
 const s=Math.min(240/sourceCanvas.width,288/sourceCanvas.height,1)
 const tw=Math.max(1,Math.round(sourceCanvas.width*s))
 const th=Math.max(1,Math.round(sourceCanvas.height*s))
 try{
  const cv=document.createElement('canvas')
  cv.width=tw;cv.height=th
  const ctx=cv.getContext('2d')
  ctx.imageSmoothingEnabled=true
  ctx.drawImage(sourceCanvas,0,0,tw,th)
  cache.set(pageIndex,ctx.getImageData(0,0,tw,th))
  if(cache.size>48)cache.delete(cache.keys().next().value)
 }catch{}
}

export function clearPreviewCache(docRef){
 if(!docRef||owner===docRef){
  owner=null
  cache.clear()
 }
}

export function pageBrowser(root,horizontal,actions){
 const pos=horizontal?'scrollLeft':'scrollTop',extent=horizontal?'clientWidth':'clientHeight'
 const track=document.createElement('div')
 track.className='thumbTrack'
 let d=null,index=0,count=0,step,frame,job,idleJob=0,timerJob=0
 const buttons=new Map()
 let drag=null,scrollJob,speed=0,coordinate=0
 function cancelPopulate(){
  cancelAnimationFrame(job);job=0
  if(idleJob&&typeof cancelIdleCallback==='function'){cancelIdleCallback(idleJob);idleJob=0}
  if(timerJob){clearTimeout(timerJob);timerJob=0}
 }
 function endDrag(){
  cancelAnimationFrame(scrollJob);speed=0;drag=null
  root.classList.remove('moving44')
  track.querySelectorAll('[data-edge]').forEach(el=>delete el.dataset.edge)
  track.querySelectorAll('.lift44').forEach(el=>el.classList.remove('lift44'))
 }
 function mark(){
  if(!drag)return
  const raw=(coordinate+root[pos])/step
  drag.gap=Math.max(0,Math.min(count,Math.round(raw)))
  const i=Math.min(count-1,Math.max(0,Math.floor(raw)))
  const target=buttons.get(i)
  if(drag.marker&&target!==drag.marker)delete drag.marker.dataset.edge
  if(target)target.dataset.edge=drag.gap<=i?'before':'after'
  drag.marker=target
 }
 function scrollDrag(){
  if(!drag||!speed)return
  root[pos]+=speed;mark()
  scrollJob=requestAnimationFrame(scrollDrag)
 }
 root.ondragover=e=>{
  if(!drag)return
  e.preventDefault();e.dataTransfer.dropEffect='move'
  const box=root.getBoundingClientRect()
  coordinate=horizontal?e.clientX-box.left:e.clientY-box.top
  const velocity=coordinate<28?-8:coordinate>root[extent]-28?8:0
  if(velocity!==speed){speed=velocity;cancelAnimationFrame(scrollJob);scrollDrag()}
  mark()
 }
 root.ondragleave=e=>{
  if(!root.contains(e.relatedTarget)){speed=0;if(drag?.marker)delete drag.marker.dataset.edge}
 }
 root.ondrop=e=>{
  if(!drag)return
  e.preventDefault();e.stopPropagation()
  mark()
  const {source,gap}=drag
  endDrag()
  if(gap!==undefined)actions.drop(source,gap)
  draw()
 }
 root.ondragend=()=>{endDrag();draw()}
 function paintOne(i,b){
  if(!d||!b.isConnected||!root[extent])return
  try{
   if(owner!==d){owner=d;cache.clear()}
   let data=cache.get(i)
   if(!data)data=pixels(d,i,240,288)
   cache.delete(i);cache.set(i,data)
   if(cache.size>48)cache.delete(cache.keys().next().value)
   paint(b.firstChild,data,horizontal?74:Math.min(114,root.clientWidth-30),horizontal?56:step<140?74:118)
   const rot=((d.findPage?.(i)?.getInheritable('Rotate')?.asNumber()||0)%360+360)%360
   if(rot)b.dataset.rot=rot+'°'
   else delete b.dataset.rot
  }catch{b.dataset.failed='1';b.firstChild.textContent='No preview'}
  populate()
 }
 function populate(){
  cancelPopulate()
  const pending=[...buttons].filter(([,b])=>!b.firstChild.childElementCount&&!b.dataset.failed)
  if(!pending.length)return
  const [i,b]=pending[0]
  if(owner===d&&cache.has(i)){
   job=requestAnimationFrame(()=>paintOne(i,b))
  }else if(typeof requestIdleCallback==='function'){
   idleJob=requestIdleCallback(()=>{idleJob=0;paintOne(i,b)},{timeout:200})
  }else{
   timerJob=setTimeout(()=>{timerJob=0;paintOne(i,b)},32)
  }
 }
 function draw(){
  if(!d||!root[extent])return
  const first=Math.max(0,Math.floor(root[pos]/step)-2)
  const last=Math.min(count,Math.ceil((root[pos]+root[extent])/step)+2)
  for(const [i,b] of buttons)if((i<first||i>=last)&&i!==drag?.source){b.remove();buttons.delete(i)}
  for(let i=first;i<last;i++){
   let b=buttons.get(i)
   if(!b){
    b=document.createElement('button');b.dataset.i=i;b.title='Page '+(i+1)
    b.setAttribute('aria-label',b.title);b.style[horizontal?'left':'top']=i*step+'px'
    const frame=document.createElement('span')
    frame.className='thumbFrame'
    const numPill=document.createElement('em')
    numPill.className='thumbNum'
    numPill.textContent=String(i+1)
    b.append(frame,numPill)
    const tick=document.createElement('i')
    tick.className='toggle44';tick.title='Toggle page selection';tick.setAttribute('aria-hidden','true')
    b.append(tick)
    b.onclick=e=>actions.pick(i,e.target===tick&&!e.shiftKey?{ctrlKey:true}:e)
    b.draggable=true
    b.title+=' · Ctrl-click to toggle, Shift-click for a range. Drag to move.'
    b.ondragstart=e=>{
     const group=actions.has(i)
     drag={source:i,group}
     e.dataTransfer.effectAllowed='move'
     e.dataTransfer.setData('application/x-omega-page',String(i))
     root.classList.add('moving44')
     draw()
    }
    track.append(b);buttons.set(i,b)
   }
   b.classList.toggle(horizontal?'active':'current',i===index)
   b.setAttribute('aria-pressed',String(actions.has(i)))
   b.classList.toggle('lift44',!!drag&&(drag.group?actions.has(i):drag.source===i))
   b.setAttribute('aria-current',i===index?'page':'false')
   b.tabIndex=i===index?0:-1
  }
  populate()
 }
 function reset(){
  endDrag();cancelAnimationFrame(frame);cancelPopulate()
  buttons.clear();track.replaceChildren();d=null
 }
 function update(source,i){
  const spacing=horizontal?98:root.classList.contains('dense')?112:160
  if(source!==d||step!==spacing){
   reset();d=source;step=spacing;count=d.countPages()
   if(!track.isConnected)root.replaceChildren(track)
   track.style[horizontal?'width':'height']=count*step+'px'
   root[pos]=0
  }
  index=i
  if(root[extent]&&(i*step<root[pos]||(i+1)*step>root[pos]+root[extent]))root[pos]=Math.max(0,i*step-(root[extent]-step)/2)
  draw()
 }
 root.onscroll=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)}
 root.onkeydown=e=>{
  if(!d)return
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'){e.preventDefault();actions.all();return}
  if(e.key==='Delete'){e.preventDefault();actions.remove();return}
  if(e.key==='Escape'&&actions.count()>1){e.preventDefault();actions.pick(index);return}
  const target=({ArrowUp:index-1,ArrowLeft:index-1,ArrowRight:index+1,ArrowDown:index+1,Home:0,End:count-1})[e.key]
  if(target===undefined||!d)return
  e.preventDefault()
  const i=Math.max(0,Math.min(count-1,target))
  actions.pick(i,e);buttons.get(i)?.focus({preventScroll:true})
 }
 new ResizeObserver(()=>{if(d)update(d,index)}).observe(root)
 return {update,reset(){reset();if(!horizontal){owner=null;cache.clear()}}}
}

// Apple Quick-Look style Recent File Cards with cached first-page thumbnail
const recentThumbCache=new WeakMap()
function formatBytes(n){
 if(!(n>0))return ''
 if(n<1024)return n+' B'
 if(n<1048576)return (n/1024).toFixed(1)+' KB'
 return (n/1048576).toFixed(1)+' MB'
}
export function renderRecentCards(parent,files,maxCount,onPick){
 parent.replaceChildren()
 const slice=files.slice(0,maxCount)
 for(const f of slice){
  const btn=document.createElement('button')
  btn.className='recentCard'
  const thumb=document.createElement('span')
  thumb.className='recentThumb'
  const ext=(f.name.split('.').pop()||'PDF').toUpperCase()
  thumb.append(icon(ext==='PDF'?'file':'photo'))
  const info=document.createElement('span')
  info.className='recentMeta'
  const title=document.createElement('strong')
  title.textContent=f.name
  const sub=document.createElement('small')
  sub.textContent=[ext,formatBytes(f.size)].filter(Boolean).join(' · ')
  info.append(title,sub)
  btn.append(thumb,info)
  btn.title=f.name
  btn.onclick=()=>onPick(f)
  parent.append(btn)

  const cached=recentThumbCache.get(f)
  if(cached){
   paint(thumb,cached.img,40,48)
   if(cached.pages)sub.textContent=[ext,cached.pages+'p',formatBytes(f.size)].filter(Boolean).join(' · ')
  }else if(f.size<=64*1024*1024){
   f.arrayBuffer().then(bytes=>{
    if(!btn.isConnected)return
    let src
    try{
     src=openInput(bytes,f.name)
     if(src.needsPassword()){sub.textContent=[ext,'Locked',formatBytes(f.size)].filter(Boolean).join(' · ');return}
     const pages=src.countPages()
     if(!pages)return
     const img=pixels(src,0,96,116)
     recentThumbCache.set(f,{img,pages})
     if(btn.isConnected){
      paint(thumb,img,40,48)
      sub.textContent=[ext,pages+'p',formatBytes(f.size)].filter(Boolean).join(' · ')
     }
    }catch{}finally{src?.destroy()}
   }).catch(()=>{})
  }
 }
}

// Visual schematic SVG thumbnails for Imposition Job Presets
export function renderPresetGallery(container,onSelect){
 if(!container)return
 const presets=[
  {id:'cards',label:'Cards 3×3',cols:3,rows:3},
  {id:'booklet',label:'Booklet',cols:2,rows:1,fold:true},
  {id:'perfect_bound',label:'Book Sig',cols:2,rows:1,fold:true,spine:true},
  {id:'flyers',label:'Flyers 2×2',cols:2,rows:2},
  {id:'tickets',label:'Tickets',cols:2,rows:4},
  {id:'labels',label:'Stickers',cols:3,rows:4,round:true},
  {id:'letter_booklet',label:'Letter',cols:2,rows:1,fold:true},
  {id:'brochure',label:'Brochure',cols:2,rows:1},
  {id:'grid_3x2',label:'Grid 3×2',cols:3,rows:2}
 ]
 container.replaceChildren()
 for(const p of presets){
  const btn=document.createElement('button')
  btn.type='button'
  btn.className='presetThumbBtn'
  btn.dataset.preset=p.id
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 44 32')
  svg.setAttribute('aria-hidden','true')
  const sheet=document.createElementNS(ns,'rect')
  for(const [k,v] of Object.entries({x:2,y:2,width:40,height:28,rx:3,fill:'var(--paper)',stroke:'currentColor','stroke-width':1.2,opacity:0.9}))sheet.setAttribute(k,v)
  svg.append(sheet)
  const padX=5,padY=5,aw=34,ah=22,gap=1.6
  const cw=(aw-(p.cols-1)*(p.fold?0.4:gap))/p.cols
  const ch=(ah-(p.rows-1)*gap)/p.rows
  for(let r=0;r<p.rows;r++)for(let c=0;c<p.cols;c++){
   const cell=document.createElementNS(ns,'rect')
   const cx=padX+c*(cw+(p.fold?0.4:gap)),cy=padY+r*(ch+gap)
   for(const [k,v] of Object.entries({x:cx.toFixed(1),y:cy.toFixed(1),width:Math.max(2,cw).toFixed(1),height:Math.max(2,ch).toFixed(1),rx:p.round?2.5:1,fill:'currentColor',opacity:0.22}))cell.setAttribute(k,v)
   svg.append(cell)
  }
  if(p.fold){
   const line=document.createElementNS(ns,'line')
   for(const [k,v] of Object.entries({x1:22,y1:3,x2:22,y2:29,stroke:'currentColor','stroke-width':p.spine?1.8:1,'stroke-dasharray':p.spine?'none':'2 1.5'}))line.setAttribute(k,v)
   svg.append(line)
  }
  const cap=document.createElement('span')
  cap.textContent=p.label
  btn.append(svg,cap)
  btn.onclick=()=>{
   container.querySelectorAll('.presetThumbBtn').forEach(x=>x.classList.toggle('chosen',x===btn))
   onSelect(p.id)
  }
  container.append(btn)
 }
}

// Read only the first page for file previews. Serial loading avoids decoding
// many source images simultaneously. Closed dialogs discard queued work.
export function fileCards(root,list,getTab,reorder){
 let dragging=-1
 const pending=new Set(),items=new WeakMap()
 let running=false
 async function drain(){
  if(running)return
  running=true
  try{
   while(pending.size){
    const b=pending.values().next().value
    pending.delete(b)
    const item=items.get(b)
    if(!item||!b.isConnected)continue
    let source
    try{
     if(item.file){
      if(item.file.size>64*1024*1024)continue
      const bytes=await item.file.arrayBuffer()
      if(!b.isConnected)continue
      source=openInput(bytes,item.name)
     }
     const d=source||getTab(item.tab)
     if(d.needsPassword()){b.lastChild.textContent='Locked';continue}
     const n=d.countPages()
     b.lastChild.textContent=n+' page'+(n===1?'':'s')
     paint(b.firstElementChild,pixels(d,0,108,108),52,50)
    }catch{b.title='Preview unavailable · '+item.name}
    finally{source?.destroy()}
    await new Promise(r=>setTimeout(r,0))
   }
  }finally{running=false}
 }
 const visible=new IntersectionObserver(entries=>{
  for(const {target:b,isIntersecting} of entries){
   if(isIntersecting&&b.isConnected&&!b.querySelector('canvas'))pending.add(b)
   else pending.delete(b)
  }
  drain()
 },{root})
 function reset(){dragging=-1;visible.disconnect();pending.clear();root.replaceChildren()}
 function choose(i,focus=false){
  const prev=root.querySelector('[aria-pressed=true]')
  if(prev){prev.setAttribute('aria-pressed','false');prev.tabIndex=-1}
  const b=root.children[i]
  if(!b)return
  list.selectedIndex=i;b.tabIndex=0;b.setAttribute('aria-pressed','true')
  b.scrollIntoView({block:'nearest'})
  if(focus)b.focus({preventScroll:true})
  list.onchange()
 }
 root.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return
  e.preventDefault()
  choose(e.key==='Home'?0:e.key==='End'?list.length-1:list.selectedIndex+(e.key==='ArrowUp'?-1:1),true)
 }
 function display(queue){
  reset()
  queue.forEach((item,i)=>{
   const b=document.createElement('button'),thumb=document.createElement('span'),name=document.createElement('strong'),meta=document.createElement('small')
   const ext=item.name.split('.').pop().toUpperCase()
   thumb.append(icon(ext==='PDF'?'file':'photo'))
   name.textContent=item.name;meta.textContent=ext+(item.tab?' · Open tab':'')
   name.append(meta)
   b.append(String(i+1),thumb,name,document.createElement('small'))
   b.tabIndex=-1;b.title=item.name;b.onclick=()=>choose(i)
   b.draggable=true
   b.ondragstart=e=>{
    dragging=i;e.dataTransfer.effectAllowed='move'
    e.dataTransfer.setData('text/plain',String(i+1))
   }
   b.ondragover=e=>{
    if(dragging<0)return
    e.preventDefault()
    if(i!==dragging)b.dataset.drop=i>dragging?'after':'before'
   }
   b.ondragleave=e=>{if(!b.contains(e.relatedTarget))delete b.dataset.drop}
   b.ondragend=()=>{dragging=-1;root.querySelectorAll('[data-drop]').forEach(el=>delete el.dataset.drop)}
   b.ondrop=e=>{
    if(dragging<0)return
    e.preventDefault();e.stopPropagation()
    const from=dragging;dragging=-1
    if(from!==i)reorder(from,i)
   }
   items.set(b,item);root.append(b);visible.observe(b)
  })
  choose(list.selectedIndex)
 }
 return {reset,display}
}
