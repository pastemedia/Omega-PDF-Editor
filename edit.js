
// SPDX-License-Identifier: AGPL-3.0-or-later
import {polish,icon,pageBrowser,fileCards,clearPreviewCache,seedPreview,renderRecentCards,renderPresetGallery} from './workspace.js'
import {cropToSelection} from './crop.js'
import {openInputAsync} from './import.js'
import {inspect,preview} from './inspect.js'
import * as M from './node_modules/mupdf/dist/mupdf.js'
const $=id=>document.getElementById(id), c=$('page'), v=$('view')
import {profile,proof,outputIntents,embeddedProfile} from './proof.js'
import {instruction62,grain62,buildOffsetTicket,buildCoverTicket} from './tickets.js'
let canvasOn42=false,map42=null,chosen42=null,drag42=null,adding42=false
let outputProfile=null
let doc,page,idx=0,z=1,rect,anchor,pix,history=[],dirty=false,filename,readOnly=false
let contMode=false,contObserver=null,contScrollRaf=0
const status=s=>$('status').textContent=s
const click=(id,f)=>$(id).onclick=async()=>{try{await f()}catch(e){status(String(e))}}
const openBytes=b=>M.Document.openDocument(b,'application/pdf')
function requireEditable(action='edit this PDF'){
 if(readOnly)throw Error('This PDF was opened with a user password (view/print only). Reopen with the owner password to '+action+'.')
}
function snapshot(){
 requireEditable('modify or export this PDF')
 const b=doc.saveToBuffer('compress')
 try{return b.asUint8Array().slice()}finally{b.destroy()}
}
// Select text on the current page using Chromium's native selection.
const select75=document.createElement('button')
select75.id='selectText75'
select75.textContent='T'
select75.style.font='bold 17px Georgia'
select75.title='Select text · drag to select · Ctrl+C to copy'
select75.setAttribute('aria-label','Select text')
select75.setAttribute('aria-pressed','false')
$('handTool').after(select75)
const layer75=document.createElement('div')
layer75.id='textLayer75'
layer75.style.cssText='position:absolute;inset:0;z-index:9;overflow:hidden;cursor:text;user-select:text;color:transparent'
function stop75(){
 layer75.remove()
 layer75.replaceChildren()
 select75.setAttribute('aria-pressed','false')
 select75.classList.remove('chosen')
}
select75.onclick=()=>{
 if(layer75.isConnected)return stop75()
 if(!doc||!page)return
 if(contMode)setContMode(false)
 if(doc.hasPermission&&!doc.hasPermission('copy'))return status('Copying is restricted.')
 if(page.getAnnotations().some(a=>a.getType()==='Redact'))return status('Apply pending redactions first.')
 setHandMode(false)
 inspector(false)
 reset()
 let st
 try{
  st=page.toStructuredText('preserve-whitespace')
  const [x,y]=page.getBounds()
  const ctx=document.createElement('canvas').getContext('2d')
  let box,line,angle
  st.walk({
   beginLine(bounds,mode,dir){angle=Math.atan2(dir[1],dir[0]);box=bounds;line=''},
   onChar(ch){line+=ch},
   endLine(){
    if(!line.trim())return
    const [l,t,r,b]=box,vertical=Math.abs(Math.sin(angle))>.7,h=(vertical?r-l:b-t)*z
    if(h<=0||r<=l)return
    const span=document.createElement('div')
    span.textContent=line
    ctx.font=h+'px Arial'
    const scale=(vertical?b-t:r-l)*z/Math.max(1,ctx.measureText(line).width)
    span.style.cssText='position:absolute;white-space:pre;user-select:text;transform-origin:left top'
    Object.assign(span.style,{left:((vertical?angle>0:Math.cos(angle)<0)?r-x:l-x)*z+'px',top:((vertical?angle<0:Math.cos(angle)<0)?b-y:t-y)*z+'px',font:ctx.font,lineHeight:h+'px',transform:'rotate('+angle+'rad) scaleX('+scale+')'})
    layer75.append(span)
   }
  })
 }catch(err){stop75();return status(err.message)}
 finally{st?.destroy()}
 if(!layer75.childElementCount)return status('No selectable text. Run OCR first.')
 $('paper').append(layer75)
 select75.classList.add('chosen')
 select75.setAttribute('aria-pressed','true')
 status('Drag to select text · Ctrl+C to copy · Esc to exit')
}
window.addEventListener('keydown',e=>{
 if(!layer75.isConnected||document.querySelector('dialog[open]')||e.target.closest('input,textarea,select,[contenteditable]'))return
 if(e.key==='Escape')stop75()
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'){
  e.preventDefault()
  e.stopImmediatePropagation()
  window.getSelection().selectAllChildren(layer75)
 }
},true)
function reset(){stop75();rect=anchor=null;$('keep45').hidden=true;$('box').hidden=true}
// Store exact values in PDF points. Rounded field text is only for display.
const factors45={mm:72/25.4,cm:72/2.54,in:72}
let unit45=Object.hasOwn(factors45,localStorage.pageUnit)?localStorage.pageUnit:'in'
const inputs45=['cropLeft','cropTop','cropWidth','cropHeight']
function formatted45(points){
 return String(+((points/factors45[unit45]).toFixed(unit45==='mm'?3:5)))
}
function size(r){
 return [r[2]-r[0],r[3]-r[1]].map(x=>(x/factors45[unit45]).toFixed(unit45==='mm'?2:3)).join(' × ')+' '+unit45
}
function write45(id,points){
 const input=$(id)
 input.value=formatted45(points)
 input.dataset.points=points
}
function read45(id){
 const el=$(id)
 return el.value===''?NaN:Number(el.dataset.points)
}
function cropFields45(){
 if(!page)return
 const [x,y,r,b]=rect||page.getBounds()
 ;[x,y,r-x,b-y].forEach((p,i)=>write45(inputs45[i],p))
 $('cropNote').textContent=rect?'Selected size · '+size(rect):'Page size · '+size(page.getBounds())
 $('cropNote').classList.remove('invalid')
}
function checkCrop45(p,values){
 const [x,y,w,h]=values,[,,right,bottom]=p.getBounds()
 if(!values.every(Number.isFinite)||x<0||y<0||w<1||h<1)throw Error('Use non-negative offsets and at least '+formatted45(1)+' '+unit45+' per side.')
 if(x+w>right+.01||y+h>bottom+.01)throw Error('Crop extends outside the page.')
 return [x,y,Math.min(right,x+w),Math.min(bottom,y+h)]
}
function preview45(center=false){
 if(!page)return
 try{
  const values=inputs45.map(read45)
  if(center){
   const [,,w,h]=page.getBounds()
   values[0]=Math.max(0,(w-values[2])/2);values[1]=Math.max(0,(h-values[3])/2)
   if(values.every(Number.isFinite)){write45('cropLeft',values[0]);write45('cropTop',values[1])}
  }
  rect=checkCrop45(page,values)
  const [x,y,r,b]=rect
  $('keep45').hidden=false
  $('box').hidden=false
  Object.assign($('box').style,{left:x*z+'px',top:y*z+'px',width:(r-x)*z+'px',height:(b-y)*z+'px'})
  $('cropNote').classList.remove('invalid')
  $('cropNote').textContent='Selected size · '+size(rect)
  status('Selection · '+size(rect))
 }catch(e){
  rect=null;$('box').hidden=true;$('keep45').hidden=true
  $('cropNote').classList.add('invalid');$('cropNote').textContent=e.message
 }
}
for(const id of [...inputs45,'width']){
 $(id).oninput=()=>{
  $(id).dataset.points=$(id).valueAsNumber*factors45[unit45]
  if(id!=='width')preview45()
 }
}
function dimensions45(){
 $('sizes').replaceChildren(...['MediaBox','CropBox','TrimBox','BleedBox'].map(k=>{
  const line=document.createElement('div'),value=document.createElement('span')
  value.textContent=size(page.getBounds(k));line.append(k.slice(0,-3),value);return line
 }))
}
const unitMenus=['pageUnit','cropUnit','resizeUnit']
function syncUnits45(){
 for(const id of unitMenus)$(id).value=unit45
 $('rulers').title='Page rulers · '+unit45
 $('rulers').setAttribute('aria-label',$('rulers').title)
}
syncUnits45()
for(const id of unitMenus)$(id).onchange=()=>{
 unit45=$(id).value;localStorage.pageUnit=unit45
 syncUnits45()
 for(const key of [...inputs45,'width']){
  const value=read45(key)
  if(Number.isFinite(value))write45(key,value)
 }
 if(!page)return
 dimensions45();drawRulers()
 if(!panel.hidden)$('position').textContent='Page '+(idx+1)+' of '+doc.countPages()+' · '+size(page.getBounds())
 if($('cropNote').classList.contains('invalid')&&tool()===0)preview45()
 else cropFields45()
 if(rect)status('Selection · '+size(rect))
}
click('cropCenter',()=>preview45(true))
click('keep45',()=>{
 if(!rect)return
 const selected=rect
 $('tool').selectedIndex=0
 $('tool').onchange()
 rect=selected;cropFields45()
 $('cropMany').checked=false
 preview45()
 applyCrop45()
})
function applyCrop45(){
 const ids=$('cropMany').checked&&selected44.size>1?sortedPages():[idx]
 const values=inputs45.map(read45)
 if(!rect&&!$('cropNote').classList.contains('invalid')){
  $('cropNote').textContent='Drag a box or enter a smaller size to crop.'
  return
 }
 try{
  change(d=>{
   for(const i of ids){
    const p=d.loadPage(i)
    try{cropToSelection(p,checkCrop45(p,values))}
    catch(e){throw Error('Page '+(i+1)+' · '+e.message)}
    finally{p.destroy()}
   }
  })
  if(ids.length>1)restorePages(ids)
  status('Cropped '+ids.length+' page(s) · '+size(page.getBounds())+' · Ctrl+Z to undo')
 }catch(e){status(e.message);$('cropNote').classList.add('invalid');$('cropNote').textContent=e.message}
}
let inkTimer,inkIdle=0,prefetchIdle=0,prefetchTimer=0
const pageCache=new Map()
function clearPageCache(){pageCache.clear()}
function cachePageImage(key,img){
 if(img.width*img.height>4000000)return
 if(pageCache.has(key))pageCache.delete(key)
 while(pageCache.size>=6)pageCache.delete(pageCache.keys().next().value)
 pageCache.set(key,img)
}
function cancelInk(){
 clearTimeout(inkTimer);clearTimeout(prefetchTimer)
 if(inkIdle&&typeof cancelIdleCallback==='function'){cancelIdleCallback(inkIdle);inkIdle=0}
 if(prefetchIdle&&typeof cancelIdleCallback==='function'){cancelIdleCallback(prefetchIdle);prefetchIdle=0}
}
function schedulePrefetch(){
 clearTimeout(prefetchTimer)
 if(prefetchIdle&&typeof cancelIdleCallback==='function'){cancelIdleCallback(prefetchIdle);prefetchIdle=0}
 if(!doc||$('channel').selectedIndex||contMode)return
 const curDoc=doc,curZ=z,curIdx=idx,total=doc.countPages()
 const targets=[curIdx+1,curIdx-1].filter(i=>i>=0&&i<total&&!pageCache.has(i+'@'+curZ.toFixed(4)))
 if(!targets.length)return
 const run=()=>{
  prefetchIdle=0
  if(doc!==curDoc||z!==curZ||$('channel').selectedIndex||contMode)return
  for(const t of targets){
   const key=t+'@'+curZ.toFixed(4)
   if(pageCache.has(key))continue
   let p,rgb
   try{
    p=curDoc.loadPage(t)
    const [x,y,a,b]=p.getBounds(),w=a-x,h=b-y
    if(Math.ceil(w*curZ)*Math.ceil(h*curZ)>4000000)continue
    rgb=p.toPixmap(M.Matrix.scale(curZ,curZ),M.ColorSpace.DeviceRGB,true)
    const img=new ImageData(rgb.getPixels().slice(),rgb.getWidth(),rgb.getHeight())
    cachePageImage(key,img)
    break
   }catch{}finally{rgb?.destroy();p?.destroy()}
  }
 }
 prefetchTimer=setTimeout(()=>{
  if(typeof requestIdleCallback==='function')prefetchIdle=requestIdleCallback(run,{timeout:800})
  else run()
 },180)
}
function shouldCheckInk(){return $('details')&&!$('details').hidden&&!document.body.classList.contains('sideFold')}
function scheduleInk(){
 clearTimeout(inkTimer)
 if(inkIdle&&typeof cancelIdleCallback==='function'){cancelIdleCallback(inkIdle);inkIdle=0}
 if(!shouldCheckInk()||contMode)return
 const run=()=>{inkIdle=0;if(shouldCheckInk()&&!contMode&&page&&!pix)ensureInk()}
 inkTimer=setTimeout(()=>{
  if(typeof requestIdleCallback==='function')inkIdle=requestIdleCallback(run,{timeout:600})
  else run()
 },300)
}
function ensureInk(){
 clearTimeout(inkTimer)
 if(inkIdle&&typeof cancelIdleCallback==='function'){cancelIdleCallback(inkIdle);inkIdle=0}
 if(!page||pix||contMode)return
 try{
  pix=page.toPixmap(M.Matrix.scale(z,z),outputProfile?.space??M.ColorSpace.DeviceCMYK,false)
  if(c.width!==pix.getWidth()||c.height!==pix.getHeight()){
   c.width=pix.getWidth();c.height=pix.getHeight()
  }
  updatePreview()
 }catch(e){$('peak').textContent='CMYK preview unavailable · '+e.message}
}
let displayed45=null
function render(fit=false){
 if($('surface42'))clearSurface42()
 $('peakMarker32')?.remove()
 document.querySelectorAll('.hit').forEach(el=>el.remove())
 if(!doc)return
 const preserveCrop=rect&&tool()===0&&displayed45?.doc===doc&&displayed45.idx===idx
 displayed45={doc,idx}
 cancelInk();reset();page?.destroy();pix?.destroy();pix=page=null
 page=doc.loadPage(idx)
 const [x,y,a,b]=page.getBounds(),w=a-x,h=b-y
 const inches=points=>Number((points/72).toFixed(3))
 $('inchSize').textContent=inches(w)+' × '+inches(h)+' in'
 $('inchName').textContent=filename+' · Page '+(idx+1)
 if(fit)z=Math.min((v.clientWidth-54)/w,(v.clientHeight-54)/h)
 z=Math.min(Math.max(.01,z),5,Math.sqrt(10000000/(w*h)),12000/Math.max(w,h))
 if(contMode){
  $('zoom').textContent=Math.round(z*100)+'%';$('num').value=idx+1;$('count').textContent='/ '+doc.countPages()
  $('name').textContent=filename+(readOnly?' (Read-only)':'')
  buildContView()
  refreshStudio()
  return
 }
 if($('channel').selectedIndex){
  c.width=Math.ceil(w*z);c.height=Math.ceil(h*z)
  ensureInk()
 }else{
  const cacheKey=idx+'@'+z.toFixed(4)
  const hit=pageCache.get(cacheKey)
  const ctx=c.getContext('2d')
  if(hit){
   c.width=hit.width;c.height=hit.height
   ctx.putImageData(hit,0,0)
   ctx.globalCompositeOperation='destination-over';ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
   ctx.globalCompositeOperation='source-over'
  }else{
   const rgb=page.toPixmap(M.Matrix.scale(z,z),M.ColorSpace.DeviceRGB,true)
   try{
    c.width=rgb.getWidth();c.height=rgb.getHeight()
    const img=new ImageData(rgb.getPixels().slice(),c.width,c.height)
    ctx.putImageData(img,0,0)
    ctx.globalCompositeOperation='destination-over';ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
    ctx.globalCompositeOperation='source-over'
    cachePageImage(cacheKey,img)
   }finally{rgb.destroy()}
  }
  seedPreview(doc,idx,c)
  const peakEl=$('peak')
  peakEl.style.cursor=''
  peakEl.onclick=null
  if(active?.largeFile){
   peakEl.textContent='Large file · Click to check ink'
   peakEl.style.cursor='pointer'
   peakEl.onclick=()=>{if(doc&&page&&!pix&&!contMode){peakEl.style.cursor='';peakEl.onclick=null;peakEl.textContent='Checking ink…';ensureInk()}}
  }else if(shouldCheckInk()){peakEl.textContent='Checking ink…';scheduleInk()}
  else peakEl.textContent='Open Inspector to check ink'
  schedulePrefetch()
 }
 $('name').textContent=filename+(readOnly?' (Read-only)':'')
 $('zoom').textContent=Math.round(z*100)+'%';$('num').value=idx+1;$('count').textContent='/ '+doc.countPages()
 dimensions45();if(preserveCrop)preview45();else cropFields45()
 $('inks').textContent='Point at the page'
 if(tool()===9&&$('reviewPanel').hidden)listObjects()
 refreshStudio()
 if(search48&&search48.doc!==doc)clearFind48()
 paintFind48()
 wmDraw()
 if(canvasOn42){buildSurface42();return}
 if(readOnly)status('Read-only (user password) · View & print enabled · Reopen with owner password to edit')
 else if(active.importNote&&!dirty)status(active.importNote)
 else status(active.svgFile?'Choose Edit SVG to change vector artwork and save an SVG copy.':'Drag to select a rectangle • '+(dirty?'Unsaved changes':'Ready'))
}
function setDoc(d){clearPageCache();doc?.destroy();doc=d;render(true)}
import {editSVG} from './svg77.js'
click('editSvg77',()=>editSVG(active.svgFile))
click('open',()=>$('file').click());click('browse',()=>$('file').click())
$('file').onchange=async e=>{
 const files=[...e.target.files];e.target.value=''
 await openFiles(files)
}
async function openFiles(files){
 const errors=[]
 for(const f of files){
  const error=await loadFile(f)
  if(error)errors.push(f.name+' · '+error)
 }
 if(errors.length)status(errors.join(' / '))
}
async function loadFile(f,directSource=null){
 if(!f)return
 let d
 try{
 if(!directSource&&f.size>32*1024*1024){
  status('Opening '+f.name+' ('+(f.size/1048576).toFixed(0)+' MB)…')
  await new Promise(resolve=>requestAnimationFrame(resolve))
 }
 const streamBlob=!directSource&&(typeof Blob!=='undefined'&&f instanceof Blob)&&/\.tiff?$/i.test(f.name)
 const input=directSource??(streamBlob?f:await f.arrayBuffer())
 d=await openInputAsync(input,f.name,msg=>status(msg))
 if(d.needsPassword()){const locked=d;d=null;d=await unlock(locked)}
 if(d.needsPassword()||!d.countPages())throw Error('Open an unlocked PDF with at least one page.')
 stash()
 readOnly=Boolean(d._readOnly)
 active={filename:f.name,svgFile:/\.svg$/i.test(f.name)?f:null,readOnly,importNote:d._importNote||'',largeFile:(f.size||0)>64*1024*1024};tabs.push(active);redoStack=[]
 if(f instanceof File){
  let retained=0
  recentFiles=[f,...recentFiles.filter(x=>x.name!==f.name||x.lastModified!==f.lastModified)]
   .filter(x=>{if(retained+x.size>128*1024*1024)return false;retained+=x.size;return true}).slice(0,8)
 }
 $('resume').replaceChildren();$('recentList').replaceChildren()
 document.body.classList.remove('empty')
 filename=f.name;$('name').textContent=filename+(readOnly?' (Read-only)':'');idx=0;history=[];dirty=false
 $('start').hidden=true;$('paper').hidden=contMode
 const opened=d;d=null
 try{setDoc(opened)}catch(e){closeTab(active);throw e}
 }catch(e){status(String(e));return e.message||String(e)}finally{d?.destroy()}
}
function go(i,preserveScroll=false){
 if(!doc||!Number.isFinite(i))return
 const next=Math.min(doc.countPages()-1,Math.max(0,Math.floor(i)))
 if(contMode){
  idx=next;$('num').value=idx+1
  const slot=$('contView').querySelector(`.contSlot[data-i="${idx}"]`)
  if(slot)slot.scrollIntoView({block:'start'})
  return
 }
 idx=next;render();if(!preserveScroll)v.scrollTop=0
}
click('prev',()=>go(idx-1));click('next',()=>go(idx+1));$('num').onchange=()=>go(+$('num').value-1)
click('fit',()=>render(true));click('plus',()=>{z*=1.25;render()});click('minus',()=>{z/=1.25;render()})
click('clear',()=>{reset();cropFields45()})
const point=e=>[Math.max(0,Math.min(c.width,e.offsetX)),Math.max(0,Math.min(c.height,e.offsetY))]
let handMode=false,panState=null
c.onpointerdown=e=>{
 if(handMode||e.button===1){
  c.setPointerCapture(e.pointerId)
  panState={x:e.clientX,y:e.clientY,sl:v.scrollLeft,st:v.scrollTop}
  v.classList.add('panning');return
 }
 if(!$('reviewPanel').hidden&&$('markType').value==='Ink'){
  c.setPointerCapture(e.pointerId)
  const [px,py]=point(e)
  activeStroke=[[px/z,py/z]];inkStrokes.push(activeStroke);drawInkOverlay()
  return
 }
 c.setPointerCapture(e.pointerId);reset();anchor=point(e)
}
c.onpointermove=e=>{
 if(panState){
  v.scrollLeft=panState.sl-(e.clientX-panState.x)
  v.scrollTop=panState.st-(e.clientY-panState.y)
  return
 }
 if(activeStroke){
  const [px,py]=point(e)
  const last=activeStroke.at(-1)
  if(!last||Math.hypot(px/z-last[0],py/z-last[1])>=1.2){activeStroke.push([px/z,py/z]);drawInkOverlay()}
  return
 }
 const [x,y]=point(e)
 if(shouldCheckInk()){
  if(!pix&&page)ensureInk()
  if(pix&&x<c.width&&y<c.height){
   const k=4*(Math.floor(y)*c.width+Math.floor(x))
   const ink=Array.from(pix.getPixels().subarray(k,k+4),n=>Math.round(n*100/255))
   $('inks').textContent=ink.map((n,i)=>'CMYK'[i]+' '+n+'%').join('  ')+' · Σ '+ink.reduce((a,b)=>a+b,0)+'%'
  }
 }
 if(!anchor)return
 const [a,b]=anchor,l=Math.min(a,x),t=Math.min(b,y),w=Math.abs(a-x),h=Math.abs(b-y)
 $('box').hidden=false;Object.assign($('box').style,{left:l+'px',top:t+'px',width:w+'px',height:h+'px'})
 rect=[l/z,t/z,(l+w)/z,(t+h)/z];status('Selection   '+size(rect))
}
c.onpointerup=e=>{
 if(panState){panState=null;v.classList.remove('panning');return}
 if(activeStroke){activeStroke=null;status('Ink stroke ready · click Add to page to save');return}
 if(tool()===0||!$('details').hidden){
  if(rect){
   const [,,right,bottom]=page.getBounds()
   rect[2]=Math.min(right,rect[2]);rect[3]=Math.min(bottom,rect[3])
  }
  cropFields45()
  $('keep45').hidden=!rect||rect[2]-rect[0]<1||rect[3]-rect[1]<1
 }
 if(tool()===9&&page&&$('reviewPanel').hidden){
 const [x,y]=point(e)
 if(!rect||rect[2]-rect[0]<2||rect[3]-rect[1]<2){
 const i=editable(page).findLastIndex(a=>{const [l,t,r,b]=a.getRect();return x>=l*z&&x<=r*z&&y>=t*z&&y<=b*z})
 if(i>=0){$('items').selectedIndex=i;choose()}
 else choose()
 }else fields(rect)
 }
 anchor=null
}
import {applyMark} from './watermark.js'
const wm=$('wmPreview'),art=$('wmArt')
let wmX=.5,wmY=.5,wmPhoto=null,wmDrag=null,wmRatio=1
function wmLayout(){
 for(const id of ['wmAngle','wmWidth','wmOpacity'])$(id+'Out').value=$(id).value+(id==='wmAngle'?'°':'%')
 if(wm.hidden)return
 const width=c.width*Number($('wmWidth').value)/100
 Object.assign(wm.style,{left:wmX*c.width+'px',top:wmY*c.height+'px',width:width+'px',height:width*wmRatio+'px',transform:'translate(-50%,-50%) rotate('+$('wmAngle').value+'deg)'})
 art.style.opacity=Number($('wmOpacity').value)/100
}
function wmDraw(){
 const image=$('wmKind').selectedIndex===1,text=$('wmText').value.trim()
 $('wmImage').hidden=!image;$('wmTextRow').hidden=image
 wm.hidden=!page||tool()!==6||$('editingPanel').hidden||canvasOn42||(image?!wmPhoto:!text)
 if(wm.hidden)return wmLayout()
 const ctx=art.getContext('2d')
 if(image){
  art.width=wmPhoto.width;art.height=wmPhoto.height
  ctx.drawImage(wmPhoto,0,0)
 }else{
  ctx.font='bold 200px Arial, sans-serif'
  const length=ctx.measureText(text).width
  art.width=Math.min(8192,Math.max(1,Math.ceil(length)));art.height=Math.max(1,Math.round(250*art.width/length))
  ctx.font='bold '+art.height*.8+'px Arial, sans-serif'
  ctx.fillStyle=$('wmColor').value
  ctx.fillText(text,0,art.height*.78,art.width)
 }
 wmRatio=art.height/art.width
 wmLayout()
}
for(const id of ['wmKind','wmText','wmColor'])$(id).oninput=wmDraw
for(const id of ['wmAngle','wmWidth','wmOpacity'])$(id).oninput=wmLayout
$('wmImage').onchange=async()=>{
 const f=$('wmImage').files[0]
 wmPhoto?.close();wmPhoto=null;wmDraw()
 if(!f)return
 try{
  if(!['image/png','image/jpeg'].includes(f.type))throw Error()
  const bitmap=await createImageBitmap(f)
  if(f!==$('wmImage').files[0]){bitmap.close();return}
  if(bitmap.width*bitmap.height>32000000||Math.max(bitmap.width,bitmap.height)>16384){bitmap.close();throw Error()}
  wmPhoto=bitmap
  const theta=+$('wmAngle').value*Math.PI/180,cos=Math.abs(Math.cos(theta)),sin=Math.abs(Math.sin(theta)),ratio=bitmap.height/bitmap.width
  $('wmWidth').value=Math.min(+$('wmWidth').value,80/(cos+ratio*sin),80*c.height/c.width/(sin+ratio*cos))
  wmX=wmY=.5;wmDraw()
 }catch{status('Choose a valid PNG or JPEG up to 32 megapixels and 16,384 pixels per side.')}
}
click('wmCenter',()=>{wmX=wmY=.5;wmLayout()})
function wmPoint(e){
 const r=c.getBoundingClientRect()
 return [e.clientX-r.left,e.clientY-r.top]
}
wm.onpointerdown=e=>{
 if(e.button!==0)return
 e.preventDefault();e.stopPropagation()
 const [x,y]=wmPoint(e),dx=x-wmX*c.width,dy=y-wmY*c.height
 wmDrag={id:e.pointerId,mode:e.target.id,dx,dy,distance:Math.max(1,Math.hypot(dx,dy)),angle:Math.atan2(dy,dx),start:+$('wmAngle').value,width:+$('wmWidth').value}
 wm.setPointerCapture(e.pointerId)
}
wm.onpointermove=e=>{
 const d=wmDrag
 if(!d||d.id!==e.pointerId)return
 const [x,y]=wmPoint(e),dx=x-wmX*c.width,dy=y-wmY*c.height
 if(d.mode==='wmRotate')$('wmAngle').value=Math.round((d.start+(Math.atan2(dy,dx)-d.angle)*180/Math.PI+900)%360-180)
 else if(d.mode==='wmResize')$('wmWidth').value=Math.round(d.width*Math.hypot(dx,dy)/d.distance)
 else{
  wmX=Math.max(0,Math.min(1,(x-d.dx)/c.width))
  wmY=Math.max(0,Math.min(1,(y-d.dy)/c.height))
 }
 wmLayout()
}
wm.onlostpointercapture=()=>{wmDrag=null}
function commitMark(){
 if(wm.hidden)throw Error('Enter watermark text or choose an image first.')
 const text=$('wmText').value.trim(),image=$('wmKind').selectedIndex===1
 const raster=image||/[^ -~]/.test(text)
 const bytes=raster?Uint8Array.from(atob(art.toDataURL('image/png').split(',')[1]),ch=>ch.charCodeAt(0)):null
 const options={x:wmX,y:wmY,width:+$('wmWidth').value/100,angle:+$('wmAngle').value,opacity:+$('wmOpacity').value/100,ratio:wmRatio,text,color:$('wmColor').value,bytes}
 change(d=>applyMark(d,$('all').checked?order():[idx],options))
 $('all').checked=false;$('tool').selectedIndex=0;$('tool').onchange()
 status('Watermark applied · Ctrl+Z to undo')
}

const tool=()=>$('tool').selectedIndex
$('tool').onchange=()=>{
 const n=tool()
 reset()
 $('wmControls').hidden=n!==6
 if(n===6&&canvasOn42)toggle42(false)
 wmDraw()
 $('crop45').hidden=n!==0
 $('apply').textContent=n===0?'Crop to selection':n===6?'Apply watermark':'Apply edit'
 if(n===0)cropFields45()
 $('objects').hidden=n!==9
 if(n===9)listObjects()
 else formatFields([1,2].includes(n),[7,8].includes(n))

 $('image').hidden=![3,5].includes(n);$('allLabel').hidden=n!==6
 $('hint').textContent=['Draw a rectangle around the area to keep. Its edges become the new page edges. Use redaction for sensitive content.','Drag a text box. Use a wide box to avoid clipping.','Select one line tightly. Overlapping characters are removed and replaced with new text.','Drag a box for a PNG or JPEG.','Select artwork. Images touching the box and fully enclosed paths are removed.','Select artwork to remove and place a new image in its box.','Drag to move. Pull the corner to resize or the round arrow to rotate. Check edges before applying.','Drag to draw a rectangle.','Drag to draw an ellipse.','Select an annotation here or click it on the page. Drag a new box or enter dimensions, then apply.'][n]
}
function edit(p,n,img){
 let r=rect

 if([2,4,5].includes(n)){
 if(p.getAnnotations().some(a=>a.getType()==='Redact'))throw Error('Resolve existing redactions first.')
 for(const old of p.getAnnotations()){
 const [x,y,u,v]=old.getBounds()
 if(old.getType()===(n===2?'FreeText':'Stamp')&&x<r[2]&&u>r[0]&&y<r[3]&&v>r[1])p.deleteAnnotation(old)
 }
 const red=p.createAnnotation('Redact');red.setRect(r);red.update()
 p.applyRedactions(false,n===2?0:1,n===2?0:1,n===2?0:1)
 if(n===4)return
 }
 if(n===7||n===8){
 const shape=p.createAnnotation(n===7?'Square':'Circle')
 shape.setFlags(4);shape.setRect(r);shapeStyle(shape);shape.update();p.update();return
 }
 const a=p.createAnnotation(img?'Stamp':'FreeText')
 a.setFlags(4);a.setRect(r)
 if(img)a.setStampImage(img)
 else{
 textStyle(a)

 }
 a.update();p.update()
}
click('apply',async()=>{
 if(!doc)return
 requireEditable('edit this PDF')
 const n=tool()
 if(n===6)return commitMark()
 if(n===0)return applyCrop45()
 if(n===9)return modify(false)
 if(!rect||rect[2]-rect[0]<2||rect[3]-rect[1]<2)throw Error('Drag a box on the page first.')
 if([1,2].includes(n)&&(!$('words').value.trim()||!(+$('pt').value>=1&&+$('pt').value<=500)))throw Error('Enter text and a size from 1 to 500 pt.')
 const file=$('image').files[0]
 if([3,5].includes(n)&&!file)throw Error('Choose an image first.')
 if([4,5].includes(n)&&!confirm('Remove whole images touching this selection, including background images?'))return
 const original=doc,selection=rect,number=idx
 const data=[3,5].includes(n)?await file.arrayBuffer():null
 if(original!==doc||selection!==rect||number!==idx||tool()!==n)throw Error('Selection changed. Apply again.')
 const before=snapshot(),d=openBytes(before)
 let img
 try{
 img=data?new M.Image(new Uint8Array(data)):null
 const p=d.loadPage(idx);try{edit(p,n,img)}finally{p.destroy()}
 }catch(e){d.destroy();throw e}finally{img?.destroy()}
 redoStack=[];history.push([before,idx]);trimHistory()
 dirty=true;setDoc(d)
})
click('undo',()=>{if(history.length){redoStack.push([snapshot(),idx]);const [b,i]=history.pop();trimHistory();idx=i;dirty=true;setDoc(openBytes(b))}})
click('save',()=>save(false))
click('flat',()=>save(true))
async function save(flat){
 if(!doc)return
 requireEditable('save a copy of this PDF')
 if(canvasOn42&&!inline42.hidden&&!commit42())return
 if(flat&&hasRedactions())return status(redactionWarning)
 if(!flat&&hasRedactions()&&!confirm("Redaction marks detected. This copy can expose the original content. Cancel and use Review → Export redacted PDF for sharing. Save an unsafe working copy anyway?"))return
 if(flat&&!confirm('Flatten all annotations, including existing comments, into page content on the exported copy?'))return
 let bytes=snapshot()
 if(flat){
 const d=openBytes(bytes)
 try{
  d.bake(true,false)
  const b=d.saveToBuffer('compress')
  try{bytes=b.asUint8Array().slice()}finally{b.destroy()}
 }finally{d.destroy()}
 }
 const suffix=flat?'-flat.pdf':'-edited.pdf'
 if(!window.desktopPDF?.savePDF){
  sendFile(bytes,suffix);return status('Download requested. Verify the saved copy before closing.')
 }
 const source=doc,tab=active
 const saved=await window.desktopPDF.savePDF(filename.replace(/\.[^.]+$/,'').replace(/-edited$/i,'')+suffix,bytes)
 if(!saved)return status('Save cancelled.')
 if(!flat&&source===doc&&active===tab){
  filename=saved;dirty=false;$('name').textContent=saved;refreshStudio()
 }
 status('Saved '+saved)

}
window.onbeforeunload=e=>{if(dirty||tabs.some(t=>t!==active&&t.dirty)){e.preventDefault();e.returnValue=''}}
status('Ready • Open a PDF or image')

function updatePreview(){
 $('black31').hidden=$('channel').selectedIndex!==6
 if(!pix)return
 const limit=Math.max(1,Math.min(400,Number($('limit').value)||300))
 $('limit').value=limit
 $('peak').textContent=preview(c,pix,$('channel').selectedIndex,limit)
}
$('limit').onchange=updatePreview
$('channel').onchange=()=>{$('black31').hidden=$('channel').selectedIndex!==6;if($('channel').selectedIndex){if(pix)updatePreview();else ensureInk()}else render()}
let reportText=''
let auditRows=[],auditAll=false,auditCSV=''
const auditFields=['Page','Object','Space','Name','Components / resolution','Uses','Check']
const auditCells=r=>[r.number,r.kind,r.type,r.name,r.detail,r.count,r.flag||'']
function auditFilter(){
 const query=$('find31').value.trim().toLowerCase(),page=$('page31').value,space=$('space31').value
 const warning=r=>r.flag||r.low||r.type==='RGB'
 const rows=auditRows.filter(r=>{
  if(page&&r.number!==Number(page))return false
  if(space==='alerts'?!warning(r):space==='black'?!(r.kind.startsWith('Text')&&/Rich black|Four-colour|RGB black|Registration/.test(r.flag)):space&&space!==r.type)return false
  return !query||auditCells(r).join(' ').toLowerCase().includes(query)
 })
 const table=document.createElement('table'),head=table.createTHead().insertRow(),body=table.createTBody()
 for(const f of ['Ink',...auditFields]){const th=document.createElement('th');th.textContent=f;head.append(th)}
 let count=0,alerts=0
 const csvCell=value=>{
  let s=String(value)
  if(/^[\s]*[=+@-]/.test(s))s="'"+s
  return '"'+s.replaceAll('"','""')+'"'
 }
 const data=[auditFields.concat('CMYK total %').join(',')]
 for(const [i,r] of rows.entries()){
  const cells=auditCells(r),v=r.components||[],total=r.type==='CMYK'&&v.length===4?Number((v.reduce((a,b)=>a+b,0)*100).toFixed(2)):''
  data.push([...cells,total].map(csvCell).join(','))
  count+=r.count
  if(warning(r))alerts+=r.count
  if(i>=1000)continue
  const tr=body.insertRow(),swatch=tr.insertCell()
  if(warning(r))tr.className='warn'
  const rgb=r.type==='CMYK'&&v.length===4?v.slice(0,3).map(n=>(1-n)*(1-v[3])):r.type==='RGB'&&v.length===3?v:v.length===1&&/gray/i.test(r.type)?[v[0],v[0],v[0]]:null
  if(rgb){
   const chip=document.createElement('span')
   chip.className='ink31';chip.style.backgroundColor='rgb('+rgb.map(n=>Math.round(255*n)).join(',')+')'
   chip.title='Approximate swatch'+(total!==''?' · '+total+'% total ink':'')
   swatch.append(chip)
  }
  const jump=document.createElement('button')
  jump.textContent=r.number;jump.title='Go to page '+r.number
  jump.onclick=()=>{$('audit').close();go(r.number-1)}
  tr.insertCell().append(jump)
  for(const val of cells.slice(1))tr.insertCell().textContent=val
 }
 auditCSV=data.join('\r\n')
 $('csv31').disabled=!rows.length
 $('results').replaceChildren(table)
 $('summary').textContent=(auditAll?'All pages':'Page '+(idx+1))+' · '+rows.length+' of '+auditRows.length+' rows · '+count+' uses · '+alerts+' flagged uses'+(rows.length>1000?' · First 1,000 shown. CSV includes all matches.':'')
}
function resetFilters(){
 for(const id of ['find31','space31','page31'])$(id).value=''
}
for(const id of ['find31','space31','page31'])$(id).oninput=auditFilter
click('clear31',()=>{resetFilters();auditFilter()})
click('csv31',()=>sendFile('\uFEFF'+auditCSV,'-colours.csv'))
$('audit').onclose=()=>{auditRows=[];auditCSV=reportText=''}

async function scan(all){
 if(!doc)return
 const dlg=$('audit')
 if(!dlg.open)dlg.showModal()
 $('export').disabled=$('whole').disabled=$('report').disabled=true
 dlg.oncancel=e=>e.preventDefault()
 $('results').replaceChildren()
 auditRows=[];resetFilters();$('csv31').disabled=true
 for(const el of $('filter31').children)el.disabled=true
 try{
 const rows=new Map()
 for(let i=all?0:idx;i<(all?doc.countPages():idx+1);i++){
 $('summary').textContent='Checking page '+(i+1)+'…'
 await new Promise(resolve=>setTimeout(resolve,0))
 const p=doc.loadPage(i)
 try{inspect(p,i+1,rows,Number($('limit').value)||300)}finally{p.destroy()}
 }
 auditRows=Array.from(rows.values());auditAll=all
 auditFilter()
 reportText=[$('summary').textContent,dlg.querySelector('p').textContent,filename,auditFields.join('\t'),...auditRows.map(r=>auditCells(r).join('\t'))].join('\r\n')
 for(const el of $('filter31').children)el.disabled=false
 $('export').disabled=false
 }catch(e){$('summary').textContent='Scan incomplete. '+e}
 finally{$('whole').disabled=$('report').disabled=false;dlg.oncancel=null}
}
click('inspect',()=>scan(false))
click('whole',()=>scan(true))
click('report',()=>$('audit').close())
click('export',()=>{
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([reportText],{type:'text/plain'}))
 link.download=filename.replace(/\.(pdf|jpe?g|png|tiff?|bmp|gif)$/i,'')+'-colours.txt';link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
})

