// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
function widget(d,p,rect,name,kind,value){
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
 }else{spec.V=value;form.put('SigFlags',3)}
 const ref=d.addObject(spec)
 fields.push(ref);page.get('Annots').push(ref)
}
export function annotate(d,i,r,type,text,value){
 const p=d.loadPage(i)
 try{
 if(type==='Bookmark'){
 const it=d.outlineIterator()
 try{it.insert({title:text,uri:'#page='+(i+1),open:false})}finally{it.destroy()}
 return
 }
 if(!r||r[2]-r[0]<3||r[3]-r[1]<3)throw Error('Drag a rectangle on the page first.')
 if(type==='Link'){
 const url=new URL(text)
 if(url.protocol!=='https:'||url.username||url.password)throw Error('Use a public HTTPS address without credentials.')
 p.createLink(r,url.href);return
 }
 if(['Field','Check','Radio','Dropdown'].includes(type)){
 if(!/^[a-zA-Z0-9 _-]{1,64}$/.test(text))throw Error('Use a simple, unique field name.')
 widget(d,p,r,text,({Field:'Tx',Check:'Btn',Radio:'Radio',Dropdown:'Ch'})[type],value);return
 }
 const a=p.createAnnotation(type)
 a.setFlags(4)
 const [l,t,b,h]=r
 if(['Highlight','Underline','StrikeOut'].includes(type)){
 a.setQuadPoints([[l,t,b,t,l,h,b,h]])
 a.setColor(type==='Highlight'?[1,.86,0]:[.94,.16,.18])
 }else if(type==='Text'){a.setRect([l,t,l+20,t+20]);a.setColor([1,.78,0])}
 else a.setRect(r)
 if(text&&type!=='Redact')a.setContents(text)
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
export function sign(d,bytes,pw,f){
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
 const form=d.getTrailer().get('Root','AcroForm')
 if(form.get('SigFlags').asNumber()&1)throw Error('Use an unsigned original.')
 const size=24576
 const sig=d.addObject({Type:'Sig',Filter:'Adobe.PPKLite',SubFilter:'adbe.pkcs7.detached',ByteRange:[0,1111111111,1222222222,1333333333],Contents:d.newByteString(new Uint8Array(size)),M:d.newString('D:'+now.toISOString().slice(0,19).replace(/[-T:]/g,'')+'Z')})
 const p=d.loadPage(0);widget(d,p,[0,0,0,0],'OmegaSignature','Sig',sig);p.destroy()
 const buf=d.saveToBuffer('compress'),pdf=buf.asUint8Array().slice();buf.destroy()
 const str=binary(pdf),range=/\/ByteRange\s*\[0 1111111111 1222222222 1333333333\]/.exec(str)
 const pos=str.indexOf('<'+'0'.repeat(size*2)+'>')
 if(!range||pos<0||str.indexOf('/ByteRange')!==range.index)throw Error('Cannot reserve a unique signature range.')
 const end=pos+size*2+2
 const replacement='/ByteRange[0 '+pos+' '+end+' '+(pdf.length-end)+']'
 if(replacement.length>range[0].length)throw Error('Document too large to sign.')
 pdf.set(new TextEncoder().encode(replacement.padEnd(range[0].length)),range.index)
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
