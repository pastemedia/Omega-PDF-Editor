// SPDX-License-Identifier: AGPL-3.0-or-later
// Never mount imported markup in the application. Preview through an image.
const drawings=['rect','circle','ellipse','line','polyline','polygon','path','text','tspan','g']
const geometry={
 rect:'x y width height rx ry',circle:'cx cy r',ellipse:'cx cy rx ry',
 line:'x1 y1 x2 y2',path:'d',polygon:'points',polyline:'points',
 text:'x y font-size font-family',tspan:'x y font-size font-family',g:''
}
const saved=new WeakMap()
export async function editSVG(file){
 if(!file)return
 const source=(saved.get(file)??await file.text()).replace(/<!DOCTYPE\s+svg\s+PUBLIC\s+"-\/\/W3C\/\/DTD SVG [^"]+"\s+"https?:\/\/www\.w3\.org\/[^"]+"\s*>/i,'')
 if(/<!DOCTYPE|<\?xml-stylesheet/i.test(source))throw Error('Use a plain SVG without a document type or external stylesheet.')
 const xml=new DOMParser().parseFromString(source,'image/svg+xml')
 const root=xml.documentElement
 if(root.localName!=='svg'||root.namespaceURI!=='http://www.w3.org/2000/svg'||xml.querySelector('parsererror'))throw Error('Invalid SVG document.')
 const all=[...xml.querySelectorAll('*')]
 for(const el of all){
  if(/^(script|foreignObject|animate.*|set|discard|iframe)$/i.test(el.localName)||
     [...el.attributes].some(a=>/^on/i.test(a.localName)||a.localName==='href'&&!/^#|^data:image\/(png|jpeg|webp);base64,/i.test(a.value)))
   throw Error('Use a static SVG without scripts, links or external images.')
 }
 const objects=all.filter(el=>drawings.includes(el.localName))
 if(!objects.length)throw Error('This SVG contains no editable shapes or text.')
 const dialog=document.createElement('dialog')
 dialog.id='svg77'
 dialog.innerHTML=`<div class="svgTop"><strong>Edit SVG</strong><button id="cancelSvg77">Close</button></div>
 <div class="svgContent"><img alt="Vector preview"><section>
 <label>Object<select id="objects77"></select></label><div id="fields77"></div>
 </section></div><p>Save a separate vector copy. PDF edits and the PDF preview stay unchanged.</p>
 <div class="svgTop"><button id="undoSvg77">Undo</button><button class="primary" id="saveSvg77">Save SVG copy</button></div>`
 const find=id=>dialog.querySelector('#'+id),select=find('objects77'),fields=find('fields77')
 const image=dialog.querySelector('img'),undo=[],serializer=new XMLSerializer()
 const serialize=()=>serializer.serializeToString(root)
 let baseline=serialize(),url,previewRaf=0
 function preview(){
  if(previewRaf){cancelAnimationFrame(previewRaf);previewRaf=0}
  if(url)URL.revokeObjectURL(url)
  url=URL.createObjectURL(new Blob([serialize()],{type:'image/svg+xml;charset=utf-8'}))
  image.src=url
  find('undoSvg77').disabled=!undo.length
 }
 function schedulePreview(){
  find('undoSvg77').disabled=!undo.length
  if(!previewRaf)previewRaf=requestAnimationFrame(preview)
 }
 function show(){
  const el=objects[select.selectedIndex],type=el.localName
  fields.replaceChildren()
  const props=[...geometry[type].split(' ').filter(Boolean),'fill','stroke','stroke-width','opacity','transform']
  if(['text','tspan'].includes(type)&&!el.childElementCount)props.unshift('Text')
  for(const key of props){
   const label=document.createElement('label'),input=document.createElement('input')
   label.textContent=key
   input.name=key
   const css=['fill','stroke','stroke-width','opacity','font-size','font-family'].includes(key)&&el.style?.getPropertyValue(key)
   const read=()=>key==='Text'?el.textContent:css?el.style.getPropertyValue(key):el.getAttribute(key)
   const set=v=>{
    if(key==='Text')el.textContent=v
    else if(css)el.style.setProperty(key,v,el.style.getPropertyPriority(key))
    else if(v)el.setAttribute(key,v)
    else el.removeAttribute(key)
   }
   input.value=read()??''
   let started=false
   input.onblur=()=>started=false
   input.oninput=()=>{
    if(!started){
     const old=read(),index=select.selectedIndex
     undo.push(()=>{set(old);select.selectedIndex=index;show()})
     started=true
    }
    set(input.value)
    if(key==='Text')select.selectedOptions[0].textContent=(select.selectedIndex+1)+' · '+type+' '+input.value.slice(0,30)
    schedulePreview()
   }
   label.append(input);fields.append(label)
  }
 }
 objects.forEach((el,i)=>select.add(new Option((i+1)+' · '+el.localName+' '+(el.id||el.textContent.trim().slice(0,30)),String(i))))
 select.onchange=show
 find('undoSvg77').onclick=()=>{undo.pop()?.();preview()}
 find('saveSvg77').onclick=()=>{
  if(previewRaf)preview()
  const anchor=document.createElement('a')
  anchor.href=url;anchor.download=file.name.replace(/\.svg$/i,'')+'-edited.svg'
  anchor.click()
  baseline=serialize();saved.set(file,baseline)
 }
 dialog.onkeydown=e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){
   e.preventDefault();find('saveSvg77').click()
  }
 }
 const discard=()=>baseline===serialize()||confirm('Discard unsaved SVG changes?')
 find('cancelSvg77').onclick=()=>{if(discard())dialog.close()}
 dialog.oncancel=e=>{if(!discard())e.preventDefault()}
 dialog.onclose=()=>{if(previewRaf)cancelAnimationFrame(previewRaf);if(url)URL.revokeObjectURL(url);dialog.remove()}
 document.body.append(dialog)
 show();preview();dialog.showModal()
}