// Page manager
const panel=$('organize')
function action(id,fn){
 $(id).onclick=async()=>{
 $('notice').textContent=''
 try{await fn()}catch(e){$('notice').textContent=e.message}
 }
}
// A selection belongs to one document revision and follows its focused page.
let selected44=new Set(),selectionDoc=null,focus44=-1,anchor44=-1
function setSelection(ids,focus,anchor=focus){
 selected44=new Set(ids);selectionDoc=doc;focus44=focus;anchor44=anchor
}
function sortedPages(){return [...selected44].sort((a,b)=>a-b)}
function ranges44(ids){
 const parts=[]
 for(let i=0;i<ids.length;i++){
  const start=ids[i]
  while(ids[i+1]===ids[i]+1)i++
  parts.push(start===ids[i]?String(start+1):(start+1)+'-'+(ids[i]+1))
 }
 return parts.join(', ')
}
function selectionUI(){
 if(selectionDoc!==doc||focus44!==idx)setSelection([idx],idx)
 const n=selected44.size,all=doc.countPages()===n
 $('selected44').textContent=$('amount44').textContent=n+' selected'
 $('cropBatch').hidden=n<2;$('cropCount').textContent=n
 if(n<2)$('cropMany').checked=false
 $('bar44').hidden=n<2
 $('delete44').disabled=all
 $('remove').disabled=all
 $('all44').disabled=all
 $('clear44').disabled=n<2
 $('turn').title='Rotate '+n+' selected page(s) clockwise'
 $('remove').title='Delete '+n+' selected page(s)'
}
function pickPage(i,e={}){
 let next=i
 const toggle=e.ctrlKey||e.metaKey
 if(e.shiftKey){
  const ids=toggle?new Set(selected44):new Set()
  for(let k=Math.min(anchor44,i);k<=Math.max(anchor44,i);k++)ids.add(k)
  setSelection(ids,i,anchor44)
 }else if(toggle){
  const ids=new Set(selected44)
  if(ids.has(i)&&ids.size>1){
   ids.delete(i)
   next=ids.has(idx)?idx:[...ids].pop()
  }else ids.add(i)
  setSelection(ids,next)
 }else setSelection([i],i)
 if(next!==idx)go(next)
 else{selectionUI();watcher.update(doc,idx)}
 if(!panel.hidden){$('notice').textContent='';organize()}
}
function selectAllPages(){
 setSelection(order(),idx)
 selectionUI();watcher.update(doc,idx)
 if(!panel.hidden)organize()
}
function restorePages(ids){
 setSelection(ids,idx)
 selectionUI();watcher.update(doc,idx)
 if(!panel.hidden)organize()
}
function rotateSelection(degrees=90){
 const ids=sortedPages()
 change(d=>{
  for(const i of ids){
   const o=d.findPage(i)
   o.put('Rotate',(o.getInheritable('Rotate').asNumber()+360+degrees)%360)
  }
 })
 restorePages(ids)
}
function removePages(ids){
 const keep=order().filter(i=>!ids.has(i))
 if(!keep.length)throw Error('Keep at least one page.')
 if(!confirm('Delete '+ids.size+' selected page(s)?'))return
 const next=keep.findIndex(i=>i>=idx)
 change(d=>{for(const i of [...ids].sort((a,b)=>b-a))d.deletePage(i)},next<0?keep.length-1:next)
 $('notice').textContent='Deleted '+ids.size+' page(s).'
}
function reorderPages(source,gap){
 try{
  const group=selected44.has(source)?selected44:new Set([source])
  const ids=order(),moved=ids.filter(i=>group.has(i)),rest=ids.filter(i=>!group.has(i))
  const at=rest.filter(i=>i<gap).length
  const result=rest.slice(0,at).concat(moved,rest.slice(at))
  if(result.every((i,j)=>i===j))return
  change(d=>d.rearrangePages(result),at+moved.indexOf(source))
  restorePages(moved.map((_,i)=>at+i))
  const message='Moved '+moved.length+' page(s) to position '+(at+1)+'.'
  if(!panel.hidden)$('notice').textContent=message
  else status(message+' · Ctrl+Z to undo')
 }catch(e){if(!panel.hidden)$('notice').textContent=e.message;else status(e.message)}
}
const selectionActions={
 has:i=>selected44.has(i),count:()=>selected44.size,pick:pickPage,drop:reorderPages,all:selectAllPages,
 remove:()=>{if(selected44.size<doc.countPages())$(!panel.hidden?'remove':'delete44').click()}
}
click('all44',selectAllPages)
click('clear44',()=>pickPage(idx))
click('single44',()=>pickPage(idx))
click('rotate44',rotateSelection)
click('delete44',()=>removePages(selected44))
click('extract44',()=>extract(sortedPages(),'selection'))
function organize(){
 const others=tabs.filter(t=>t!==active)
 $('tab41').replaceChildren(new Option(others.length?'All other tabs in tab order':'No other tabs','all'),
  ...others.map(t=>new Option((tabs.indexOf(t)+1)+' · '+t.filename,String(tabs.indexOf(t)))))
 $('insert41').disabled=$('tab41').disabled=!others.length

 const n=doc.countPages()
 $('position').textContent='Page '+(idx+1)+' of '+n+'   ·   '+size(page.getBounds())
 write45('width',page.getBounds()[2])
 selectionUI()
 const ids=sortedPages()
 $('range').value=ranges44(ids)
 $('left').disabled=ids[0]===0
 $('right').disabled=ids.at(-1)===n-1
 $('split').disabled=idx===n-1
}
const toolHelp=document.createElement('div')
toolHelp.id='toolHelp'
toolHelp.popover='auto'
document.body.append(toolHelp)
for(const hint of document.querySelectorAll('.toolHint')){
 hint.popoverTargetElement=toolHelp
 hint.onclick=()=>{
  toolHelp.textContent=hint.title
  const r=hint.getBoundingClientRect()
  toolHelp.style.top=r.bottom+6+'px'
  toolHelp.style.left=Math.max(8,Math.min(innerWidth-348,r.right-320))+'px'
 }
}
function collapse43(){
 if(!$('tools').hidden)$('reader').value=$('owner').value=''
 panel.hidden=$('tools').hidden=$('menus43').hidden=true
 for(const id of ['pages','utilities'])$(id).setAttribute('aria-expanded','false')
}
function showMenu43(id){
 if(!doc)return status('Open a PDF or image first.')
 const pages=id==='pages',target=pages?panel:$('tools'),opening=target.hidden
 collapse43()
 if(!opening)return
 if(isSheetOpen47())closeSheet47()
 target.hidden=$('menus43').hidden=false
 $(id).setAttribute('aria-expanded','true')
 $('menus43').scrollTop=0
 if(pages){$('notice').textContent='';organize()}
 else message('')
}
for(const id of ['pages','utilities'])click(id,()=>showMenu43(id))
for(const id of ['exitTools','done'])click(id,collapse43)
for(const picker of document.querySelectorAll('.groupPicker')){
 picker.onchange=()=>{
  $('reader').value=$('owner').value=''
  for(const option of picker.options)$(option.value).hidden=!option.selected
  $('notice').textContent=''
  message('')
 }
}
window.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||$('menus43').hidden||document.querySelector('dialog[open],:popover-open')||!$('inline42').hidden)return
 const opener=$(panel.hidden?'utilities':'pages')
 collapse43();opener.focus();e.preventDefault();e.stopImmediatePropagation()
},true)
function change(fn,next=idx){
 requireEditable('edit this PDF')
 const before=snapshot(),d=openBytes(before)
 try{fn(d)}catch(e){d.destroy();throw e}
 redoStack=[];history.push([before,idx]);trimHistory()
 dirty=true;idx=next;setDoc(d);if(!panel.hidden)organize()
}
const order=()=>Array.from({length:doc.countPages()},(_,i)=>i)
action('left',()=>reorderPages(idx,sortedPages()[0]-1))
action('right',()=>reorderPages(idx,sortedPages().at(-1)+2))
action('remove',()=>removePages(selected44))
action('turn',rotateSelection)
action('resize',()=>{
 const width=read45('width')
 if(!(width>=72/25.4-1e-6&&width<=5000*72/25.4+1e-6))throw Error('Enter a width between '+formatted45(72/25.4)+' and '+formatted45(5000*72/25.4)+' '+unit45+'.')
 const factor=width/page.getBounds()[2]
 change(d=>{
 const o=d.findPage(idx)
 if(o.get('Annots').length)throw Error('Page contains annotations or links. Flatten or remove them before resizing.')
 for(const key of ['MediaBox','CropBox','BleedBox','TrimBox','ArtBox']){
 const box=o.getInheritable(key)
 if(box.length===4)o.put(key,[0,1,2,3].map(i=>box.get(i).asNumber()*factor))
 }
 const old=o.get('Contents'),streams=d.newArray(),s=factor.toFixed(10)
 streams.push(d.addStream('q '+s+' 0 0 '+s+' 0 0 cm\n',{}))
 if(old.isArray())for(let i=0;i<old.length;i++)streams.push(old.get(i))
 else if(!old.isNull())streams.push(old)
 streams.push(d.addStream('\nQ\n',{}));o.put('Contents',streams)
 })
})
function copyOne(map,dst,src,i,at){
 map.graftPage(at,src,i)
 const unit=src.findPage(i).get('UserUnit')
 if(!unit.isNull())dst.findPage(at).put('UserUnit',unit.asNumber())
}
function copyPages(dst,src,indices,start){
 const map=dst.newGraftMap()
 try{indices.forEach((i,k)=>copyOne(map,dst,src,i,start+k))}
 finally{map.destroy()}
}
action('merge',()=>$('append').click())
async function insertFiles(items,at=idx+1,requirePanel=true){
 if(!items.length)return
 const owner=doc,position=idx,before=snapshot(),draft=openBytes(before)
 const dirtyRevision=history.length
 let start=at
 $('merge').disabled=$('insert41').disabled=true
 try{
  for(const item of items){
   $('notice').textContent='Inserting '+(item.filename||item.name)
   let src
   src=item.doc?copyTab(item):await openInputAsync(item,item.name,msg=>{$('notice').textContent=msg})
   try{
    if((requirePanel&&panel.hidden)||owner!==doc||idx!==position||dirtyRevision!==history.length)throw Error('Page changed. No files inserted.')
    if(src.needsPassword()||!src.countPages())throw Error('Open and unlock the file in a tab first.')
    if(hasRedactions(null,src))throw Error(redactionWarning)
    src.bake(true,true)
    const n=src.countPages()
    copyPages(draft,src,Array.from({length:n},(_,i)=>i),start)
    start+=n
   }finally{src.destroy()}
  }
 }catch(e){draft.destroy();throw e}
 finally{$('merge').disabled=false;$('insert41').disabled=tabs.length<2}
 redoStack=[];history.push([before,position]);trimHistory()
 dirty=true;idx=at;setDoc(draft);if(!panel.hidden)organize()
 $('notice').textContent='Inserted '+(start-at)+' pages. Close Pages to undo.'
}
action('insert41',()=>insertFiles($('tab41').value==='all'?tabs.filter(t=>t!==active):[tabs[+$('tab41').value]]))
$('append').onchange=async e=>{
 const files=[...e.target.files];e.target.value=''
 try{await insertFiles(files)}catch(e){$('notice').textContent=e.message}
}
function extract(indices,suffix){
 requireEditable('extract pages from this PDF')
 if(hasRedactions(indices))throw Error(redactionWarning)
 const src=openBytes(snapshot()),out=new M.PDFDocument()
 try{
 src.bake(true,true);copyPages(out,src,indices,0)
 const buf=out.saveToBuffer('compress')
 let blobBytes
 try{blobBytes=buf.asUint8Array().slice()}finally{buf.destroy()}
 const link=document.createElement('a')
 link.download=filename.replace(/\.(pdf|jpe?g|png|tiff?|bmp|gif)$/i,'')+'-'+suffix+'.pdf'
 link.href=URL.createObjectURL(new Blob([blobBytes],{type:'application/pdf'}))
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 }finally{src.destroy();out.destroy()}
}
function pageRange(value=$('range').value){
 const selected=new Set()
 for(const part of value.split(',')){
 const m=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/)
 const a=Number(m?.[1]),b=Number(m?.[2]||a)
 if(!(a>=1&&a<=b&&b<=doc.countPages()))throw Error('Enter valid page numbers, for example 1-3, 5.')
 for(let i=a;i<=b;i++)selected.add(i-1)
 }
 return selected
}
action('delete41',()=>removePages(pageRange()))
action('tabExtract42',()=>{
 const ids=[...pageRange()]
 if(hasRedactions(ids))throw Error(redactionWarning)
 const src=openBytes(snapshot()),out=new M.PDFDocument()
 try{src.bake(true,true);copyPages(out,src,ids,0)}
 catch(e){out.destroy();throw e}
 finally{src.destroy()}
 collapse43();generatedTab(out,'Extracted.pdf')
})
action('extract',()=>{
 const selected=pageRange()
 extract([...selected],'selection');$('notice').textContent='Requested export of '+selected.size+' pages.'
})
action('split',()=>{
 if(hasRedactions())throw Error(redactionWarning)
 const a=order()
 extract(a.slice(0,idx+1),'part-1');extract(a.slice(idx+1),'part-2')
 $('notice').textContent='Two downloads requested. Check both files.'
})

// Editable PDF annotations. Bounds use MuPDF page coordinates.
const palette=[[0],[1,0,0,0],[0,1,0,0],[0,0,1,0],[1]]
const coords=['ox','oy','ow','oh'],mm=25.4/72
function editable(p){return p?p.getAnnotations().filter(a=>['FreeText','Stamp','Square','Circle'].includes(a.getType())):[]}
function formatFields(text,shape){
 for(const id of ['words','font','face','justify'])$(id).hidden=!text
 $('style').hidden=!text&&!shape
 $('inside').hidden=$('outline').hidden=!shape
 $('paint').lastElementChild.hidden=tool()!==9
 $('inside').lastElementChild.hidden=tool()!==9
 if(tool()!==9){
 if($('paint').selectedIndex===5)$('paint').selectedIndex=0
 if($('inside').selectedIndex===6)$('inside').selectedIndex=0
 }
}
function textStyle(a){
 const size=+$('pt').value
 if(!$('words').value.trim()||!(size>=1&&size<=500))throw Error('Enter text and a valid size.')
 a.setDefaultAppearance($('face').value,size,palette[$('paint').selectedIndex]??a.getDefaultAppearance().color)
 a.setQuadding($('justify').selectedIndex);a.setContents($('words').value)
}
function shapeStyle(a){
 const width=+$('stroke').value
 if(!(width>=.1&&width<=50))throw Error('Stroke must be 0.1–50 pt.')
 a.setBorderWidth(width)
 if($('paint').selectedIndex<5)a.setColor(palette[$('paint').selectedIndex])
 if($('inside').selectedIndex<6)a.setInteriorColor(palette[$('inside').selectedIndex-1]||[])
}
function fields([x,y,r,b]){
 ;[x,y,r-x,b-y].forEach((v,i)=>$(coords[i]).value=(v*mm).toFixed(3))
}
function bounds(){
 const [x,y,w,h]=coords.map(id=>$(id).valueAsNumber/mm)
 return [x,y,x+w,y+h]
}
function mark(){
 const [x,y,r,b]=bounds()
 $('box').hidden=false
 Object.assign($('box').style,{left:x*z+'px',top:y*z+'px',width:(r-x)*z+'px',height:(b-y)*z+'px'})
}
function listObjects(){
 const items=$('items'),arr=editable(page)
 items.replaceChildren(...arr.map((a,i)=>new Option((i+1)+' · '+a.getType()+' '+a.getContents().slice(0,26),i)))
 if(!arr.length)items.add(new Option('No editable annotations'))
 $('geometry').hidden=!arr.length
 choose()
}
function choose(){
 const a=editable(page)[$('items').selectedIndex]
 const type=a?.getType()
 formatFields(type==='FreeText',type==='Square'||type==='Circle')
 if(!a)return
 fields(a.getRect());mark()
 $('paint').selectedIndex=5;$('inside').selectedIndex=6
 if(type==='FreeText'){
 const da=a.getDefaultAppearance()
 $('words').value=a.getContents();$('pt').value=da.size||12
 $('face').value=da.font
 if(!$('face').value)$('face').selectedIndex=0
 $('justify').selectedIndex=a.getQuadding()
 }else if(type!=='Stamp')$('stroke').value=a.getBorderWidth()
}
function modify(remove){
 const i=$('items').selectedIndex
 if(!editable(page)[i])throw Error('Select an editable annotation first.')
 change(d=>{
 const p=d.loadPage(idx),a=editable(p)[i]
 if(remove)p.deleteAnnotation(a)
 else{
 const r=bounds(),[x,y,b,h]=r,[,,w,t]=p.getBounds()
 if(!(x>=-.01&&y>=-.01&&b<=w+.01&&h<=t+.01&&b-x>=2&&h-y>=2))throw Error('Keep the object within the page.')
 a.setRect(r)
 if(a.getType()==='FreeText')textStyle(a)
 else if(a.getType()!=='Stamp')shapeStyle(a)
 a.update()
 }
 p.update();p.destroy()
 })
 $('items').selectedIndex=Math.min(i,$('items').options.length-1);choose()
}
$('items').onchange=choose
for(const id of coords)$(id).oninput=mark
click('centerX',()=>{$('ox').value=((page.getBounds()[2]*mm-$('ow').value)/2).toFixed(3);mark()})
click('centerY',()=>{$('oy').value=((page.getBounds()[3]*mm-$('oh').value)/2).toFixed(3);mark()})
click('discard',()=>{if(confirm('Delete selected annotation?'))modify(true)})
$('tool').onchange()

click('production',()=>{
 if(!doc)return status('Open a PDF or image first.')
 $('progress').textContent='';$('press').showModal()
 $('pageno40').max=doc.countPages()
 $('pageno40').value=idx+1
 $('intent31').replaceChildren()
 try{
 for(const choice of outputIntents(doc))$('intent31').add(new Option(choice.name,String(choice.index)))
 }catch(e){$('progress').textContent=e.message}
 $('use31').disabled=!$('intent31').length
 if(!$('intent31').length)$('intent31').add(new Option('No CMYK profile embedded',''))
 refresh40();view40('profile40');list41()
})
click('use31',()=>{
 try{setOutput(embeddedProfile(doc,Number($('intent31').value)))}
 catch(e){$('progress').textContent=e.message}
})
click('exitPress',()=>$('press').close())
function setOutput(next){
 const previous=outputProfile
 $('notice41').textContent=''
 if(next&&+$('machine41').value){
  const c=condition41()
  const description=next.info.description
  const ref=/PSO Coated v3/i.test(description)?51:/PSO Uncoated v3/i.test(description)?52:null
  if(ref&&ref!==c.ref){
   next.space.destroy()
   throw Error('FOGRA'+ref+' is not the reference for this media. Load the matching ICC or use Manual profile for simulation.')
  }
 }
 outputProfile=next
 try{render()}catch(e){outputProfile=previous;next?.space.destroy();render();throw e}
 previous?.space.destroy()
 $('selectedProfile').textContent=next?.name??'DeviceCMYK · default'
 refresh40();$('progress').textContent='Preview updated.'
}
click('defaultProfile',()=>setOutput(null))
function busy(value){
 for(const el of $('press').querySelectorAll('button,input,select'))el.disabled=value
 $('use31').disabled=value||!$('intent31').value
 if(!value){buttons40();controls41()}
 $('press').oncancel=value?e=>e.preventDefault():null
}
$('icc').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 busy(true)
 try{
 if(f.size>16777216)throw Error('Profile exceeds 16 MB.')
 setOutput(profile(new Uint8Array(await f.arrayBuffer()),f.name))
 }catch(e){$('progress').textContent=e.message}finally{busy(false)}
}
async function exportProof(plates,press=false){
 if(hasRedactions($('scope').selectedIndex?order():[idx]))return $('progress').textContent=redactionWarning
 busy(true)
 const notify=s=>$('progress').textContent=s
 try{
 const bytes=await proof(doc,$('scope').selectedIndex?order():[idx],+$('resolution').value,outputProfile,plates,notify,press)
 const a=document.createElement('a')
 a.download=filename.replace(/\.(pdf|jpe?g|png|tiff?|bmp|gif)$/i,'')+(press?'-press-copy':plates?'-channels':'-CMYK')+'.pdf'
 a.href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 notify('Export requested. Verify the downloaded proof.')
 }catch(e){notify(String(e))}finally{busy(false)}
}
click('flat28',()=>exportProof(false,true))
click('plates',()=>exportProof(true))
click('cmykPDF',()=>exportProof(false))

import {compare67,ticket67} from './planning67.js'
import {stocks72,case66,cover65,offset62,cutSteps54,nestStocks,outputSides,partnerSlot,layout,sheets,sheetCSV,cutGuides,slotOrigin,labelLayout,hitTestSlot,swapSlots} from './impose.js'
let sheetJob,sideIndex=0,pageAngles38={}
const imposeFactors={in:25.4,cm:10,mm:1}
const imposeFieldIds=['sw','sh','iw34','ih34','margin34','space34','gapY47','bleed34','cellW','cellH','mLeft','mRight','mTop','mBottom','cellPad','gapX','gapYGrid','inset','bleed','grip33','extra33','creep33','backShiftX','backShiftY']
let imposeUnit='in'
const toMm=v=>v*imposeFactors[imposeUnit]
const fromMm=v=>+(v/imposeFactors[imposeUnit]).toFixed(4)
const exact36=new Map()
function write36(id,value){
 $(id).value=fromMm(value)
 exact36.set(id,{text:$(id).value,mm:value})
}
function read36(id){
 const stored=exact36.get(id)
 return stored?.text===$(id).value?stored.mm:toMm($(id).valueAsNumber)
}
function swap36(){
 const w=read36('sw'),h=read36('sh')
 write36('sw',h);write36('sh',w)
}

function syncImposeUnit(next){
 if(next===imposeUnit)return
 const values=imposeFieldIds.map(id=>[id,read36(id)])
 imposeUnit=next
 for(const [id,v] of values)if(Number.isFinite(v))write36(id,v)
 localStorage.imposeUnit=next
 $('imposeUnit').value=next
}
syncImposeUnit(Object.hasOwn(imposeFactors,localStorage.imposeUnit)?localStorage.imposeUnit:'in')
for(const [id,val] of Object.entries({sw:450,sh:320,iw34:50,ih34:30,margin34:5,space34:3}))write36(id,val)
// Production estimates use physical sheets, not exported PDF side counts.
let candidate51=null
function run51(o,p){
 const value=id=>Math.max(0,+$(id).value||0)
 const setup=Math.ceil(value('makeReady51')),total=p.good+p.waste+setup
 const area=total*o.W*o.H/1e6,impressions=p.sides.length*p.passes
 const cost=total*value('price51')+impressions*value('click51')
 const notes=[p.good+' net + '+p.waste+' extra + '+setup+' setup = '+total+' sheets',impressions+' production impressions']
 if(value('gsm51'))notes.push((area*value('gsm51')/1000).toFixed(2)+' kg of paper at '+value('gsm51')+' gsm')
 if(cost)notes.push('Estimated '+(value('price51')&&value('click51')?'paper + sides':value('price51')?'paper only':'sides only')+': '+cost.toFixed(2)+' (excludes setup impressions, plates and finishing)')
 return {total,area,notes}
}
function press51(kind){
 if(kind==='custom')return
 const offset=kind==='offset'
 const dims=offset?[700,500]:[304.8,457.2]

 $('stock33').value=dims.join(',')
 write36('sw',dims[0]);write36('sh',dims[1])
 write36('grip33',offset?12:0)
 $('barInk33').checked=offset
 $('marks').checked=true
 $('auto33').checked=true
 $('scaleFit').checked=false
 $('backupMethod').value='sheetwise'
 $('duplexFlip').value='long'
 for(const id of ['mLeft','mRight','mTop','mBottom','cellW','cellH','gapX','gapYGrid']){
  exact36.delete(id);$(id).value=''
 }
 for(const id of ['cellPad','extra33','backShiftX','backShiftY'])write36(id,0)
 $('waste33').value=offset?5:2
 $('guides47').checked=true
 sideIndex=0
}
function compare51(){
 const box=$('choices51'),o=candidate51
 if(!box.hidden){box.hidden=true;return}
 box.hidden=false;box.replaceChildren()
 if(!o){box.textContent='Check the page range and dimensions first.';return}
 const choices=[],seen=new Set(),kind=$('press51').value
 for(const option of $('stock33').options){
  if(!option.value)continue
  const [a,b]=option.value.split(',').map(Number)
  const key=[a,b].sort((x,y)=>x-y).join(',')
  if(seen.has(key))continue
  seen.add(key)
  if(kind==='digital'&&Math.max(a,b)>483||kind==='offset'&&Math.max(a,b)<460)continue
  let best
  for(const [W,H] of [[a,b],[b,a]]){
   try{
    const test={...o,W,H,auto:!o.book,scaleToFit:false}
    const p=layout(doc,test),{area,total}=run51(test,p)
    const entry={W,H,area,total,slots:p.cols*p.rows,name:option.textContent.split(' · ')[0].replace(' landscape','')}
    if(!best||area<best.area||area===best.area&&entry.slots>best.slots)best=entry
   }catch{}
  }
  if(best)choices.push(best)
 }
 const full=o.mode==='labels'&&o.packing==='full'
 choices.sort((a,b)=>full?b.slots-a.slots||a.area-b.area:a.area-b.area||a.total-b.total)
 box.textContent=choices.length?(full?'Most items per sheet first':'Least stock area first · includes extras and setup')+' · '+(o.mode==='labels'?'label size':o.pageW||o.pageH?'custom slots':'auto grid, no sheet scaling'):'No stock fits. Review bleed, trim and margins or choose Custom.'
 for(const entry of choices){
  const {W,H,name,slots,total,area}=entry
  const row=button(name+' · '+slots+' up · '+total+' sheets',()=>{
   write36('sw',W);write36('sh',H)
   $('stock33').value=W+','+H
   if(o.mode!=='labels'){$('auto33').checked=!o.book;$('scaleFit').checked=false}
   sideIndex=0;sheetPlan()
  })
  const sub=document.createElement('small')
  sub.textContent=fromMm(W)+' × '+fromMm(H)+' '+imposeUnit+' · '+area.toFixed(2)+' m²'
  row.append(sub);box.append(row)
 }
}
click('compare51',compare51)
click('runTicket51',()=>$('ticket36').click())

