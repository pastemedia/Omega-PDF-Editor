// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
const $=id=>document.getElementById(id)
const shapes={
 folder:'M3 7V4h7l2 3h9v12H3z M3 10h18',
 clock:'M3 10a9 9 0 1 1 2 8 M3 4v6h6 M12 7v5l3 2',
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 pages:'M7 3h13v14H7z M4 7v14h12',
 print:'M6 8V3h12v5 M6 17H3V8h18v9h-3 M6 14h12v7H6z M17 11h1',
 save:'M12 3v12 M7 10l5 5 5-5 M4 15v5h16v-5',
 fit:'M3 9V4h5 M16 4h5v5 M21 15v5h-5 M8 20H3v-5 M8 8h8v8H8z',
 find:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
 edit:'M4 16 17 3l4 4-13 13-5 1z M14 6l4 4',
 note:'M3 4h18v13H9l-5 4V4 M8 9h8 M8 13h5',
 label:'M3 4h10l8 8-9 9-9-9z M10 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
 ink:'M12 2C9 7 5 10 5 14a7 7 0 0 0 14 0c0-4-4-7-7-12z M9 14q0 3 3 3',
 check:'M12 3 4 6v6c0 5 5 8 8 9 3-1 8-4 8-9V6z M8 12l3 3 5-6',
 layout:'M3 3h18v18H3z M12 3v18 M3 12h18',
 merge:'M4 3h11v5 M4 3v13h4 M9 9h11v12H9z M12 15h5 M14.5 12.5v5',
 file:'M5 2h9l5 5v15H5z M14 2v6h5 M9 12h6 M9 16h4',
 rotate:'M3 10a9 9 0 1 1 2 8 M3 4v6h6',
 bin:'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
 left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',
 plus:'M4 12h16 M12 4v16',minus:'M4 12h16',close:'M6 6l12 12 M18 6 6 18',
 sort:'M3 5h11 M3 10h8 M3 15h5 M17 6v14 M13 16l4 4 4-4',
 photo:'M3 4h18v16H3z M3 17l6-6 5 5 3-3 4 4 M17 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0'
}
export function icon(name){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
 for(const [key,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.75,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(key,value)
 path.setAttribute('d',shapes[name]);svg.append(path);return svg
}
export function polish(){
 const groups={folder:'open browse add42 merge',clock:'recent',grid:'utilities',pages:'pages tabs42 tabExtract42',save:'save extract',print:'exportMenu production',merge:'combineStart42 combinePages42 combineTools42 create42 insert41',left:'left',right:'right',up:'up42',down:'down42',sort:'sort42',rotate:'turn',bin:'remove remove42 delete41',check:'labOpen',layout:'impose',ink:'inspect',label:'digital34',find:'info',edit:'modify directOpen',note:'reviewMode'}
 for(const [shape,ids] of Object.entries(groups))for(const id of ids.split(' ')){
  const el=$(id)
  el.classList.add('withIcon')
  el.prepend(icon(shape))
 }
 for(const [id,shape,label] of [['prev','left','Previous page'],['next','right','Next page'],['minus','minus','Zoom out'],['plus','plus','Zoom in'],['fit','fit','Fit page · Ctrl+0'],['find','find','Find next · Enter']]){
  const el=$(id);el.title=label;el.setAttribute('aria-label',label);el.replaceChildren(icon(shape))
 }
 for(const [id,hint] of Object.entries({open:'Open files · Ctrl+O',save:'Save a copy · Ctrl+S',exportMenu:'Export or print · Ctrl+P',pages:'Organize, extract and combine pages',query:'Find text · Ctrl+F',num:'Page number'})){
  $(id).title=hint;$(id).setAttribute('aria-label',hint)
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
 c.style.width=Math.round(c.width*scale)+'px';c.style.height=Math.round(c.height*scale)+'px'
 c.getContext('2d').putImageData(data,0,0);container.replaceChildren(c)
}
// Share at most 40 double-resolution previews between the two page browsers.
let owner=null
const cache=new Map()
export function pageBrowser(root,horizontal,actions){
 const pos=horizontal?'scrollLeft':'scrollTop',extent=horizontal?'clientWidth':'clientHeight'
 const track=document.createElement('div')
 track.className='thumbTrack'
 let d=null,index=0,count=0,step,frame,job
 const buttons=new Map()
 let drag=null,scrollJob,speed=0,coordinate=0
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
 function populate(){
  cancelAnimationFrame(job)
  const pending=[...buttons].filter(([,b])=>!b.firstChild.childElementCount&&!b.dataset.failed)
  if(!pending.length)return
  job=requestAnimationFrame(()=>{
   const [i,b]=pending[0]
   if(!d||!b.isConnected||!root[extent])return
   try{
    if(owner!==d){owner=d;cache.clear()}
    let data=cache.get(i)
    if(!data)data=pixels(d,i,224,264)
    cache.delete(i);cache.set(i,data)
    if(cache.size>40)cache.delete(cache.keys().next().value)
    paint(b.firstChild,data,horizontal?104:Math.min(110,root.clientWidth-32),step<140?74:119)
   }catch{b.dataset.failed='1';b.firstChild.textContent='No preview'}
   populate()
  })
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
    b.append(document.createElement('span'),document.createTextNode(String(i+1)))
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
  endDrag();cancelAnimationFrame(frame);cancelAnimationFrame(job)
  buttons.clear();track.replaceChildren();d=null
 }
 function update(source,i){
  const spacing=horizontal?164:root.classList.contains('dense')?112:160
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
      source=M.Document.openDocument(bytes,item.name)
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
