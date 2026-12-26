// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
function widget(d,p,rect,name,kind,value,ap=null){
 const root=d.getTrailer().get('Root'),page=p.getObject()
 if(root.get('AcroForm').isNull())root.put('AcroForm',d.newDictionary())
 const form=root.get('AcroForm')
 if(!form.get('XFA').isNull())throw Error('XFA forms are unsupported.')
 if(form.get('Fields').isNull())form.put('Fields',d.newArray())
 if(page.get('Annots').isNull())page.put('Annots',d.newArray())
 const fields=form.get('Fields')
 let existing
 fields.forEach(f=>{if(f.get('T').asString()===name)existing=f})
 if(existing&&kind!=='Radio')throw Error('Choose a unique field name.')
 const r=M.Rect.transform(rect,M.Matrix.invert(p.getTransform()))
 const spec={Type:'Annot',Subtype:'Widget',FT:kind,T:d.newString(name),Rect:r,P:page,F:4}
 if(kind==='Btn'||kind==='Radio'){
 const radio=kind==='Radio'
 if(radio&&!/^[A-Za-z0-9_-]{1,40}$/.test(value))throw Error('Enter a unique option code using letters, digits or hyphens.')
 if(radio&&value==='Off')throw Error('Off is reserved.')
 const key=radio?value:'Yes'
 const appearance=paint=>d.addStream('q 1 g 0 0 20 20 re f 0.3 G 1 w 1 1 18 18 re S '+paint+' Q',{Type:'XObject',Subtype:'Form',BBox:[0,0,20,20],Resources:{}})
 const normal=d.newDictionary()
 normal.put('Off',appearance(''))
 normal.put(key,appearance(radio?'0 0.4 0.9 rg 5 5 10 10 re f':'0 0.4 0.9 RG 2 w 4 10 m 8 5 l 16 15 l S'))
 spec.AP={N:normal};spec.AS='Off'
 if(radio){
 let parent=existing
 if(!parent){
 parent=d.addObject({FT:'Btn',Ff:49152,T:d.newString(name),V:'Off',Kids:[]});fields.push(parent)
 }
 if(!(parent.get('Ff').asNumber()&32768)||parent.get('Kids').isNull())throw Error('Name belongs to another field.')
 parent.get('Kids').forEach(k=>{if(!k.get('AP','N',key).isNull())throw Error('Radio option already exists.')})
 delete spec.FT;delete spec.T;spec.Parent=parent
 const child=d.addObject(spec);parent.get('Kids').push(child);page.get('Annots').push(child);return
 }
 spec.V='Off'
 }else if(kind==='Tx'||kind==='Ch'){
 if(kind==='Ch'){
 const options=[...new Set(value.split(',').map(s=>s.trim()).filter(Boolean))]
 if(options.length<2)throw Error('Enter at least two comma-separated options.')
 spec.Opt=options.map(s=>d.newString(s));spec.Ff=131072;value=options[0]
 }

 if(form.get('DR').isNull())form.put('DR',d.newDictionary())
 const dr=form.get('DR')
 if(dr.get('Font').isNull())dr.put('Font',d.newDictionary())
 dr.get('Font').put('OmegaHelv',d.addObject({Type:'Font',Subtype:'Type1',BaseFont:'Helvetica',Encoding:'WinAnsiEncoding'}))
 spec.DA=d.newString('/OmegaHelv 12 Tf 0 g');spec.V=d.newString(value)
 spec.MK={BC:[.4,.5,.6],BG:[1]};spec.BS={W:1,S:'S'}
 }else{spec.V=value;if(ap)spec.AP={N:ap};form.put('SigFlags',3)}
 const ref=d.addObject(spec)
 fields.push(ref);page.get('Annots').push(ref)
}
function hexToRgb(hex,fallback=[.94,.16,.18]){
 if(typeof hex!=='string'||!/^#[0-9a-f]{6}$/i.test(hex))return fallback
 return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
}
const stampColors={
 APPROVED:[.05,.58,.32],
 CONFIDENTIAL:[.80,.10,.15],
 DRAFT:[.75,.42,.04],
 FINAL:[.05,.38,.78],
 PAID:[.04,.52,.45],
 REVIEWED:[.42,.22,.78],
 VOID:[.35,.38,.42]
}
export function deleteBookmark(d,targetPage,title){
 const it=d.outlineIterator()
 let removed=false
 try{
  const step=()=>{
   while(true){
    const item=it.item()
    if(!item)break
    const matchPage=item.page===targetPage||item.uri==='#page='+(targetPage+1)||Boolean(title&&item.title===title)
    if(matchPage&&(!title||item.title===title)){
     it.delete();removed=true;return
    }
    if(it.down()){step();if(removed)return;it.up()}
    if(!it.next())break
   }
  }
  step()
 }finally{it.destroy()}
 return removed
}
export function annotate(d,i,r,type,text,value,colorHex){
 const p=d.loadPage(i)
 try{
 if(type==='Bookmark'){
 const it=d.outlineIterator()
 try{it.insert({title:text,uri:'#page='+(i+1),open:false})}finally{it.destroy()}
 return
 }
 if(type==='Ink'){
  const strokes=Array.isArray(value)?value:[]
  if(!strokes.length)throw Error('Draw on the page first.')
  const a=p.createAnnotation('Ink')
  a.setFlags(4)
  a.setInkList(strokes)
  a.setColor(hexToRgb(colorHex,[.04,.38,.86]))
  a.setBorderWidth(2.2)
  if(text)a.setContents(text)
  a.update();p.update();return
 }
 if(type==='Line'){
  if(!r||Math.hypot(r[2]-r[0],r[3]-r[1])<3)throw Error('Drag a line on the page first.')
 }else if(!r||r[2]-r[0]<3||r[3]-r[1]<3)throw Error('Drag a rectangle on the page first.')
 if(type==='Link'){
 const url=new URL(text)
 if(url.protocol!=='https:'||url.username||url.password)throw Error('Use a public HTTPS address without credentials.')
 p.createLink(r,url.href);return
 }
 if(['Field','Check','Radio','Dropdown'].includes(type)){
 if(!/^[a-zA-Z0-9 _-]{1,64}$/.test(text))throw Error('Use a simple, unique field name.')
 widget(d,p,r,text,({Field:'Tx',Check:'Btn',Radio:'Radio',Dropdown:'Ch'})[type],value);return
 }
 if(type==='Stamp'){
  const label=(text||'APPROVED').toUpperCase().slice(0,20)
  const [cr,cg,cb]=stampColors[label]||hexToRgb(colorHex,[.80,.10,.15])
  const w=r[2]-r[0],h=r[3]-r[1]
  const fs=Math.max(8,Math.min(h*0.48,w/(Math.max(label.length,4)*0.68)))
  const safe=label.replace(/[()\\]/g,'\\$&')
  const ap=d.addStream(
   `q ${cr.toFixed(3)} ${cg.toFixed(3)} ${cb.toFixed(3)} RG 2.2 w 2 2 ${(w-4).toFixed(2)} ${(h-4).toFixed(2)} re S `+
   `${cr.toFixed(3)} ${cg.toFixed(3)} ${cb.toFixed(3)} rg BT /F1 ${fs.toFixed(2)} Tf `+
   `1 0 0 1 ${Math.max(4,(w-label.length*fs*0.56)/2).toFixed(2)} ${((h-fs*0.72)/2).toFixed(2)} Tm (${safe}) Tj ET Q`,
   {Type:'XObject',Subtype:'Form',BBox:[0,0,w,h],Resources:{Font:{F1:{Type:'Font',Subtype:'Type1',BaseFont:'Helvetica-Bold',Encoding:'WinAnsiEncoding'}}}}
  )
  const pdfRect=M.Rect.transform(r,M.Matrix.invert(p.getTransform()))
  const annot=d.addObject({Type:'Annot',Subtype:'Stamp',Name:label,Rect:pdfRect,F:4,Contents:d.newString(label),AP:{N:ap},P:p.getObject()})
  const po=p.getObject()
  if(po.get('Annots').isNull())po.put('Annots',d.newArray())
  po.get('Annots').push(annot)
  p.update();return
 }
 const a=p.createAnnotation(type)
 a.setFlags(4)
 const [l,t,b,h]=r
 if(['Highlight','Underline','StrikeOut'].includes(type)){
 a.setQuadPoints([[l,t,b,t,l,h,b,h]])
 a.setColor(hexToRgb(colorHex,type==='Highlight'?[1,.86,0]:[.94,.16,.18]))
 }else if(type==='Text'){a.setRect([l,t,l+20,t+20]);a.setColor(hexToRgb(colorHex,[1,.78,0]))}
 else if(type==='FreeText'){
  a.setRect(r)
  a.setDefaultAppearance('Helv',12,hexToRgb(colorHex,[.1,.1,.1]))
  a.setBorderWidth(1)
  a.setContents(text||'Note')
 }else if(type==='Line'){
  a.setLine([l,t],[b,h])
  a.setColor(hexToRgb(colorHex,[.94,.16,.18]))
  a.setBorderWidth(2)
 }else if(type==='Square'||type==='Circle'){
  a.setRect(r)
  a.setColor(hexToRgb(colorHex,[.94,.16,.18]))
  a.setBorderWidth(2)
 }else a.setRect(r)
 if(text&&!['Redact','FreeText'].includes(type))a.setContents(text)
 a.update();p.update()
 }finally{p.destroy()}
}
export function rasterRedact(d){
 const out=new M.PDFDocument()
 let count=0,budget=0
 try{
 for(let i=0;i<d.countPages();i++){
 const p=d.loadPage(i)
 try{
 const [,,w,h]=p.getBounds(),scale=200/72
 budget+=Math.ceil(w*scale)*Math.ceil(h*scale)
 if(budget>60000000)throw Error('Redaction exceeds 60 megapixels. Work in smaller sections.')
 const marks=p.getAnnotations().filter(a=>a.getType()==='Redact').map(a=>a.getBounds())
 const pm=p.toPixmap(M.Matrix.scale(scale,scale),M.ColorSpace.DeviceRGB,false,false)
 try{
 const width=pm.getWidth(),height=pm.getHeight(),pixels=pm.getPixels()
 for(const [x,y,b,t] of marks){
 const left=Math.max(0,Math.floor(x*scale)-2),right=Math.min(width,Math.ceil(b*scale)+2)
 const top=Math.max(0,Math.floor(y*scale)-2),bottom=Math.min(height,Math.ceil(t*scale)+2)
 if(!(left<right&&top<bottom))throw Error('Invalid or hidden redaction on page '+(i+1))
 for(let j=top;j<bottom;j++)pixels.fill(0,3*(width*j+left),3*(width*j+right))
 count++
 }
 const im=out.addStream(new Uint8Array(pixels.slice().buffer),{Type:'XObject',Subtype:'Image',Width:width,Height:height,BitsPerComponent:8,ColorSpace:'DeviceRGB'})
 const pg=out.addPage([0,0,w,h],0,{XObject:{Clean:im}},'q '+w.toFixed(6)+' 0 0 '+h.toFixed(6)+' 0 0 cm /Clean Do Q')
 out.insertPage(-1,pg)
 }finally{pm.destroy()}
 }finally{p.destroy()}
 }
 if(!count)throw Error('Mark at least one redaction first.')
 const buf=out.saveToBuffer('compress')
 try{return buf.asUint8Array().slice()}finally{buf.destroy()}
 }finally{out.destroy()}
}
function binary(bytes){
 let s=''
 for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return s
}
function sigText(s,max=40){
 return String(s||'').replace(/[^\x20-\x7e]/g,'?').slice(0,max).replace(/[()\\]/g,'\\$&')
}
function signatureStamp(d,signerName,now,reason,location){
 const lines=[
  ['B',14,42,7.5,'Digitally signed by'],
  ['B',14,30,9.5,sigText(signerName||'Digital Signer',30)],
  ['R',14,19,7,'Date: '+now.toISOString().slice(0,16).replace('T',' ')+' UTC']
 ]
 const extra=[reason?'Reason: '+reason:'',location?'Location: '+location:''].filter(Boolean).join('  |  ')
 if(extra)lines.push(['R',14,9,6.5,sigText(extra,44)])
 let s='q 0.97 0.98 1 rg 0 0 180 56 re f 0.12 0.36 0.68 RG 1.2 w 0.6 0.6 178.8 54.8 re S 0.12 0.36 0.68 rg 0 0 5 56 re f '
 for(const [face,x,y,size,text] of lines){
  s+='0.1 0.16 0.24 rg BT /'+face+' '+size+' Tf 1 0 0 1 '+x+' '+y+' Tm ('+text+') Tj ET '
 }
 s+='Q'
 return d.addStream(s,{Type:'XObject',Subtype:'Form',BBox:[0,0,180,56],Resources:{Font:{
  B:{Type:'Font',Subtype:'Type1',BaseFont:'Helvetica-Bold',Encoding:'WinAnsiEncoding'},
  R:{Type:'Font',Subtype:'Type1',BaseFont:'Helvetica',Encoding:'WinAnsiEncoding'}
 }}})
}
function certCN(cert){
 try{return cert?.subject?.getField?.('CN')?.value||cert?.subject?.attributes?.find(a=>a.shortName==='CN'||a.type==='2.5.4.3')?.value||'Digital Signer'}
 catch{return 'Digital Signer'}
}
export function sign(d,bytes,pw,f,opts={}){
 const store=f.pkcs12.pkcs12FromAsn1(f.asn1.fromDer(binary(bytes)),false,pw)
 const bags=type=>store.getBags({bagType:type})[type]||[]
 const ids=f.pki.oids
 const keys=[...bags(ids.pkcs8ShroudedKeyBag),...bags(ids.keyBag)]
 const certs=bags(ids.certBag).map(b=>b.cert).filter(Boolean)
 if(keys.length!==1||!keys[0].key?.n)throw Error('Select a PKCS#12 with one RSA key.')
 const key=keys[0].key,cert=certs.find(c=>c.publicKey.n?.equals(key.n))
 if(!cert)throw Error('Matching certificate missing.')
 const now=new Date()
 if(now<cert.validity.notBefore||now>cert.validity.notAfter)throw Error('Certificate outside its validity period.')
 const {pdf,pos,end,size}=reserveSignature(d,now,{...opts,signerName:opts.signerName||certCN(cert)})
 const cms=f.pkcs7.createSignedData()
 cms.content=f.util.createBuffer(binary(pdf.subarray(0,pos))+binary(pdf.subarray(end)))
 for(const c of certs)cms.addCertificate(c)
 cms.addSigner({key,certificate:cert,digestAlgorithm:ids.sha256,authenticatedAttributes:[{type:ids.contentType,value:ids.data},{type:ids.messageDigest},{type:ids.signingTime,value:now}]})
 cms.sign({detached:true})
 const hex=f.asn1.toDer(cms.toAsn1()).toHex()
 if(hex.length>size*2)throw Error('Certificate chain exceeds reserved space.')
 pdf.set(new TextEncoder().encode(hex),pos+1)
 return pdf
}

const hexTable=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0'))
function findAscii(hay,needle,from=0){
 const len=needle.length,last=hay.length-len,first=needle[0]
 for(let i=from;i<=last;i++){
  if(hay[i]!==first)continue
  let ok=true
  for(let j=1;j<len;j++){if(hay[i+j]!==needle[j]){ok=false;break}}
  if(ok)return i
 }
 return -1
}
function reserveSignature(d,now,opts={}){
 const form=d.getTrailer().get('Root','AcroForm')
 if(!form.isNull()&&form.get('SigFlags').asNumber()&1)throw Error('Use an unsigned original.')
 const size=24576
 const spec={Type:'Sig',Filter:'Adobe.PPKLite',SubFilter:'adbe.pkcs7.detached',ByteRange:[0,1111111111,1222222222,1333333333],Contents:d.newByteString(new Uint8Array(size)),M:d.newString('D:'+now.toISOString().slice(0,19).replace(/[-T:]/g,'')+'Z')}
 if(opts.reason)spec.Reason=d.newString(String(opts.reason).slice(0,80))
 if(opts.location)spec.Location=d.newString(String(opts.location).slice(0,80))
 const sig=d.addObject(spec)
 const pageIdx=opts.visible?Math.max(0,Math.min(d.countPages()-1,(Number(opts.page)||1)-1)):0
 const p=d.loadPage(pageIdx)
 try{
  let rect=[0,0,0,0],ap=null
  if(opts.visible){
   const [l,t,r,b]=p.getBounds()
   const margin=18
   const w=Math.min(180,Math.max(80,(r-l)-margin*2))
   const h=Math.min(56,Math.max(36,(b-t)-margin*2))
   const pos=opts.position||'br'
   const x=(pos==='bl'||pos==='tl')?l+margin:r-margin-w
   const y=(pos==='tl'||pos==='tr')?t+margin:b-margin-h
   rect=[x,y,x+w,y+h]
   ap=signatureStamp(d,opts.signerName,now,opts.reason,opts.location)
  }
  widget(d,p,rect,'OmegaSignature','Sig',sig,ap)
 }finally{p.destroy()}
 const buf=d.saveToBuffer('compress'),pdf=buf.asUint8Array().slice();buf.destroy()
 const enc=new TextEncoder()
 const rangeSpaced=enc.encode('/ByteRange [0 1111111111 1222222222 1333333333]')
 const rangeCompact=enc.encode('/ByteRange[0 1111111111 1222222222 1333333333]')
 let needle=rangeSpaced,rangePos=findAscii(pdf,needle)
 if(rangePos<0){needle=rangeCompact;rangePos=findAscii(pdf,needle)}
 const hole=new Uint8Array(size*2+2).fill(48);hole[0]=60;hole[hole.length-1]=62
 const pos=findAscii(pdf,hole)
 if(rangePos<0||pos<0||findAscii(pdf,needle,rangePos+1)>=0||findAscii(pdf,hole,pos+1)>=0)throw Error('Cannot reserve a unique signature range.')
 const end=pos+hole.length
 if(end>=pdf.length)throw Error('Invalid signature placeholder offset.')
 const replacement='/ByteRange[0 '+pos+' '+end+' '+(pdf.length-end)+']'
 if(replacement.length>needle.length)throw Error('Document too large to sign.')
 pdf.set(enc.encode(replacement.padEnd(needle.length)),rangePos)
 return {pdf,pos,end,size}
}
export async function signWindows(d,id,provider,opts={}){
 const {pdf,pos,end,size}=reserveSignature(d,new Date(),opts)
 const content=new Uint8Array(pos+pdf.length-end)
 content.set(pdf.subarray(0,pos));content.set(pdf.subarray(end),pos)
 const cms=await provider('sign',id,content)
 if(!cms?.length||cms.length>size)throw Error('Invalid signature size.')
 let hex=''
 for(let i=0;i<cms.length;i++)hex+=hexTable[cms[i]]
 pdf.set(new TextEncoder().encode(hex),pos+1)
 return pdf
}