function sheetPlan(){
 candidate51=null
 $('choices51').hidden=true
 const supportsPair=['repeat','grid','stack'].includes($('layout').value)
 $('pairRow51').hidden=!supportsPair
 const paired=supportsPair&&$('pair51').checked
 $('pairSetup52').hidden=!paired
 $('flip52').value=$('duplexFlip').value
 $('duplexFlip').parentElement.hidden=paired
 $('backupMethod').parentElement.hidden=paired
 $('export52').hidden=!(paired||$('layout').value==='book')
 if($('export52').hidden)$('export52').value='all'
 $('pairInfo52').textContent='Select complete pairs in source order.'

 for(const option of $('preset34').options){
  if(!option.value)continue
  const [w,h,shape]=option.value.split(',')
  option.textContent=fromMm(+w)+(shape==='oval'&&w===h?'':' × '+fromMm(+h))+' '+imposeUnit+(shape==='oval'?' circle':'')
 }
 $('rangeBox36').hidden=$('scope47').value!=='range'
 $('check36').hidden=true
 const previous=sheetJob
 $('stocks47').hidden=true
 $('imposeUnit').value=imposeUnit
 const mode=$('layout').value,book=mode==='book',auto=!book&&$('auto33').checked
 const digital=mode==='labels'
 $('labels34').hidden=$('cut34').hidden=!digital
 for(const id of ['trim33','gap33','note33'])$(id).hidden=digital
 for(const id of ['marks','barInk33'])$(id).parentElement.hidden=digital
 const quantities=digital&&$('pack34').value==='quantities'
 $('quantRow52').hidden=!quantities
 $('copies33').parentElement.hidden=digital&&($('pack34').value==='full'||quantities)
 $('count38').hidden=book||digital
 $('turnLabel33').hidden=book||digital
 $('grid33').hidden=$('extraLabel33').hidden=book||digital
 if(digital&&$('press51').value==='offset'){
  $('gap33').hidden=false;$('barInk33').parentElement.hidden=false
 }

 $('scaleFitLabel').hidden=digital
 $('customBoxPanel').hidden=digital
 $('sigLabel33').hidden=$('bookOptPanel').hidden=$('bookProPanel').hidden=!book
 $('gridOrderLabel').hidden=book||digital||mode==='repeat'
 $('stackBatchLabel').hidden=mode!=='stack'
 $('prepressPanel').hidden=digital
 $('cols').disabled=$('rows').disabled=auto||book
 $('pageRot33').disabled=$('turn33').disabled=auto
 if($('sw').valueAsNumber>0&&$('sh').valueAsNumber>0)$('sheetOrient').value=$('sw').valueAsNumber>=$('sh').valueAsNumber?'landscape':'portrait'
 $('guide33').textContent=({
 book:'Each signature is folded separately. Print both sides and verify the back orientation. Final blanks pad to four pages.',
 grid:'Single-sided, left to right and top to bottom. Each pass prints one complete set.',
 stack:'Keep sheet 1 on top. Cut the stack, then collect piles left to right, top to bottom for sequential pages.',
 repeat:'Each source page fills a separate sheet side. Repeat the exported set as shown to meet quantity.'
 })[mode]+' Counts estimate stock only. Export contains one set.'
 if(digital)$('guide33').textContent='Each PDF page is one design. Sizes in '+imposeUnit+'. Fill crops the source trim to include bleed. Check the artwork preview. Corner circles print in 100% K outside the bleed. The cut PDF contains only the item contours. Print at actual size.'
 function number(id,min,max){
  const v=$(id).valueAsNumber
  if(!(v>=min&&v<=max))throw Error('Check '+($(id).parentElement.firstChild.textContent||id)+' ('+min+'–'+max+').')
  return v
 }
 const dim=(id,min,max)=>{
  const v=read36(id)
  if(!Number.isFinite(v)||v<min-1e-7||v>max+1e-7)throw Error('Check '+$(id).parentElement.firstChild.textContent+' ('+fromMm(min)+'–'+fromMm(max)+' '+imposeUnit+').')
  return +v.toFixed(6)
 }
 sheetJob=null
 try{
  for(const id of ['gsm51','makeReady51','price51','click51']){
   if(!$(id).validity.valid)throw Error('Check '+$(id).parentElement.firstChild.textContent+'.')
  }
  const opt=digital?{
   mode,unit:imposeUnit,W:dim('sw',1,5000),H:dim('sh',1,5000),itemW:dim('iw34',1,5000),itemH:dim('ih34',1,5000),shape:$('shape34').value,
   orientation:$('orient34').value,margin:dim('margin34',0,500),spacing:dim('space34',0,500),spacingY:$('gapY47').value===''?undefined:dim('gapY47',0,500),bleed:dim('bleed34',0,50),
   dots:$('dots35').checked,fit:$('fit34').value,packing:$('pack34').value,quantity:quantities||$('pack34').value==='full'?1:number('copies33',1,200000),
   waste:number('waste33',0,100),trim:null,grip:0,marks:false,dieCut:$('dieCut33')?.checked||false
   }:{mode,unit:imposeUnit,book,auto,scaleToFit:$('scaleFit').checked,pageW:$('cellW').value===''?0:dim('cellW',0.01,5000),pageH:$('cellH').value===''?0:dim('cellH',0.01,5000),marginLeft:$('mLeft').value===''?null:dim('mLeft',0,1000),marginRight:$('mRight').value===''?null:dim('mRight',0,1000),marginTop:$('mTop').value===''?null:dim('mTop',0,1000),marginBottom:$('mBottom').value===''?null:dim('mBottom',0,1000),padding:dim('cellPad',0,500),gapX:$('gapX').value===''?null:dim('gapX',0,500),gapY:$('gapYGrid').value===''?null:dim('gapYGrid',0,500),binding:$('binding33').value,rtl:$('rtlBook').checked,creep:dim('creep33',0,100),creepMode:$('creepMode').value,collatingMarks:$('collatingMarks').checked,backupMethod:$('backupMethod').value,gridOrder:$('gridOrder').value,cutStackBatch:$('stackBatch').valueAsNumber||0,duplexFlip:$('duplexFlip').value,backShiftX:dim('backShiftX',-500,500),backShiftY:dim('backShiftY',-500,500),foldMarks:$('foldMarks').checked,slugLine:$('slugLine').checked,bar:$('barInk33').checked,rotation:+$('pageRot33').value,turn:(+$('pageRot33').value)%180===90,signature:+$('sig33').value,cols:book||auto?2:number('cols',1,12),rows:book||auto?1:number('rows',1,12),W:dim('sw',1,5000),H:dim('sh',1,5000),bleed:dim('bleed',0,50),trim:$('inset').value===''?null:dim('inset',0,1000),marks:$('marks').checked,dieCut:$('dieCut33')?.checked||false,grip:dim('grip33',0,500),extra:book?0:dim('extra33',0,500),copies:number('copies33',1,10000000),waste:number('waste33',0,100)}
  if(digital&&!Number.isInteger(opt.quantity))throw Error("Enter whole copies.")
  if(!digital&&![opt.cols,opt.rows,opt.copies].every(Number.isInteger))throw Error('Use whole rows, columns and copies.')
  if($('useIntent').checked){if(!outputProfile)throw Error('Load a CMYK profile in Print production first.');opt.profile=outputProfile}
  opt.ids=$('scope47').value==='range'?[...pageRange($('range36').value)]:$('scope47').value==='current'?[idx]:$('scope47').value==='selected'?sortedPages():order()
  if(hasRedactions(opt.ids))throw Error(redactionWarning)
  opt.pageAngles={...pageAngles38}
  if(quantities){
   $('quantHint52').textContent='Pages '+opt.ids.slice(0,12).map(i=>i+1).join(', ')+(opt.ids.length>12?'…':'')+' · Use 0 to skip.'
   opt.quantities=$('quant52').value.split(',').map(v=>/^\d+$/.test(v.trim())?Number(v):NaN)
  }
  opt.paired=paired
  if(paired){
   opt.pairOrder=$('pairOrder52').value
   opt.backTurn=$('turn52').value==='auto'?undefined:Number($('turn52').value)
   opt.backupMethod='sheetwise'
  }
  if(digital&&$('press51').value==='offset'){
   opt.grip=dim('grip33',0,500);opt.bar=$('barInk33').checked
  }
  if(!book&&!opt.paired){
   opt.backShiftX=opt.backShiftY=0;opt.duplexFlip='long';opt.backupMethod='sheetwise'
  }
  candidate51=opt
  const plan=layout(doc,opt)
  if(auto&&!digital){$('cols').value=plan.cols;$('rows').value=plan.rows;$('pageRot33').value=String(plan.rotation??(plan.turn?90:0));$('turn33').checked=plan.turn}
  const warnings=[]
  if(arrangementDirty47){
   const before=previous?.plan
   if(before&&previous.opt.mode===mode&&String(previous.opt.ids)===String(opt.ids)&&before.cols===plan.cols&&before.rows===plan.rows&&JSON.stringify({...previous.opt,profile:null,waste:0,unit:'',pageAngles:null,dieCut:false,marks:false,slugLine:false,foldMarks:false,collatingMarks:false})===JSON.stringify({...opt,profile:null,waste:0,unit:'',pageAngles:null,dieCut:false,marks:false,slugLine:false,foldMarks:false,collatingMarks:false})){
    plan.sides=before.sides;renderKey47=null
   }else{
    arrangementDirty47=false;$('resetOrder47').hidden=true
    warnings.push('Layout changed. Check the new page order.')
   }
  }
  if(digital&&opt.fit==='cover'){
   const ratio=(opt.itemW+2*opt.bleed)/(opt.itemH+2*opt.bleed)
   const affected=plan.pages.filter(p=>{const r=p.offset%180?p.h/p.w:p.w/p.h;return Math.min(r/ratio,ratio/r)<0.99})
   if(affected.length)warnings.push('Fill crops artwork on '+affected.length+' of '+plan.pages.length+' pages. Check edges.')
  }
  if(!digital&&plan.pages.some(p=>p.mixed||p.offset%180))warnings.push("Each page fits its slot. Check size and margins.")
  else if(plan.scale&&Math.abs(plan.scale-1)>0.0001)warnings.push('Artwork scaled to '+(plan.scale*100).toFixed(2)+'%.')
  $('check36').textContent=warnings.join(' ')
  $('check36').hidden=!warnings.length
  sheetJob={plan,opt}
  $('plan').textContent=plan.summary+(digital?'':'\nPrint '+plan.passes.toLocaleString()+' set(s) before extra stock.')
  $('side33').max=plan.sides.length
 }catch(e){$('plan').textContent=e.message}
 for(const id of ['makeSheet','csv33','render33','side33','cut34','dieCutMarks','ticket36'])$(id).disabled=!sheetJob
 $('best47').disabled=!sheetJob
 $('best47').hidden=$('press51').value==='offset'
 $('runTicket51').disabled=!sheetJob
 const press=$('press51').value
 $('pressHint51').textContent=press==='custom'?'':press==='offset'?'Bottom gripper '+fromMm(read36('grip33'))+' '+imposeUnit+($('barInk33').checked?' · 9 mm control strip':'')+' · Verify press limits.':'Digital stock · Check printer margins.'
 $('estimate51').textContent=sheetJob?run51(sheetJob.opt,sheetJob.plan).notes.join('\n'):'Check the layout first.'
 if(sheetJob?.opt.paired){
  const p=sheetJob.plan
  $('pairInfo52').textContent=p.items+' pairs · '+(p.mirrorRows?'Rows':'Columns')+' reversed on backs · '+p.backTurn+'° back rotation. Proof before printing.'
  $('guide33').textContent='Print duplex at actual size. Swap items moves matching fronts and backs together.'
 }

 const n=+$('cols').value*+$('rows').value
 $('up38').value=auto?'auto':[...$('up38').options].some(x=>x.value===String(n))?String(n):'custom'
 refreshEasy37()
 showSide(sideIndex,120)
 return sheetJob
}
let artwork47=true,source47=null,timer47,renderKey47,proof47
let arrangeMode47=false,dragSlot47=null,arrangementDirty47=false
const stage47=$('stage47'),canvas47=$('canvas33')
let pan47=null
function sheetPoint47(e){
 if(!sheetJob)return [0,0]
 const box=canvas47.getBoundingClientRect()
 const W=sheetJob.opt.W/mm,H=sheetJob.opt.H/mm
 const back=sheetJob.opt.paired&&sideIndex%2===1
 return [(e.clientX-box.left)*W/box.width-(back?sheetJob.plan.backShiftX:0),(e.clientY-box.top)*H/box.height-(back?sheetJob.plan.backShiftY:0)]
}
function drawDragOverlay47(){
 if(!sheetJob||!dragSlot47)return
 const {plan,opt}=sheetJob,side=plan.sides[sideIndex]
 showSideSnapshot47()
 const g=canvas47.getContext('2d')
 const W=opt.W/mm,sx=canvas47.width/W
 g.save();g.scale(sx,sx)
 if(opt.paired&&sideIndex%2)g.translate(plan.backShiftX,plan.backShiftY)
 for(const [slot,color] of [[dragSlot47.from,'#086bdc'],[dragSlot47.over,'#0d9488']]){
  if(slot<0||slot>=side.length)continue
  const [x,y]=slotOrigin(plan,slot)
  g.fillStyle=slot===dragSlot47.over&&slot!==dragSlot47.from?'rgba(13,148,136,0.22)':'rgba(8,107,220,0.16)'
  g.strokeStyle=color;g.lineWidth=3/sx
  g.fillRect(x,y,plan.w,plan.h);g.strokeRect(x,y,plan.w,plan.h)
 }
 g.restore()
}
let snapshot47=null
function showSideSnapshot47(){
 if(snapshot47)canvas47.getContext('2d').putImageData(snapshot47,0,0)
}
canvas47.onpointerdown=e=>{
 if(e.button!==0||!e.isPrimary||!sheetJob)return
 if(arrangeMode47){
  const [ptX,ptY]=sheetPoint47(e)
  const side=sheetJob.plan.sides[sideIndex]
  const slot=hitTestSlot(sheetJob.plan,side.length,ptX,ptY)
  if(slot>=0){
   canvas47.setPointerCapture(e.pointerId)
   const g=canvas47.getContext('2d')
   snapshot47=g.getImageData(0,0,canvas47.width,canvas47.height)
   dragSlot47={id:e.pointerId,from:slot,over:slot}
   canvas47.style.cursor='grabbing'
   drawDragOverlay47()
   return
  }
 }
 if(+$('zoom47').value<=1)return
 canvas47.setPointerCapture(e.pointerId)
 pan47={id:e.pointerId,x:e.clientX+stage47.scrollLeft,y:e.clientY+stage47.scrollTop}
 canvas47.style.cursor='grabbing'
}
canvas47.onpointermove=e=>{
 if(dragSlot47?.id===e.pointerId&&sheetJob){
  const [ptX,ptY]=sheetPoint47(e)
  const side=sheetJob.plan.sides[sideIndex]
  const over=hitTestSlot(sheetJob.plan,side.length,ptX,ptY)
  if(over!==dragSlot47.over){dragSlot47.over=over;drawDragOverlay47()}
  return
 }
 if(pan47?.id!==e.pointerId)return
 stage47.scrollLeft=pan47.x-e.clientX
 stage47.scrollTop=pan47.y-e.clientY
}
canvas47.onpointerup=e=>{
 if(dragSlot47?.id!==e.pointerId)return
 const {from,over}=dragSlot47
 dragSlot47=null;snapshot47=null
 canvas47.style.cursor=arrangeMode47?'grab':+$('zoom47').value>1?'grab':'default'
 if(sheetJob&&swapSlots(sheetJob.plan,sideIndex,from,over)){
  arrangementDirty47=true
  $('resetOrder47').hidden=false
  renderKey47=null
  showSide(sideIndex)
 }else if(sheetJob){
  showSide(sideIndex)
 }
}
canvas47.onlostpointercapture=()=>{
 dragSlot47=null;snapshot47=null;pan47=null
 canvas47.style.cursor=arrangeMode47||+$('zoom47').value>1?'grab':'default'
}
function release47(){
 clearTimeout(timer47)
 dragSlot47=null;snapshot47=null
 source47?.destroy();source47=null;proof47?.destroy();proof47=null;renderKey47=null
 canvas47.width=canvas47.height=1
}
let imposeOpen47=false
function isSheetOpen47(){return imposeOpen47}
function openSheet47(){
 requireEditable('open Imposition on this PDF')
 if(contMode)setContMode(false)
 $("qty53").value=""
 $('binding66').value='soft';$('art66').value='template'
 $('pages65').value=$('fixed65').value=$('spine65').value=''
 $('front65').value=1;$('back65').value=doc.countPages()
 $('source65').value=doc.countPages()===1?'wrap':'parts' 
 $("output60").value="art"
 $("mirror61").checked=false
 $("preset61").value=""
 $("remove61").disabled=true
 $("stock61").value=""
 collapse43()
 $('mixed70').checked=false
 $('pages70').value=''
 release47();sideIndex=0;artwork47=true
 pageAngles38={}
 $('source38').max=doc.countPages()
 $('source38').value=idx+1
 syncAngle38()
 $('zoom47').value='1'
 arrangementDirty47=false;$('resetOrder47').hidden=true
 $('arrange47').setAttribute('aria-pressed',String(arrangeMode47))
 $('arrange47').classList.toggle('chosen',arrangeMode47)
 $('export52').value='all'
 $('scope47').value=selected44.size>1?'selected':'all'
 $('scope47').options[2].textContent='Selected ('+selected44.size+')'
 $('scope47').options[1].textContent='Current page ('+(idx+1)+')'
 imposeOpen47=true
 document.body.classList.add('imposeView')
 drawTabs()
 $('config33').scrollTop=0
 sheetPlan()
}
function closeSheet47(){
 leaveNest53()
 if(!imposeOpen47)return
 imposeOpen47=false
 document.body.classList.remove('imposeView')
 sheetJob=null;release47()
 drawTabs()
}
function showSide(index,delay=0){
 clearTimeout(timer47)
 const job=sheetJob
 $('render33').textContent=artwork47?'Show layout':'Preview artwork'
 $('prev33').disabled=$('next33').disabled=true
 $('count33').textContent=$('caption33').textContent=$('metrics47').textContent=''
 $('empty47').hidden=false
 canvas47.hidden=true
 if(!job){
  $('empty47').textContent=$('plan').textContent
  return
 }
 const {opt,plan}=job,{sides,groups}=plan
 sideIndex=Math.max(0,Math.min(sides.length-1,Math.floor(index)||0))
 const side=sides[sideIndex]
 const actual=side.map(i=>plan.pages[i]).filter(Boolean)
 if(actual.length&&!actual.some(p=>p.source===+$('source38').value-1))$('source38').value=actual[0].source+1
 syncAngle38()
 $('side33').value=sideIndex+1
 $('prev33').disabled=sideIndex===0
 $('next33').disabled=sideIndex===sides.length-1
 $('count33').textContent='of '+sides.length
 const real=side.filter(i=>plan.pages[i]).length
 const face=opt.paired?'Sheet '+(1+Math.floor(sideIndex/2))+(sideIndex%2?' · Back':' · Front'):opt.book?'Signature '+groups[sideIndex]+' · Sheet '+(1+Math.floor(sideIndex/2))+' · '+(sideIndex%2?'Back':'Front'):'Side '+(sideIndex+1)
 $('caption33').textContent=($('sheet').classList.contains('easy37')?(opt.book||opt.paired?'Sheet '+(1+Math.floor(sideIndex/2))+(sideIndex%2?' · Back':' · Front'):'Side '+(sideIndex+1)):face)+' · '+real+' of '+plan.rows*plan.cols+' positions used'+(opt.paired&&($('ids47').checked||!artwork47)?' · Page / reverse':'')+(arrangementDirty47?' · Custom order':'')+($('guides47').checked?' · Pink trim'+(opt.bleed?', dashed blue bleed':'')+' · Preview only':'')
 const area=real*plan.w*plan.h*mm*mm*(plan.shape==='oval'?Math.PI/4:1)
 $('metrics47').textContent=fromMm(opt.W)+' × '+fromMm(opt.H)+' '+imposeUnit+'   ·   '+(area*100/(opt.W*opt.H)).toFixed(1)+'% finished area   ·   '+fromMm(plan.mx*mm)+' '+imposeUnit+' left   ·   '+fromMm(plan.my*mm)+' '+imposeUnit+' top'
 $('empty47').textContent='Preparing sheet…'
 timer47=setTimeout(()=>{
  if(job!==sheetJob||!isSheetOpen47())return
  try{
   drawSide47(job,side)
   canvas47.hidden=false;$('empty47').hidden=true
   const zoomed=+$('zoom47').value>1
   canvas47.style.cursor=zoomed?'grab':'default'
   if(zoomed){
    stage47.scrollLeft=(stage47.scrollWidth-stage47.clientWidth)/2
    stage47.scrollTop=(stage47.scrollHeight-stage47.clientHeight)/2
   }
  }catch(e){$('empty47').textContent='Preview unavailable · '+e.message}
 },delay)
}
function drawSide47(job,side){
 const {plan,opt}=job,cv=canvas47,zoom=+$('zoom47').value
 const W=opt.W/mm,H=opt.H/mm
 const scale=Math.min((stage47.clientWidth-40)/W,(stage47.clientHeight-40)/H)*zoom
 const s=Math.min(scale*Math.max(1.6,devicePixelRatio),Math.sqrt(12000000/(W*H)),6500/Math.max(W,H))
 cv.width=Math.ceil(W*s);cv.height=Math.ceil(H*s)
 cv.style.width=Math.max(1,Math.round(W*scale))+'px';cv.style.height=Math.max(1,Math.round(H*scale))+'px'
 const g=cv.getContext('2d')
 g.fillStyle='white';g.fillRect(0,0,cv.width,cv.height)
 if(artwork47){
  if(renderKey47!==side){
   if(!source47){
    const copy=openBytes(snapshot())
    try{copy.bake(true,true);source47=copy}catch(e){copy.destroy();throw e}
   }
   const pdf=openBytes(sheets(source47,opt,{...plan,sides:[side],previewStart:sideIndex},true))
   proof47?.destroy();proof47=pdf;renderKey47=side
  }
  const p=proof47.loadPage(0)
  let pm
  try{
   pm=p.toPixmap(M.Matrix.scale(s,s),M.ColorSpace.DeviceRGB,false)
   const data=pm.getPixels(),img=g.createImageData(pm.getWidth(),pm.getHeight())
   for(let i=0,j=0;i<data.length;i+=3,j+=4){
    img.data[j]=data[i];img.data[j+1]=data[i+1];img.data[j+2]=data[i+2];img.data[j+3]=255
   }
   g.putImageData(img,0,0)
  }finally{pm?.destroy();p.destroy()}
 }
 const guides=$('guides47').checked,ids=$('ids47').checked||!artwork47
 if(!guides&&!ids)return
 g.scale(s,s)
 const {w,h}=plan,d=opt.bleed/mm
 if(!artwork47||guides){
  g.fillStyle='#f9b84366';g.fillRect(0,H-opt.grip/mm,W,opt.grip/mm)
  if(opt.bar&&!artwork47){
   for(let k=0;k<4;k++)for(let j=0;j<4;j++){
    g.fillStyle=['#00bce6','#dc2490','#ffde00','#111111'][k]
    g.globalAlpha=1-j*.25;g.fillRect(W/2+(-43+k*22+j*5)/mm,2/mm,5/mm,5/mm)
   }
   g.globalAlpha=1
  }
  if(!artwork47)for(const dot of plan.dots||[]){
   g.beginPath();g.arc(dot.x,H-dot.y,dot.r,0,Math.PI*2);g.fillStyle='#000';g.fill()
  }
 }
 side.forEach((i,j)=>{
  const [left,top]=slotOrigin(plan,j),page=plan.pages[i]
  const back=opt.paired&&sideIndex%2===1,x=left+(back?plan.backShiftX:0),y=top+(back?plan.backShiftY:0)
  const outline=pad=>{
   g.beginPath()
   if(plan.shape==='oval')g.ellipse(x+w/2,y+h/2,w/2+pad,h/2+pad,0,0,Math.PI*2)
   else g.rect(x-pad,y-pad,w+2*pad,h+2*pad)
  }
  g.lineWidth=1.2/scale
  if(!artwork47){outline(0);g.fillStyle=page?'#e2efff':'#eee';g.fill();g.strokeStyle='#75a0d6';g.stroke()}
  if(guides&&page){
   if(d){outline(d);g.setLineDash([4/scale,3/scale]);g.strokeStyle='#0086ff';g.stroke();g.setLineDash([])}
   outline(0);g.strokeStyle='#f91c87';g.stroke()
  }
  if(ids){
   const mate=opt.paired&&plan.pages[plan.sides[sideIndex^1][partnerSlot(plan,j)]]
   const label=page?String(page.source+1)+(mate?' / '+(mate.source+1):'')+(page.offset?' ↻'+page.offset+'°':''):'–'
   const fs=Math.min((artwork47?14:24)/scale,h*.45,w/(label.length+1))
   g.font='600 '+fs+'px Arial';g.textAlign='center';g.textBaseline='middle'
   if(artwork47){
    const radius=fs*(.65+label.length*.23)
    g.fillStyle='#152b49dc';g.beginPath();g.arc(x+w/2,y+h/2,radius,0,2*Math.PI);g.fill()
   }
   g.fillStyle=artwork47?'white':'#194f8a';g.fillText(label,x+w/2,y+h/2)
  }
 })
}
function stockChoices47(){
 const box=$('stocks47')
 if(!box.hidden){box.hidden=true;return}
 const job=sheetJob
 if(!job)return
 const choices=[]
 for(const [name,a,b] of [['12 × 18',304.8,457.2],['11.5 × 18',292.1,457.2],['A3',297,420],['A4',210,297],['SRA3',320,450]]){
  let best
  for(const [W,H] of [[a,b],[b,a]]){
   try{
    const candidate=labelLayout(job.plan.pages,{...job.opt,W,H})
    const slots=candidate.cols*candidate.rows
    if(!best||slots>best.slots)best={W,H,name,slots,candidate}
   }catch{}
  }
  if(best)choices.push(best)
 }
 box.replaceChildren();box.hidden=false
 const full=job.opt.packing==='full'
 const area=entry=>entry.W*entry.H*(entry.candidate.good+entry.candidate.waste)
 box.textContent=choices.length?(full?'Most pieces per sheet first':'Least paper first · includes extra stock'):'No compatible stock'
 for(const {W,H,name,slots,candidate} of choices.sort((a,b)=>full?b.slots-a.slots:area(a)-area(b)||a.candidate.good-b.candidate.good)){
  const b=button(name+(W>H?' landscape':'')+' · '+slots+' up · '+candidate.good+(candidate.good===1?' sheet':' sheets'),()=>{
   write36('sw',W);write36('sh',H);$('stock33').value=W+','+H
   sheetPlan()
  })
  box.append(b)
 }
}
click('best47',stockChoices47)
for(const id of ['zoom47','guides47','ids47'])$(id).onchange=()=>showSide(sideIndex)
new ResizeObserver(()=>{if(sheetJob&&isSheetOpen47())showSide(sideIndex,80)}).observe(stage47)
click('impose',()=>{if(!doc)return status('Open a PDF or image first.');openSheet47()})
function digitalStock(){
 if($('stock33').value==='450,320'||(!$('stock33').value&&Math.abs(toMm($('sw').valueAsNumber)-450)<1&&Math.abs(toMm($('sh').valueAsNumber)-320)<1)){
  $('stock33').value='304.8,457.2';write36('sw',304.8);write36('sh',457.2)
 }
}
click('digital34',()=>{
 if(!doc)return status('Open a PDF or image first.')
 if($('press51').value==='offset'){$('press51').value='digital';press51('digital')}
 $('layout').value='labels';digitalStock();openSheet47()
})
click('cut34',()=>sendFile(cutGuides(sheetJob.opt,sheetJob.plan),'-cut-guides.pdf'))
click('dieCutMarks',()=>{
 const selection=$('export52').hidden?'all':$('export52').value
 const selected=outputSides(sheetJob.plan,selection,sideIndex)
 sendFile(cutGuides(sheetJob.opt,sheetJob.plan,{includeMarks:true,selected}),'-dieline-with-marks.pdf')
})
$('config33').oninput=e=>{
 if(e.target.id==='flip52')$('duplexFlip').value=e.target.value
 if(['layout','pair51','pairOrder52','scope47'].includes(e.target.id))$('export52').value='all'
 if(e.target.id==='press51'){press51(e.target.value);sheetPlan();return}
 if(e.target.id==='up38'){
  const value=e.target.value
  $('auto33').checked=value==='auto'
  if(value==='custom'){
   $('cols').disabled=$('rows').disabled=false
   $('cols').focus();$('cols').select()
   return
  }
  if(value!=='auto'){
   const n=Number(value)
   let a=Math.floor(Math.sqrt(n))
   while(n%a)a--
   const wide=+$('sw').value>+$('sh').value
   $('cols').value=wide?n/a:a
   $('rows').value=wide?a:n/a
   $('scaleFit').checked=true
  }else $('scaleFit').checked=false
  sideIndex=0;sheetPlan();return
 }
 exact36.delete(e.target.id)
 if(['name36','list36','jobPreset'].includes(e.target.id))return
 if(e.target.id==='imposeUnit'){syncImposeUnit(e.target.value);sheetPlan();return}
 if(e.target.id==='sheetOrient'){
  const w=$('sw').valueAsNumber,h=$('sh').valueAsNumber
  if((e.target.value==='portrait'&&w>h)||(e.target.value==='landscape'&&h>w)){
   swap36();$('stock33').value=''
  }
  sheetPlan();return
 }
 if(e.target.id==='pageRot33')$('turn33').checked=(+$('pageRot33').value)%180===90
 if(['layout','scope47'].includes(e.target.id))sideIndex=0
 if(e.target.id==='layout'&&e.target.value==='labels')digitalStock()
 if(e.target.id==='preset34'&&e.target.value){
  const [pw,ph,ps]=e.target.value.split(',')
  write36('iw34',Number(pw));write36('ih34',Number(ph));$('shape34').value=ps
 }
 if(['iw34','ih34','shape34'].includes(e.target.id))$('preset34').value=''
 if(e.target.id==='stock33'&&e.target.value){
  const [sw,sh]=e.target.value.split(',')
  write36('sw',Number(sw));write36('sh',Number(sh))
 }
 if(['sw','sh'].includes(e.target.id))$('stock33').value=''
 sheetPlan()
}
click('swap33',()=>{
 swap36()
 $('stock33').value='';sheetPlan()
})
$('side33').onchange=()=>showSide($('side33').valueAsNumber-1)
click('prev33',()=>showSide(sideIndex-1))
click('next33',()=>showSide(sideIndex+1))
click('render33',()=>{artwork47=!artwork47;showSide(sideIndex)})
click('arrange47',()=>{
 arrangeMode47=!arrangeMode47
 $('arrange47').setAttribute('aria-pressed',String(arrangeMode47))
 $('arrange47').classList.toggle('chosen',arrangeMode47)
 syncAngle38()
 canvas47.style.cursor=arrangeMode47||+$('zoom47').value>1?'grab':'default'
})
click('resetOrder47',()=>{
 arrangementDirty47=false
 $('resetOrder47').hidden=true
 renderKey47=null
 sheetPlan()
})
const setups36=new Map(JSON.parse(localStorage.getItem('omegaSetups36')||'[]'))
const fields36=[...$('config33').querySelectorAll('select,input')].filter(el=>el.id&&!['up38','jobPreset','scope47','range36','name36','list36','useIntent'].includes(el.id))
function refresh36(){
 $('list36').replaceChildren(...Array.from(setups36.keys(),name=>new Option(name,name)))
 $('remove36').disabled=$('load36').disabled=!setups36.size
}
refresh36()
click('save36',()=>{
 const name=$('name36').value.trim()
 if(!name||!sheetJob){$('msg36').textContent='Enter a name and check the sheet.';return}
 if(setups36.has(name)){$('msg36').textContent='Choose a different name.';return}
 setups36.set(name,Object.fromEntries(fields36.map(el=>[el.id,el.type==='checkbox'?el.checked:imposeFieldIds.includes(el.id)&&el.value!==''?{mm:read36(el.id)}:el.value])))
 localStorage.setItem('omegaSetups36',JSON.stringify([...setups36]))
 refresh36();$('list36').value=name;$('msg36').textContent='Settings saved. Pages, manual order and profiles stay with the document.'
})
click('load36',()=>{
 const prefs=setups36.get($('list36').value)
 if(!prefs)return
 syncImposeUnit(prefs.imposeUnit)
 for(const el of fields36)if(Object.hasOwn(prefs,el.id)){
  const value=prefs[el.id]
  if(value?.mm!==undefined)write36(el.id,value.mm)
  else el[el.type==='checkbox'?'checked':'value']=value
 }
 $('jobPreset').value='';syncPresetThumb('')
 sideIndex=0;sheetPlan();$('config33').scrollTop=0
})
click('remove36',()=>{
 setups36.delete($('list36').value)
 localStorage.setItem('omegaSetups36',JSON.stringify([...setups36]))
 refresh36();$('msg36').textContent='Setup removed.'
})
click('csv33',()=>sendFile(sheetCSV(sheetJob.plan,sheetJob.opt),'-layout.csv'))
click('closeSheet',closeSheet47)
click('makeSheet',()=>{
 const job=sheetJob
 if(!job)return
 const src=openBytes(snapshot())
 try{
 const selection=$('export52').hidden?'all':$('export52').value
 const indices=outputSides(job.plan,selection,sideIndex)
 const bytes=sheets(src,job.opt,job.plan,false,indices)
 const suffix={all:'',proof:'-proof-sheet-'+(1+Math.floor(sideIndex/2)),front:'-fronts',back:'-backs',reverse:'-backs-reversed'}[selection]
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}))
 a.download=filename.replace(/\.(pdf|jpe?g|png|tiff?|bmp|gif)$/i,'')+(job.opt.book?'-booklet':'-'+job.opt.mode)+suffix+'.pdf'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 status('Export requested. Check the saved PDF.')
 }catch(e){$('plan').textContent=String(e)}finally{src.destroy()}
})

import {recognize} from './searchable.js'
async function unlock(d){
 const dlg=$('unlock'),input=$('key'),msg=$('unlockMsg'),show=$('showKey')
 const toggleShow=()=>{input.type=show.checked?'text':'password'}
 show.checked=false;input.type='password';input.value='';msg.textContent=''
 show.onchange=toggleShow
 let keep=false
 try{
  while(true){
   dlg.returnValue=''
   dlg.showModal()
   input.focus()
   await new Promise(resolve=>dlg.onclose=resolve)
   const pw=input.value;input.value=''
   if(dlg.returnValue!=='ok')throw Error('Password entry cancelled.')
   const auth=d.authenticatePassword(pw)
   if(!auth){
    msg.textContent='Incorrect password. Please try again.'
    continue
   }
   if(auth&4){
    const buf=d.saveToBuffer('encrypt=none')
    try{return openBytes(buf.asUint8Array().slice())}finally{buf.destroy()}
   }
   keep=true
   d._readOnly=true
   status('Opened password-protected PDF (view/print mode).')
   return d
  }
 }finally{
  show.onchange=null;input.value='';input.type='password';msg.textContent=''
  if(!keep)d.destroy()
 }
}
let search48=null,timer48
function clearFind48(close=false){
 clearTimeout(timer48)
 search48=null
 $('paper').querySelectorAll('.hit').forEach(el=>el.remove())
 $('findCount').textContent=''
 if(close){
  $('query').value=''
  $('findBar').hidden=true
  $('openFind').setAttribute('aria-expanded','false')
 }
}
function showFind48(){
 $('findBar').hidden=false
 $('openFind').setAttribute('aria-expanded','true')
 $('query').focus();$('query').select()
}
function paintFind48(){
 const s=search48
 if(!s||s.doc!==doc||!s.ready)return
 $('paper').querySelectorAll('.hit').forEach(el=>el.remove())
 if(!s.counts[idx])return
 const hits=page.search(s.q,s.options)
 hits.forEach((hit,k)=>{
  for(const quad of hit){
   const xs=quad.filter((_,j)=>j%2===0),ys=quad.filter((_,j)=>j%2)
   const el=document.createElement('div')
   el.className='hit'+(idx===s.page&&k===s.k?' current48':'')
   Object.assign(el.style,{left:Math.min(...xs)*z+'px',top:Math.min(...ys)*z+'px',width:(Math.max(...xs)-Math.min(...xs))*z+'px',height:(Math.max(...ys)-Math.min(...ys))*z+'px'})
   $('paper').append(el)
  }
 })
}
async function find48(step=1,target){
 clearTimeout(timer48)
 const q=$('query').value.trim()
 if(!doc||!q){clearFind48();return}
 let s=search48
 if(!s||s.doc!==doc||s.q!==q){
  clearFind48()
  s=search48={doc,q,options:$('case48').getAttribute('aria-pressed')==='true'?'':'ignore-case',counts:[],offset:[],total:0,page:-1}
  const n=doc.countPages()
  let start=performance.now()
  try{
   for(let i=0;i<n;i++){
    const p=doc.loadPage(i)
    try{
     const hits=p.search(q,s.options)
     if(hits.reduce((sum,h)=>sum+h.length,0)>=500)s.limited=true
     s.offset.push(s.total);s.counts.push(hits.length);s.total+=hits.length
    }finally{p.destroy()}
    if(performance.now()-start>24){
     $('findCount').textContent=(i+1)+' / '+n+' pages'
     await new Promise(resolve=>setTimeout(resolve,0))
     if(search48!==s||s.doc!==doc)return
     start=performance.now()
    }
   }
   s.ready=true
  }catch(err){clearFind48();$('findCount').textContent='Search failed';status(err.message);return}
 }
 if(!s.ready)return
 if(!s.total){$('findCount').textContent='No matches';status('No matches. Try Scan & OCR for image-only pages.');return}
 let i=target?.page??idx
 let k=target?.matchIndex??(s.page===i?s.k+step:step>0?0:s.counts[i]-1)
 while(k<0||k>=s.counts[i]){
  i=(i+step+s.counts.length)%s.counts.length
  k=step>0?0:s.counts[i]-1
 }
 s.page=i;s.k=k
 if(idx!==i)go(i,true)
 else paintFind48()
 const count=(s.offset[i]+k+1)+' of '+s.total+(s.limited?'+':'')
 $('findCount').textContent=count
 $('paper').querySelector('.current48')?.scrollIntoView({block:'center',inline:'nearest'})
 status('Page '+(i+1)+' · Match '+count+(s.limited?' · Dense pages may have additional matches':''))
}
$('openFind').append(icon('find'))
$('prevFind').append(icon('left'))
click('openFind',showFind48)
click('case48',()=>{const b=$('case48');b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'));clearFind48();return find48()})
click('find',()=>find48())
click('prevFind',()=>find48(-1))
click('closeFind',()=>{clearFind48(true);$('openFind').focus()})
$('query').oninput=()=>{
 clearFind48()
 if($('query').value.trim())timer48=setTimeout(()=>find48(),300)
}
$('query').onkeydown=e=>{
 if(e.key==='Enter'&&!e.isComposing){e.preventDefault();find48(e.shiftKey?-1:1)}
}
window.addEventListener('keydown',e=>{
 if(!doc||isSheetOpen47()||document.querySelector('dialog[open]'))return
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){
  e.preventDefault();e.stopImmediatePropagation()
  if(e.shiftKey)$('searchAllBtn').click()
  else showFind48()
 }else if(e.key==='F3'){
  e.preventDefault();showFind48();find48(e.shiftKey?-1:1)
 }else if(e.key==='Escape'&&!document.querySelector(':popover-open')&&!$('findBar').hidden&&$('inline42').hidden){
  e.preventDefault();e.stopImmediatePropagation();$('closeFind').click()
 }
},true)
const message=s=>$('message').textContent=s

function exportTool(options,suffix){
 const before=snapshot(),d=openBytes(before)
 try{
 const b=d.saveToBuffer(options),bytes=b.asUint8Array().slice();b.destroy()
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}))
 a.download=filename.replace(/\.(pdf|jpe?g|png|tiff?|bmp|gif)$/i,'')+'-'+suffix+'.pdf';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 message('Export requested · '+before.length.toLocaleString()+' → '+bytes.length.toLocaleString()+' bytes compared with standard Save a copy.')
 }finally{d.destroy()}
}
click('optimize',async()=>{
 requireEditable('optimize this PDF')
 if(hasRedactions())return status(redactionWarning)
 const original=snapshot(),d=openBytes(original)
 try{
  const b=d.saveToBuffer('garbage=4,compress,compress-fonts,compress-images')
  let out
  try{out=b.asUint8Array().slice()}finally{b.destroy()}
  const size=n=>n.toLocaleString()+' bytes'
  const summary='Standard save: '+size(original.length)+'\nOptimized: '+size(out.length)
  if(!confirm('Save an optimized copy? Text and vector artwork stay editable. Existing signatures may be invalidated.\n\n'+summary+(out.length>=original.length?'\nNo size reduction for this document.':'')))return
  if(window.desktopPDF?.savePDF){
   const name=await window.desktopPDF.savePDF(filename.replace(/\.[^.]+$/,'')+'-optimized.pdf',out)
   status(name?'Saved '+name:'Save cancelled.')
  }else sendFile(out,'-optimized.pdf')
 }finally{d.destroy()}
})
click('protect',()=>{
 if(readOnly)return message('This PDF was opened with a user password (view/print only). Reopen with the owner password to change protection.')
 if(hasRedactions())return $('message').textContent=redactionWarning
 const r=$('reader').value,o=$('owner').value
 if(r===o||![r,o].every(p=>/^[!-~]{8,64}$/.test(p)&&!/[=,]/.test(p)))return message('Check the two passwords and use different values.')
 const rights=-3904|512|($('printing').checked?2052:0)|($('copying').checked?16:0)|($('editing').checked?1320:0)
 try{
 exportTool('compress,encrypt=aes-256,permissions='+rights+',user-password='+r+',owner-password='+o,'protected')
 $('reader').value=$('owner').value=''
 }catch{message('Encryption failed. No protected copy confirmed.')}
})
click('recognize',async()=>{
 if(readOnly)return message('This PDF was opened with a user password (view/print only). Reopen with the owner password to run OCR.')
 const dlg=$('tools'),original=doc,revision=history.length
 dlg.querySelectorAll('button').forEach(b=>b.disabled=true)
 let d
 try{
 message('Starting offline OCR…')
 const before=snapshot();d=openBytes(before)
 const count=await recognize(d,$('ocrScope').selectedIndex?order():[idx],message,$('language').value,$('aiPrecleanOcr')?.checked)
 if(doc!==original||revision!==history.length)return status('Document changed during OCR. No pages were replaced.')
 if(!count)return message('No new text found. Pages already containing text were skipped.')
 const b=d.saveToBuffer('compress'),copy=openBytes(b.asUint8Array().slice());b.destroy()
 redoStack=[];history.push([before,idx]);trimHistory()
 dirty=true;setDoc(copy);message('Searchable pages added: '+count+'. Close and save a copy.')
 }catch(e){message('OCR failed. '+e.message)}
 finally{d?.destroy();dlg.querySelectorAll('button').forEach(b=>b.disabled=false)}
})

// Studio workspace
const tabs=[]
let active,redoStack=[],recentFiles=[]
const iconPaths={
 sidebar:'M3 4h18v16H3z M9 4v16',
 undo:'M9 4 3 10l6 6 M4 10h10a6 6 0 0 1 6 6v3',
 redo:'M15 4l6 6-6 6 M20 10H10a6 6 0 0 0-6 6v3',
 appearance:'M20.6 14A9 9 0 0 1 10 3.4 9 9 0 1 0 20.6 14Z',
 rulers:'M2 9h20v8H2z M6 9v4 M10 9v2 M14 9v4 M18 9v2'
}
for(const [id,path] of Object.entries(iconPaths)){
 $(id).innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
 $(id).setAttribute('aria-label',$(id).title)
}
function theme(dark){
 document.documentElement.classList.toggle('dark',dark)
 $('appearance').setAttribute('aria-pressed',dark)
}
theme(localStorage.appearance?localStorage.appearance==='dark':matchMedia('(prefers-color-scheme: dark)').matches)
click('appearance',()=>{
 const dark=!document.documentElement.classList.contains('dark')
 theme(dark);localStorage.appearance=dark?'dark':'light'
})
function inspector(edit){
 stop75()
 if(edit&&contMode)setContMode(false)
 if(document.body.classList.contains("sideFold"))foldSide(false)
 if(!edit&&canvasOn42)toggle42(false)
 $('reviewPanel').hidden=true;$('reviewMode').classList.remove('chosen')
 $('details').hidden=edit;$('editingPanel').hidden=!edit;wmDraw()
 $('info').classList.toggle('chosen',!edit);$('modify').classList.toggle('chosen',edit)
 if(edit)cancelInk()
 else if(page&&!pix&&!$('channel').selectedIndex){$('peak').textContent='Checking ink…';scheduleInk()}
}
click('info',()=>inspector(false));click('modify',()=>inspector(true))
function stash(){
 stop75()
 clearFind48(true)
 collapse43()
 if(!active)return
 Object.assign(active,{doc,idx,z,filename,dirty,readOnly,history,redoStack,top:v.scrollTop,left:v.scrollLeft})
 doc=null
}
function activate(t){
 if(imposeOpen47)closeSheet47()
 if(active===t)return
 stash();active=t
 ;({doc,idx,z,filename,dirty,history,redoStack}=t)
 readOnly=Boolean(t.readOnly)
 clearPageCache()
 $('name').textContent=filename+(readOnly?' (Read-only)':'');render();v.scrollTop=t.top;v.scrollLeft=t.left
}
function closeTab(t){
 if((t===active?dirty:t.dirty)&&!confirm('Close '+t.filename+' and discard unsaved changes?'))return
 if(t===active&&imposeOpen47)closeSheet47()
 const index=tabs.indexOf(t)
 tabs.splice(index,1)
 if(active!==t){clearPreviewCache(t.doc);t.doc.destroy();drawTabs();return}
 cancelInk();stash();active=null;page?.destroy();pix?.destroy();page=pix=null;clearPageCache();clearPreviewCache(t.doc);t.doc.destroy()
 if(tabs.length)return activate(tabs[Math.min(index,tabs.length-1)])
 if(contMode)setContMode(false)
 stop75();$('editSvg77').hidden=true;history=[];redoStack=[];dirty=false;readOnly=false;lastTabSig='';idx=0;clearFind48(true);c.width=c.height=0
 $('peak').textContent=$('inks').textContent=$('sizes').textContent=''
 displayed45=null;selectionDoc=null;selected44.clear();$('bar44').hidden=true
 watcher.reset();$('tabs').replaceChildren()
 $('paper').hidden=true;$('start').hidden=false;document.body.classList.add('empty')
 document.title='Omega Press PDF';$('name').textContent='';status('Ready');recentButtons($('resume'),3)
}
function button(title,run){
 const b=document.createElement('button');b.textContent=title;b.onclick=run;return b
}
function drawTabs(){
 lastTabSig=tabSignature()
 $('tabs').replaceChildren()
 for(const t of tabs){
 const item=document.createElement('div')
 item.className='tab'+(!imposeOpen47&&t===active?' current':'')
 const close=button('×',()=>closeTab(t));close.title='Close '+t.filename
 const tab=button((t.dirty?'•  ':'')+t.filename,()=>activate(t))
 tab.title=t.filename;tab.prepend(icon(/\.pdf$/i.test(t.filename)?'file':'photo'))
 tab.setAttribute('aria-pressed',String(!imposeOpen47&&t===active))
 close.setAttribute('aria-label',close.title);close.replaceChildren(icon('close'))
 item.append(tab,close)
 $('tabs').append(item)
 }
 if(doc){
  const imp=document.createElement('div')
  imp.className='tab'+(imposeOpen47?' current':'')
  const ib=button('Imposition',()=>openSheet47())
  ib.title='Imposition & marks workspace';ib.prepend(icon('layout'))
  ib.setAttribute('aria-pressed',String(imposeOpen47))
  imp.append(ib)
  if(imposeOpen47){
   const ic=button('×',closeSheet47);ic.title='Close Imposition tab'
   ic.setAttribute('aria-label',ic.title);ic.replaceChildren(icon('close'))
   imp.append(ic)
  }
  $('tabs').append(imp)
 }
 $('tabs').querySelector('.current')?.scrollIntoView({inline:'nearest',block:'nearest'})
}
function recentButtons(parent,n){
 renderRecentCards(parent,recentFiles,n,f=>{if($('recents').open)$('recents').close();loadFile(f)})
}
click('recent',()=>{
 recentButtons($('recentList'),8)
 if(!recentFiles.length)$('recentList').textContent='No recent files'
 $('recents').showModal()
})
click('exitRecent',()=>$('recents').close())
click('forget',()=>{recentFiles=[];$('resume').replaceChildren();$('recentList').replaceChildren();$('recents').close()})
click('redo',()=>{
 if(!redoStack.length)return
 history.push([snapshot(),idx]);trimHistory();const [bytes,i]=redoStack.pop()
 idx=i;dirty=true;setDoc(openBytes(bytes))
})
const watcher=pageBrowser($('previews'),false,selectionActions)
click('density43',()=>{
 const small=$('previews').classList.toggle('dense')
 $('density43').setAttribute('aria-pressed',String(small))
 if(doc)watcher.update(doc,idx)
})
const tabSignature=()=>(imposeOpen47?'!':'')+tabs.map(t=>(t===active?'*':'')+t.filename+':'+(t.dirty?1:0)).join('|')
let lastTabSig=''
function refreshStudio(){
 $('editSvg77').hidden=!active.svgFile
 if(!$('reviewPanel').hidden)refreshReview()
 document.title=(dirty?'• ':'')+filename+' — Omega Press PDF'
 active.filename=filename;active.dirty=dirty
 $('undo').disabled=!history.length;$('redo').disabled=!redoStack.length
 const tabSig=tabSignature()
 if(tabSig!==lastTabSig){lastTabSig=tabSig;drawTabs()}
 selectionUI()
 $('railCount43').textContent=doc.countPages()
 watcher.update(doc,idx)
 if(!panel.hidden)organize()
 drawRulers()
}
function drawRulers(){
 document.querySelectorAll('.rule').forEach(a=>a.remove())
 if(!$('rulers').classList.contains('chosen'))return
 for(const vertical of [false,true]){
 const cv=document.createElement('canvas'),len=vertical?c.height:c.width
 cv.className='rule';cv.width=vertical?20:len;cv.height=vertical?len:20
 cv.style.left=vertical?'-21px':'0';cv.style.top=vertical?'0':'-21px'
 const g=cv.getContext('2d')
 if(vertical){g.translate(20,0);g.rotate(Math.PI/2)}
 const isDark=document.documentElement.classList.contains('dark')
 g.fillStyle=isDark?'#25272d':'#f4f5f8';g.fillRect(0,0,len,20);g.fillStyle=isDark?'#aeb6c4':'#525c6e';g.font='10px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'
 const unit=z*factors45[unit45],interval=[.1,.2,.5,1,2,5,10,20,50,100,200,500,1000,2000,5000,10000].find(n=>unit*n>=35)||Math.ceil(35/unit)
 for(let i=0;i*unit*interval/10<len;i++){
 const x=Math.round(i*unit*interval/10)
 g.fillRect(x,vertical?0:i%10?16:11,1,i%10?4:9)
 if(!(i%10))g.fillText(+(i*interval/10).toFixed(3),x+2,vertical?16:10)
 }
 $('paper').append(cv)
 }
}
click('rulers',()=>{$('rulers').classList.toggle('chosen');drawRulers();status('Rulers in '+unit45+' · drag on the page to measure width and height')})
function foldPages(fold){
 document.body.classList.toggle('compact',fold)
 for(const id of ['sidebar','railToggle']){
  const control=$(id)
  control.title=fold?'Expand thumbnails':'Collapse thumbnails'
  control.setAttribute('aria-label',control.title)
  control.setAttribute('aria-expanded',String(!fold))
  control.setAttribute('aria-controls','previews')
 }
 $('railToggle').replaceChildren(icon(fold?'right':'left'))
 localStorage.foldPages=fold?'1':'0'
}
foldPages(localStorage.foldPages==='1')
for(const id of ['railToggle','sidebar'])click(id,()=>foldPages(!document.body.classList.contains('compact')))
window.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]'))return
 if(e.key==='Escape'&&imposeOpen47){e.preventDefault();closeSheet47();return}
 if(imposeOpen47||document.querySelector(':popover-open'))return
 const key=e.key.toLowerCase()
 if((e.ctrlKey||e.metaKey)&&!e.altKey){
 if(e.target.matches('input,textarea')&&['z','y'].includes(key))return
 const id=({o:'open',s:'save',z:e.shiftKey?'redo':'undo',y:'redo','0':'fit','=':'plus','+':'plus','-':'minus'})[key]
 if(id){e.preventDefault();$(id).click()}
 if(key==='tab'&&active){
  e.preventDefault()
  activate(tabs[(tabs.indexOf(active)+(e.shiftKey?-1:1)+tabs.length)%tabs.length])
 }
 if(key==='w'&&active){e.preventDefault();closeTab(active)}
 }else if(doc&&!e.target.matches('input,textarea,select')&&['pageup','pagedown'].includes(key)){
 e.preventDefault();go(idx+(key==='pageup'?-1:1))
 }
})
window.addEventListener('dragover',e=>e.preventDefault())
window.addEventListener('drop',async e=>{
 e.preventDefault()
 if(document.querySelector('dialog[open]'))return
 const files=Array.from(e.dataTransfer.files)
 await openFiles(files)
})

import {source,rewrite} from './native.js'
let model
const selectedSource=()=>model?.items[$('objectList').value]
// Retain the source bytes only while the object inspector is open.
let keepDetail=false,previewParams,previewTimer,previewBytes,beforeFrame,afterFrame,previewArea,previewGeneration=0
function cancelPreview(){
 clearTimeout(previewTimer)
 previewGeneration++
}
function clearComparison(){
 cancelPreview()
 beforeFrame=afterFrame=previewArea=previewParams=null
 for(const id of ['before30','after30','detail30']){
  $(id).disabled=true
  $(id).setAttribute('aria-pressed','false')
 }
 $('previewState').textContent='Original page'
 $('previewState').classList.remove('problem')
}
function frame(){
 const cv=$('objectPreview')
 return cv.getContext('2d').getImageData(0,0,cv.width,cv.height)
}
function changedRegion(first,last){
 const {width:w,height:h,data:a}=first,b=last.data
 let l=w,t=h,r=-1,d=-1
 for(let j=0;j<a.length;j+=4){
  if(Math.abs(a[j]-b[j])<5&&Math.abs(a[j+1]-b[j+1])<5&&Math.abs(a[j+2]-b[j+2])<5&&Math.abs(a[j+3]-b[j+3])<5)continue
  const x=(j/4)%w,y=Math.floor(j/4/w)
  l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);d=Math.max(d,y)
 }
 if(r<0)return null
 return [Math.max(0,l-20),Math.max(0,t-20),Math.min(w,r+21),Math.min(h,d+21)]
}
function renderDetail(original,cv){
 const [x,y,r,b]=previewArea
 const factor=Math.min(1440/(r-x),1152/(b-y))
 const d=original?doc:openBytes(previewBytes)
 let page,pm,device
 try{
  if(!original)rewrite(d,idx,model,selectedSource(),previewParams)
  page=d.loadPage(idx)
  const [,,w,h]=page.getBounds(),scale=Math.min(680/w,720/h)*factor
  const bounds=[Math.floor(x*factor),Math.floor(y*factor),Math.ceil(r*factor),Math.ceil(b*factor)]
  pm=new M.Pixmap(M.ColorSpace.DeviceRGB,bounds,true)
  pm.clear(255)
  device=new M.DrawDevice(M.Matrix.identity,pm)
  page.run(device,M.Matrix.scale(scale,scale))
  device.close()
  cv.width=pm.getWidth();cv.height=pm.getHeight()
  cv.getContext('2d').putImageData(new ImageData(pm.getPixels(),cv.width,cv.height),0,0)
 }finally{
  device?.destroy();pm?.destroy();page?.destroy()
  if(!original)d.destroy()
 }
}
function displayComparison(original){
 if(!afterFrame)return
 const img=original?beforeFrame:afterFrame,cv=$('objectPreview')
 const detail=$('detail30').getAttribute('aria-pressed')==='true'
 if(detail&&previewArea)renderDetail(original,cv)
 else{
  cv.width=img.width;cv.height=img.height
  cv.getContext('2d').putImageData(img,0,0)
 }
 cv.classList.toggle('closeup',detail)
 $('before30').setAttribute('aria-pressed',String(original))
 $('after30').setAttribute('aria-pressed',String(!original))
 $('previewState').textContent=original?'Original · edits are still pending':$('directNote').textContent
}
click('before30',()=>displayComparison(true))
click('after30',()=>displayComparison(false))
click('detail30',()=>{
 const button=$('detail30')
 keepDetail=button.getAttribute('aria-pressed')!=='true'
 button.setAttribute('aria-pressed',String(keepDetail))
 displayComparison($('before30').getAttribute('aria-pressed')==='true')
})
function schedulePreview(){
 const item=selectedSource()
 if(!item)return
 if(afterFrame)drawSource(doc)
 clearComparison()
 const live=$('live30').checked&&item.type==='Text'
 $('previewState').textContent=$('directNote').textContent=live?'Updating preview…':'Select Preview to see changes.'
 if(live)previewTimer=setTimeout(()=>{if($('direct').open&&item===selectedSource())directEdit(false)},350)
}
for(const id of ['run','transform','erase'])$(id).addEventListener('input',schedulePreview)
$('live30').onchange=schedulePreview
function drawSource(d){
 $('objectPreview').classList.remove('closeup')
 const p=d.loadPage(idx)
 let pm
 try{
 const [,,w,h]=p.getBounds(),scale=Math.min(680/w,720/h)
 pm=p.toPixmap(M.Matrix.scale(scale,scale),M.ColorSpace.DeviceRGB,true)
 const cv=$('objectPreview')
 cv.width=pm.getWidth();cv.height=pm.getHeight()
 cv.getContext('2d').putImageData(new ImageData(pm.getPixels(),cv.width,cv.height),0,0)
 }finally{pm?.destroy();p.destroy()}
}
function segmentFields(){
 const node=selectedSource()?.nodes?.[$('segmentList').selectedIndex]
 $('points').disabled=!node?.args.length
 $('points').value=node?.args.map(a=>a.v).join(' ')||''
}
import {originalWidth} from './flow.js'
click('original29',()=>{
 try{
 const width=originalWidth(doc.findPage(idx),model,selectedSource())
 $('width29').value=width
 $('lines29').value=1
 $('align29').selectedIndex=0
 schedulePreview()
 $('directNote').textContent='Original advance '+width+' mm · one line. Preview to check the fit.'
 }catch(e){$('directNote').textContent=e.message}
})
function flowControls(){
 const active=$('measure29').checked
 $('flow29').hidden=!active
 $('manual29').hidden=$('reset28').parentElement.hidden=active
}
$('measure29').onchange=flowControls
function chooseSource(){
 keepDetail=false
 clearComparison()
 const item=selectedSource()
 for(const id of ['commit','previewChange','locate','erase'])$(id).disabled=!item
 if(!item){
 $('run').hidden=$('transform').hidden=true
 $('directNote').textContent='Try a different search or type.'
 drawSource(doc);return
 }
 $('angle').value=0
 for(const id of ['flip28','flipY28','copy28','reset28'])$(id).checked=false
 $('fill28').value=$('stroke28').value=$('height28').value=''
 $('measure29').checked=$('shrink29').checked=false;flowControls()
 $('wrap28').value=0;$('leading28').value=14
 if(item.type==='Text'){
 const spaced=item.layout.filter(x=>typeof x==='number').length>1
 $('glyphHint').textContent=item.codec.base+' · '+(spaced?'Keep '+item.value.length+' characters to preserve spacing.':'Only characters available in this font map can be used.')
 }
 $('directNote').textContent='Preview changes before applying.'
 $('replacement').value=item.value||''
 $('run').hidden=item.type!=='Text';$('transform').hidden=item.type==='Text'
 $('bitmap').hidden=item.type!=='Image';$('pathEdit').hidden=item.type!=='Path'
 $('moveX').value=$('moveY').value=0;$('factor').value=100
 $('erase').checked=false;$('lineWidth').value=$('newImage').value=$('newInk').value=''
 $('segmentList').replaceChildren(...(item.nodes||[]).map((n,i)=>new Option((i+1)+' · '+({m:'Move',l:'Line',re:'Rectangle',c:'Bézier curve',h:'Close'}[n.op]||n.op))))
 segmentFields();drawSource(doc)
}
click('directOpen',()=>{
 if(!doc)return
 model=source(doc,idx)
 if(!model.items.length)return status('No supported source objects on this page.')
 $('sourceSearch').value=$('typeFilter').value=''
 filterObjects();$('direct').showModal()
})
$('direct').onclose=()=>{clearComparison();previewBytes=model=null}
$('objectList').onchange=chooseSource
$('segmentList').onchange=segmentFields
click('cancelDirect',()=>$('direct').close())
async function directEdit(apply){
 cancelPreview()
 const generation=previewGeneration
 const item=selectedSource(),file=$('newImage').files[0]
 try{
 const params={measured:$('measure29').checked,widthMM:$('width29').valueAsNumber,maxLines:$('lines29').valueAsNumber,align:$('align29').selectedIndex,shrink:$('shrink29').checked,fill:$('fill28').value,stroke:$('stroke28').value,scaleY:$('height28').value===''?undefined:$('height28').valueAsNumber/100,mirror:$('flip28').checked,vertical:$('flipY28').checked,duplicate:$('copy28').checked,
 wrap:$('wrap28').valueAsNumber,leading:$('leading28').valueAsNumber,reset:$('reset28').checked,angle:$('angle').valueAsNumber,text:$('replacement').value,remove:$('erase').checked,scale:$('factor').valueAsNumber/100,dx:$('moveX').valueAsNumber,dy:$('moveY').valueAsNumber,ink:$('newInk').value,width:$('lineWidth').value,node:$('points').disabled?-1:$('segmentList').selectedIndex,points:$('points').value}
 if(file&&item.type==='Image'&&!params.remove){
 const bytes=await file.arrayBuffer()
 if(generation!==previewGeneration||item!==selectedSource())return
 params.image=new M.Image(new Uint8Array(bytes))
 }
 if(apply){
 change(d=>rewrite(d,idx,model,item,params))
 $('direct').close()
 }else{
 const d=openBytes(previewBytes??=snapshot())
 try{
  rewrite(d,idx,model,item,params)
  if(!beforeFrame){drawSource(doc);beforeFrame=frame()}
  drawSource(d)
  previewParams=params
  afterFrame=frame()
  previewArea=changedRegion(beforeFrame,afterFrame)
  $('before30').disabled=$('after30').disabled=false
  $('detail30').disabled=!previewArea
  $('detail30').setAttribute('aria-pressed',String(!!previewArea&&keepDetail))
  $('directNote').textContent=params.summary?'Preview · '+params.summary:previewArea?'Preview only · original unchanged.':'No visible change at preview resolution.'
  $('previewState').classList.remove('problem')
  displayComparison(false)
 }finally{d.destroy()}
 }
 }catch(e){
 clearComparison()
 drawSource(doc)
 $('previewState').classList.add('problem')
 $('previewState').textContent=$('directNote').textContent=e.message||String(e)
 }
}
click('previewChange',()=>directEdit(false))
click('commit',()=>directEdit(true))

import {renderedPlates,composite,simulate,spot,convertPage} from './colour.js'
function labMode(id){
 clearRun()
 $('coverageControls').hidden=id!=='inkScan'
 $('channelPNG').hidden=$('proofOptions').hidden=true
 proofChannels=null
 scanTicket++
 $('scanInks').textContent='Scan all pages'
 $('csvInks').disabled=true
 for(const b of $('modes').children)b.classList.toggle('chosen',b.id===id)
 $('labReport').textContent=''
 $('spotChoice').hidden=$('proofFrame').hidden=true
 $('vectorPanel').hidden=id!=='rgbPDF'
 $('dashboard').hidden=id!=='reviewPDF'
}
function showReview(){
 labMode('reviewPDF')
 $('labHint').textContent='Print preparation only. Resource checks can include unused items. Confirm artwork bleed, ink profiles and PDF/X compliance separately.'
 $('limit25').value=$('limit').value
 scanPreflight()
}
click('labOpen',()=>{if(!doc)return status('Open a PDF or image first.');$('inkLab').showModal();showReview()})
click('labClose',()=>$('inkLab').close())
click('reviewPDF',showReview)
function sendFile(bytes,suffix){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([bytes],{type:suffix.endsWith('pdf')?'application/pdf':'text/plain'}))
 a.download=filename.replace(/\.(pdf|jpe?g|png|tiff?|bmp|gif)$/i,'')+suffix;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}

function showSpot(name){
 labMode('spotPDF')
 $('labHint').textContent='Page '+(idx+1)+' · Darker areas indicate higher source tints. Includes supported Separation and DeviceN text, paths and painted masks. Excludes raster colours, shading, knockouts and blend effects. For inspection only.'
 try{
 const names=spot(page,$('labCanvas'),name)
 if(!names.length)throw Error('No supported single-ink paints on this page.')
 $('spotChoice').replaceChildren(...names.map(n=>new Option(n,n)))
 if(name)$('spotChoice').value=name
 $('channelPNG').hidden=$('spotChoice').hidden=$('proofFrame').hidden=false
 }catch(e){$('labReport').textContent=e.message}
}
click('spotPDF',()=>showSpot())
$('spotChoice').onchange=()=>showSpot($('spotChoice').value)
function overPreview(){
 labMode('overPDF')
 $('labHint').textContent='Page '+(idx+1)+' · Approximate process overprint preview for simple CMYK and gray page content. Annotations excluded. Uses default CMYK. Verify on the production RIP.'
 try{
 const cv=$('labCanvas'),rendered=$('proofMode').selectedIndex===2
 if(rendered)$('labHint').textContent='Page '+(idx+1)+' · Rendered with '+(outputProfile?.name||'DeviceCMYK')+'. Includes images and annotations. Spots converted to process. No press overprint simulation.'
 const planes=rendered?renderedPlates(doc,idx,cv,outputProfile?.space):simulate(doc,idx,cv,$('proofMode').selectedIndex===1)
 proofChannels={planes,space:rendered?outputProfile?.space:undefined}
 $('proofOptions').hidden=$('channelPNG').hidden=$('proofFrame').hidden=false
 drawChannel()
 }
 catch(e){$('labReport').textContent=e.message}
}
click('overPDF',()=>{$('proofMode').selectedIndex=$('proofChannel').selectedIndex=0;overPreview()})
click('rgbPDF',()=>{
 labMode('rgbPDF')
 $('labHint').textContent='Target: '+(outputProfile?.name||'DeviceCMYK')+'. Rewrites direct RGB fill and stroke settings for text and paths as DeviceCMYK. Images are optional and use the profile, including black pixels. Masks, nested forms, annotations and shading are excluded. Converting black can change overprint behaviour. Existing output intents are retained. Check that your target matches the intended press profile.'
})
click('vectorExport',()=>{
 if(hasRedactions())return $('labReport').textContent=redactionWarning
 const tmp=openBytes(snapshot())
 try{
 const skipped=[],report=[]
 let count=0
 for(const i of $('convertScope').selectedIndex?order():[idx]){
 try{count+=convertPage(tmp,i,outputProfile?.space,{black:$('preserve').value,images:$('convertPhotos').checked,report})}catch(e){skipped.push('Skipped page '+(i+1)+' · '+e.message)}
 }
 if(count){
 const buf=tmp.saveToBuffer('compress,garbage=2')
 try{sendFile(buf.asUint8Array().slice(),'-vector-edits.pdf')}finally{buf.destroy()}
 }
 $('labReport').textContent=[count?count+' settings or images converted. Export requested. Recheck the saved file.':'No eligible settings. No file exported.',...report,...skipped].join('\n')
 }catch(e){$('labReport').textContent='Export failed. '+e.message}finally{tmp.destroy()}
})

import {annotate,deleteBookmark,sign,signWindows,rasterRedact} from './review.js'
import {getMetadata,setMetadata,getDocStats,searchAllPages,insertBlankPage,duplicatePage,reversePages,rotateAllPages,applyHeadersFooters} from './reader.js'
let inkStrokes=[],activeStroke=null
function clearInkOverlay(){inkStrokes=[];activeStroke=null;document.getElementById('inkOverlay')?.remove()}
function drawInkOverlay(){
 let ov=document.getElementById('inkOverlay')
 if(!ov){
  ov=document.createElement('canvas');ov.id='inkOverlay'
  $('paper').append(ov)
 }
 if(ov.width!==c.width||ov.height!==c.height){ov.width=c.width;ov.height=c.height}
 const g=ov.getContext('2d')
 g.clearRect(0,0,ov.width,ov.height)
 g.strokeStyle=$('markColor').value||'#0b63db';g.lineWidth=Math.max(1.5,2.2*z);g.lineCap='round';g.lineJoin='round'
 for(const stroke of inkStrokes){
  if(stroke.length<2)continue
  g.beginPath()
  g.moveTo(stroke[0][0]*z,stroke[0][1]*z)
  for(let i=1;i<stroke.length;i++)g.lineTo(stroke[i][0]*z,stroke[i][1]*z)
  g.stroke()
 }
}
function reviewFields(){
 const type=$('markType').value
 $('fieldDefault').hidden=!['Field','Dropdown','Radio'].includes(type)
 $('fieldDefault').placeholder=type==='Dropdown'?'Options separated by commas':type==='Radio'?'Option code, e.g. Matte':'Initial value'
 $('stampPreset').hidden=type!=='Stamp'
 $('markText').hidden=['Redact','Ink','Square','Circle','Line','Stamp'].includes(type)
 $('markText').placeholder=({Check:'Checkbox name',Radio:'Shared group name',Dropdown:'Dropdown name',Text:'Note',FreeText:'Text box content',Field:'Unique field name',Link:'https://example.org',Bookmark:'Bookmark name'})[type]||'Optional comment'
 $('markHint').textContent=type==='Bookmark'?'Enter a name for the current page.':type==='Redact'?'Drag a box covering all sensitive pixels. After marking, use Export redacted PDF.':type==='Ink'?'Draw one or more freehand strokes on the page, then click Add to page.':type==='Stamp'?'Drag a rectangle where the stamp should appear, then click Add to page.':type==='FreeText'?'Drag a box on the page, enter your text, then click Add to page.':'Drag a rectangle on the page before adding.'
 if(type!=='Ink')clearInkOverlay()
}
function writableFields(p){
 return p.getWidgets().filter(w=>!w.isReadOnly()&&(w.isCheckbox()||w.isRadioButton()||w.isComboBox()||w.isText()&&!w.isPassword()))
}
function comments(p){return p.getAnnotations().filter(a=>['Text','FreeText','Highlight','StrikeOut','Underline','Square','Circle','Line','Ink','Stamp'].includes(a.getType()))}
function refreshReview(){
 const fields=writableFields(page)
 $('fieldGroup').hidden=!fields.length
 $('fieldList').replaceChildren(...fields.map((w,i)=>{
 let option=''
 if(w.isRadioButton())w.getObject().get('AP','N').forEach((_,k)=>{if(k!=='Off')option=' · '+k})
 return new Option(w.getName()+option,i)
 }))
 function showField(){
 const w=fields[$('fieldList').selectedIndex]
 if(!w)return
 const choice=w.isComboBox()
 $('fieldOption').hidden=!choice;$('fieldEntry').hidden=!w.isText()
 $('fieldEntry').value=w.isText()?w.getValue():''
 if(choice){
 const labels=w.getOptions(false)
 $('fieldOption').replaceChildren(...w.getOptions(true).map((v,i)=>new Option(labels[i]||v,v)))
 $('fieldOption').value=w.getValue()
 }
 const on=w.getObject().get('AS').asName()
 $('setField').textContent=w.isCheckbox()?(on&&on!=='Off'?'Uncheck':'Check'):w.isRadioButton()?(on&&on!=='Off'?'Selected':'Select option'):'Update field'
 }
 $('fieldList').onchange=showField;showField()
 const notes=comments(page)
 $('noteGroup').hidden=!notes.length
 $('notes').replaceChildren(...notes.map((a,i)=>new Option((i+1)+' · '+a.getType()+' '+a.getContents().slice(0,24),i)))
 $('noteBody').value=notes[0]?.getContents()||''
 $('notes').onchange=()=>$('noteBody').value=notes[$('notes').selectedIndex].getContents()
 const links=[]
 function walk(list){for(const o of list||[]){if(o.page>=0&&o.page<doc.countPages())links.push(new Option(o.title||'Page '+(o.page+1),o.page));if(o.down)walk(o.down)}}
 walk(doc.loadOutline())
 $('bookmarkGroup').hidden=!links.length
 $('bookmarks').replaceChildren(...links)
}
click('reviewMode',()=>{
 if(contMode)setContMode(false)
 if(canvasOn42)toggle42(false)
 if(!doc)return
 reset();$('details').hidden=$('editingPanel').hidden=true;wm.hidden=true
 $('info').classList.remove('chosen');$('modify').classList.remove('chosen')
 $('reviewMode').classList.add('chosen');$('reviewPanel').hidden=false
 reviewFields();refreshReview()
})
$('markType').onchange=()=>{reviewFields();$('markText').value=''}
click('addMark',()=>{
 const type=$('markType').value
 const text=type==='Stamp'?$('stampPreset').value:$('markText').value.trim()
 if(!text&&['Text','FreeText','Link','Bookmark','Field','Check','Radio','Dropdown'].includes(type))throw Error('Enter '+$('markText').placeholder+' first.')
 const val=type==='Ink'?inkStrokes:$('fieldDefault').value
 change(d=>annotate(d,idx,rect,type,text,val,$('markColor').value))
 $('markText').value=$('fieldDefault').value=''
 if(type==='Ink')clearInkOverlay()
 status(type==='Redact'?'Marked only. Use Export redacted PDF to remove content.':type+' added.')
})
click('jump',()=>go(+$('bookmarks').value))
click('removeBookmark',()=>{
 const sel=$('bookmarks')
 if(!sel.options.length)return
 const opt=sel.options[sel.selectedIndex]
 const target=Number(opt.value),title=opt.textContent
 change(d=>{if(!deleteBookmark(d,target,title))throw Error('Bookmark could not be removed.')})
 status('Bookmark removed · Ctrl+Z to undo')
})
click('setField',()=>{
 const which=$('fieldList').selectedIndex
 change(d=>{
 const p=d.loadPage(idx)
 try{
 const w=writableFields(p)[which]
 const changed=w.isText()?w.setTextValue($('fieldEntry').value):w.isComboBox()?w.setChoiceValue($('fieldOption').value):w.toggle()
 if(!changed)throw Error('Field unchanged. Check its value.')
 w.update();p.update()
 }finally{p.destroy()}
 })
 $('fieldList').selectedIndex=which;$('fieldList').onchange()
})
function updateNote(remove){
 const i=$('notes').selectedIndex
 if(remove&&!confirm('Delete the selected annotation and its comment?'))return
 change(d=>{
 const p=d.loadPage(idx)
 try{
 const a=comments(p)[i]
 if(a.getFlags()&(64|128|512))throw Error('Annotation is locked.')
 if(remove)p.deleteAnnotation(a)
 else{a.setContents($('noteBody').value);a.update()}
 p.update()
 }finally{p.destroy()}
 })
 if(!remove){$('notes').selectedIndex=i;$('notes').onchange()}
}
click('saveNote',()=>updateNote(false));click('removeNote',()=>updateNote(true))
click('burn',()=>{
 requireEditable('export a redacted copy')
 if(!confirm('Create a separate, unencrypted image-only PDF? All annotations and field values will be omitted. Inspect every exported page before sharing.'))return
 const data=rasterRedact(doc)
 sendFile(data,'-redacted.pdf')
 status('Redacted copy requested. Verify every page. The open document still contains original data.')
})
const windowsDSC=window.desktopPDF?.dsc
$('source17').options[1].disabled=$('trust17').disabled=!windowsDSC
let certList17=[]
function identity17(){
 const c=certList17.find(c=>c.id===$('cert17').value)
 $('identity17').textContent=c?[c.name,'Issuer: '+c.issuer,'Expires: '+c.expires,'Thumbprint: '+c.id].join('\n'):''
}
async function refresh17(){
 $('refresh17').disabled=true
 $('cert17').replaceChildren();identity17()
 $('signResult').textContent='Reading Windows certificates…'
 try{
  certList17=(await windowsDSC('list')).items
  $('cert17').replaceChildren(new Option('Choose a signing certificate',''),...certList17.map(c=>new Option(c.name+' · '+c.id.slice(-8),c.id)))
  $('signResult').textContent=certList17.length?'':'No eligible signing certificates found in Current User → Personal.'
 }catch(e){$('signResult').textContent=e.message}
 finally{$('refresh17').disabled=false}
}
$('cert17').onchange=identity17
click('refresh17',refresh17)
$('source17').onchange=()=>{
 const token=$('source17').value==='windows'
 $('file17').hidden=token;$('token17').hidden=!token
 $('passphrase').value=$('signResult').textContent=''
 if(token)refresh17()
}
$('sigVisible').onchange=()=>{$('sigVisOpts').hidden=!$('sigVisible').checked}
click('signOpen',()=>{
 $('sigPage').max=doc.countPages()
 $('sigPage').value=String(idx+1)
 $('sigVisOpts').hidden=!$('sigVisible').checked
 $('signature').showModal();$('source17').onchange()
})
click('signClose',()=>$('signature').close())
$('signature').onclose=()=>{$('passphrase').value='';$('certificate').value=''}
click('signNow',async()=>{
 if(readOnly)return $('signResult').textContent='This PDF was opened with a user password (view/print only). Reopen with the owner password to sign.'
 if(hasRedactions())return $('signResult').textContent=redactionWarning
 const file=$('certificate').files[0],token=$('source17').value==='windows',id=$('cert17').value
 if(token&&!id)return $('signResult').textContent='Select a Windows certificate first.'
 if(!token&&(!file||file.size>4194304))return $('signResult').textContent='Choose a PKCS#12 file up to 4 MB.'
 const sigOpts={
  visible:$('sigVisible').checked,
  page:+$('sigPage').value||1,
  position:$('sigPos').value,
  reason:$('sigReason').value.trim(),
  location:$('sigLocation').value.trim(),
  signerName:certList17.find(c=>c.id===id)?.name||''
 }
 const controls=$('signature').querySelectorAll('button,input,select')
 controls.forEach(c=>c.disabled=true)
 $('signature').oncancel=e=>e.preventDefault()
 let d,bytes
 try{
  d=openBytes(snapshot())
  $('signResult').textContent=token?'Confirm in Windows and follow the token prompt…':'Signing…'
  if(!token)bytes=new Uint8Array(await file.arrayBuffer())
  const signed=token?await signWindows(d,id,windowsDSC,sigOpts):sign(d,bytes,$('passphrase').value,window.forge,sigOpts)
  const signer=await checkSignedFile(signed)
  sendFile(signed,'-signed.pdf')
  $('signResult').textContent='Integrity verified before export. Certificate SHA-256: '+signer.fingerprint
 }catch(e){$('signResult').textContent='Signing failed. '+e.message}
 finally{
  bytes?.fill(0);d?.destroy();$('passphrase').value=''
  controls.forEach(c=>c.disabled=false);$('signature').oncancel=null
 }
})

const redactionWarning='Pending redactions can expose original content. Use Review → Export redacted PDF first.'
function hasRedactions(indices=null,sourceDoc=doc){
 const count=indices?.length??sourceDoc.countPages()
 for(let k=0;k<count;k++){
  const obj=sourceDoc.findPage(indices?indices[k]:k)
  let annotations
  try{
   annotations=obj.get('Annots')
   const n=annotations.length
   for(let j=0;j<n;j++){
    const type=annotations.get(j,'Subtype')
    try{if(type.asName()==='Redact')return true}finally{type.destroy()}
   }
  }finally{annotations?.destroy();obj.destroy()}
 }
 return false
}

import {convert,packageFiles} from './convert.js'
let abortExport=false
import {printPixels} from './tiff.js'
const inches38={mm:1/25.4,cm:1/2.54,in:1,ft:12,m:100/2.54}
let lastUnit38='mm',ratio38=1
const rounded38=v=>Number(v.toFixed(7))
function dimensions38(){
 if($('size38').value!=='custom')return null
 const factor=inches38[$('unit38').value]
 return {width:$('width38').valueAsNumber*factor,height:$('height38').valueAsNumber*factor,fit:$('fit38').value}
}
function initialise38(){
 const p=doc.loadPage(idx)
 try{
  const [,,w,h]=p.getBounds(),factor=72*inches38[$('unit38').value]
  $('width38').value=rounded38(w/factor);$('height38').value=rounded38(h/factor)
  ratio38=w/h
 }finally{p.destroy()}
}
$('unit38').onchange=()=>{
 const unit=$('unit38').value
 for(const id of ['width38','height38']){
  if($(id).value)$(id).value=rounded38($(id).valueAsNumber*inches38[lastUnit38]/inches38[unit])
 }
 lastUnit38=unit;tiffEstimate()
}
$('size38').onchange=()=>{
 if(!$('width38').value)initialise38()
 tiffEstimate()
}
$('lock38').onchange=()=>{
 const ratio=$('width38').valueAsNumber/$('height38').valueAsNumber
 if(ratio>0&&Number.isFinite(ratio))ratio38=ratio
}
for(const id of ['width38','height38'])$(id).oninput=()=>{
 const value=$(id).valueAsNumber
 if($('lock38').checked&&value>0){
  if(id==='width38')$('height38').value=rounded38(value/ratio38)
  else $('width38').value=rounded38(value*ratio38)
 }
 tiffEstimate()
}
$('fit38').onchange=tiffEstimate
let prior76
$('rip76').onchange=()=>{
 const controls=['colour37','layout37','zip37'].map($)
 if($('rip76').checked){
  prior76=controls.map(el=>el.value)
  controls[0].value=controls[0].value==='cmyk'?'cmyk':'rgb'
  controls[1].value='split'
  controls[2].value='raw'
 }else if(prior76)controls.forEach((el,i)=>el.value=prior76[i])
 tiffEstimate()
}
function syncRip76(){
 const rip=$('rip76').checked
 $('ripHint76').hidden=!rip
 $('layout37').disabled=$('zip37').disabled=rip
 for(const opt of $('colour37').options)opt.disabled=rip&&!['rgb','cmyk'].includes(opt.value)
}
function tiffEstimate(){
 syncRip76()
 if(!doc||$('format').value!=='tiff')return
 const mode=$('colour37').value,dpi=+$('outputDpi').value,size=dimensions38()
 $('custom38').hidden=!size
 const p=doc.loadPage(idx)
 try{
  const [,,w,h]=p.getBounds()
  const {width:x,height:y}=size?printPixels(size,dpi):{width:Math.ceil(w*dpi/72-.001),height:Math.ceil(h*dpi/72-.001)}
  const raw=x*y*({rgb:3,rgba:4,cmyk:4,gray:1}[mode])/1e6
  const profile=mode==='cmyk'?(outputProfile?' · Embed '+outputProfile.name:' · DeviceCMYK without ICC'):mode==='rgba'?' · Unpainted areas stay transparent. White artwork stays white.':''
  $('estimate37').textContent=(size?'Each page':'Page '+(idx+1))+' · '+x+' × '+y+' px · '+raw.toFixed(1)+' MB raw'+profile
  if(size){
   const diff=Math.abs(x/y/(w/h)-1)>.001
   const hint=diff?({fit:'Adds margins',fill:'Crops edges',stretch:'Distorts proportions'})[size.fit]+' on page '+(idx+1)+'. ':''
   $('warn38').textContent=hint+'All selected pages use this size. Sizes round to the nearest pixel.'
  }
  if($('rip76').checked&&raw>=2147)$('estimate37').textContent+=raw>=4295?' · Too large for classic TIFF. Switch off Flex RIP.':' · Some RIPs reject files over 2 GiB.'
  else if(raw>=4294)$('estimate37').textContent+=' · May require a BigTIFF-compatible RIP.'
 }catch(e){$('estimate37').textContent=e.message;$('warn38').textContent=''}
 finally{p.destroy()}
}
$('colour37').onchange=$('outputDpi').onchange=tiffEstimate
let generalDpi='150',tiffDpi='600'
function formatOptions(){
 const fmt=$('format').value
 const tiff=fmt==='tiff',isPrint=fmt==='print',dpi=$('outputDpi')
 const targetMode=tiff?'tiff':isPrint?'print':'general'
 if(dpi.dataset.mode!==targetMode){
  if(dpi.dataset.mode==='tiff')tiffDpi=dpi.value
  else generalDpi=dpi.value
  const list=tiff?[30,50,60,72,96,100,120,150,200,300,360,450,600,720,1200]:isPrint?[150,300,600,96,72]:[150,300,96,72]
  dpi.replaceChildren(...list.map(n=>new Option(n+' dpi',n)))
  dpi.value=tiff?tiffDpi:generalDpi
  if(!dpi.value)dpi.value=String(list[0])
  dpi.dataset.mode=targetMode
 }
 $('sizeRow38').hidden=$('tiff37').hidden=!tiff
 tiffEstimate()
 $('dpiRow').hidden=['docx','xlsx','extract'].includes(fmt)
 $('qualityRow').hidden=!['jpg','pdf'].includes(fmt)
 $('printQualityRow').hidden=!isPrint
 $('printRangeRow').hidden=!(isPrint&&$('batch').selectedIndex===0)
 $('formatHint').textContent=({
 tiff:'Lossless pixel storage. Text, vectors and annotations are rasterized. Use 300 dpi for photos, 600 for fine type or 1200 for line art. CMYK uses the selected print profile and converts spot inks to process. Desktop writes each file directly to disk. Files reaching 4 GiB use BigTIFF. Check RIP support.',
 docx:'One paragraph per extracted line. Layout and images are omitted. Run OCR first on scans.',
 xlsx:'One worksheet per page. Text positions determine rows and columns. Check table alignment and convert numbers as needed.',
 extract:'Exports each painted image as RGB PNG. Masking and cropping are ignored. Hidden parts of images can be exposed.',
 pdf:'Lossy JPEG pages replace all page content. Text, interactive objects, vector detail and print colours are lost. Use PDF tools for lossless optimization.',
 print:'Print rendered RGB pages using your system dialog. Choose lossless PNG at 300–600 dpi for crisp small text and barcodes.'
 })[fmt]||'RGB rendering of each visible page at the selected resolution.'
 $('printPreviewBox').hidden=!isPrint
 $('runExport').textContent=isPrint?'Print now':'Export'
 $('conversionProgress').textContent=''
 if(isPrint)renderPrintPreview()
}
function parsePrintIds(d){
 const raw=$('printRange').value.trim()
 if($('batch').selectedIndex===0&&raw){
  const max=d.countPages(),selected=new Set()
  for(const part of raw.split(',')){
   const m=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/)
   const a=Number(m?.[1]),b=Number(m?.[2]||a)
   if(!(a>=1&&a<=b&&b<=max))throw Error('Enter valid page numbers, for example 1-3, 5.')
   for(let i=a;i<=b;i++)selected.add(i-1)
  }
  if(!selected.size)throw Error('Select at least one page to print.')
  return [...selected].sort((a,b)=>a-b)
 }
 return Array.from({length:d.countPages()},(_,i)=>i)
}
let ppIndex=0
function printPreviewPages(){
 if(!doc)return []
 const scope=$('batch').selectedIndex
 if(scope===1)return [{d:doc,i:idx,label:active?.filename||''}]
 const jobs=scope===2?[...tabs]:[active]
 const list=[]
 for(const t of jobs){
  const d=t===active?doc:t.doc
  if(!d)continue
  const ids=scope===0?parsePrintIds(d):Array.from({length:d.countPages()},(_,i)=>i)
  for(const i of ids)list.push({d,i,label:t.filename||''})
 }
 return list
}
function renderPrintPreview(){
 const box=$('printPreviewBox'),cv=$('ppCanvas'),info=$('ppInfo'),warn=$('ppWarn')
 if(!box||box.hidden||!doc)return
 $('printRangeRow').hidden=$('batch').selectedIndex!==0
 let list
 try{list=printPreviewPages()}catch(e){
  info.textContent='Invalid page range'
  warn.hidden=false;warn.textContent=e.message
  $('ppPrev').disabled=$('ppNext').disabled=true
  return
 }
 const scope=$('batch').selectedIndex
 const redacted=scope===2?tabs.some(t=>hasRedactions(null,t===active?doc:t.doc)):scope===1?hasRedactions([idx]):hasRedactions()
 warn.hidden=!redacted
 warn.textContent=redacted?redactionWarning:''
 if(!list.length){info.textContent='No pages';return}
 ppIndex=Math.max(0,Math.min(ppIndex,list.length-1))
 const {d,i}=list[ppIndex]
 let p,pm
 try{
  p=d.loadPage(i)
  const [,,w,h]=p.getBounds()
  const scale=Math.min(1.5,380/Math.max(w,1),240/Math.max(h,1))
  pm=p.toPixmap(M.Matrix.scale(scale,scale),M.ColorSpace.DeviceRGB,false)
  cv.width=pm.getWidth();cv.height=pm.getHeight()
  const ctx=cv.getContext('2d'),img=ctx.createImageData(cv.width,cv.height),px=pm.getPixels(),data=img.data
  for(let k=0,j=0;k<px.length;k+=3,j+=4){data[j]=px[k];data[j+1]=px[k+1];data[j+2]=px[k+2];data[j+3]=255}
  ctx.putImageData(img,0,0)
  const wMm=(w*25.4/72).toFixed(0),hMm=(h*25.4/72).toFixed(0)
  info.textContent=`Page ${ppIndex+1} / ${list.length} · ${wMm} × ${hMm} mm (${w>h?'Landscape':'Portrait'})`
  $('ppPrev').disabled=ppIndex===0
  $('ppNext').disabled=ppIndex===list.length-1
 }catch(e){info.textContent='Preview unavailable: '+e.message}
 finally{pm?.destroy();p?.destroy()}
}
click('ppPrev',()=>{if(ppIndex>0){ppIndex--;renderPrintPreview()}})
click('ppNext',()=>{ppIndex++;renderPrintPreview()})
$('printRange').oninput=()=>{if($('format').value==='print'){ppIndex=0;renderPrintPreview()}}
$('batch').onchange=()=>{if($('format').value==='print'){ppIndex=0;renderPrintPreview()}}
function openExport(print){
 if(!doc)return status('Open a PDF or image first.')
 $('size38').value='original';$('mirror38').checked=$('lock38').checked=false
 $('width38').value=$('height38').value='';$('fit38').value='fit'
 if(print){
  $('format').value='print'
  const scope=$('batch').selectedIndex
  if(scope===1)ppIndex=0
  else if(scope===2){
   let offset=0
   for(const t of tabs){if(t===active)break;offset+=(t.doc?.countPages?.()||0)}
   ppIndex=offset+idx
  }else ppIndex=idx
 }
 formatOptions();$('converter').showModal()
}
click('exportMenu',()=>openExport(false))
click('conversionClose',()=>$('converter').close())
$('format').onchange=formatOptions
click('stopExport',()=>abortExport=true)
window.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='p'){
 e.preventDefault()
 if(!document.querySelector('dialog[open]'))openExport(true)
 }
})
let previousPrint
window.addEventListener('beforeunload',()=>previousPrint?.())
async function printImages(images,mime='image/jpeg'){
 previousPrint?.()
 if(!images.length)throw Error('No pages to print.')
 const layer=document.createElement('div')
 layer.id='printPages';document.body.append(layer)
 const style=document.createElement('style')
 style.id='printPageStyle'
 const w0=images[0].w,h0=images[0].h
 const sameSize=images.every(im=>Math.abs(im.w-w0)<1&&Math.abs(im.h-h0)<1)
 if(sameSize)style.textContent=`@media print{@page{size:${w0.toFixed(2)}pt ${h0.toFixed(2)}pt;margin:0}}`
 else style.textContent='@media print{@page{margin:0}@page printPort{size:portrait;margin:0}@page printLand{size:landscape;margin:0}}'
 document.head.append(style)
 const clear=()=>{
  window.removeEventListener('afterprint',clear)
  if(previousPrint===clear)previousPrint=null
  for(const wrap of layer.children){const img=wrap.querySelector('img');if(img?.src)URL.revokeObjectURL(img.src)}
  layer.remove();style.remove()
 }
 previousPrint=clear
 try{
 for(const {data,w,h} of images){
  const wrap=document.createElement('div')
  wrap.className='printPage'+(sameSize?'':w>h?' land':' port')
  const img=new Image()
  img.src=URL.createObjectURL(new Blob([data],{type:mime}))
  img.style.aspectRatio=`${w} / ${h}`
  wrap.append(img);layer.append(wrap)
  await img.decode()
 }
 $('converter').close()
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 window.addEventListener('afterprint',clear,{once:true})
 window.print()
 }catch(e){clear();throw e}
}
click('runExport',async()=>{
 const dlg=$('converter'),fmt=$('format').value,scope=$('batch').selectedIndex
 const printFormat=$('printQuality').value
 const files={},images=[],jobs=scope===2?[...tabs]:[active]
 const progress=s=>$('conversionProgress').textContent=s
 let total=0,saved=0,bigFiles=0,printArea=0
 const stream=fmt==='tiff'&&window.desktopPDF?.tiff
 const sink=stream?{
  begin:name=>stream('begin',name),
  write:bytes=>stream('write',bytes),
  async finish(header,big){
   await stream('finish',header)
   saved++
   if(big)bigFiles++
  },
  abort:()=>stream('abort')
 }:null
 abortExport=false
 const busy=v=>{
 for(const b of dlg.querySelectorAll('input,select,button:not(#stopExport)'))b.disabled=v
 $('stopExport').hidden=!v
 dlg.oncancel=v?e=>{e.preventDefault();abortExport=true}:null
 }
 busy(true)
 try{
 for(const [i,t] of jobs.entries()){
 const d=t===active?doc:t.doc
 const base=(scope===2?(i+1)+'-':'')+t.filename.replace(/\.(pdf|jpe?g|png|tiff?|bmp|gif)$/i,'').replace(/[^\p{L}\p{N} _-]/gu,'_').slice(0,90)
 const ids=scope===1?[idx]:fmt==='print'&&scope===0?parsePrintIds(d):Array.from({length:d.countPages()},(_,i)=>i)
 await convert(d,ids,base,fmt,+$('outputDpi').value,+$('quality').value,(name,data,w,h)=>{
 total+=data.length
 const maxTotal=fmt==='print'?512*1024*1024:192000000
 if(fmt!=='tiff'&&total>maxTotal)throw Error('Output exceeds '+(fmt==='print'?'512':'192')+' MB. Reduce the selection or resolution.')
 if(fmt==='print'){
 printArea+=w*h
 if(printArea>320000000*(72/+$('outputDpi').value)**2)throw Error('Print job too large. Lower the resolution.')
 images.push({data,w,h})
 }else files[name]=data
 },s=>{if(abortExport)throw Error('Cancelled.');progress(t.filename+' · '+s)},{sink,printFormat,rip:$('rip76').checked,size:dimensions38(),mirror:$('mirror38').checked,mode:$('colour37').value,target:outputProfile,combined:$('layout37').value==='combined',compressed:$('zip37').value==='deflate'})
 }
 if(sink)return progress('Saved '+saved+' TIFF file(s)'+(bigFiles?' · '+bigFiles+' BigTIFF · Check RIP compatibility':''))
 if(abortExport)throw Error('Cancelled.')
 if(fmt==='print')return await printImages(images,printFormat==='png'?'image/png':'image/jpeg')
 const [name,data]=packageFiles(files),a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}));a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 progress('Export requested · '+Object.keys(files).length+' files · '+data.length.toLocaleString()+' bytes')
 }catch(e){progress((saved?saved+' already saved. ':'')+e.message)}finally{busy(false);syncRip76()}
})

function trimStack(stack,capBytes=96*1024*1024,hardItem=256*1024*1024){
 for(let i=stack.length-1;i>=0;i--)if(stack[i][0].byteLength>hardItem)stack.splice(i,1)
 let bytes=stack.reduce((n,[b])=>n+b.byteLength,0)
 while(stack.length>6||(stack.length>1&&bytes>capBytes))bytes-=stack.shift()[0].byteLength
 if(bytes>capBytes&&stack.length>1)stack.splice(0,stack.length-1)
}
function trimHistory(){
 // A reactivated tab may still reference the old redo array after a new edit.
 if(active){active.history=history;active.redoStack=redoStack}
 trimStack(history,96*1024*1024,256*1024*1024)
 trimStack(redoStack,64*1024*1024,64*1024*1024)
 let redoBytes=redoStack.reduce((n,[b])=>n+b.byteLength,0)
 if(redoBytes>64*1024*1024)redoStack.length=0
}
let launchQueue=Promise.resolve()
window.desktopPDF?.listen((name,payload,combine)=>{
 return launchQueue=launchQueue.then(async()=>{
 if(combine){
  while(document.querySelector('dialog[open]:not(#combine42)')||!$('cancel42').hidden)await new Promise(resolve=>setTimeout(resolve,150))
 }else{
  while(document.querySelector('dialog[open]'))await new Promise(resolve=>setTimeout(resolve,150))
 }
 let buf=null,file=null
 if(payload&&typeof payload==='object'&&typeof payload.token==='string'){
  const url='omega://app/.opened/'+payload.token
  if(!combine&&/\.tiff?$/i.test(name)){
   const size=payload.size
   const reader={
    size,
    async read(offset,length){
     if(offset<0||offset>=size||length<=0)return new Uint8Array(0)
     const end=Math.min(size-1,offset+length-1)
     const res=await fetch(url,{headers:{Range:`bytes=${offset}-${end}`}})
     if(!res.ok&&res.status!==206)throw Error('Could not read local TIFF chunk: '+name)
     return new Uint8Array(await res.arrayBuffer())
    }
   }
   try{
    await loadFile({name,size,lastModified:Date.now()},reader)
   }finally{
    fetch(url,{method:'DELETE'}).catch(()=>{})
   }
   return
  }
  if(payload.size>32*1024*1024)status('Opening '+name+' ('+(payload.size/1048576).toFixed(0)+' MB)…')
  const res=await fetch(url)
  if(!res.ok)throw Error('Could not read local file: '+name)
  buf=await res.arrayBuffer()
  if(combine)file=new File([buf],name)
  else file={name,size:payload.size||buf.byteLength,lastModified:Date.now()}
 }else{
  file=new File([payload],name)
 }
 if(combine){
  if(!combineDialog.open)combineFiles()
  addFiles([file])
  return
 }
 await loadFile(file,buf)
 }).catch(e=>status(e.message))
})

function filterObjects(){
 const type=$('typeFilter').value,q=$('sourceSearch').value.trim().toLocaleLowerCase()
 const list=document.createDocumentFragment()
 let count=0
 model.items.forEach((item,i)=>{
 const title=(i+1)+' · '+item.type+' · '+item.label
 if((!type||item.type===type)&&title.toLocaleLowerCase().includes(q)){
 list.append(new Option(title.slice(0,110),String(i)));count++
 }
 })
 $('objectList').replaceChildren(list)
 $('matchCount').textContent=count+' of '+model.items.length+' objects'
 chooseSource()
}
$('typeFilter').onchange=filterObjects
$('sourceSearch').oninput=filterObjects
click('locate',()=>{
 clearComparison()
 const item=selectedSource()
 if(!item)return
 const cv=$('objectPreview'),ctx=cv.getContext('2d')
 const d=openBytes(snapshot())
 try{
 drawSource(doc)
 const {width:w,height:h}=cv,original=ctx.getImageData(0,0,w,h)
 rewrite(d,idx,model,item,{remove:true})
 drawSource(d)
 const other=ctx.getImageData(0,0,w,h).data
 let left=w,right=-1,top=h,bottom=-1
 for(let j=0;j<other.length;j+=4){
 if(Math.max(...[0,1,2,3].map(k=>Math.abs(original.data[j+k]-other[j+k])))<6)continue
 const x=(j/4)%w,y=Math.floor(j/4/w)
 left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
 }
 ctx.putImageData(original,0,0)
 if(right<0){$('directNote').textContent='No visible difference at preview resolution.';return}
 ctx.strokeStyle='#007aff';ctx.lineWidth=2;ctx.setLineDash([6,3])
 ctx.strokeRect(left-2,top-2,right-left+5,bottom-top+5)
 $('directNote').textContent='Blue outline shows the area affected if removed, including text that shifts.'
 }catch(e){drawSource(doc);$('directNote').textContent=e.message}finally{d.destroy()}
})

import {coverage} from './production.js'
let proofChannels=null,scanTicket=0,scanCSV=''
function drawChannel(){
 if(!proofChannels)return
 const k=$('proofChannel').selectedIndex,cv=$('labCanvas'),ctx=cv.getContext('2d')
 if(!k)return composite(cv,proofChannels.planes,Array.from($('mix28').querySelectorAll('input'),el=>el.checked),proofChannels.space)
 const image=ctx.createImageData(cv.width,cv.height),values=proofChannels.planes[k-1]
 for(let j=0;j<values.length;j++){
 const i=j*4
 image.data[i]=image.data[i+1]=image.data[i+2]=values[j];image.data[i+3]=255
 }
 ctx.putImageData(image,0,0)
}
$('mix28').onchange=()=>{$('proofChannel').selectedIndex=0;drawChannel()}
$('proofMode').onchange=overPreview
$('proofChannel').onchange=drawChannel
click('channelPNG',()=>{
 if(hasRedactions())return $('labReport').textContent=redactionWarning
 const a=document.createElement('a')
 const suffix=$('proofOptions').hidden?$('spotChoice').value:$('proofMode').value+'-'+$('proofChannel').value
 a.download='page-'+(idx+1)+'-'+suffix.replace(/[^a-z0-9_-]/gi,'_')+'.png'
 a.href=$('labCanvas').toDataURL('image/png');a.click()
})
function stopScan(){
 clearRun()
 scanTicket++;$('scanInks').textContent='Scan all pages'
 $('csvInks').disabled=true
}
$('inkLab').onclose=()=>{stopScan();proofChannels=null}
click('inkScan',()=>{
 labMode('inkScan')
 $('tac').value=$('limit').value
 $('labHint').textContent='Rendered process ink estimates using '+(outputProfile?.name||'DeviceCMYK')+'. Spot colours become process equivalents. Includes annotations. No overprint simulation. CSV includes average channel coverage and first peak position in mm from the top left. Sampling can miss small features.'
})
for(const id of ['tac','sampleRate'])$(id).oninput=()=>{stopScan();$('labReport').textContent=''}
click('scanInks',async()=>{
 if($('scanInks').textContent==='Cancel'){stopScan();$('labReport').textContent='Scan cancelled.';return}
 const limit=$('tac').valueAsNumber,dpi=+$('sampleRate').value
 if(!(limit>=1&&limit<=400)){$('labReport').textContent='Choose a limit from 1 to 400%.';return}
 const token=++scanTicket
 $('scanInks').textContent='Cancel';$('csvInks').disabled=true
 clearRun()
 const areas=[],samples=[]
 const lines=[],csv=['Page,Peak_percent,Area_above_limit_percent,C_mean_percent,M_mean_percent,Y_mean_percent,K_mean_percent,First_peak_x_mm,First_peak_y_mm,Limit_percent,PPI,Status']
 let flagged=0,failed=0
 for(let i=0;i<doc.countPages();i++){
 $('labReport').textContent='Scanning '+(i+1)+' / '+doc.countPages()
 await new Promise(resolve=>setTimeout(resolve,10))
 if(token!==scanTicket)return
 try{
 const row=coverage(doc,i,outputProfile?.space,limit,dpi,(w,h,f,peaks)=>{areas[i]={w,h,f};for(const p of peaks)samples.push({...p,page:i+1})})
 const hit=row[1]>limit
 if(hit)flagged++
 lines.push('Page '+row[0]+'    '+row[1]+'% peak    '+(hit&&row[2]===0?'<0.001':row[2])+'% of page above limit'+(hit?'    • Check':''))
 csv.push([...row,limit,dpi,'OK'].join(','))
 }catch(e){failed++;lines.push('Page '+(i+1)+' · '+e.message);csv.push([i+1,...Array(8).fill(''),limit,dpi,'Unscanned'].join(','))}
 }
 runData={areas,csv,failed,dpi,limit,samples,current:0}
 sortSamples()
 $('labReport').textContent=flagged+' pages above '+limit+'%   ·   '+failed+' unscanned\n\n'+lines.join('\n')
 $('scanInks').textContent='Scan all pages';renderRun()
})
click('csvInks',()=>sendFile(scanCSV,'-ink-coverage.csv'))

import {documentChecks,pageChecks,csvReport,reportPDF} from './preflight.js'
let findings=[],settings=''
function resetChecks(){
 scanTicket++
 findings=[]
 $('issues25').replaceChildren();$('totals25').replaceChildren()
 for(const id of ['pdf25','csv25','downloadReview'])$(id).disabled=true
 $('check25').textContent='Run checks'
 $('results25').textContent='Settings changed. Run checks again.'
}
function displayFindings(filter='All'){
 const list=$('issues25')
 list.replaceChildren()
 $('totals25').replaceChildren()
 for(const label of ['All','Issue','Review','Info']){
 const count=label==='All'?findings.length:findings.filter(r=>r[1]===label).length
 const tab=button(label+'  '+count,()=>displayFindings(label))
 tab.classList.toggle('primary',filter===label)
 $('totals25').append(tab)
 }
 const rows=findings.filter(row=>filter==='All'||row[1]===filter)
 for(const [where,level,kind,detail] of rows.slice(0,500)){
 const row=document.createElement('div')
 row.className='checkRow '+level
 const number=Number(where)
 const location=number?button('Page '+where,()=>{$('inkLab').close();go(number-1)}):document.createElement('span')
 if(!number)location.textContent='Document'
 const label=document.createElement('b');label.textContent=level+' · '+kind
 const body=document.createElement('span');body.textContent=detail
 row.append(location,label,body);list.append(row)
 }
 if(rows.length>500)list.append('First 500 shown. Reports include all findings.')
 if(!rows.length)list.textContent='No findings in this category.'
}
async function scanPreflight(){
 resetChecks()
 const token=scanTicket
 const cfg={x1:!$('standard25').selectedIndex,bleed:$('bleed25').valueAsNumber,ppi:$('ppi25').valueAsNumber,limit:$('limit25').valueAsNumber}
 const number=doc.countPages()
 if(!['bleed25','ppi25','limit25'].every(id=>$(id).value!==''&&$(id).checkValidity())){
 $('results25').textContent='Check the bleed, resolution and ink settings.';return
 }
 settings=$('standard25').value+'   /   '+number+' pages   /   '+cfg.bleed+' mm bleed   /   '+cfg.ppi+' ppi   /   '+cfg.limit+'% ink'
 $('check25').textContent='Cancel'
 let failed=0
 const recorder=where=>(level,kind,msg)=>findings.push([where,level,kind,msg])
 cfg.target=outputProfile?.bytes
 if(cfg.target)settings+=' / '+outputProfile.name
 try{documentChecks(doc,recorder('Document'),cfg)}catch(e){recorder('Document')('Issue','Incomplete scan',e.message)}
 for(let i=0;i<number;i++){
 $('results25').textContent='Checking page '+(i+1)+' of '+number
 if(i%3===0)await new Promise(r=>setTimeout(r,5))
 if(token!==scanTicket)return
 let p
 try{p=doc.loadPage(i);pageChecks(p,i+1,cfg,recorder(i+1))}
 catch(e){failed++;recorder(i+1)('Issue','Incomplete scan',String(e))}
 finally{p?.destroy()}
 }
 $('results25').textContent=number+' pages · '+failed+' incomplete · Select a page number to inspect it.'
 $('check25').textContent='Run checks'
 displayFindings()
 for(const id of ['pdf25','csv25','downloadReview'])$(id).disabled=false
}
for(const id of ['standard25','bleed25','ppi25','limit25'])$(id).oninput=resetChecks
click('check25',()=>{if($('check25').textContent==='Cancel'){resetChecks();$('results25').textContent='Cancelled.'}else return scanPreflight()})
click('downloadReview',()=>sendFile([filename,settings,$('labHint').textContent,...findings.map(r=>r.join(' | '))].join('\r\n'),'-preflight.txt'))
click('csv25',()=>sendFile(csvReport(findings,settings),'-preflight.csv'))
click('pdf25',()=>sendFile(reportPDF(findings,filename,settings),'-preflight.pdf'))

import {verifyFile as checkSignedFile} from './verification.js'
click('verifyOpen',()=>{$('verification').showModal()})
click('verifyClose',()=>$('verification').close())
$('verification').onclose=()=>{$('trust17').checked=false;$('pin28').value='';$('verifyFile').value='';$('verificationResult').textContent=''}
$('trust17').onchange=$('pin28').oninput=$('verifyFile').onchange=()=>$('verificationResult').textContent=''
click('verifyNow',async()=>{
 const file=$('verifyFile').files[0],result=$('verificationResult')
 if(!file||file.size>512*1024*1024){result.textContent='Choose a signed PDF up to 512 MB.';return}
 const online=$('trust17').checked
 $('trust17').disabled=$('pin28').disabled=$('verifyNow').disabled=true
 result.textContent='Checking signed bytes…'
 try{
 const report=await checkSignedFile(new Uint8Array(await file.arrayBuffer()))
 if(file!==$('verifyFile').files[0])return
 const expected=$('pin28').value.replace(/[\s:]/g,'').toUpperCase()
 const clean=v=>String(v).replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,120)
 const list=report.signatures||[report]
 const lines=[]
 if(list.length>1)lines.push(`Verified ${list.length} signatures (final signature covers the complete file).`,'')
 for(let i=0;i<list.length;i++){
  const s=list[i]
  const match=!expected?'No expected fingerprint supplied.':!/^[A-F0-9]{64}$/.test(expected)?'Invalid expected fingerprint. Enter 64 hexadecimal digits.':expected===s.fingerprint?'Certificate fingerprint matches.':'WARNING · Certificate fingerprint mismatch.'
  let trust='Certificate trust and revocation unchecked.'
  if(online){
   try{
    result.textContent=`Integrity verified. Checking Windows certificate chain (${i+1}/${list.length})…`
    const tr=await windowsDSC('trust',null,s.der,s.extra)
    trust=tr.trusted?'Windows chain and revocation checks passed today.':'Windows trust not confirmed: '+tr.flags.join(', ')
   }catch(e){trust='Trust check unavailable. '+e.message}
  }
  if(file!==$('verifyFile').files[0])return
  if(list.length>1)lines.push(`— Signature ${i+1} (${s.coversWholeFile?'covers complete file':'covers revision up to '+s.coveredBytes.toLocaleString()+' bytes'}) —`)
  lines.push(match,s.coversWholeFile?'Signature matches the complete file.':'Earlier revision signature verified.','Certificate subject: '+clean(s.name),'Issuer: '+clean(s.issuer),'SHA-256: '+s.fingerprint,'Certificate dates: '+s.from+' to '+s.to,s.current?'Within certificate dates today.':'Outside certificate dates today.',trust,'Signing time unchecked.')
  if(list.length>1&&i<list.length-1)lines.push('')
 }
 result.textContent=lines.join('\n')
 }catch(e){if(file===$('verifyFile').files[0])result.textContent='Integrity not confirmed. '+(e.message||'Unsupported or invalid signature.')}
 finally{$('trust17').disabled=!windowsDSC;$('pin28').disabled=$('verifyNow').disabled=false}
})

let runData
function clearRun(){
 runData=null
 $('peaks32').hidden=$('run27').hidden=true
}
$('copies27').oninput=renderRun
function renderRun(){
 if(!runData)return
 const {areas,csv,failed}=runData
 const box=$('run27'),copies=$('copies27').valueAsNumber
 box.hidden=false
 $('csvInks').disabled=true
 if(!Number.isInteger(copies)||copies<1||copies>1e7){
  box.textContent='Enter 1 to 10,000,000 whole copies.'
  return
 }
 const totals=[0,0,0,0]
 let surface=0
 const rows=csv.map((line,i)=>{
  if(!i)return line+',Width_mm,Height_mm,Copies,Printed_m2,C_m2,M_m2,Y_m2,K_m2'
  const page=areas[i-1]
  if(!page)return line+',,,,,,,,'
  const {w,h,f}=page,a=w*h*copies/1e6
  surface+=a
  const ink=f.map((v,k)=>{totals[k]+=a*v;return (a*v).toFixed(8)})
  return [line,w.toFixed(3),h.toFixed(3),copies,a.toFixed(8),...ink].join(',')
 })
 const fmt=n=>n.toLocaleString(undefined,{maximumFractionDigits:5})
 box.textContent=(failed?'Partial estimate · ':'')+fmt(surface)+' m² printed surface · '+fmt(copies)+(copies===1?' copy':' copies')
 const grid=document.createElement('div')
 totals.forEach((n,i)=>{
  const cell=document.createElement('strong')
  cell.style.borderColor=['#00aada','#df3487','#f4c400','#39404d'][i]
  cell.textContent='CMYK'[i]+'  '+fmt(n)+' m²'
  grid.append(cell)
 })
 box.append(grid,'Estimated solid ink area by channel. Excludes waste and unscanned pages.')
 rows.push(['Total',...Array(10).fill(''),failed?'Partial':'OK','','',copies,...[surface,...totals].map(n=>n.toFixed(8))].join(','))
 scanCSV=rows.join('\r\n')
 $('csvInks').disabled=false
}

import {inkDetail} from './production.js'
const sampleMM=(pixel,dpi)=>((pixel+.5)*25.4/dpi).toFixed(2)
function sortSamples(){
 if(!runData?.samples.length)return
 const {samples}=runData
 samples.sort($('sort32').selectedIndex?
 (a,b)=>a.page-b.page||a.y-b.y||a.x-b.x:
 (a,b)=>b.total-a.total||a.page-b.page||a.y-b.y||a.x-b.x)
 runData.current=0
 const pages=new Map()
 samples.forEach((p,i)=>{if(!pages.has(p.page))pages.set(p.page,i)})
 const list=document.createDocumentFragment()
 for(const [page,index] of [...pages].sort((a,b)=>a[0]-b[0]))list.append(new Option('Page '+page,String(page)))
 $('pages32').replaceChildren(list)
 showSample()
}
function showSample(){
 if(!runData?.samples.length)return
 const {current,samples,limit,dpi}=runData,p=samples[current]
 $('pages32').value=String(p.page)
 $('peaks32').hidden=false
 $('prev32').disabled=!current
 $('next32').disabled=current===samples.length-1
 $('count32').textContent=(current+1)+' of '+samples.length
 $('title32').textContent='Page '+p.page+' · '+p.total+'% total ink'
 $('values32').replaceChildren(...p.inks.map((n,k)=>{
  const el=document.createElement('span')
  el.textContent='CMYK'[k]+' '+n+'%'
  return el
 }))
 $('pos32').textContent='X '+sampleMM(p.x,dpi)+' mm   ·   Y '+sampleMM(p.y,dpi)+' mm   ·   '+dpi+' ppi'
 const cv=$('detail32')
 cv.hidden=false
 try{inkDetail(doc,p,dpi,outputProfile?.space,limit,$('mask32').checked,cv)}
 catch(e){cv.hidden=true;$('pos32').textContent+=' · Preview unavailable. '+e.message}
}
$('pages32').onchange=()=>{
 runData.current=runData.samples.findIndex(p=>p.page===Number($('pages32').value))
 showSample()
}
$('sort32').onchange=sortSamples
$('mask32').onchange=showSample
click('prev32',()=>{runData.current--;showSample()})
click('next32',()=>{runData.current++;showSample()})
click('jump32',()=>{
 const {samples,current,dpi,limit}=runData,p=samples[current]
 $('inkLab').close()
 $('channel').selectedIndex=5
 $('limit').value=limit
 go(p.page-1)
 const marker=document.createElement('button')
 marker.id='peakMarker32'
 marker.title='Sampled '+p.total+'% at '+dpi+' ppi · click to dismiss'
 marker.setAttribute('aria-label',marker.title)
 marker.style.left=(p.x+.5)*72*z/dpi+'px'
 marker.style.top=(p.y+.5)*72*z/dpi+'px'
 marker.onclick=()=>marker.remove()
 $('paper').append(marker)
 marker.scrollIntoView({block:'center',inline:'center'})
 status('Page '+p.page+' · '+p.total+'% sampled at '+dpi+' ppi. Screen rendering may differ. Click the ring to dismiss.')
})
click('export32',()=>{
 const {samples,dpi,limit}=runData
 const rows=['Page,X_mm,Y_mm,C_percent,M_percent,Y_percent,K_percent,Total_percent,Limit_percent,PPI']
 for(const p of samples)rows.push([p.page,sampleMM(p.x,dpi),sampleMM(p.y,dpi),...p.inks,p.total,limit,dpi].join(','))
 sendFile(rows.join('\r\n'),'-ink-samples.csv')
})

// Combine in a fresh document. Never bake the live source tabs.
const combineDialog=$('combine42')
let queue42=[],stop42=false
function moveFile(from,to){
 if(!$('cancel42').hidden||from<0||to<0||to>=queue42.length)return
 queue42.splice(to,0,...queue42.splice(from,1))
 listFiles(to)
}
const cards=fileCards($('cards43'),$('list42'),t=>t===active?doc:t.doc,moveFile)
function listFiles(index=0){
 const list=$('list42')
 const fragment=document.createDocumentFragment()
 queue42.forEach((item,i)=>fragment.append(new Option((i+1)+'   '+item.name+(item.tab?'  ·  open tab':''))))
 list.replaceChildren(fragment)
 list.selectedIndex=Math.min(index,queue42.length-1)
 cards.display(queue42)
 $('note42').textContent=queue42.length?queue42.length+' files · Use Save a copy after reviewing the result.':'Add files or drop them here.'
 controls42()
}
function controls42(){
 const i=$('list42').selectedIndex
 $('up42').disabled=i<1
 $('down42').disabled=i<0||i===queue42.length-1
 $('clear42').disabled=$('create42').disabled=!queue42.length
 $('remove42').disabled=i<0
 $('tabs42').disabled=!tabs.length
}
function combineFiles(){
 if(!panel.hidden)collapse43()
 if(!$('tools').hidden)collapse43()
 combineDialog.showModal()
 listFiles()
}
for(const id of ['combineStart42','combinePages42','combineTools42'])click(id,combineFiles)
click('exit42',()=>combineDialog.close())
combineDialog.onclose=()=>{cards.reset();queue42=[];$('list42').replaceChildren()}
$('list42').onchange=controls42
click('add42',()=>$('files42').click())
function addFiles(files){
 const index=queue42.length
 for(const file of files)queue42.push({file,name:file.name})
 listFiles(index)
}
$('files42').onchange=e=>{addFiles(e.target.files);e.target.value=''}
combineDialog.ondrop=e=>{
 e.preventDefault();e.stopPropagation()
 if($('cancel42').hidden)addFiles(e.dataTransfer.files)
}
click('tabs42',()=>{
 const start=queue42.length
 for(const tab of tabs)queue42.push({tab,name:tab.filename})
 listFiles(start)
})
click('sort42',()=>{queue42.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));listFiles()})
click('clear42',()=>{queue42=[];listFiles()})
click('remove42',()=>{const i=$('list42').selectedIndex;queue42.splice(i,1);listFiles(i)})
for(const [id,delta] of [['up42',-1],['down42',1]])click(id,()=>{
 const i=$('list42').selectedIndex
 moveFile(i,i+delta)
})
function copyTab(tab){
 const source=tab===active?doc:tab.doc
 const buf=source.saveToBuffer('compress')
 try{return openBytes(buf.asUint8Array().slice())}finally{buf.destroy()}
}
function generatedTab(d,name){
 stash();active={filename:name};tabs.push(active)
 history=[];redoStack=[];idx=0;filename=name;dirty=false
 document.body.classList.remove('empty')
 $('start').hidden=true;$('paper').hidden=false;$('name').textContent=name
 try{setDoc(d)}catch(e){closeTab(active);throw e}
 dirty=true;refreshStudio()
 status('New PDF · '+doc.countPages()+' pages · Save a copy to keep it.')
}
click('cancel42',()=>stop42=true)
click('create42',async()=>{
 const note=$('note42')
 let out=new M.PDFDocument(),count=0,current=''
 const busy=flag=>{
  for(const el of combineDialog.querySelectorAll('button:not(#cancel42),select,input'))el.disabled=flag
  $('cancel42').hidden=!flag
  combineDialog.oncancel=flag?e=>{e.preventDefault();stop42=true}:null
 }
 busy(true);stop42=false
 try{
  for(const [k,item] of queue42.entries()){
   current=item.name
   note.textContent=(k+1)+' / '+queue42.length+' · '+current
   await new Promise(resolve=>setTimeout(resolve,0))
   if(stop42)throw Error('Cancelled.')
   const src=item.tab?copyTab(item.tab):await openInputAsync(item.file,item.name,msg=>{note.textContent=msg})
   try{
    if(src.needsPassword()||!src.countPages())throw Error('Open and unlock the PDF in a tab first.')
    if(hasRedactions(null,src))throw Error(redactionWarning)
    src.bake(true,true)
    const n=src.countPages(),map=out.newGraftMap()
    try{
     for(let i=0;i<n;i++){
      if(i%100===0){
       note.textContent=current+' · '+(i+1)+' / '+n+' pages'
       await new Promise(resolve=>setTimeout(resolve,0))
       if(stop42)throw Error('Cancelled.')
      }
      copyOne(map,out,src,i,count++)
     }
    }finally{map.destroy()}
   }finally{src.destroy()}
  }
  if(!count)throw Error('Choose at least one file.')
  const result=out;out=null
  generatedTab(result,'Combined.pdf')
  combineDialog.close()
 }catch(e){note.textContent=current+' · '+e.message}
 finally{out?.destroy();busy(false);controls42()}
})

polish()
$('find').replaceChildren(icon('right'))
// Keep the active panel and live edits intact when the tools rail is folded.
const sideToggle=$('sideToggle'),sideModes=[$('info'),$('modify'),$('reviewMode')]
function foldSide(fold){
 document.body.classList.toggle('sideFold',fold)
 sideToggle.title=fold?'Expand tools':'Collapse tools'
 sideToggle.setAttribute('aria-label',sideToggle.title)
 sideToggle.setAttribute('aria-expanded',String(!fold))
 sideToggle.replaceChildren(icon(fold?'left':'right'))
 localStorage.sideFold=fold?'1':'0'
 if(!fold&&page&&!pix&&!$('channel').selectedIndex&&shouldCheckInk()&&!contMode){
  $('peak').textContent='Checking ink…';scheduleInk()
 }
}
foldSide(localStorage.sideFold==='1')
click('sideToggle',()=>foldSide(!document.body.classList.contains('sideFold')))
for(const mode of sideModes){
 mode.title=mode.textContent.trim()
 mode.setAttribute('aria-label',mode.title)
 mode.addEventListener('click',e=>{
  if(document.body.classList.contains('sideFold')){
   foldSide(false)
   if(mode.classList.contains('chosen'))e.stopImmediatePropagation()
  }
 },true)
}
function foldHeading(h){
 const title=document.createElement('button')
 title.className='foldTitle'
 title.textContent=h.firstChild.textContent
 h.firstChild.replaceWith(title)
 title.setAttribute('aria-expanded','true')
 title.onclick=()=>{
  const fold=title.getAttribute('aria-expanded')==='true'
  title.setAttribute('aria-expanded',String(!fold))
  for(let item=h.nextElementSibling;item&&item.tagName!=='H3';item=item.nextElementSibling)
   item.classList.toggle('foldAway',fold)
 }
}
document.querySelectorAll('#details>h3,#fieldGroup>h3,#noteGroup>h3,#bookmarkGroup>h3').forEach(foldHeading)
$('density43').append(icon('layout'))
$('tabs').addEventListener('wheel',e=>{
 if(e.deltaY&&!e.ctrlKey&&$('tabs').scrollWidth>$('tabs').clientWidth){
  e.preventDefault();$('tabs').scrollLeft+=e.deltaY
 }
},{passive:false})

for(const [id,shape] of Object.entries({rotate44:'rotate',delete44:'bin',extract44:'save',single44:'close'})){
 $(id).append(icon(shape));$(id).setAttribute('aria-label',$(id).title)
}

// v3.0 Reader & Acrobat-grade document tools
click('fitWidth',()=>{
 if(!page)return
 const [x,,a]=page.getBounds()
 z=(v.clientWidth-54)/(a-x)
 render()
})
function setHandMode(on){
 if(on)stop75()
 if(on&&canvasOn42)toggle42(false)
 handMode=on
 document.body.classList.toggle('handMode',on)
 $('handTool').classList.toggle('chosen',on)
 $('handTool').setAttribute('aria-pressed',String(on))
 status(on?'Hand pan tool · drag to scroll · press H to exit':'Selection tool active')
}
click('handTool',()=>setHandMode(!handMode))
function destroyContView(){
 if(contObserver){contObserver.disconnect();contObserver=null}
 if(contScrollRaf){cancelAnimationFrame(contScrollRaf);contScrollRaf=0}
 const cv=$('contView')
 if(cv){cv.replaceChildren();cv.hidden=true}
}
function renderContSlot(slot,curDoc,curZ){
 const i=Number(slot.dataset.i)
 if(slot.dataset.rendered==='1')return
 let p,rgb
 try{
  p=curDoc.loadPage(i)
  const [x,y,a,b]=p.getBounds(),w=a-x,h=b-y
  const s=Math.min(curZ,Math.sqrt(4000000/Math.max(1,w*h)))
  slot.style.width=Math.max(1,Math.round(w*curZ))+'px'
  slot.style.height=Math.max(1,Math.round(h*curZ))+'px'
  const cv=document.createElement('canvas')
  const key=i+'@'+s.toFixed(4)
  const hit=pageCache.get(key)
  if(hit){
   cv.width=hit.width;cv.height=hit.height
   const ctx=cv.getContext('2d')
   ctx.putImageData(hit,0,0)
   ctx.globalCompositeOperation='destination-over';ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height)
   ctx.globalCompositeOperation='source-over'
  }else{
   rgb=p.toPixmap(M.Matrix.scale(s,s),M.ColorSpace.DeviceRGB,true)
   cv.width=rgb.getWidth();cv.height=rgb.getHeight()
   const ctx=cv.getContext('2d')
   ctx.putImageData(new ImageData(rgb.getPixels(),cv.width,cv.height),0,0)
   ctx.globalCompositeOperation='destination-over';ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height)
   ctx.globalCompositeOperation='source-over'
   cachePageImage(key,new ImageData(rgb.getPixels().slice(),cv.width,cv.height))
  }
  slot.replaceChildren(cv)
  slot.dataset.rendered='1'
 }catch{}finally{rgb?.destroy();p?.destroy()}
}
function buildContView(){
 destroyContView()
 if(!doc||!contMode)return
 const host=$('contView'),curDoc=doc,curZ=z,n=doc.countPages()
 host.hidden=false
 let seedW=612,seedH=792
 try{const p0=curDoc.loadPage(0);try{const [x,y,a,b]=p0.getBounds();seedW=a-x;seedH=b-y}finally{p0.destroy()}}catch{}
 const frag=document.createDocumentFragment()
 const exact=n<=200
 for(let i=0;i<n;i++){
  let w=seedW,h=seedH
  if(exact){
   try{const pi=curDoc.loadPage(i);try{const [x,y,a,b]=pi.getBounds();w=a-x;h=b-y}finally{pi.destroy()}}catch{}
  }
  const slot=document.createElement('div')
  slot.className='contSlot'
  slot.dataset.i=String(i)
  slot.style.width=Math.max(1,Math.round(w*curZ))+'px'
  slot.style.height=Math.max(1,Math.round(h*curZ))+'px'
  frag.append(slot)
 }
 host.append(frag)
 contObserver=new IntersectionObserver(entries=>{
  if(doc!==curDoc||z!==curZ||!contMode)return
  for(const en of entries){
   const slot=en.target,i=Number(slot.dataset.i)
   if(en.isIntersecting)renderContSlot(slot,curDoc,curZ)
   else if(slot.dataset.rendered==='1'&&Math.abs(i-idx)>10){
    slot.replaceChildren();slot.dataset.rendered=''
   }
  }
 },{root:v,rootMargin:'600px 0px'})
 for(const slot of host.children)contObserver.observe(slot)
 const target=host.querySelector(`.contSlot[data-i="${idx}"]`)
 if(target)target.scrollIntoView({block:'start'})
}
function setContMode(on){
 if(on&&!doc)return
 on=Boolean(on)
 if(on===contMode)return
 contMode=on
 const btn=$('contScrollBtn')
 if(btn){btn.setAttribute('aria-pressed',String(on));btn.classList.toggle('chosen',on)}
 if(on){
  stop75()
  if(canvasOn42)toggle42(false)
  if(!$('details').hidden)cancelInk()
  if(!$('editingPanel').hidden||!$('reviewPanel').hidden){const wasFolded=document.body.classList.contains('sideFold');inspector(false);if(wasFolded)foldSide(true)}
  $('paper').hidden=true
  $('contView').hidden=false
  if(!z||z<0.05)z=1
  buildContView()
  status('Continuous scroll mode · press M to return to single page')
 }else{
  destroyContView()
  $('paper').hidden=!doc
  if(doc)render()
  status('Single-page mode')
 }
}
click('contScrollBtn',()=>setContMode(!contMode))
v.addEventListener('scroll',()=>{
 if(!contMode||!doc||contScrollRaf)return
 contScrollRaf=requestAnimationFrame(()=>{
  contScrollRaf=0
  const host=$('contView')
  if(!contMode||!doc||host.hidden)return
  const vr=v.getBoundingClientRect(),mid=vr.top+vr.height*0.4
  let best=idx,bestDist=Infinity
  for(const slot of host.children){
   const r=slot.getBoundingClientRect()
   const d=r.top<=mid&&r.bottom>=mid?0:Math.min(Math.abs(r.top-mid),Math.abs(r.bottom-mid))
   if(d<bestDist){bestDist=d;best=Number(slot.dataset.i);if(d===0)break}
  }
  if(best!==idx){
   idx=best;$('num').value=idx+1
   $('inchName').textContent=filename+' · Page '+(idx+1)
   try{const p=doc.loadPage(idx);try{const [x,y,a,b]=p.getBounds();$('inchSize').textContent=Number(((a-x)/72).toFixed(3))+' × '+Number(((b-y)/72).toFixed(3))+' in'}finally{p.destroy()}}catch{}
   watcher.update(doc,idx)
  }
 })
},{passive:true})
click('nightRead',()=>{
 const on=document.body.classList.toggle('night')
 $('nightRead').classList.toggle('chosen',on)
 $('nightRead').setAttribute('aria-pressed',String(on))
 status(on?'Night reading mode on (display only — PDF colours unchanged)':'Night reading mode off')
})
click('fullscreenBtn',()=>{
 if(document.fullscreenElement)document.exitFullscreen?.()
 else document.documentElement.requestFullscreen?.()
})
let wheelZoomJob=0,pendingZoomFactor=1,wheelAnchor={x:0,y:0}
let wheelEdgeAccum=0,wheelEdgeReset=0,wheelPageLockUntil=0
v.addEventListener('wheel',e=>{
 if(!doc)return
 if(e.ctrlKey||e.metaKey){
  e.preventDefault()
  pendingZoomFactor*=e.deltaY<0?1.12:1/1.12
  const vr=v.getBoundingClientRect()
  wheelAnchor={x:e.clientX-vr.left,y:e.clientY-vr.top}
  if(wheelZoomJob)return
  wheelZoomJob=requestAnimationFrame(()=>{
   wheelZoomJob=0
   const factor=pendingZoomFactor;pendingZoomFactor=1
   const ratioX=(v.scrollLeft+wheelAnchor.x)/(contMode?Math.max(1,v.scrollWidth):c.width||1)
   const ratioY=(v.scrollTop+wheelAnchor.y)/(contMode?Math.max(1,v.scrollHeight):c.height||1)
   z*=factor;render()
   if(contMode){
    v.scrollLeft=Math.max(0,ratioX*v.scrollWidth-wheelAnchor.x)
    v.scrollTop=Math.max(0,ratioY*v.scrollHeight-wheelAnchor.y)
   }else{
    v.scrollLeft=Math.max(0,ratioX*c.width-wheelAnchor.x)
    v.scrollTop=Math.max(0,ratioY*c.height-wheelAnchor.y)
   }
  })
  return
 }
 // Smooth continuous page reading at top/bottom viewport edges (single-page mode)
 if(contMode||e.shiftKey||e.altKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY)||document.querySelector('dialog[open]'))return
 const maxScroll=Math.max(0,v.scrollHeight-v.clientHeight)
 const atTop=v.scrollTop<=2
 const atBottom=v.scrollTop>=maxScroll-2
 const fitsPage=maxScroll<=4
 const goingDown=e.deltaY>0
 if(!fitsPage&&!((goingDown&&atBottom)||(!goingDown&&atTop))){wheelEdgeAccum=0;return}
 const now=performance.now()
 if(now<wheelPageLockUntil){e.preventDefault();return}
 if((goingDown&&wheelEdgeAccum<0)||(!goingDown&&wheelEdgeAccum>0))wheelEdgeAccum=0
 wheelEdgeAccum+=e.deltaY
 clearTimeout(wheelEdgeReset)
 wheelEdgeReset=setTimeout(()=>{wheelEdgeAccum=0},220)
 if(Math.abs(wheelEdgeAccum)<60)return
 wheelEdgeAccum=0
 if(goingDown&&idx<doc.countPages()-1){
  e.preventDefault()
  wheelPageLockUntil=now+260
  go(idx+1)
 }else if(!goingDown&&idx>0){
  e.preventDefault()
  wheelPageLockUntil=now+260
  go(idx-1,true)
  v.scrollTop=Math.max(0,v.scrollHeight-v.clientHeight)
 }
},{passive:false})
window.addEventListener('keydown',e=>{
 if(!doc||imposeOpen47||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open],:popover-open')||e.isComposing)return
 if(layer75.isConnected||canvasOn42||e.target.closest('input,textarea,select,[contenteditable="true"],#previews,#menus43,#sideTools,button,a'))return
 if(e.key==='Home'){e.preventDefault();go(0)}
 else if(e.key==='End'){e.preventDefault();go(doc.countPages()-1)}
 else if(e.key==='ArrowDown'){
  const maxScroll=Math.max(0,v.scrollHeight-v.clientHeight)
  if(!contMode&&v.scrollTop>=maxScroll-2&&idx<doc.countPages()-1){e.preventDefault();go(idx+1)}
  else{e.preventDefault();v.scrollTop=Math.min(maxScroll,v.scrollTop+80)}
 }else if(e.key==='ArrowUp'){
  if(!contMode&&v.scrollTop<=2&&idx>0){e.preventDefault();go(idx-1,true);v.scrollTop=Math.max(0,v.scrollHeight-v.clientHeight)}
  else{e.preventDefault();v.scrollTop=Math.max(0,v.scrollTop-80)}
 }
})

// Search all pages drawer
function runSearchAll(){
 const q=$('searchAllInput').value.trim()
 if(!doc||!q){$('searchAllSummary').textContent='Enter text to search.';$('searchAllList').replaceChildren();return}
 const hits=searchAllPages(doc,q,200,$('case48').getAttribute('aria-pressed')==='true'?'':'ignore-case')
 $('searchAllSummary').textContent=hits.length?`${hits.length}${hits.length===200?'+':''} match(es) found. Click any result to jump.`:'No matches found. Try OCR for scanned pages.'
 const list=document.createDocumentFragment()
 for(const h of hits){
  const btn=document.createElement('button')
  const pg=document.createElement('b');pg.textContent='Page '+(h.page+1)
  const sn=document.createElement('span');sn.textContent=h.snippet
  btn.append(pg,sn)
  btn.onclick=()=>{
   $('searchAllDlg').close()
   showFind48()
   $('query').value=q
   find48(1,h)
  }
  list.append(btn)
 }
 $('searchAllList').replaceChildren(list)
}
click('searchAllBtn',()=>{
 if(!doc)return status('Open a PDF first.')
 $('searchAllInput').value=$('query').value
 $('searchAllDlg').showModal()
 if($('searchAllInput').value.trim())runSearchAll()
 $('searchAllInput').focus()
})
click('searchAllClose',()=>$('searchAllDlg').close())
click('searchAllRun',runSearchAll)
$('searchAllInput').onkeydown=e=>{if(e.key==='Enter')runSearchAll()}

// Document Properties & Metadata
click('propsOpen',()=>{
 if(!doc)return
 if(!$('tools').hidden)collapse43()
 const meta=getMetadata(doc)
 $('metaTitle').value=meta.Title
 $('metaAuthor').value=meta.Author
 $('metaSubject').value=meta.Subject
 $('metaKeywords').value=meta.Keywords
 $('metaCreator').value=meta.Creator
 $('metaProducer').value=meta.Producer
 const st=getDocStats(doc)
 $('docStatsGrid').replaceChildren(...[
  ['Pages',st.pages],['Words',st.words.toLocaleString()],['Characters',st.chars.toLocaleString()],
  ['Images',st.images],['Annotations',st.annotations],['Links',st.links],
  ['Bookmarks',st.bookmarks],['Encrypted',st.encrypted?'Yes':'No']
 ].map(([label,val])=>{
  const box=document.createElement('div'),b=document.createElement('b')
  b.textContent=String(val);box.append(b,label);return box
 }))
 $('metaStatus').textContent=''
 $('propsDlg').showModal()
})
click('propsClose',()=>$('propsDlg').close())
click('metaSave',()=>{
 change(d=>setMetadata(d,{
  Title:$('metaTitle').value,Author:$('metaAuthor').value,
  Subject:$('metaSubject').value,Keywords:$('metaKeywords').value,
  Creator:$('metaCreator').value,Producer:$('metaProducer').value
 }))
 $('metaStatus').textContent='Metadata saved. Save a copy to keep it.'
})

// Headers, Footers & Bates numbering
click('hfOpen',()=>{
 if(!doc)return
 if(!$('tools').hidden)collapse43()
 $('hfStatus').textContent=''
 $('hfDlg').showModal()
})
click('hfClose',()=>$('hfDlg').close())
click('hfApply',()=>{
 const ids=$('hfScope').value==='current'?[idx]:Array.from({length:doc.countPages()},(_,i)=>i)
 let count=0
 change(d=>{
  count=applyHeadersFooters(d,ids,{
   headerLeft:$('hfHL').value,headerCenter:$('hfHC').value,headerRight:$('hfHR').value,
   footerLeft:$('hfFL').value,footerCenter:$('hfFC').value,footerRight:$('hfFR').value,
   batesPrefix:$('hfPrefix').value,batesStart:$('hfStart').valueAsNumber||1,
   fontSize:$('hfSize').valueAsNumber||9,marginMm:$('hfMargin').valueAsNumber||10,
   color:$('hfColor').value
  })
  if(!count)throw Error('Enter at least one header or footer field.')
 })
 $('hfStatus').textContent=`Applied to ${count} page(s) · Ctrl+Z to undo.`
})

// Quick page operations in Organize Pages
click('addBlank',()=>{
 const [x,y,a,b]=page.getBounds()
 change(d=>{idx=insertBlankPage(d,idx,a-x,b-y)})
 $('notice').textContent='Inserted blank page after current page.'
})
click('dupPage',()=>{
 change(d=>{idx=duplicatePage(d,idx)})
 $('notice').textContent='Duplicated current page.'
})
click('revPages',()=>{
 if(doc.countPages()<2)return
 change(d=>{reversePages(d);idx=0})
 $('notice').textContent='Reversed page order.'
})
click('rotAll',()=>{
 change(d=>rotateAllPages(d,90))
 $('notice').textContent='Rotated all pages 90° clockwise.'
})

// Keyboard shortcuts dialog + extra shortcuts
import {enhancePageToPDF} from './enhance.js'
click('enhancePage',async()=>{
 if(!doc)return
 requireEditable('enhance this PDF')
 message('Enhancing scanned page with GPU-trained DocEnhanceNet…')
 $('enhancePage').disabled=true
 try{
  const original=doc,number=idx,input=openBytes(snapshot())
  let pdfBytes
  try{pdfBytes=await enhancePageToPDF(input,number,180)}finally{input.destroy()}
  if(original!==doc||number!==idx)return status('Page changed during enhancement. Run it again on the intended page.')
  const enhanced=openBytes(pdfBytes)
  generatedTab(enhanced,filename.replace(/\.pdf$/i,'')+'-enhanced-p'+(idx+1)+'.pdf')
  collapse43()
  status('Enhanced page opened in a new tab (DocEnhanceNet · RTX 3060 trained).')
 }catch(e){message('Enhancement failed · '+e.message)}
 finally{$('enhancePage').disabled=false}
})
click('shortcutsBtn',()=>$('shortcutsDlg').showModal())
click('shortcutsClose',()=>$('shortcutsDlg').close())
let spaceHeld=false
window.addEventListener('keydown',e=>{
 if(imposeOpen47||document.querySelector('dialog[open],:popover-open'))return
 if(e.target.matches('input,textarea,select,[contenteditable="true"]'))return
 if(e.code==='Space'&&doc&&!spaceHeld&&!handMode){
  e.preventDefault();spaceHeld=true;document.body.classList.add('handMode');handMode=true;return
 }
 const key=e.key.toLowerCase()
 if((e.ctrlKey||e.metaKey)&&e.shiftKey&&key==='f'){e.preventDefault();$('searchAllBtn').click()}
 else if((e.ctrlKey||e.metaKey)&&!e.altKey&&key==='2'){e.preventDefault();$('fitWidth').click()}
 else if(key==='h'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&doc){e.preventDefault();spaceHeld=false;setHandMode(!handMode)}
 else if(key==='m'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&doc&&!canvasOn42){e.preventDefault();setContMode(!contMode)}
 else if(key==='t'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&doc&&!canvasOn42){e.preventDefault();select75.click()}
 else if(e.key==='?'||e.key==='F1'){e.preventDefault();$('shortcutsDlg').showModal()}
 else if(e.key==='F11'){e.preventDefault();$('fullscreenBtn').click()}
})
window.addEventListener('keyup',e=>{
 if(e.code==='Space'&&spaceHeld){
  spaceHeld=false;handMode=false;document.body.classList.remove('handMode')
 }
})

// v3.5 Full Prepress & Imposition Toolbox + Job Presets
import {
 JOB_PRESETS,suggestLayout,tilePoster,calendarSheets,dutchCutSheets,
 addCutContour,addMirrorBleed,transformPageContent,mirrorPages,splitSpreads,
 overlayPDF,applyVDP,insertBlanksEveryN,interleavePDFs,inspectPageBoxes,compressPDF
} from './prepress.js'

function syncPresetThumb(id){
 $('presetGallery')?.querySelectorAll('.presetThumbBtn').forEach(b=>b.classList.toggle('chosen',b.dataset.preset===id))
}
function applyJobPreset(id){
 syncPresetThumb(id)
 const p=JOB_PRESETS.find(x=>x.id===id)
 if(!p)return
 $('layout').value=p.layout==='poster'?'grid':p.layout
 $('cols').value=p.cols;$('rows').value=p.rows
 write36('sw',p.wIn*25.4);write36('sh',p.hIn*25.4)
 $('stock33').value=''
 $('cellW').value=p.pageWIn?fromMm(p.pageWIn*25.4):''
 $('cellH').value=p.pageHIn?fromMm(p.pageHIn*25.4):''
 $('mLeft').value=$('mRight').value=$('mTop').value=$('mBottom').value=fromMm(p.marginIn*25.4)
 $('gapX').value=$('gapYGrid').value=fromMm(p.gapIn*25.4)
 $('marks').checked=p.marks
 $('scaleFit').checked=p.scaleToFit
 $('binding33').value=p.binding
 write36('creep33',p.creepIn*25.4)
 $('duplexFlip').value=p.duplexFlip
 $('auto33').checked=false
 sideIndex=0;sheetPlan()
}
renderPresetGallery($('presetGallery'),id=>{$('jobPreset').value=id;applyJobPreset(id)})
$('jobPreset').onchange=e=>applyJobPreset(e.target.value)
click('autoSuggestBtn',()=>{
 if(!doc)return
 const s=suggestLayout(doc)
 $('jobPreset').value=s.preset
 applyJobPreset(s.preset)
 if(s.bestSheet){
  write36('sw',s.bestSheet.W);write36('sh',s.bestSheet.H)
  sheetPlan()
 }
 status(`Smart suggest: ${s.preset} · best sheet ${s.bestSheet?.name||'custom'} (${s.bestSheet?.wastePct??0}% waste)`)
})
click('leastWasteBtn',()=>{
 $('choices51').hidden=true;compare51();$('config33').scrollTop=0
})

const baseName=()=>filename.replace(/\.(pdf|jpe?g|jpe|jfif|png|tiff?|bmp|gif|webp|avif|svg|ico|cur)$/i,'')
const tbStatus=s=>$('tbStatus').textContent=s
const openNew=(bytes,suffix)=>{
 generatedTab(openBytes(bytes),baseName()+suffix)
 $('toolboxDlg').close()
}
click('toolboxOpen',()=>{if(!doc)return status('Open a PDF first.');tbStatus('');$('tbBoxesOut').textContent='';$('toolboxDlg').showModal()})
click('toolboxClose',()=>$('toolboxDlg').close())
function toolExport74(id,run){
 click(id,async()=>{
  const owner=doc
  function verify(other){
   if(!owner||owner!==doc||!$('toolboxDlg').open)throw Error('Document changed. Reopen the toolbox.')
   if(other?.needsPassword())throw Error('Unlock the second PDF before exporting.')
   if(other&&hasRedactions(null,other))throw Error(redactionWarning)
  }
  try{
   verify()
   if(!(id==='tbRunDutch'&&$('tbDutchFiles').files.length)){
    requireEditable('run toolbox exports on this PDF')
    if(hasRedactions())throw Error(redactionWarning)
   }
   await run(verify)
  }catch(e){tbStatus(e.message)}
 })
}
toolExport74('tbRunPoster',()=>{
 const cols=+$('tbTileCols').value||2,rows=+$('tbTileRows').value||2,overlapMm=+$('tbTileOv').value||10
 openNew(tilePoster(doc,{cols,rows,overlapMm,ids:[idx]}),`-poster-${cols}x${rows}.pdf`)
})
toolExport74('tbRunCal',()=>{
 const wMm=(+$('tbCalW').value||12)*25.4,hMm=(+$('tbCalH').value||18)*25.4
 openNew(calendarSheets(doc,{wMm,hMm}),'-calendar.pdf')
})
import {
 listLayers,setLayerVisible,comparePDFs,diffHighlightPDF,xlsxToCSV,
 cropToBox,splitByBookmarks,splitByFileSize,rotateFiltered,triFoldMarksPDF,dutchCutMultiPDF
} from './prepress_extra.js'
import {zipSync} from './archive/browser.js'

toolExport74('tbRunDutch',async verify=>{
 const sheetWMm=(+$('tbDutchW').value||12)*25.4,sheetHMm=(+$('tbDutchH').value||18)*25.4
 const qty=Math.max(1,Math.floor(+$('tbDutchQty').value||6))
 const files=[...($('tbDutchFiles').files||[])]
 if(files.length){
  const entries=[]
  try{
   for(const f of files)entries.push({doc:await openInputAsync(f,f.name),qty,lock:false})
   for(const entry of entries)verify(entry.doc)
   openNew(dutchCutMultiPDF(entries,{sheetWMm,sheetHMm}),'-dutch-multi.pdf')
  }finally{entries.forEach(e=>e.doc?.destroy())}
 }else{
  openNew(dutchCutSheets(doc,{sheetWMm,sheetHMm,qtyPerPage:qty}),'-dutch-gang.pdf')
 }
})
toolExport74('tbRunBleed',()=>{
 const bleedMm=(+$('tbBleedIn').value||0.125)*25.4,dpi=+$('tbBleedDpi').value||150
 openNew(addMirrorBleed(doc,bleedMm,dpi),'-bleed.pdf')
})
toolExport74('tbRunCut',()=>{
 const borderMm=(+$('tbCutIn').value||0.08)*25.4,shape=$('tbCutShape').value
 openNew(addCutContour(doc,{borderMm,shape}),'-cutcontour.pdf')
})
toolExport74('tbRunNudge',()=>{
 const dxMm=(+$('tbNudgeX').value||0)*25.4,dyMm=(+$('tbNudgeY').value||0)*25.4
 const angleDeg=+$('tbNudgeRot').value||0,scale=(+$('tbNudgeScale').value||100)/100
 openNew(transformPageContent(doc,[idx],{dxMm,dyMm,angleDeg,scale}),'-nudged.pdf')
})
toolExport74('tbMirrorH',()=>openNew(mirrorPages(doc,true),'-mirror-h.pdf'))
toolExport74('tbMirrorV',()=>openNew(mirrorPages(doc,false),'-mirror-v.pdf'))
toolExport74('tbSplitSpreads',()=>openNew(splitSpreads(doc),'-single-pages.pdf'))
toolExport74('tbRunBlanks',()=>openNew(insertBlanksEveryN(doc,+$('tbBlankN').value||1),'-with-blanks.pdf'))
toolExport74('tbRunOverlay',async verify=>{
 const f=$('tbOverlayFile').files[0]
 if(!f)return tbStatus('Select an overlay PDF file first.')
 const ov=openBytes(await f.arrayBuffer())
 try{verify(ov);openNew(overlayPDF(doc,ov,{above:$('tbOverlayPos').value==='above'}),'-overlay.pdf')}finally{ov.destroy()}
})
toolExport74('tbRunCompress',()=>{
 const [dpi,q]=$('tbCompressPreset').value.split(',').map(Number)
 openNew(compressPDF(doc,dpi,q),'-compressed.pdf')
})
toolExport74('tbRunVdp',async verify=>{
 const f=$('tbCsvFile').files[0]
 if(!f)return tbStatus('Select a CSV or Excel (.xlsx) file first.')
 const csv=/\.xlsx$/i.test(f.name)?xlsxToCSV(new Uint8Array(await f.arrayBuffer())):await f.text()
 verify()
 openNew(applyVDP(doc,csv,{template:$('tbVdpTpl').value,xMm:(+$('tbVdpX').value||0.5)*25.4,yMm:(+$('tbVdpY').value||0.5)*25.4,fontSize:+$('tbVdpPt').value||14}),'-vdp.pdf')
})
click('tbLoadLayers',()=>{
 const layers=listLayers(doc)
 const list=$('tbLayersList')
 if(!layers.length){list.textContent='No optional content layers (OCG) found in this PDF.';return}
 list.replaceChildren(...layers.map(l=>{
  const lbl=document.createElement('label');lbl.className='inlineCheck'
  const cb=document.createElement('input');cb.type='checkbox';cb.checked=l.visible
  cb.onchange=()=>{
   change(d=>setLayerVisible(d,l.index,cb.checked))
   tbStatus(`Layer "${l.name}" set to ${cb.checked?'visible':'hidden'}.`)
  }
  lbl.append(cb,document.createTextNode(' '+l.name))
  return lbl
 }))
})
click('tbRunDiff',async()=>{
 const owner=doc
 const f=$('tbDiffFile').files[0]
 if(!f)return tbStatus('Choose a second PDF to compare.')
 const b=await openInputAsync(f,f.name)
 try{
  if(owner!==doc||!$('toolboxDlg').open)return
  const rep=comparePDFs(doc,b,72)
  $('tbDiffOut').textContent=[
   `Pages: ${rep.pageCountA} vs ${rep.pageCountB} · Changed: ${rep.changedPages}`,
   ...rep.pages.map(p=>`P${p.page}: ${p.status} (${p.diffPct}% px${p.sizeChanged?', size':''}${p.textChanged?', text':''})`)
  ].join('\n')
 }finally{b.destroy()}
})
toolExport74('tbDiffHighlight',async verify=>{
 const f=$('tbDiffFile').files[0]
 if(!f)return tbStatus('Choose a second PDF to compare.')
 const b=await openInputAsync(f,f.name)
 try{verify(b);openNew(diffHighlightPDF(doc,b,72),'-diff.pdf')}finally{b.destroy()}
})
click('tbRunCropBox',()=>{
 const box=$('tbCropBoxSelect').value
 let n=0
 change(d=>{n=cropToBox(d,box)})
 tbStatus(`Cropped ${n} page(s) to ${box} · Ctrl+Z to undo.`)
})
toolExport74('tbRunTriFold',()=>openNew(triFoldMarksPDF(doc,{tuckMm:+$('tbTriTuck').value||2}),'-trifold.pdf'))
function downloadZipParts(parts,zipName){
 const obj={}
 for(const p of parts)obj[p.name]=p.bytes
 const zipped=zipSync(obj,{level:1})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([zipped],{type:'application/zip'}))
 a.download=zipName;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
toolExport74('tbSplitBm',()=>{
 const parts=splitByBookmarks(doc,baseName())
 downloadZipParts(parts,baseName()+'-bookmarks.zip')
 tbStatus(`Exported ${parts.length} bookmarked PDF(s) as ZIP.`)
})
toolExport74('tbSplitSize',()=>{
 const maxBytes=Math.max(1024,(+$('tbSplitMb').value||2)*1024*1024)
 const parts=splitByFileSize(doc,maxBytes,baseName())
 downloadZipParts(parts,baseName()+'-split.zip')
 tbStatus(`Exported ${parts.length} chunk(s) as ZIP.`)
})
toolExport74('tbRunInterleave',async verify=>{
 const f=$('tbInterFile').files[0]
 if(!f)return tbStatus('Select a second PDF to interleave.')
 const b=await openInputAsync(f,f.name)
 try{verify(b);openNew(interleavePDFs(doc,b),'-interleaved.pdf')}finally{b.destroy()}
})
click('tbRunRotFilter',()=>{
 const flt=$('tbRotFilter').value,deg=+$('tbRotDeg').value||90
 let n=0
 change(d=>{n=rotateFiltered(d,flt,deg)})
 tbStatus(`Rotated ${n} (${flt}) page(s) by ${deg}° · Ctrl+Z to undo.`)
})
click('tbInspectBoxes',()=>{
 const r=inspectPageBoxes(doc,idx,unit45)
 $('tbBoxesOut').textContent=[
  `Page ${r.page} (${r.unit}, rotate ${r.rotation}°)`,
  `MediaBox : ${r.MediaBox?`${r.MediaBox.w} × ${r.MediaBox.h}`:'none'}`,
  `CropBox  : ${r.CropBox?`${r.CropBox.w} × ${r.CropBox.h}`:'none'}`,
  `TrimBox  : ${r.TrimBox?`${r.TrimBox.w} × ${r.TrimBox.h}`:'implicit'}`,
  `BleedBox : ${r.BleedBox?`${r.BleedBox.w} × ${r.BleedBox.h}`:'none'}`,
  `ArtBox   : ${r.ArtBox?`${r.ArtBox.w} × ${r.ArtBox.h}`:'none'}`,
  `Has bleed: ${r.hasBleed?'Yes':'No'}`
 ].join('\n')
})

// Unified toolbox quick links (zero duplicate dialogs)
click('tbJumpImpose',()=>{$('toolboxDlg').close();$('impose').click()})
click('tbJumpPreflight',()=>{$('toolboxDlg').close();$('labOpen').click()})
click('tbJumpHF',()=>{$('toolboxDlg').close();$('hfOpen').click()})
click('tbJumpPages',()=>{$('toolboxDlg').close();$('pages').click()})

// About & GitHub Updates
let latestReleaseInfo=null
const REPO_RELEASES_URL='https://github.com/pastemedia/Omega-PDF-Editor/releases'
async function refreshAboutRuntime(){
 if(!window.desktopPDF?.appInfo){
  $('aboutRuntime').textContent='Running in browser mode (desktop updater available in Windows .exe build).'
  return
 }
 try{
  const info=await window.desktopPDF.appInfo()
  $('aboutVersion').textContent=`Version ${info.version} · Offline Desktop Edition`
  $('aboutRuntime').textContent=`Electron ${info.electron} · Node ${info.node} · MuPDF 1.28.6 · DocEnhanceNet (RTX 3060 GPU-trained)`
 }catch{}
}
async function runUpdateCheck(silent=false){
 const st=$('updateStatus'),notes=$('updateNotes'),dl=$('downloadUpdateBtn')
 if(!window.desktopPDF?.checkUpdate){
  if(!silent)st.textContent='Update check runs inside the desktop app. Click "Open Releases page" to check GitHub.'
  return
 }
 if(!silent){st.textContent='Checking GitHub Releases…';notes.hidden=true;dl.hidden=true}
 $('checkUpdateBtn').disabled=true
 try{
  const r=await window.desktopPDF.checkUpdate()
  latestReleaseInfo=r
  if(r.hasUpdate){
   const mb=r.assetSize?` (${(r.assetSize/1048576).toFixed(1)} MB)`:''
   st.textContent=`Update available: v${r.latest} (current v${r.current})${r.publishedAt?' · '+r.publishedAt:''}`
   dl.hidden=false
   const dlLabel=r.assetName?`Download ${r.assetName}${mb}`:'Open latest release'
   dl.replaceChildren(icon('save'),document.createTextNode(dlLabel))
   if(r.notes){notes.textContent=r.notes;notes.hidden=false}
   if(silent)status(`Update available: Omega Press PDF v${r.latest} — open About to download`)
  }else{
   if(!silent)st.textContent=`You are up to date (v${r.current}).`
   dl.hidden=true;notes.hidden=true
  }
 }catch(e){
  if(!silent)st.textContent='Could not reach GitHub: '+(e.message||'offline')
 }finally{$('checkUpdateBtn').disabled=false}
}
click('aboutBtn',()=>{refreshAboutRuntime();$('aboutDlg').showModal()})
click('aboutClose',()=>$('aboutDlg').close())
click('checkUpdateBtn',()=>runUpdateCheck(false))
click('downloadUpdateBtn',()=>{
 const url=latestReleaseInfo?.downloadUrl||latestReleaseInfo?.htmlUrl||REPO_RELEASES_URL
 if(window.desktopPDF?.openRelease)window.desktopPDF.openRelease(url)
 else window.open(url,'_blank','noopener,noreferrer')
})
click('openReleasesBtn',()=>{
 if(window.desktopPDF?.openRelease)window.desktopPDF.openRelease(REPO_RELEASES_URL)
 else window.open(REPO_RELEASES_URL,'_blank','noopener,noreferrer')
})
$('autoUpdateCheck').checked=localStorage.autoCheckUpdates==='1'
$('autoUpdateCheck').onchange=()=>{localStorage.autoCheckUpdates=$('autoUpdateCheck').checked?'1':'0'}
if(localStorage.autoCheckUpdates==='1')setTimeout(()=>runUpdateCheck(true),3000)

// Commercial offset formulas & calculators (impose_pro.js)
import {
 paperCaliperMm,computeTotalCreepMm,dutchCutOptimal,balanceGangRun,
 paperbackCoverGeometry,hardcoverCaseGeometry,signatureImposePDF
} from './impose_pro.js'

click('calcCreepBtn',()=>{
 if(!doc)return
 const gsm=+$('gsm33').value||80,beta=+$('bulk33').value||1.25
 const t=paperCaliperMm(gsm,beta)
 const sig=+$('sig33').value||Math.ceil(doc.countPages()/4)*4
 const sheetCount=Math.max(1,Math.ceil(sig/4))
 const kappa=beta>=1.5?0.50:beta<=0.95?0.70:0.65
 const creepMm=computeTotalCreepMm(sheetCount,t,kappa)
 write36('creep33',creepMm)
 sheetPlan()
 status(`Auto creep: ${fromMm(creepMm)} ${imposeUnit} (${sheetCount} sheets, t=${t.toFixed(3)} mm, κ=${kappa})`)
})
toolExport74('tbRunSig',()=>{
 const sigSize=+$('tbSigSize').value||16
 openNew(signatureImposePDF(doc,{sigSize}),`-sig-${sigSize}pp.pdf`)
})
click('tbCalcCover',()=>{
 const pages=+$('tbCovPages').value||120,textGsm=+$('tbCovGsm').value||80,glueMm=+$('tbCovGlue').value||0.5
 const p=doc.loadPage(0)
 let trimWMm=148,trimHMm=210
 try{const [x0,y0,x1,y1]=p.getBounds();trimWMm=(x1-x0)/mm;trimHMm=(y1-y0)/mm}finally{p.destroy()}
 const pb=paperbackCoverGeometry({pages,textGsm,glueMm,trimWMm,trimHMm})
 const hc=hardcoverCaseGeometry({spineMm:pb.spineMm,trimWMm,trimHMm})
 $('tbCoverOut').textContent=[
  `Paperback: Spine ${pb.spineMm} mm (${(pb.spineMm/25.4).toFixed(3)} in)`,
  `  Full wrap: ${pb.wrapWMm} × ${pb.wrapHMm} mm`,
  `  Scores: ${pb.scoresMm.backHinge} / ${pb.scoresMm.spineLeft} / ${pb.scoresMm.spineRight} / ${pb.scoresMm.frontHinge} mm`,
  `Hardcover: Board ${hc.boardWMm} × ${hc.boardHMm} mm · Spine ${hc.caseSpineMm} mm`,
  `  Cloth wrap: ${hc.caseWMm} × ${hc.caseHMm} mm`
 ].join('\n')
})
click('tbCalcGang',()=>{
 const q=$('tbGangQty').value.split(',').map(s=>Number(s.trim())).filter(n=>n>0)
 if(!q.length)return tbStatus('Enter positive comma-separated quantities (e.g. 500,300,150,50).')
 const slots=Math.max(q.length,+$('tbGangSlots').value||8)
 const r=balanceGangRun(q,slots)
 const p=doc.loadPage(0)
 let wt=88.9,ht=50.8
 try{const [x0,y0,x1,y1]=p.getBounds();wt=(x1-x0)/mm;ht=(y1-y0)/mm}finally{p.destroy()}
 const dc=dutchCutOptimal(304.8,457.2,wt,ht,2)
 $('tbGangOut').textContent=[
  `Slots [${r.slots.join(', ')}] → ${r.netSheets} net (${r.grossSheets} gross w/ 3% + 50 MR)`,
  `Slack: [${r.slack.join(', ')}]`,
  `12×18 optimal: ${dc.best.method} → ${dc.best.yield} up (${dc.efficiencyPct}% yield)`
 ].join('\n')
})

// A plain-text production record accompanies the exported PDF and placement CSV.
click('ticket36',()=>{
 if(!sheetJob)return
 const {opt:o,plan:p}=sheetJob
 const unit=o.unit
 const size=v=>fromMm(v)+' '+unit
 const lines=['OMEGA PRESS   /   PRODUCTION TICKET',filename,
  $('layout').selectedOptions[0].textContent,'Pages '+o.ids.map(i=>i+1).join(', '),
  'Stock '+size(o.W)+' × '+size(o.H),
  'Press setup '+$('press51').selectedOptions[0].textContent,...run51(o,p).notes,'Paper including setup '+run51(o,p).area.toFixed(3)+' m²',
  'Layout before setup allowance: '+p.summary,'PDF sides '+p.sides.length+'   /   Print sets '+p.passes,
  'Bleed '+size(o.bleed),'Horizontal gap '+size(p.gap*mm)+'   /   Vertical gap '+size((p.gapY??p.gap)*mm)]
 for(const entry of p.pages.filter(x=>x.offset))lines.push('Page '+(entry.source+1)+' extra rotation '+entry.offset+' degrees clockwise')
 if(o.mode==='labels')lines.push('Shape '+o.shape+'   /   Artwork '+o.fit,
  o.dots?'Four 5 mm black registration dots':'No registration dots')
 if(o.quantities)lines.push('Quantities: '+o.ids.map((id,i)=>('page '+(id+1)+' × '+o.quantities[i])).join(', '))
 if(o.mode!=='labels'||o.grip||o.bar)lines.push('Gripper '+size(o.grip),'Marks '+(o.marks?'on':'off')+'   /   CMYK strip '+(o.bar?'on':'off'))
 if(o.paired)lines.push($('pairOrder52').selectedOptions[0].textContent,(p.mirrorRows?'Reverse rows':'Reverse columns')+' · Back rotation '+p.backTurn+'°','Duplex pairs · '+(p.duplexShort?'short':'long')+' edge · Back shift '+size(o.backShiftX)+', '+size(o.backShiftY))
 if(o.book)lines.push('Binding '+o.binding+'   /   Creep '+size(o.creep),'Flip '+o.duplexFlip+' edge   /   Back shift '+size(o.backShiftX)+', '+size(o.backShiftY))
 if(!$('check36').hidden)lines.push($('check36').textContent)
 lines.push('Print at actual size. Verify a proof before the full run.','','SIDE ORDER   /   Source pages')
 p.sides.forEach((side,i)=>lines.push((i+1)+(o.book||o.paired?(i%2?' back':' front'):'')+'   |   '+side.map(n=>p.pages[n]?p.pages[n].source+1:'—').join(' ')))
 sendFile(lines.join('\r\n'),'-job-ticket.txt')
})

// Both views edit the same job. Switching views never resets a press setting.
const layouts37=[
 ['grid','Combine','Place different pages in reading order on each sheet.',[1,2,3,4]],
 ['repeat','Repeat','Fill a sheet with copies of one page. Each design gets its own sheet.',[1,1,1,1]],
 ['labels','Stickers','Choose a label, sticker or card size. Each page is a separate design.',[]],
 ['book','Booklet','Print both sides, then fold down the middle. Blank pages are added as needed.',[4,1]],
 ['stack','Cut & stack','Cut a stack of sheets into piles, then collect the piles in page order.',[1,4,7,10]]
]
for(const [mode,title,help,nums] of layouts37){
 const btn=document.createElement('button')
 btn.type='button';btn.dataset.mode=mode;btn.title=help
 const items=nums.length?nums.map((n,i)=>{
  const h=nums.length===2?24:11,x=3+i%2*17,y=2+Math.floor(i/2)*13
  return '<rect x="'+x+'" y="'+y+'" width="15" height="'+h+'" rx="2"/><text x="'+(x+7.5)+'" y="'+(y+h/2+3)+'">'+n+'</text>'
 }).join(''):[8,20,32].map(x=>'<circle cx="'+x+'" cy="8" r="5"/><circle cx="'+x+'" cy="21" r="5"/>').join('')
 btn.innerHTML='<svg viewBox="0 0 40 28" aria-hidden="true">'+items+'</svg><span>'+title+'</span>'
 btn.onclick=()=>{
  if($('layout').value===mode)return
  $('layout').value=mode
  $('layout').dispatchEvent(new Event('input',{bubbles:true}))
 }
 $('choices37').append(btn)
}
const advanced37=[
 $('presetGallery').parentElement,$('layout').parentElement,$('customBoxPanel'),$('bookProPanel'),
 $('prepressPanel'),$('gridOrderLabel'),$('stackBatchLabel'),$('trim33'),$('gap33'),
 $('color37'),$('csv33'),$('ticket36'),$('plan'),$('arrange47'),
 $('render33'),$('waste33').parentElement,$('creep33').parentElement,
 $('space34').parentElement.parentElement,$('bleed34').parentElement,$('orient34').parentElement
]
for(const el of advanced37)el.classList.add('advanced37')
function view37(simple){
 leaveNest53()
 $('sheet').classList.toggle('easy37',simple)
 $('simple37').setAttribute('aria-pressed',String(simple))
 $('pro37').setAttribute('aria-pressed',String(!simple))
 if(simple&&arrangeMode47)$('arrange47').click()
 if(simple&&!artwork47)$('render33').click()
 $('config33').scrollTop=0
 refreshEasy37()
 if(isSheetOpen47())showSide(sideIndex)
}
click('simple37',()=>view37(true))
click('pro37',()=>view37(false))
function refreshEasy37(){
 const mode=$('layout').value
 for(const b of $('choices37').children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode))
 $('copies33').parentElement.firstChild.textContent=mode==='labels'||mode==='repeat'?'Copies per design':'Sets to print'
 $('help37').textContent=!$('pairSetup52').hidden?'Page numbers show the visible page and its reverse. Use Current sheet to proof both sides.':layouts37.find(x=>x[0]===mode)[2]
 $('sw').parentElement.parentElement.classList.toggle('advanced37',!!$('stock33').value)
 $('iw34').parentElement.parentElement.classList.toggle('advanced37',!!$('preset34').value)
 $('shape34').parentElement.classList.toggle('advanced37',!!$('preset34').value)
 $('fix37').hidden=!!sheetJob
 $('result37').textContent=''
 if(!sheetJob){
  const canFit=mode!=='labels'&&!$('scaleFit').checked&&$('plan').textContent.includes('Sheet too small at 100%')
  $('fix37').textContent=canFit?'Resize pages to fit this paper':'Review settings in Advanced'
  $('fix37').onclick=()=>{
   if(canFit){$('scaleFit').checked=true;sheetPlan()}
   else view37(false)
  }
  return
 }
 const {plan:p,opt:o}=sheetJob
 const total=run51(o,p).total
 const summary=[p.cols+' across × '+p.rows+' down',total+' sheet'+(total===1?'':'s')+' of paper'+(p.waste?' including '+p.waste+' spare':'')]
 if(o.book||o.paired)summary.push('Print both sides')
 if(o.mode==='repeat')summary.push((p.cols*p.rows*p.passes-o.copies)+' surplus per design')
 if(+$('makeReady51').value>0)summary.push(Math.ceil(+$('makeReady51').value)+' setup sheets included')
 if(o.mode==='labels')summary.push((p.good*p.cols*p.rows-p.blanks).toLocaleString()+' items'+(p.blanks?' · '+p.blanks+' unused positions':''))
 if(p.passes>1)summary.push('Print the PDF '+p.passes+' times')
 if(o.marks)summary.push('Cut marks on')
 if(arrangementDirty47)summary.push('Custom order')
 $('result37').textContent=summary.join('  ·  ')
}

function syncAngle38(){
 const i=+$('source38').value-1
 $('angle38').value=String(pageAngles38[i]||0)
 $('angle38').disabled=!Number.isInteger(i)||i<0||i>=doc.countPages()
 $('clear38').disabled=!Object.keys(pageAngles38).length
 const page=sheetJob?.plan.pages.find(x=>x.source===i)
 for(const id of ['portrait','landscape'])$('angle38').querySelector('[value='+id+']').disabled=!page||page.w===page.h
 $('hint38').textContent=arrangeMode47?'Swap items is on':'Click artwork to select a page'
}
$('source38').oninput=syncAngle38
$('source38').onchange=()=>{
 const i=+$('source38').value-1
 if(!sheetJob)return
 const p=sheetJob.plan
 const side=p.sides.findIndex(row=>row.some(j=>p.pages[j]?.source===i))
 if(side>=0)showSide(side)
 else{
  $('angle38').disabled=true
  $('hint38').textContent='Choose a page in this job'
 }
}
$('angle38').onchange=()=>{
 const i=+$('source38').value-1
 if($('angle38').disabled)return
 let choice=$('angle38').value
 if(choice==='portrait'||choice==='landscape'){
  const plan=sheetJob?.plan,page=plan?.pages.find(x=>x.source===i)
  if(!page){syncAngle38();return}
  const landscape=plan.turn?page.h>page.w:page.w>page.h
  choice=landscape===(choice==='landscape')?0:90
 }
 if(+choice)pageAngles38[i]=+choice
 else delete pageAngles38[i]
 syncAngle38();sheetPlan()
}
click('clear38',()=>{pageAngles38={};syncAngle38();sheetPlan()})
canvas47.addEventListener('click',e=>{
 if(!sheetJob||arrangeMode47)return
 const p=sheetJob.plan,row=p.sides[sideIndex]
 const page=p.pages[row[hitTestSlot(p,row.length,...sheetPoint47(e))]]
 if(!page)return
 $('source38').value=page.source+1
 syncAngle38()
 $('angle38').focus({preventScroll:true})
})

// Use the same page commands in the sidebar and the Pages dialog.
const pageMenu39=document.createElement('div')
pageMenu39.id='pageMenu39'
pageMenu39.popover='auto'
pageMenu39.setAttribute('role','menu')
pageMenu39.setAttribute('aria-label','Page actions')
function menu39(e,button){
 e.preventDefault()
 const i=Number(button.dataset.i)
 if(!selected44.has(i))pickPage(i)
 const ids=sortedPages(),owner=doc,all=ids.length===doc.countPages()
 const report=err=>{if(!panel.hidden)$('notice').textContent=err.message;else status(err.message)}
 const menu=pageMenu39
 if(menu.matches(':popover-open'))menu.hidePopover()
 ;(!panel.hidden?panel:document.body).append(menu)
 const title=document.createElement('strong')
 title.textContent=ids.length===1?'Page '+(i+1):ids.length+' pages selected'
 menu.replaceChildren(title)
 function item(label,icon,fn,disabled=false){
  const b=document.createElement('button'),mark=document.createElement('span')
  b.setAttribute('role','menuitem');b.disabled=disabled
  mark.textContent=icon;mark.setAttribute('aria-hidden','true')
  b.append(mark,label)
  b.onclick=async()=>{
   menu.hidePopover()
   if(owner!==doc)return
   try{await fn()}catch(err){report(err)}
  }
  menu.append(b)
  return b
 }
 const divider=()=>menu.append(document.createElement('hr'))
 function insert(at){
  const input=document.createElement('input')
  input.type='file';input.accept=$('append').accept;input.multiple=true
  input.onchange=async()=>{
   try{
    if(doc!==owner)throw Error('The document changed. Choose the insertion point again.')
    await insertFiles([...input.files],at,false)
   }catch(err){report(err)}
  }
  input.click()
 }
 item('Insert files before…','↑',()=>insert(i))
 item('Insert files after…','↓',()=>insert(i+1))
 item('Insert blank page after','＋',()=>{
  const p=doc.loadPage(i)
  try{
   const [x,y,r,b]=p.getBounds()
   change(d=>insertBlankPage(d,i,r-x,b-y),i+1)
  }finally{p.destroy()}
 })
 divider()
 item('Rotate left','↶',()=>rotateSelection(-90))
 item('Rotate right','↷',()=>rotateSelection(90))
 item('Rotate 180°','⟳',()=>rotateSelection(180))
 divider()
 item('Extract to PDF…','⇩',()=>extract(ids,'selection'))
 item('Extract to new tab','↗',()=>{
  if(hasRedactions(ids))throw Error(redactionWarning)
  const src=openBytes(snapshot()),out=new M.PDFDocument()
  try{src.bake(true,true);copyPages(out,src,ids,0)}
  catch(err){out.destroy();throw err}finally{src.destroy()}
  if(!panel.hidden)collapse43()
  generatedTab(out,'Extracted.pdf')
 })
 item('Duplicate','⧉',()=>{
  if(hasRedactions(ids))throw Error(redactionWarning)
  const start=ids.at(-1)+1,src=openBytes(snapshot())
  try{src.bake(true,true);change(d=>copyPages(d,src,ids,start),start)}
  finally{src.destroy()}
  restorePages(ids.map((_,k)=>start+k))
 })
 divider()
 item('Select all','✓',selectAllPages,all)
 item('Delete…','−',()=>removePages(new Set(ids)),all).className='danger39'
 menu.showPopover()
 const r=button.getBoundingClientRect()
 menu.style.left=Math.max(6,Math.min(e.clientX||r.left,innerWidth-menu.offsetWidth-6))+'px'
 menu.style.top=Math.max(6,Math.min(e.clientY||r.top,innerHeight-menu.offsetHeight-6))+'px'
 menu.querySelector('button').focus({preventScroll:true})
}
for(const root of [$('previews')]){
 root.addEventListener('contextmenu',e=>{
  const b=e.target.closest('button[data-i]')
  if(b)menu39(e,b)
 })
}
pageMenu39.onkeydown=e=>{
 e.stopPropagation()
 const keys=['ArrowDown','ArrowUp','Home','End']
 if(!keys.includes(e.key))return
 e.preventDefault()
 const list=[...pageMenu39.querySelectorAll('button:enabled')]
 const i=list.indexOf(document.activeElement)
 list[e.key==='Home'?0:e.key==='End'?list.length-1:(i+(e.key==='ArrowDown'?1:-1)+list.length)%list.length].focus()
}

import {comparePress,assignTarget,pressChecks} from './pressroom.js'
let pair40=null,rows40=null,settings40='',cancel40=false,checking40=false
function buttons40(){
 $('save41').disabled=!outputProfile
 $('assign40').disabled=$('flat28').disabled=$('convert40').disabled=!outputProfile
 $('convert40').title=outputProfile?'':'Load a CMYK printer profile in Output profile.'
 $('report40').disabled=$('csv40').disabled=!rows40
}
function clear40(){
 rows40=null;$('rows40').replaceChildren();$('summary40').textContent=''
 buttons40()
}
function refresh40(){
 clear40();pair40=null;$('changes40').textContent=''
 const info=outputProfile?.info
 $('spec40').textContent=info?[info.description,'ICC '+info.version,'CMYK → '+info.pcs,'Profile default intent · '+info.intent].filter(Boolean).join('   /   '):'Generic CMYK is active. Load a printer profile for a device-specific proof.'
 const selected=$('intent31').value
 let message=selected===''?'No embedded CMYK target':'Embedded profile available'
 if(selected!==''&&outputProfile){
  let embedded
  try{
   embedded=embeddedProfile(doc,+selected)
   message=embedded.bytes.length===outputProfile.bytes.length&&embedded.bytes.every((v,i)=>v===outputProfile.bytes[i])?'Matches selected PDF intent':'Different from selected PDF intent'
  }catch{message='Cannot validate embedded profile'}
  finally{embedded?.space.destroy()}
 }
 $('match40').textContent=message
 if($('machine41').selectedIndex>0)$('selectedProfile').textContent=condition41().name+' · '+condition41().stock+' · '+(outputProfile?.name||'No CMYK profile selected')
}
$('intent31').onchange=refresh40
function view40(id){
 for(const btn of $('nav40').children){
  const active=btn.dataset.view40===id
  btn.setAttribute('aria-pressed',String(active))
  $(btn.dataset.view40).hidden=!active
 }
 $('progress').textContent=''
 if(id==='exports40'&&!outputProfile)$('changes40').textContent='Load a CMYK printer profile under Output profile first.'
 if(id==='proof40')draw40()
}
for(const b of $('nav40').children)b.onclick=()=>view40(b.dataset.view40)
$('press').onclose=()=>{pair40=null;clear40()}
click('assign40',()=>{
 if(hasRedactions())return $('progress').textContent=redactionWarning
 if(!confirm('Assign '+outputProfile.name+' to the entire PDF? Existing PDF/X intents will be replaced. Colours will not be converted.'))return
 const copy=openBytes(snapshot())
 try{
  sendFile(assignTarget(copy,outputProfile),'-output-intent.pdf')
  $('progress').textContent='Output intent assigned to the copy. Verify the profile before printing.'
 }catch(e){$('progress').textContent=e.message}finally{copy.destroy()}
})
function draw40(){
 const pageNo=$('pageno40'),limit=$('softLimit40').valueAsNumber
 const mode=$('mode40').selectedIndex
 try{
  if(!pageNo.value||!pageNo.checkValidity())throw Error('Enter a page from 1 to '+doc.countPages()+'.')
  if(!Number.isInteger(limit)||limit<1||limit>400)throw Error('Choose an ink limit from 1 to 400%.')
  if(!pair40)pair40=comparePress(doc,pageNo.valueAsNumber-1,outputProfile)
  const {width,height,original,proof,ink}=pair40
  for(const [canvas,src] of [[$('left40'),original],[$('right40'),proof]]){
   canvas.width=width;canvas.height=height
   const g=canvas.getContext('2d'),frame=g.createImageData(width,height),data=frame.data
   for(let j=0,k=0;j<data.length;j+=4,k+=3){
    data[j]=src[k];data[j+1]=src[k+1];data[j+2]=src[k+2];data[j+3]=255
    if(canvas.id==='left40')continue
    if(mode>=2)data[j]=data[j+1]=data[j+2]=255-ink[j+mode-2]
    if(mode===1&&(ink[j]+ink[j+1]+ink[j+2]+ink[j+3])*100>limit*255){
     data[j]=255;data[j+1]=16;data[j+2]=114
    }
   }
   g.putImageData(frame,0,0)
  }
  $('sample40').textContent='Move over either image to sample process ink.'
 }catch(e){
  pair40=null;$('left40').width=$('right40').width=0
  $('sample40').textContent=e.message
 }
}
$('pageno40').onchange=()=>{pair40=null;draw40()}
$('softLimit40').onchange=()=>{$('limit40').value=$('softLimit40').value;$('preset40').selectedIndex=4;clear40();draw40()}
$('mode40').onchange=draw40
for(const cv of [$('left40'),$('right40')])cv.onpointermove=e=>{
 if(!pair40)return
 const r=cv.getBoundingClientRect(),{width,height,ink}=pair40
 const x=Math.floor((e.clientX-r.left)*width/r.width),y=Math.floor((e.clientY-r.top)*height/r.height)
 if(x<0||y<0||x>=width||y>=height)return
 const j=4*(y*width+x),values=Array.from(ink.subarray(j,j+4),v=>v*100/255)
 const total=values.reduce((a,b)=>a+b,0)
 $('sample40').textContent=values.map((v,i)=>'CMYK'[i]+' '+v.toFixed(1)+'%').join('   ·   ')+'   /   Total '+total.toFixed(1)+'%'+(total>+$('softLimit40').value?'   ·   Above limit':'')
}
const fields40=['limit40','ppi40','bleed40']
$('preset40').onchange=()=>{
 const values=[[300,300,3],[260,300,3],[280,250,3],[240,100,5]][$('preset40').selectedIndex]
 if(values)fields40.forEach((id,i)=>$(id).value=values[i])
 $('softLimit40').value=$('limit40').value;clear40()
}
for(const id of [...fields40,'standard40','dpi40'])$(id).oninput=()=>{
 if(fields40.includes(id))$('preset40').selectedIndex=4
 $('softLimit40').value=$('limit40').value;clear40()
}
click('run40',async()=>{
 if(checking40){cancel40=true;return}
 clear40()
 if(fields40.some(id=>!$(id).value||!$(id).checkValidity()))return $('summary40').textContent='Check ink limit, image resolution and bleed.'
 const cfg={x1:!!$('standard40').selectedIndex,limit:+$('limit40').value,ppi:+$('ppi40').value,bleed:+$('bleed40').value,dpi:+$('dpi40').value}
 settings40=[$('standard40').value,cfg.limit+'% ink',cfg.ppi+' ppi',cfg.bleed+' mm bleed',outputProfile?.name||'DeviceCMYK'].join(' / ')
 checking40=true;cancel40=false;busy(true)
 $('run40').disabled=false;$('run40').textContent='Cancel'
 try{
  rows40=await pressChecks(doc,outputProfile,cfg,async n=>{
   $('summary40').textContent='Checking page '+n+' of '+doc.countPages()
   await new Promise(resolve=>setTimeout(resolve,10));return !cancel40
  })
  if(!rows40)return $('summary40').textContent='Scan cancelled.'
  const rank={Issue:0,Review:1,Info:2}
  if($('machine41').selectedIndex>0){
   rows40.unshift(['Document','Info','Production setup',[$('selectedProfile').textContent,$('variant41').value].filter(Boolean).join(' / ')])
   if(!outputProfile)rows40.unshift(['Document','Review','Simulation','Generic process estimate. No machine profile selected.'])
  }
  rows40.sort((a,b)=>rank[a[1]]-rank[b[1]])
  $('summary40').textContent=doc.countPages()+' pages · '+rows40.filter(r=>r[1]==='Issue').length+' issues · '+rows40.filter(r=>r[1]==='Review').length+' to review'+(rows40.length>300?' · First 300 findings shown. Export for all results.':'')
  for(const [where,level,kind,text] of rows40.slice(0,300)){
   const row=document.createElement('div'),heading=document.createElement('strong')
   row.dataset.level=level;heading.textContent=level+' · '+(typeof where==='number'?'Page '+where:where)+' · '+kind
   row.append(heading,text)
   if(typeof where==='number'){
    const b=document.createElement('button');b.textContent='Proof page '+where
    b.onclick=()=>{$('pageno40').value=where;pair40=null;view40('proof40')}
    row.append(' ',b)
   }
   $('rows40').append(row)
  }
 }catch(e){$('summary40').textContent=e.message}
 finally{checking40=false;busy(false);$('run40').textContent='Check all pages'}
})
click('report40',()=>sendFile(reportPDF(rows40,filename,settings40),'-press-checks.pdf'))
click('csv40',()=>sendFile(csvReport(rows40,settings40),'-press-checks.csv'))
click('convert40',async()=>{
 const note=$('changes40')
 if(hasRedactions())return note.textContent=redactionWarning
 if(!outputProfile)return
 if(!confirm('Convert eligible RGB artwork and assign '+outputProfile.name+' to a new copy? Existing CMYK values stay unchanged. This can affect overprint and invalidate signatures.'))return
 let copy,converted=0,i=0
 const report=[]
 busy(true)
 try{
  copy=openBytes(snapshot())
  for(;i<copy.countPages();i++){
   note.textContent='Converting page '+(i+1)+' of '+copy.countPages()
   await new Promise(resolve=>setTimeout(resolve,5))
   converted+=convertPage(copy,i,outputProfile.space,{black:$('black40').value,images:$('photos40').checked,report})
  }
  if(!converted){note.textContent='No eligible RGB objects found. No copy saved.';return}
  sendFile(assignTarget(copy,outputProfile),'-converted-CMYK.pdf')
  note.textContent=converted+' settings or images converted. Check the exported PDF before printing.\n'+report.join('\n')
 }catch(e){note.textContent=(copy&&i<copy.countPages()?'Page '+(i+1)+' · ':'')+e.message+' No copy saved.'}
 finally{copy?.destroy();busy(false)}
})

import {machines,condition,library41} from './media41.js'
for(const [i,[name]] of machines.entries())$('machine41').add(new Option(name,String(i)))
function condition41(){return condition(+$('machine41').value,+$('media41').value)}
function prefix41(){const c=condition41();return c.name+' / '+c.stock+' / '}
function controls41(){
 const {mono} = condition41()
 $('save41').disabled=!outputProfile
 $('load41').disabled=$('delete41media').disabled=!$('saved41').value
 $('media41').disabled=!+$('machine41').value
 for(const el of $('nav40').children)el.disabled=mono&&el.dataset.view40!=='profile40'
}
async function list41(){
 const prefix=prefix41()
 $('saved41').replaceChildren(new Option('No setups saved',''))
 controls41()
 if(!+$('machine41').value||condition41().mono)return
 try{
  const keys=(await library41('getAllKeys')).filter(k=>k.startsWith(prefix))
  if(prefix!==prefix41())return
  if(keys.length)$('saved41').replaceChildren(...keys.map(k=>new Option(k.slice(prefix.length),k)))
  controls41()
 }catch{$('notice41').textContent='Local profile storage is unavailable.'}
}
function change41(){
 const c=condition41(),manual=!+$('machine41').value
 $('manual41').hidden=c.mono
 $('setup41').hidden=manual
 for(const row of $('setup41').querySelectorAll('.row40'))row.hidden=c.mono
 $('variant41').value=''
 $('eci41').hidden=!c.ref
 $('eci41').textContent='Download FOGRA'+c.ref+' reference from ECI'
 $('guide41').textContent=c.advice+' '+c.guide+(c.mono?'':' Check limits with your press operator.')
 $('preset40').selectedIndex=c.preset
 $('preset40').onchange()
 if(c.ref)$('preset40').selectedIndex=4
 setOutput(null)
 $('selectedProfile').textContent=manual?'DeviceCMYK · default':c.name+' · '+c.stock+(c.mono?' · Black only':' · No CMYK profile selected')
 $('progress').textContent=''
 list41()
}
$('machine41').onchange=()=>{
 const stocks=machines[+$('machine41').value][1]
 $('media41').replaceChildren(...[...stocks,'Other / custom'].map((name,i)=>new Option(name,String(i))))
 change41()
}
$('media41').onchange=change41
$('media41').add(new Option('Choose a machine','0'))
controls41()
click('eci41',async()=>{
 const code=condition41().ref
 if(!code)return
 busy(true)
 $('notice41').textContent='Checking the ECI reference…'
 try{
  if(!window.desktopPDF?.reference)throw Error('Download the ECI file in the desktop app or import it below.')
  const data=await window.desktopPDF.reference(code)
  setOutput(profile(new Uint8Array(data),'ECI · FOGRA'+code))
  $('notice41').textContent='Verified ECI reference. Save a named setup for offline use.'
 }catch(e){$('notice41').textContent=e.message+' You can also load the original ICC from eci.org.'}
 finally{busy(false)}
})
click('save41',async()=>{
 const variant=$('variant41').value.trim(),key=prefix41()+variant
 const note=$('notice41')
 if(!variant||!outputProfile){note.textContent='Enter a machine and media setup name and load an ICC.';return}
 if(fields40.some(id=>!$(id).value||!$(id).checkValidity())){note.textContent='Check the limits in Press checks.';return}
 busy(true)
 try{
  if(await library41('get',key)&&!confirm('Replace the saved setup for '+variant+'?'))return
  await library41('put',{key,bytes:outputProfile.bytes.slice(),name:outputProfile.name,limits:fields40.map(id=>$(id).value),dpi:$('dpi40').value,standard:$('standard40').selectedIndex})
  await list41();$('saved41').value=key
  note.textContent='Profile and press checks saved locally.'
 }catch(e){note.textContent=e.message}finally{busy(false)}
})
click('load41',async()=>{
 const key=$('saved41').value
 if(!key.startsWith(prefix41()))return
 busy(true)
 try{
  const item=await library41('get',key)
  if(!item)throw Error('Saved setup unavailable.')
  setOutput(profile(new Uint8Array(item.bytes),item.name))
  $('variant41').value=key.slice(prefix41().length)
  fields40.forEach((id,i)=>$(id).value=item.limits[i])
  $('softLimit40').value=$('limit40').value
  $('preset40').selectedIndex=4
  $('standard40').selectedIndex=item.standard;$('dpi40').value=item.dpi
  $('notice41').textContent='Loaded the saved profile and press limits.'
 }catch(e){$('notice41').textContent=e.message}finally{busy(false)}
})
click('delete41media',async()=>{
 const key=$('saved41').value
 if(!key.startsWith(prefix41())||!confirm('Remove '+key+' from this computer?'))return
 await library41('delete',key);await list41()
 $('notice41').textContent='Saved setup removed. The active profile is unchanged.'
})

import {includeLines,replaceLine} from './line77.js'
import {canvasModel,transformCanvas} from './canvas42.js'
const surface42=$('surface42'),inline42=$('inline42'),outline42=$('outline42')
const hint42=text=>$('selection42').textContent=text
let hover42=null,raf42=0,pendingBox42=null
function cancelRaf42(){if(raf42){cancelAnimationFrame(raf42);raf42=0}pendingBox42=null}
function clearSurface42(){
 cancelRaf42()
 drag42=map42=chosen42=hover42=null;adding42=false
 inline42.hidden=outline42.hidden=$('typing42').hidden=surface42.hidden=true
 $('deleteObj42').disabled=true
 $('replace42').hidden=$('type42').hidden=true
}
function buildSurface42(){
 clearSurface42()
 if(!canvasOn42||!doc||!page)return
 try{
  map42=canvasModel(doc,idx,page)
  const [, ,w,h]=page.getBounds()
  map42.hits=map42.hits.filter(item=>{
   const [x,y,r,b]=item.box
   return item.type!=='Path'||x>1||y>1||r<w-1||b<h-1
  })
 }catch(err){map42={hits:[],error:err.message}}
 try{includeLines(page,map42)}catch(err){map42.error=err.message}
 editable(page).forEach((a,n)=>{
  if(a.getType()==='FreeText')map42.hits.push({type:'Note',box:a.getRect(),value:a.getContents(),size:a.getDefaultAppearance().size||12,n})
 })
 surface42.hidden=false;surface42.style.cursor='default'
 hint42(map42.error|| (map42.hits.length?map42.hits.length+' selectable objects':'No supported objects. Add text or try OCR for scans.'))
 status('Edit on page · Double-click text or drag an object')
}
function toggle42(on){
 if(on&&(!doc||!page))return
 if(!on&&!inline42.hidden&&!commit42()){
  if(!confirm('Could not apply the edit:\n'+$('selection42').textContent+'\n\nDiscard this change and exit edit mode?'))return
 }
 canvasOn42=on
 wmDraw()
 $('canvasEdit42').setAttribute('aria-pressed',String(on))
 $('canvasEdit42').textContent=on?'Done editing on page':'Edit on page'
 $('canvasTools42').hidden=!on
 if(on){setHandMode(false);reset();buildSurface42()}
 else{clearSurface42();status('Selection tool active')}
}
click('canvasEdit42',()=>toggle42(!canvasOn42))
function at42(e){
 const r=c.getBoundingClientRect()
 return [(e.clientX-r.left)/z,(e.clientY-r.top)/z]
}
function hit42([x,y]){
 return map42?.hits.findLast(({box:[l,t,r,b]})=>x>=l-2/z&&x<=r+2/z&&y>=t-2/z&&y<=b+2/z)
}
function place42(el,[x,y,r,b]){
 Object.assign(el.style,{left:x*z+'px',top:y*z+'px',width:Math.max(4,(r-x)*z)+'px',height:Math.max(4,(b-y)*z)+'px'})
}
function select42(item){
 $('replace42').hidden=item?.type!=='Image'
 $('type42').hidden=!['Note','Text'].includes(item?.type)
 chosen42=item;outline42.hidden=!item;$('deleteObj42').disabled=!item
 if(!item){hint42(map42?.error||'Select an object');return}
 place42(outline42,item.box)
 $('handle42').hidden=!['Image','Path'].includes(item.type)
 hint42(item.type==='Note'?'Text annotation':item.type+' · '+item.label)
}
function begin42(item){
 if(!item||!['Text','Note','New'].includes(item.type))return
 if(item.type==='Note'&&/[\r\n]/.test(item.value))return hint42('Use the annotation editor for multi-line text.')
 select42(item)
 const [x,y,r,b]=item.box
 const width=Math.max(90,(r-x)*z+16),height=Math.max(26,(b-y)*z)
 inline42.hidden=$('typing42').hidden=false;outline42.hidden=true
 $('type42').hidden=true;$('deleteObj42').disabled=true
 Object.assign(inline42.style,{left:Math.max(0,Math.min(x*z,c.width-width))+'px',top:Math.max(0,Math.min(y*z,c.height-height))+'px',width:Math.min(width,c.width)+'px',height:height+'px',fontSize:Math.max(12,Math.min(item.size*z,height*.82))+'px'})
 inline42.value=item.value;inline42.focus();inline42.select()
 hint42((item.substitute?'Rebuild this line in '+item.face+'. ':'')+'Enter to apply · Esc to cancel.')
}
function commit42(){
 if(inline42.hidden)return true
 const item=chosen42,text=inline42.value
 if(text===item.value){buildSurface42();return true}
 try{
  requireEditable('edit text in this PDF')
  if(!text.trim())throw Error('Enter text or cancel and use Delete object.')
  change(d=>{
   if(item.type==='Text'){
    if(item.substitute)return replaceLine(d,idx,item.line,text)
    try{return rewrite(d,idx,map42,item,{text})}
    catch(err){
     if(!item.line||!/Unavailable in this font map|same character count/.test(err.message))throw err
     if(!confirm('The original font or spacing cannot encode this edit. Replace the line in '+item.line.face+'?'))throw err
     return replaceLine(d,idx,item.line,text)
    }
   }
   const p=d.loadPage(idx)
   try{
    const a=item.type==='New'?p.createAnnotation('FreeText'):editable(p)[item.n]
    if(item.type==='New'){
     a.setFlags(4);a.setDefaultAppearance('Helv',item.size,[0])
     a.setRect(item.box)
    }
    a.setContents(text);a.update();p.update()
   }finally{p.destroy()}
  })
  return true
 }catch(err){hint42(err.message);status(err.message);inline42.focus();return false}
}
function move42(item,dx,dy,scale=1){
 requireEditable('move objects in this PDF')
 if(item.substitute)throw Error('Double-click this line to edit its text. Moving it is unavailable.')
 const [l,t,r,b]=item.box
 const x=l+dx,y=t+dy,w=(r-l)*scale,h=(b-t)*scale
 if(x+w<=0||y+h<=0||x>=c.width/z||y>=c.height/z)throw Error('Keep the object on the page.')
 const index=map42.hits.indexOf(item)
 change(d=>{
  if(item.type!=='Note')return transformCanvas(d,idx,map42,item,dx,dy,scale)
  const p=d.loadPage(idx)
  try{const a=editable(p)[item.n];a.setRect([x,y,x+w,y+h]);a.update();p.update()}finally{p.destroy()}
 })
 const next=map42.hits[index]
 if(next&&next.type===item.type&&Math.abs(next.box[0]-x)<1&&Math.abs(next.box[1]-y)<1)select42(next)
}
function delete42(){
 requireEditable('delete objects in this PDF')
 const item=chosen42
 if(!item||!inline42.hidden||!confirm('Delete the selected object? Use redaction for sensitive content.'))return
 change(d=>{
  if(item.substitute)return replaceLine(d,idx,item.line,'')
  if(item.type!=='Note')return rewrite(d,idx,map42,item,{remove:true})
  const p=d.loadPage(idx)
  try{p.deleteAnnotation(editable(p)[item.n]);p.update()}finally{p.destroy()}
 })
}
click('deleteObj42',delete42)
click('commit42',commit42)
click('cancel42text',buildSurface42)
click('addText42',()=>{
 if(!commit42())return
 if(!$('newSize42').checkValidity()||!$('newSize42').value)return hint42('Choose 4 to 144 pt.')
 select42(null);adding42=true;surface42.style.cursor='text';hint42('Click where you want to type.')
})
surface42.onpointerdown=e=>{
 if(e.button!==0||e.target===inline42)return
 if(!inline42.hidden){commit42();return}
 const [x,y]=at42(e)
 if(adding42){
  adding42=false
  const size=+$('newSize42').value,[,,w,h]=page.getBounds()
  const l=Math.max(0,Math.min(x,w-size*4)),t=Math.max(0,Math.min(y,h-size*1.6))
  begin42({type:'New',size,value:'',box:[l,t,Math.min(l+size*20,w),Math.min(t+size*1.6,h)]});return
 }
 const resize=e.target===$('handle42'),item=resize?chosen42:hit42([x,y])
 select42(item)
 if(!item)return
 surface42.setPointerCapture(e.pointerId)
 drag42={item,x,y,resize,dx:0,dy:0,scale:1}
}
surface42.onpointermove=e=>{
 if(!inline42.hidden||adding42)return
 const [x,y]=at42(e)
 if(!drag42){
  const item=hit42([x,y])
  if(item===hover42)return
  hover42=item
  surface42.style.cursor=item?item.type==='Text'||item.type==='Note'?'text':'move':'default'
  if(!chosen42){outline42.hidden=!item;$('handle42').hidden=true;if(item)place42(outline42,item.box)}
  return
 }
 const g=drag42,[l,t,r,b]=g.item.box
 if(g.resize)g.scale=Math.min(50,Math.max(.02,Math.hypot(x-l,y-t)/Math.max(.01,Math.hypot(g.x-l,g.y-t))))
 else{g.dx=x-g.x;g.dy=y-g.y}
 pendingBox42=[l+g.dx,t+g.dy,l+g.dx+(r-l)*g.scale,t+g.dy+(b-t)*g.scale]
 if(!raf42)raf42=requestAnimationFrame(()=>{
  raf42=0
  if(pendingBox42)place42(outline42,pendingBox42)
 })
}
surface42.onpointerup=()=>{
 cancelRaf42()
 const g=drag42;drag42=null
 if(!g)return
 select42(g.item)
 if(Math.hypot(g.dx,g.dy)*z<3&&Math.abs(g.scale-1)<.005)return
 try{move42(g.item,g.dx,g.dy,g.scale)}catch(err){hint42(err.message)}
}
surface42.onpointercancel=()=>{cancelRaf42();drag42=null;select42(chosen42)}
surface42.onpointerleave=()=>{hover42=null;if(!chosen42)outline42.hidden=true}
surface42.ondblclick=e=>{if(inline42.hidden)begin42(hit42(at42(e)))}
c.ondblclick=e=>{
 if(handMode||contMode||!page||!$('reviewPanel').hidden)return
 const pos=at42(e)
 if(!canvasOn42){inspector(true);toggle42(true)}
 const hit=hit42(pos)
 if(hit){select42(hit);begin42(hit)}
 else hint42('No editable text here. For scans, run OCR or use Add text.')
}
window.addEventListener('keydown',e=>{
 if(!canvasOn42||!doc||imposeOpen47||document.querySelector('dialog[open]')||e.isComposing)return
 if(!inline42.hidden){
  if((e.ctrlKey||e.metaKey)&&['w','o','tab','+','=','-','0'].includes(e.key.toLowerCase())){
   if(!commit42()){e.preventDefault();e.stopImmediatePropagation()}
   return
  }
  if(e.key==='Escape'||e.key==='Enter'||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s')){
   e.preventDefault();e.stopImmediatePropagation()
   if(e.key==='Escape')buildSurface42()
   else if(commit42()&&e.key!=='Enter')$('save').click()
  }
  return
 }
 if(e.target.matches('input,select,textarea'))return
 const step=e.shiftKey?10:1,delta={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key]
 if(e.key==='Escape'){buildSurface42();return}
 if(!chosen42||(!delta&&e.key!=='Delete'))return
 e.preventDefault();e.stopImmediatePropagation()
 try{if(delta)move42(chosen42,...delta);else delete42()}catch(err){hint42(err.message)}
},true)
document.addEventListener('pointerdown',e=>{
 if(inline42.hidden||e.target===inline42||e.target.closest('#typing42'))return
 if(!commit42()){e.preventDefault();e.stopImmediatePropagation()}
},true)
click('type42',()=>begin42(chosen42))
click('replace42',()=>$('picture42').click())
$('picture42').onchange=async e=>{
 const file=e.target.files[0],item=chosen42,owner=map42
 e.target.value=''
 if(!file||item?.type!=='Image')return
 let image
 try{
  const bytes=await file.arrayBuffer()
  if(owner!==map42||chosen42!==item)return
  image=new M.Image(new Uint8Array(bytes))
  change(d=>rewrite(d,idx,map42,item,{image,dx:0,dy:0,scale:1}))
  hint42('Image replaced in its original frame.')
 }catch(err){hint42(err.message)}finally{image?.destroy()}
}


// The menu shares the existing file pickers, tab handling and export controls.
const fileMenu49=$('fileMenu49'),fileBtn49=$('fileBtn49')
const fileItems49=[
 ['Open…','folder','open','Ctrl+O'],
 ['Open Recent…','clock','recent'],
 ['Combine Files…','pages','combineTools42'],
 null,
 ['Save As…','save','save','Ctrl+Shift+S'],
 ['Save Flattened Copy…','layers','flat'],
 ['Compress PDF…','sliders',()=>{
  if(hasRedactions())return status(redactionWarning)
  $('batch').selectedIndex=0;$('format').value='pdf';openExport(false)
 },'','Image-only PDF · replaces text and artwork with JPEG pages'],
 ['Optimize PDF…','sparkles','optimize','','Lossless · preserve searchable text and vectors'],
 null,
 ['Watermark…','ink',()=>{collapse43();if(isSheetOpen47())closeSheet47();inspector(true);$('tool').selectedIndex=6;$('tool').onchange();$('tool').scrollIntoView({block:'nearest'})}],
 ['Document Properties…','infoCircle','propsOpen'],
 ['Export…','save','exportMenu'],
 ['Print…','print',()=>openExport(true),'Ctrl+P'],
 null,
 ['Close Document','close',()=>closeTab(active),'Ctrl+W']
]
for(const [i,item] of fileItems49.entries()){
 if(!item){fileMenu49.append(document.createElement('hr'));continue}
 const [label,shape,action,key,hint]=item
 const row=button(label,()=>{
  fileMenu49.hidePopover()
  if(typeof action==='string')$(action).click()
  else action()
 })
 row.setAttribute('role','menuitem')
 row.prepend(icon(shape))
 if(i>2)row.dataset.needsDoc='1'
 if(key){const k=document.createElement('span');k.textContent=key;row.append(k)}
 if(hint)row.title=hint
 fileMenu49.append(row)
}
fileMenu49.onbeforetoggle=e=>{
 const open=e.newState==='open'
 fileBtn49.setAttribute('aria-expanded',String(open))
 if(!open)return
 for(const row of fileMenu49.querySelectorAll('[data-needs-doc]'))row.disabled=!doc
 const rect=fileBtn49.getBoundingClientRect()
 fileMenu49.style.left=Math.max(4,Math.min(rect.left,innerWidth-285))+'px'
 fileMenu49.style.top=rect.bottom+5+'px'
}
fileMenu49.ontoggle=()=>{if(fileMenu49.matches(':popover-open'))fileMenu49.querySelector('button').focus()}
fileMenu49.onkeydown=e=>{
 e.stopPropagation()
 const list=[...fileMenu49.querySelectorAll('button:enabled')]
 const i=list.indexOf(document.activeElement)
 if(e.key==='Tab'){fileMenu49.hidePopover();return}
 const next={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:list.length-1}[e.key]
 if(typeof next==='number'){e.preventDefault();list[(next+list.length)%list.length].focus()}
}

let nestJob53=null,nestPage53=0,timer53
// Result buttons and fold navigation capture full layout plans. Detach
// those closures and release the backing store when leaving the workspace.
function discardPlans73(){
 for(const id of ['results53','compare62','map63'])$(id).replaceChildren()
 $('prev63').onclick=$('next63').onclick=null
 clear72()
 options72=null
 const canvas=$('canvas53')
 canvas.width=canvas.height=1
 canvas.hidden=true
 nestJob53=null
}
function leaveNest53(){
 if(!$('nest53').hidden)discardPlans73()
 $('coverTab65').setAttribute('aria-pressed','false')
 $('offset62').setAttribute('aria-pressed','false')
 clearTimeout(timer53)
 $('sheet').classList.remove('nesting53')
 $('nest53').hidden=true
 $('mixed53').setAttribute('aria-pressed','false')
 nestJob53=null
}
$('ticket67').onclick=()=>{
 if(!nestJob53?.plan.quote)return
 try{sendFile(ticket67(filename,nestJob53.plan,nestJob53.opt),'-job-ticket.pdf')}
 catch(e){$('message53').textContent=e.message}
}
function fail53(message){
 $('ticket67').disabled=true
 nestJob53=null
 $('steps54').disabled=$('dieCutNest').disabled=$('proof54').disabled=$('save53').disabled=$('csv53').disabled=$('prev53').disabled=$('next53').disabled=true
 $('page53').textContent=''
 $('canvas53').hidden=true
 $('message53').textContent=message
}
function inkOptions60(opt){
 const mode=opt.contour?$('output60').value:'art'
 const inks60=[]
 for(const kind of ['white','varnish']){
  const active=mode===kind||mode==='both'||mode===(kind==='white'?'dtf':'uv')
  $(kind+'60').hidden=!active
  if(active)inks60.push({kind,name:$(kind+'Name60').value.trim(),offset:$(kind+'Edge60').valueAsNumber,
   threshold:$(kind+'Alpha60').valueAsNumber,tint:$(kind+'Tint60').valueAsNumber})
 }
 $('info60').hidden=!inks60.length
 const only60=['white','varnish'].includes(mode)
 $('save53').textContent=only60?'Save '+mode+' plate':inks60.length?'Save spot PDF':'Save print PDF'
 return inks60.length?{...opt,inks60,only60}:opt
}
function preview53(){
 if(!nestJob53)return
 const {plan,opt,src}=nestJob53
 let pdf,p,pm
 try{
  const n=nestPage53,bin=plan.bins[n],stage=$('stage53'),cv=$('canvas53')
  const height=plan.lengths?.[n]??plan.H
  const scale=Math.max(.01,Math.min((stage.clientWidth-36)/plan.W,(stage.clientHeight-36)/height))
  const s=scale*mm*Math.min(2,2500/Math.max(stage.clientWidth,stage.clientHeight))
  pdf=openBytes(sheets(src,plan.offset62?{...opt,guide69:$('guides53').checked}:plan.cover65?{...opt,guide65:$('guides53').checked}:inkOptions60(opt),plan,true,[n]))
  p=pdf.loadPage(0)
  pm=p.toPixmap(M.Matrix.scale(s,s),M.ColorSpace.DeviceRGB,false)
  cv.width=pm.getWidth();cv.height=pm.getHeight()
  cv.style.width=plan.W*scale+'px';cv.style.height=height*scale+'px'
  const g=cv.getContext('2d'),img=g.createImageData(cv.width,cv.height),data=pm.getPixels()
  for(let i=0,j=0;i<data.length;i+=3,j+=4){img.data[j]=data[i];img.data[j+1]=data[i+1];img.data[j+2]=data[i+2];img.data[j+3]=255}
  g.putImageData(img,0,0)
  if(!plan.cover65&&$('guides53').checked){
   if(opt.mirror61){g.translate(plan.W*s/mm,0);g.scale(-1,1)}
   g.strokeStyle='#e13987';g.lineWidth=1.5
   for(const [slot63,r] of bin.entries()){
    if(plan.offset62){
     g.strokeRect(r.x*s,r.y*s,r.w*s,r.h*s)
     if(opt.safe63){
      g.save();g.strokeStyle='#1974d9';g.setLineDash([6,4]);g.beginPath()
      const spine=(slot63%2?r.x+opt.safe63/mm:r.x+r.w-opt.safe63/mm)*s
      g.moveTo(spine,r.y*s);g.lineTo(spine,(r.y+r.h)*s);g.stroke();g.restore()
     }
     g.save();g.translate((r.x+r.w/2)*s,(r.y+r.h/2)*s);g.rotate(r.rot*Math.PI/180)
     const size=Math.min(28,r.w*s/7,r.h*s/6)
     g.fillStyle='#14365ae6';g.fillRect(-size*1.7,-size,size*3.4,size*2)
     g.fillStyle='white';g.font='bold '+size+'px sans-serif';g.textAlign='center';g.fillText(r.i<0?'–':r.i+1,0,size*.35)
     g.restore()
    }else if(plan.contour){
     for(const loop of r.loops??[r.path]){
      g.beginPath()
      for(const [x,y] of loop)g.lineTo((r.x+x)*s,(r.y+y)*s)
      g.closePath();g.stroke()
     }
    }else if(plan.circle){
     g.beginPath();g.arc((r.x+r.w/2)*s,(r.y+r.h/2)*s,r.w*s/2,0,2*Math.PI);g.stroke()
    }else g.strokeRect(r.x*s,r.y*s,r.w*s,r.h*s)
   }
  }
  cv.hidden=false
  $('page53').textContent=(plan.roll?'Panel ':'Sheet ')+(1+Math.floor(n/(plan.duplex?2:1)))+' of '+plan.sheetCount+(plan.duplex?(n%2?' · Back':' · Front'):'')
  $('prev53').disabled=!n;$('next53').disabled=n===plan.bins.length-1
  $('steps54').disabled=$('dieCutNest').disabled=$('proof54').disabled=$('save53').disabled=$('csv53').disabled=false
  if(plan.cover65){
   $('page53').textContent=plan.order
   $('save53').textContent=plan.case66?(plan.template?'Save template PDF':'Save case PDF'):'Save cover PDF'
   if(plan.case66){
    $('message53').textContent='Boards '+plan.panel.toFixed(2)+' × '+plan.height.toFixed(2)+' mm · Spine '+plan.spine.toFixed(2)+' mm · Output '+plan.W.toFixed(2)+' × '+plan.H.toFixed(2)+' mm'
    return
   }
   $('message53').textContent=(plan.blank?'Blank spine · ':'')+'Spine '+plan.spine.toFixed(3)+' mm · Panel '+plan.panel.toFixed(2)+' mm · Output '+plan.W.toFixed(2)+' × '+plan.H.toFixed(2)+' mm'
   return
  }
  if(plan.offset62){
   const v=plan.info[n],r=plan.run
   $('page53').textContent='Section '+v.sig+'/'+plan.sections+' · Folio '+v.folio+'/'+v.folds+' · '+v.face
   if(v.ink70)$('page53').textContent+=' · '+v.ink70
   if(plan.multi64){
    $('page53').textContent='Signature '+v.sig+' of '+plan.sections+' · '+v.face+(v.ink70?' · '+v.ink70:'')
    $('message53').textContent=v.section.size+' pages · '+(opt.mill69?opt.mill69+' mm mill · ':'')+v.section.passes+' sheets/side · '+v.section.fold.names.join(' → ')+' · '+r.plates+' plates · '+r.stock+' sheets · '+plan.blanks+(plan.blanks===1?' blank':' blanks')
    $('save53').textContent='Save press forms'
    foldGuide64(plan,n)
    return
   }
   foldGuide63(plan,n)
   $('message53').textContent=(plan.peak63?'Shift '+v.creep.toFixed(3)+' mm · ':'')+instruction62[opt.method]+' · '+r.passes+' sheets per folio · '+r.plates+' plates · '+r.stock+' total sheets · '+plan.blanks+(plan.blanks===1?' blank':' blanks')
   $('save53').textContent='Save press forms'
   return
  }
  const angles=plan.contour?' · '+[...new Set(bin.map(r=>r.rot))].sort((a,b)=>a-b).map(v=>v+'°').join(', '):''
  $('message53').textContent=(opt.mirror61?'MIRRORED · ':'')+plan.name+(plan.roll?' × '+height+' mm · '+(plan.total/1000).toFixed(3)+' m total':'')+' · '+bin.length+' here · '+plan.count+' total · '+(plan.paper/1e6).toFixed(3)+' m² · '+plan.usage.toFixed(1)+'% artwork'+angles
 }catch(e){
  $('canvas53').hidden=true
  $('save53').disabled=$('proof54').disabled=true
  $('message53').textContent=e.message
 }finally{pm?.destroy();p?.destroy();pdf?.destroy()}
}
function optimise53(){
 const src=source47
 try{
  const pair54=$('pair54').value,raw=$('qty53').value.trim()
  const quantities=raw?raw.split(/[,;\n]/).map(t=>/^\d+$/.test(t.trim())?Number(t):NaN):Array(Math.floor(src.countPages()/(pair54?2:1))).fill(1)
  const opt={mode:'nest',pair54,flip54:$('flip54').value,quantities,rotate:$('rotate53').checked,marks:$('marks53').checked}
  for(const k of ['gap','margin','bleed'])opt[k]=$(k+'53').valueAsNumber
  opt.circle=$('shape56').value==='circle'
  opt.contour=$('shape56').value==='trace'
  if(opt.contour){
   opt.mirror61=$('mirror61').checked
   opt.detail58=$('detail58').value==='detail'
   opt.holes58=$('holes58').checked
   opt.smooth58=+$('smooth58').value
   opt.offset57=$('offset57').valueAsNumber
   opt.step59=+$('turn57').value;opt.rotate=opt.step59!==360
   opt.bleed=0;opt.marks=false
  }
  opt.dots56=(opt.contour||opt.circle)&&$('dots56').checked
  if(opt.circle)opt.marks=false
  opt.roll=$('media55').value==='roll'
  const pricing=$('rank55').value==='press'
  opt.byCost=pricing||$('rank55').value==='cost'
  const stocks=mediaStocks55(opt.roll).map(([name,W,H],i)=>{
   const input=$('rate55'+Number(opt.roll)+'_'+i)
   return {name,W,H,methods:$(input.id+'methods').value.split(','),rate:input.value===''?null:input.valueAsNumber}
  })
  const locked=opt.contour&&$('stock61').value
  let plans=nestStocks(src,opt,locked?stocks.filter((_,i)=>String(i)===locked):stocks)
  if(pricing){
   const rates={}
   for(const k of ['click','setup','press','extra'])rates[k]=$(k+'67').valueAsNumber
   for(const p of plans)p.methods=stocks.find(s=>s.name===p.name).methods
   plans=compare67(plans,rates)
  }
  plans.forEach((plan,i)=>{
   const b=document.createElement('button')
   const size=plan.roll?(plan.total/1000).toFixed(3)+' m · '+plan.sheetCount+(plan.sheetCount===1?' panel':' panels'):plan.sheetCount+(plan.sheetCount===1?' sheet':' sheets')
   b.textContent=(i?'':opt.byCost?'Lowest cost · ':'Least area · ')+plan.name+'\n'+size+' · '+(100-plan.usage).toFixed(1)+'% waste · '+(plan.paper/1e6).toFixed(3)+' m²'+(plan.cost==null?'':'\nMaterial cost '+plan.cost.toFixed(2))
   if(plan.quote){
    const q=plan.quote
    b.textContent=(i?'':'Lowest estimate · ')+q.method+' · '+plan.name+'\nTotal '+q.total.toFixed(2)+' · '+q.stock+' sheets · '+q.waste.toFixed(1)+'% waste\nPaper '+q.paper.toFixed(2)+' · Setup '+q.make.toFixed(2)+' · Print '+q.printing.toFixed(2)
   }
   b.onclick=()=>{
    $('ticket67').disabled=!plan.quote
    for(const btn of $('results53').children)btn.setAttribute('aria-pressed',String(btn===b))
    nestJob53={src,plan,opt:{...opt,W:plan.W,H:plan.H}}
    nestPage53=0;preview53()
   }
   $('results53').append(b)
  })
  $('results53').firstChild.click()
 }catch(e){fail53(e.message)}
}
function mediaStocks55(roll){
 const stocks=roll?[300,600,914.4,1066.8,1270,1371.6,1524,1828.8,3200].map(w=>[w+' mm',w,$('max55').valueAsNumber]):[['A4',210,297],['A3',297,420],['11.5 × 18 in',292.1,457.2],['12 × 18 in',304.8,457.2],['SRA3',320,450],['13 × 19 in',330.2,482.6]]
 if(roll&&$('width55').value)stocks.push(['Custom '+$('width55').value+' mm',$('width55').valueAsNumber,$('max55').valueAsNumber])
 if(!roll&&($('width53').value||$('height53').value))stocks.push(['Custom',$('width53').valueAsNumber,$('height53').valueAsNumber])
 return stocks
}
function update53(){
 const trace=$('shape56').value==='trace',circle=trace||$('shape56').value==='circle'
 $('production61').hidden=!trace
 $('warn61').hidden=!$('mirror61').checked
 $('trace57').hidden=!trace
 $('inks60').hidden=!trace
 inkOptions60({contour:trace})
 $('options58').hidden=$('detail58').value!=='detail'
 $('convex58').hidden=!$('options58').hidden
 $('roundHint57').hidden=trace
 $('bleed53').parentElement.hidden=trace
 $('order55').hidden=trace
 if(trace)$('pair54').value=''
 $('round56').hidden=!circle
 $('turnRow56').hidden=$('marksRow56').hidden=circle
 $('steps54').textContent=circle?'CutContour PDF':'Cut steps CSV'
 const roll=$('media55').value==='roll'
 $('roll55').hidden=!roll
 $('custom55').hidden=roll;if(roll)$('order55').hidden=true
 if(roll)$('pair54').value=''
 if(trace)choices61(roll)
 $('mode67').disabled=roll
 if(roll&&$('rank55').value==='press')$('rank55').value='area'
 const pricing=$('rank55').value==='press'
 $('pricing67').hidden=$('ticket67').hidden=!pricing
 $('priceTitle55').textContent=pricing?'Press rates and sheet prices':roll?'Prices per linear metre':'Prices per sheet'
 for(const label of $('rates55').children)label.hidden=true
 mediaStocks55(roll).forEach(([name,W,H],i)=>{
  const id='rate55'+Number(roll)+'_'+i
  if(!$(id)){
   const label=document.createElement('label'),input=document.createElement('input')
   input.id=id;input.type='number';input.min=0;input.step='any';input.placeholder='Price'
   const sel=document.createElement('select')
   sel.id=id+'methods'
   sel.add(new Option('Both presses','Digital,Offset'))
   for(const m of ['Digital','Offset'])sel.add(new Option(m+' only',m))
   label.append(document.createTextNode(name),input,sel);$('rates55').append(label)
  }
  const input=$(id),key=roll?String(W):W+'x'+H
  const sel=$(id+'methods')
  sel.hidden=!pricing
  sel.setAttribute('aria-label',name+' press availability')
  if(input.dataset.size!==key){input.value='';sel.selectedIndex=0}
  input.dataset.size=key;input.parentElement.firstChild.textContent=name;input.parentElement.hidden=false
 })

 const paired=!!$('pair54').value
 $('duplex54').hidden=!paired
 $('copies54').textContent=paired?'Copies per pair':'Copies in page order'
 $('qtyHint53').textContent=(paired?Math.floor(doc.countPages()/2)+' pairs':doc.countPages()+' pages')+' · Separate counts with commas. Zero skips a design.'
 clearTimeout(timer53);$('results53').replaceChildren();fail53('Comparing paper…')
 timer53=setTimeout(optimise53,180)
}
$('settings53').oninput=e=>{
 if(e.target.id==='name61')return
 if(e.target.id==='preset61'){apply61();return}
 if(e.target.id==='media55')$('stock61').value=''
 if(!['qty53','rank55'].includes(e.target.id)&&!e.target.id.startsWith('rate55')){
  $('preset61').value='';$('remove61').disabled=true
 }
 if($('inks60').contains(e.target)){
  inkOptions60({contour:true})
  if(nestJob53){
   $('save53').disabled=$('proof54').disabled=true
   clearTimeout(timer53);timer53=setTimeout(preview53,150)
  }
  return
 }
 if(['dots56','shape56'].includes(e.target.id)&&$('dots56').checked&&$('shape56').value!=='rect')$('margin53').value=Math.max(7,+$('margin53').value)
 if(e.target.id==='rank55')$('priceBox55').open=e.target.value!=='area'
 if(e.target.id==='marks53'&&e.target.checked){
  $('margin53').value=Math.max(10,+$('margin53').value)
  $('gap53').value=Math.max(9,+$('gap53').value)
 }
 update53()
}
function enter62(offset,cover=false){
 const active=cover?'coverTab65':offset?'offset62':'mixed53'
 if(!$('nest53').hidden&&$(active).getAttribute('aria-pressed')==='true')return
 // These modes bake the entire document, regardless of the page range
 // selected in the simple layout. Check the source before baking it.
 if(hasRedactions()){
  status(redactionWarning)
  $('plan').textContent=redactionWarning
  return
 }
 clearTimeout(timer53);discardPlans73();nestPage53=0
 $('settings53').hidden=offset||cover;$('settings62').hidden=!offset;$('settings65').hidden=!cover
 $('steps54').hidden=offset||cover;$('csv53').textContent=cover?'Score positions CSV':offset?'Run ticket CSV':'Positions CSV'
 $('proof54').hidden=false
 $('proof54').textContent=cover?'Guide proof':offset?'Folio proof':'Proof PDF'
 release47()
 $('sheet').classList.add('nesting53');$('nest53').hidden=false
 for(const id of ['simple37','pro37','mixed53','offset62','coverTab65'])$(id).setAttribute('aria-pressed',String(id===active))
 $('qtyHint53').textContent=doc.countPages()+' pages · Separate counts with commas. Zero skips a page.'
 try{source47=openBytes(snapshot());source47.bake(true,true);cover?update65():offset?update62():update53()}catch(e){fail53(e.message)}
}
click('mixed53',()=>enter62(false))
click('offset62',()=>enter62(true))
click('prev53',()=>{nestPage53--;preview53()})
click('next53',()=>{nestPage53++;preview53()})
$('guides53').onchange=preview53
new ResizeObserver(()=>{if(!$('nest53').hidden)preview53()}).observe($('stage53'))
click('save53',()=>{
 const {src,opt,plan}=nestJob53
 try{
  if(plan.cover65)return sendFile(sheets(src,opt,plan,true),plan.case66?(plan.template?'-case-template.pdf':'-case.pdf'):'-cover.pdf')
  const output=plan.offset62?opt:inkOptions60(opt)
  const suffix=output.inks60?'-'+output.inks60.map(i=>i.kind).join('-')+(output.only60?'-plate':'-overprint'):''
  sendFile(sheets(src,output,plan,true),plan.offset62?'-'+opt.method+'-forms.pdf':'-nested'+(opt.mirror61?'-mirrored':'')+suffix+'.pdf')
 }catch(e){$('message53').textContent=e.message}
})
click('csv53',()=>{
 const {plan,opt}=nestJob53
 if(plan.cover65)return ticket65(plan,opt)
 if(plan.offset62)return ticket62(plan,opt)
 const rows=['Sheet,Side,Piece,Source page,X from left mm,Y from top mm,Width mm,Height mm,Extra clockwise degrees'+(opt.mirror61?',Then mirror horizontally':'')]
 plan.bins.forEach((bin,n)=>bin.forEach((r,j)=>{
  const x=opt.mirror61?plan.W/mm-r.x-r.w:r.x
  rows.push([1+Math.floor(n/(plan.duplex?2:1)),plan.duplex&&n%2?'Back':'Front',j+1,plan.pages[r.i].source+1,
   ...[x,r.y,r.w,r.h].map(v=>(v*mm).toFixed(4)),r.rot,...(opt.mirror61?['Yes']:[])].join(','))
 }))
 sendFile(rows.join('\r\n'),opt.mirror61?'-mirrored.csv':'-nested.csv')
})
click('proof54',()=>{
 const {src,opt,plan}=nestJob53
 const first=plan.duplex?nestPage53-nestPage53%2:nestPage53
 if(plan.cover65)return sendFile(sheets(src,{...opt,guide65:true},plan,true),'-cover-guide.pdf')
 if(plan.offset62)return sendFile(sheets(src,{...opt,guide69:true},plan,true,[first,first+(plan.duplex?1:0)]),plan.multi64?'-signature-proof.pdf':'-folio-proof.pdf')
 try{sendFile(sheets(src,inkOptions60(opt),plan,true,plan.duplex?[first,first+1]:[first]),opt.mirror61?'-mirrored-proof.pdf':'-nested-proof.pdf')}
 catch(e){$('message53').textContent=e.message}
})
click('dieCutNest',()=>{
 if(!nestJob53)return
 try{sendFile(cutGuides(nestJob53.opt,nestJob53.plan,{includeMarks:true}),nestJob53.opt.mirror61?'-mirrored-dieline-marks.pdf':'-dieline-marks.pdf')}
 catch(e){$('message53').textContent=e.message}
})
click('steps54',()=>{
 if(nestJob53.plan.circle||nestJob53.plan.contour){
  try{sendFile(cutGuides(nestJob53.opt,nestJob53.plan),nestJob53.opt.mirror61?'-mirrored-CutContour.pdf':'-CutContour.pdf')}
  catch(e){$('message53').textContent=e.message}
  return
 }
 const rows=['Sheet,Step,Input block,Width mm,Height mm,Measure from,Distance mm,Left or top block,Right or bottom block,Finished block,Piece,Front page']
 const dim=v=>(v*mm).toFixed(4)
 for(const r of cutSteps54(nestJob53.plan)){
  rows.push([r.sheet,r.id,r.block.id,dim(r.block.w),dim(r.block.h),r.axis==='x'?'Left':'Top',dim(r.distance),r.near.id,r.far.id,r.finished||'',r.piece,r.source].join(','))
 }
 sendFile(rows.join('\r\n'),'-cut-steps.csv')
})

// Store only production settings. Source documents, quantities and rates
// stay out of presets. The first three entries are editable starting points.
const fields61=['media55','width55','max55','width53','height53','stock61','mirror61',
 'detail58','holes58','smooth58','offset57','turn57','dots56','margin53','gap53','output60',
 ...['white','varnish'].flatMap(k=>['Name60','Edge60','Alpha60','Tint60'].map(s=>k+s))]
function read61(){
 return Object.fromEntries(fields61.map(id=>[id,$(id).type==='checkbox'?$(id).checked:$(id).value]))
}
const defaults61=read61(),storage61='omega.production61'
let saved61=[]
try{
 const data=JSON.parse(localStorage.getItem(storage61)||'[]')
 if(Array.isArray(data))saved61=data.filter(v=>typeof v?.name==='string'&&v.fields)
}catch{}
function list61(){
 const sel=$('preset61')
 while(sel.options.length>4)sel.remove(4)
 saved61.forEach((v,i)=>sel.add(new Option(v.name,'user'+i)))
 sel.value='';$('remove61').disabled=true
}
list61()
function choices61(roll){
 const sel=$('stock61'),old=sel.value
 const stocks=mediaStocks55(roll)
 const signature=JSON.stringify(stocks)
 if(sel.dataset.signature===signature)return
 sel.dataset.signature=signature
 sel.replaceChildren(new Option('Compare all sizes',''))
 stocks.forEach(([name,W,H],i)=>sel.add(new Option(name==='Custom'?name+' '+W+' × '+H+' mm':name,String(i))))
 sel.value=old
 if(sel.selectedIndex<0)sel.value=''
}
function apply61(){
 const id=$('preset61').value
 const item=id.startsWith('user')?saved61[Number(id.slice(4))]:null
 $('remove61').disabled=!item
 if(!id)return
 const dtf=id.startsWith('dtf')
 const values=item?.fields??{...defaults61,media55:dtf?'roll':'sheet',
  stock61:id==='dtf300'?'0':'1',mirror61:dtf,output60:dtf?'dtf':'both',turn57:'90',
  detail58:'detail',margin53:'8',gap53:'3'}
 for(const key of fields61){
  if(key==='stock61')choices61($('media55').value==='roll')
  if($(key).type==='checkbox')$(key).checked=values[key]===true
  else $(key).value=values[key]??defaults61[key]
 }
 $('rank55').value='area'
 $('name61').value=''
 $('notice61').textContent=item?'Loaded locally. Check media and RIP settings.':'Starting settings only. Check printable margins and RIP spot names.'
 update53()
}
function persist61(next){
 try{localStorage.setItem(storage61,JSON.stringify(next))}
 catch{$('notice61').textContent='Local storage unavailable. Presets unchanged.';return false}
 saved61=next;list61();return true
}
click('store61',()=>{
 const name=$('name61').value.trim()
 if(!name||Array.from($('preset61').options).some(o=>o.text.toLowerCase()===name.toLowerCase())){
  $('notice61').textContent='Enter a new, unique preset name.';return
 }
 if(!nestJob53||$('save53').disabled){$('notice61').textContent='Wait for a valid preview before saving.';return}
 if(persist61([...saved61,{name,fields:read61()}])){
  $('preset61').value='user'+(saved61.length-1);$('remove61').disabled=false
  $('name61').value='';$('notice61').textContent='Saved on this computer.'
 }
})
click('remove61',()=>{
 const id=$('preset61').value
 if(!id.startsWith('user'))return
 if(persist61(saved61.filter((_,i)=>'user'+i!==id)))$('notice61').textContent='Preset removed. Current settings retained.'
})

let scanning70=false
click('scan70',async()=>{
 if(scanning70||!source47)return
 const src=source47,ids=[],button=$('scan70'),field=$('pages70')
 scanning70=true
 field.disabled=button.disabled=true
 update62()
 try{
  const count=src.countPages()
  for(let i=0;i<count;i++){
   button.textContent='Scanning '+(i+1)+' / '+count
   if(i%4===0)await new Promise(resolve=>setTimeout(resolve,0))
   if(src!==source47||$('nest53').hidden||!$('mixed70').checked)return
   const page=src.loadPage(i)
   let pix
   try{
    const [x,y,X,Y]=page.getBounds(),scale=Math.min(2,1500/Math.max(X-x,Y-y))
    pix=page.toPixmap(M.Matrix.scale(scale,scale),M.ColorSpace.DeviceCMYK,false)
    const data=pix.getPixels()
    for(let k=0;k<data.length;k+=4){
     if(data[k]||data[k+1]||data[k+2]){ids.push(i);break}
    }
   }finally{pix?.destroy();page.destroy()}
  }
  field.value=ranges44(ids)||'none'
 }catch(e){field.value='';$('note70').textContent='Scan failed. Enter colour pages manually. '+e.message}
 finally{
  scanning70=false
  field.disabled=button.disabled=false
  button.textContent='Suggest colour pages'
  if(source47&&$('offset62').getAttribute('aria-pressed')==='true'&&!$('nest53').hidden)update62()
 }
})
for(const [id,ink] of [['cmyk70','CMYK'],['black70','K']])click(id,()=>{
 if(!nestJob53?.plan.counts70)return
 const {src,opt,plan}=nestJob53
 const selected=plan.info.flatMap((v,i)=>v.ink70===ink?[i]:[])
 if(selected.length)sendFile(sheets(src,opt,plan,true,selected),'-'+ink+'-forms.pdf')
})
let options72=null
for(const [i,w,h] of [[1,640,450],[2,1000,700]]){
 const row=document.createElement('div')
 row.className='row53'
 row.innerHTML='<label>Width<input id="w72'+i+'" type=number step=any value="'+w+'"></label><label>Height<input id="h72'+i+'" type=number step=any value="'+h+'"></label><label>Price<input id="p72'+i+'" type=number min=0 step=any></label>'
 $('options72').append(row)
}
function clear72(){
 $('results72').replaceChildren()
 $('note72').textContent=''
 $('csv72').hidden=true
 $('csv72').onclick=null
}
$('stocks72').oninput=e=>{
 e.stopPropagation()
 if(/^[wh]72/.test(e.target.id))$('p72'+e.target.id.slice(-1)).value=''
 clear72()
}
click('check72',()=>{
 clear72()
 const opt=options72
 if(!opt||!source47)return
 try{
  const extra=[1,2].map(i=>({W:$('w72'+i).valueAsNumber,H:$('h72'+i).valueAsNumber,
   price:opt.rates63?$('p72'+i).valueAsNumber:undefined}))
  const rows=stocks72(source47,opt,extra,$('rotate72').checked)
  $('note72').textContent=rows[0].error?'No valid layouts.':(opt.rates63?'Lowest estimated cost':'Least paper area')+' first. Select a sheet to preview.'
  for(const r of rows){
   const b=document.createElement('button')
   b.disabled=!!r.error
   b.textContent=r.W+' × '+r.H+' mm'+(!r.index&&!r.turned?' · Current':'')+'\n'+(r.error||
    r.layout+' · '+r.stock+' sheets · '+r.area.toFixed(2)+' m²'+(r.total==null?'':'\nTotal '+r.total.toFixed(2)+' · '+r.plates+' plates'))
   b.onclick=()=>{
    if(r.index){
     $('w72'+r.index).value=opt.W
     $('h72'+r.index).value=opt.H
     $('p72'+r.index).value=opt.rates63?.[0]??''
     $('paper63').value=r.price??''
     $('grain62').value=''
    }else if(r.turned){
     const g=$('grain62')
     if(g.value)g.value=g.value==='width'?'height':'width'
    }
    $('W62').value=r.W
    $('H62').value=r.H
    $('stocks72').open=false
    update62()
   }
   $('results72').append(b)
  }
  $('csv72').hidden=!!rows[0].error
  $('csv72').onclick=()=>sendFile(['Width mm,Height mm,Price per sheet,Layout,Sheets,Area m2,Blank pages,Plates,Impressions,CMYK impressions,K impressions,Estimate',
   ...rows.filter(r=>!r.error).map(r=>[r.W,r.H,r.price,r.layout,r.stock,r.area.toFixed(4),r.blanks,r.plates,r.impressions,opt.colour70?r.cmyk:'',opt.colour70?r.k:'',r.total?.toFixed(2)].join(','))].join('\r\n'),'-sheet-comparison.csv')
 }catch(e){$('note72').textContent=e.message}
})
function update62(){
 clear72()
 options72=null
 $('check72').disabled=true
 for(const i of [1,2])$('p72'+i).parentElement.hidden=!$('cost63').checked
 const mixed=$('mixed70').checked
 $('kLabel71').hidden=!mixed
 $('rateLabel71').textContent=mixed?'CMYK per 1,000 impressions':'Per 1,000 impressions'
 $('col70').hidden=!mixed
 $('inks62').parentElement.hidden=mixed
 $('summary70').textContent=''
 $('cmyk70').disabled=$('black70').disabled=true
 const scheme64=$('scheme64').value,multi=!!scheme64
 for(const node of [$('single64'),$('limit62').parentElement,$('bind63'),$('method62').parentElement,$('guideText64')])node.hidden=multi
 $('bind69').hidden=$('hint64').hidden=!multi
 $('proof54').textContent=multi?'Signature proof':'Folio proof'
 $('map63').classList.toggle('multi64',multi)
 const keep=nestJob53?.plan.offset62?Math.floor(nestPage53/(nestJob53.plan.duplex?2:1)):0
 $('map63').replaceChildren()
 $('prev63').onclick=$('next63').onclick=null
 $('total63').textContent=$('title63').textContent=$('alert63').textContent=''
 $('prev63').disabled=$('next63').disabled=true
 clearTimeout(timer53);fail53('Planning sections…');$('compare62').replaceChildren()
 $('grainNote62').textContent=grain62[$('grain62').value]
 timer53=setTimeout(()=>{
  try{
   const opt={mode:'offset',method:$('method62').value,marks:$('marks62').checked,rtl:$('rtl62').checked,grain:$('grain62').value}
   for(const k of ['limit','margin','gutter','bleed','W','H','copies','inks','setup'])opt[k]=$(k+'62').valueAsNumber??Number($(k+'62').value)
   if(mixed){
    if(scanning70)throw Error('Scanning pages…')
    const pages=$('pages70').value.trim()
    if(!pages)throw Error('List colour pages, type none or use Suggest colour pages.')
    opt.colour70=pages.toLowerCase()==='none'?new Set():pageRange(pages)
    opt.inks=4
   }
   opt.scheme64=scheme64
   opt.mill69=multi?$('mill69').valueAsNumber:0
   opt.inset69=multi?$('inset69').valueAsNumber:0
   if(multi)opt.method='sheetwise'
   opt.safe63=multi?0:$('safe63').valueAsNumber
   opt.caliper63=!multi&&$('creep63').checked?$('caliper63').valueAsNumber:0
   opt.factor63=!multi&&$('creep63').checked?$('factor63').valueAsNumber:1
   if(!multi&&$('creep63').checked&&!(opt.caliper63>0&&opt.factor63>0))throw Error('Enter positive thickness and factor.')
   if($('cost63').checked)opt.rates63=['paper63','plate63','press63'].map(id=>$(id).valueAsNumber)
   if(mixed&&opt.rates63&&($('black71').value||$('black71').validity.badInput))opt.black71=$('black71').valueAsNumber
   options72=opt
   $('check72').disabled=false
   const plan=offset62(source47,opt)
   if(mixed){
    const [black,colour]=plan.counts70
    $('summary70').textContent=colour+' CMYK · '+black+' K forms · '+plan.run.plates+' plates · '+(black*3)+' saved vs all CMYK'
    $('cmyk70').disabled=!colour
    $('black70').disabled=!black
   }
   $('alert63').textContent=plan.short63?'Creep exceeds available outer image. Check for white edges and reduced bleed.':plan.peak63?'Maximum inward shift '+plan.peak63.toFixed(3)+' mm':''
   if(multi)$('alert63').textContent=(scheme64==='auto'?'Auto selected ':'Selected ')+(plan.run.label||plan.run.size+' pages')+' · '+plan.sections+(plan.sections===1?' signature · ':' signatures · ')+plan.blanks+(plan.blanks===1?' blank':' blanks')
   if(plan.run.costs){
    const [paper,plates,press]=plan.run.costs.map(v=>v.toFixed(2))
    $('total63').textContent='Paper '+paper+' · Plates '+plates+' · Press '+press+' · Total '+plan.run.total.toFixed(2)
   }
   if(mixed){
    const {cmyk,k}=plan.run
    $('summary70').textContent+=' · '+cmyk+' CMYK / '+k+' K impressions'
    if(opt.rates63)$('total63').textContent+=' · Per copy '+(plan.run.total/opt.copies).toFixed(3)
   }
   nestJob53={src:source47,opt,plan};nestPage53=Math.min(keep,plan.sheetCount-1)*(plan.duplex?2:1)
   for(const a of plan.alternatives){
    const btn=document.createElement('button')
    btn.textContent=(a.label||((multi?a.size+' pages':Array.from($('method62').options).find(x=>x.value===a.key).text)+' · '+a.yieldPerSheet+' copies/sheet'))+(multi?' · '+a.blanks+(a.blanks===1?' blank':' blanks'):'')+'\n'+a.plates+' plates · '+a.stock+' sheets · '+a.impressions+' impressions'
    if(a.costs)btn.textContent+='\n'+(a.total===plan.alternatives[0].total?'Lowest estimate · ':'Estimate · ')+a.total.toFixed(2)
    btn.setAttribute('aria-pressed',String(a===plan.run))
    btn.onclick=()=>{$(multi?'scheme64':'method62').value=a.key;update62()}
    $('compare62').append(btn)
   }
   preview53()
  }catch(e){fail53(e.message)}
 },120)
}
$('settings62').oninput=update62
click('swap62',()=>{
 const w=$('W62'),h=$('H62');[w.value,h.value]=[h.value,w.value]
 const g=$('grain62')
 if(g.value)g.value=g.value==='width'?'height':'width'
 update62()
})
function ticket62(plan,opt){
 const {content,suffix}=buildOffsetTicket(plan,opt,{mm,ranges44})
 sendFile(content,suffix)
}

function foldGuide63(plan,n){
 const current=plan.info[n],step=plan.duplex?2:1
 const first=n-(current.folio-1)*step-(plan.duplex?n%2:0)
 $('title63').textContent='Section '+current.sig+' of '+plan.sections
 $('map63').replaceChildren()
 function jump(index){nestPage53=index;preview53()}
 $('prev63').disabled=first===0
 $('next63').disabled=current.sig===plan.sections
 $('prev63').onclick=()=>jump(first-plan.info[first-step].folds*step)
 $('next63').onclick=()=>jump(first+current.folds*step)
 const group=plan.info.slice(first,first+current.folds*step)
 for(let j=0;j<group.length;j+=step){
  const v=group[j],line=document.createElement('div')
  line.textContent=v.folio+' · '+v.creep.toFixed(3)+' mm'
  for(const side of ['front','back']){
   const b=document.createElement('button'),idx=first+j+(side==='back'&&plan.duplex?1:0)
   b.textContent=(side==='front'?'F ':'B ')+v[side].map(i=>i<plan.pages.length?i+1:'–').join(' │ ')
   b.setAttribute('aria-pressed',String(idx===n));b.onclick=()=>jump(idx)
   line.append(b)
  }
  $('map63').append(line)
 }
}

function foldGuide64(plan,n){
 const v=plan.info[n],fold=v.section.fold,base=2*(v.sig-1)
 $('title63').textContent='Signature '+v.sig+' of '+plan.sections
 $('prev63').disabled=base===0
 $('next63').disabled=v.sig===plan.sections
 const jump=i=>{nestPage53=i;preview53()}
 $('prev63').onclick=()=>jump(base-2)
 $('next63').onclick=()=>jump(base+2)
 const guide=$('map63')
 guide.replaceChildren()
 const desc=document.createElement('small')
 desc.textContent='Front up. Fold each half over the other without turning the sheet. '+fold.names.map((v,i)=>(i+1)+'. '+v).join(' → ')+'. Open the closed edges by trimming. ↓ marks inverted pages.'
 guide.append(desc)
 for(let f=0;f<2;f++){
  const button=document.createElement('button')
  button.setAttribute('aria-pressed',String(n===base+f))
  button.textContent=f?'Back':'Front'
  const grid=document.createElement('span')
  grid.style.gridTemplateColumns='repeat('+fold.cols+',1fr)'
  for(const r of plan.bins[base+f].slice(0,fold.cols*fold.rows)){
   const cell=document.createElement('span')
   cell.textContent=r.i<0?'–':(r.rot?'↓ ':'↑ ')+(r.i+1)
   grid.append(cell)
  }
  button.append(grid);button.onclick=()=>jump(base+f);guide.append(button)
 }
}

function update65(){
 clearTimeout(timer53);fail53('Checking cover dimensions…')
 const hard=$('binding66').value==='case',template=hard&&$('art66').value==='template'
 const method=$('method65').value,wrap=$(hard?'art66':'source65').value==='wrap',fixed=method==='fixed'
 $('source65').parentElement.hidden=hard
 $('case66').hidden=!hard
 $('bg66').hidden=!hard||template||wrap
 $('strip66').parentElement.hidden=$('build66').value!=='manual'
 $('hinge65').parentElement.hidden=hard
 $('front65').parentElement.hidden=template
 $('spineTitle66').textContent=hard?'2　Book block thickness':'2　Spine width'
 $('proof54').hidden=template
 $('proof54').textContent=hard?'Assembly proof':'Guide proof'
 $('csv53').textContent=hard?'Board cut list CSV':'Score positions CSV'
 $('notes66').textContent=hard?'Pink shows trim and spine strip. Cyan shows boards and folds. Check against the binder’s specifications.':'Pink marks trim and spine. Dashed blue marks hinge scores. Guides appear only on the proof.'
 for(const id of ['back65','spine65','rtl65'])$(id).parentElement.hidden=wrap||template
 $('frontLabel65').textContent=wrap?'Wrap page':'Front'
 $('count65').textContent=source47.countPages()+' source pages · '+(wrap?'Check existing spine alignment with the guides.':'Use page numbers from this PDF. Leave spine empty for a white strip.')
 if(hard)$('count65').textContent=template?'Guides only. No source artwork is printed.':wrap?'The source trim must include all four turn-ins.':'Choose board-sized pages. An empty spine uses the background colour.'
 $('caliper65').parentElement.hidden=method!=='caliper'
 $('paper65').hidden=method!=='gsm'
 $('pages65').parentElement.hidden=$('glue65').parentElement.hidden=fixed
 $('fixed65').parentElement.hidden=!fixed
 $('width65').textContent=''
 timer53=setTimeout(()=>{
  try{
   const num=k=>$(k+'65').valueAsNumber
   const opt={mode:'cover',wrap,front:num('front'),back:num('back'),spinePage:$('spine65').value?num('spine'):null,rtl:!wrap&&$('rtl65').checked,
    interior:num('pages'),caliper:method==='gsm'?num('gsm')*num('bulk')/1000:num('caliper'),glue:num('glue'),measured:fixed?num('fixed'):null,hinge:num('hinge'),bleed:num('bleed')}
   if(method==='gsm'&&!(num('gsm')>0&&num('bulk')>0))throw Error('Enter positive GSM and bulk.')
   if(!fixed&&!$('pages65').value)throw Error('Enter the final interior page count or choose a measured spine.')
   if(hard){
    for(const id of ['blockW','blockH','board','square','turn','joint'])opt[id]=$(id+'66').valueAsNumber
    opt.template=template;opt.hollow=$('build66').value==='hollow'
    opt.strip=$('build66').value==='manual'?$('strip66').valueAsNumber:null
    opt.fill=Array.from('CMYK',k=>$(k+'66').valueAsNumber)
   }
   const plan=hard?case66(source47,opt):cover65(source47,opt)
   $('width65').textContent=(fixed?'Measured':Math.ceil(opt.interior/2)+' leaves × '+opt.caliper.toFixed(4)+' mm + '+opt.glue+' mm glue')+' · '+plan.spine.toFixed(3)+' mm spine'
   if(hard)$('width65').textContent='Block '+plan.block.toFixed(3)+' mm · Case spine '+plan.spine.toFixed(3)+' mm · Wrap trim '+(plan.W-2*opt.bleed).toFixed(2)+' × '+(plan.H-2*opt.bleed).toFixed(2)+' mm'
   nestJob53={src:source47,opt:{...opt,W:plan.W,H:plan.H},plan}
   nestPage53=0;preview53()
  }catch(e){fail53(e.message)}
 },140)
}
function ticket65(plan,opt){
 const {content,suffix}=buildCoverTicket(plan,opt,{mm})
 sendFile(content,suffix)
}
$('settings65').oninput=update65
click('coverTab65',()=>enter62(false,true))
