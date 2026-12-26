// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
import {zipSync,strToU8} from './archive/browser.js'
const xml=s=>strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+s)
const esc=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships',sheet=ns+'spreadsheetml/2006/main'
const relations=rows=>xml('<Relationships xmlns="'+ns+'package/2006/relationships">'+rows.map(([type,path],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+path+'"/>').join('')+'</Relationships>')
const col=i=>i>=26?col(Math.floor(i/26)-1)+col(i%26):String.fromCharCode(65+i)
function cells(lines){
 const rows=[]
 for(const line of [...lines].sort((a,b)=>a.y-b.y)){
 const last=rows.at(-1)
 if(last&&Math.abs(line.y-last.y)<3)last.parts.push(line)
 else rows.push({y:line.y,parts:[line]})
 }
 const starts=[]
 for(const l of [...lines].sort((a,b)=>a.x-b.x))if(!starts.length||l.x-starts.at(-1)>18)starts.push(l.x)
 return rows.map(({parts},j)=>{
 const map=new Map()
 for(const l of parts.sort((a,b)=>a.x-b.x)){
 const k=starts.findIndex(x=>Math.abs(l.x-x)<=18)
 map.set(k,((map.get(k)||'')+' '+l.text).trim())
 }
 return '<row r="'+(j+1)+'">'+[...map].map(([k,text])=>'<c r="'+col(k)+(j+1)+'" t="inlineStr"><is><t xml:space="preserve">'+esc(text)+'</t></is></c>').join('')+'</row>'
 }).join('')
}
function office(pages,word){
 if(!pages.some(p=>p.lines.length))throw Error('No text found. Run OCR first.')
 const files={},types=[],root=word?'word/document.xml':'xl/workbook.xml'
 const add=(path,type,content)=>{files[path]=xml(content);types.push('<Override PartName="/'+path+'" ContentType="application/vnd.openxmlformats-officedocument.'+type+'+xml"/>')}
 files['_rels/.rels']=relations([['officeDocument',root]])
 if(word){
 const body=pages.map(({lines})=>lines.map(l=>{
 const size=Math.max(12,Math.min(144,Math.round(l.font.size*2)||22))
 return '<w:p><w:pPr><w:spacing w:after="40"/></w:pPr><w:r><w:rPr>'+(l.font.weight==='bold'?'<w:b/>':'')+(l.font.style==='italic'?'<w:i/>':'')+'<w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+esc(l.text)+'</w:t></w:r></w:p>'
 }).join('')).join('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')
 add(root,'wordprocessingml.document.main','<w:document xmlns:w="'+ns+'wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr/></w:body></w:document>')
 }else{
 files['xl/_rels/workbook.xml.rels']=relations(pages.map((p,i)=>['worksheet','worksheets/sheet'+(i+1)+'.xml']))
 add(root,'spreadsheetml.sheet.main','<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets>'+pages.map((p,i)=>'<sheet name="Page '+p.num+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>')
 pages.forEach((p,i)=>add('xl/worksheets/sheet'+(i+1)+'.xml','spreadsheetml.worksheet','<worksheet xmlns="'+sheet+'"><sheetFormatPr defaultColWidth="22" defaultRowHeight="16"/><sheetData>'+cells(p.lines)+'</sheetData></worksheet>'))
 }
 files['[Content_Types].xml']=xml('<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+types.join('')+'</Types>')
 return zipSync(files)
}
import {exportTIFF} from './tiff.js'
export function packageFiles(files){
 const entries=Object.entries(files)
 if(!entries.length)throw Error('No output. Check the selected pages.')
 if(entries.length===1)return entries[0]
 return ['Omega-exports.zip',zipSync(files,{level:1})]
}
export async function convert(d,ids,base,fmt,dpi,quality,add,notify,options){
 if(fmt==='tiff')return exportTIFF(d,ids,base,dpi,add,notify,options)
 const pages=[],out=fmt==='pdf'?new M.PDFDocument():null
 const pageCount=d.countPages()
 let area=0
 try{
 for(const i of ids){
 notify('Page '+(i+1)+' of '+pageCount)
 await new Promise(r=>setTimeout(r,0))
 const p=d.loadPage(i),name=base+'-p'+String(i+1).padStart(3,'0')
 try{
 if(p.getAnnotations().some(a=>a.getType()==='Redact'))throw Error('Resolve redactions before exporting.')
 if(fmt==='docx'||fmt==='xlsx'){
 const text=p.toStructuredText('')
 try{pages.push({num:i+1,lines:JSON.parse(text.asJSON()).blocks.flatMap(b=>b.lines||[]).filter(l=>l.text?.trim())})}finally{text.destroy()}
 continue
 }
 if(fmt==='extract'){
 let n=0
 const dev=new M.Device({fillImage(im){
 if(im.getWidth()*im.getHeight()>30000000)throw Error('Embedded image too large.')
 const raw=im.toPixmap()
 let rgb
 try{rgb=raw.convertToColorSpace(M.ColorSpace.DeviceRGB,false);add(name+'-image-'+(++n)+'.png',rgb.asPNG())}finally{rgb?.destroy();raw.destroy()}
 }})
 try{p.runPageContents(dev,M.Matrix.identity);dev.close()}finally{dev.destroy()}
 continue
 }
 const [,,w,h]=p.getBounds(),z=dpi/72,px=Math.ceil(w*z)*Math.ceil(h*z)
 area+=px
 const maxPx=fmt==='print'?64000000:30000000
 const maxArea=fmt==='print'?320000000:160000000
 if(px>maxPx||area>maxArea)throw Error('Choose fewer pages or a lower resolution.')
 const pm=p.toPixmap(M.Matrix.scale(z,z),M.ColorSpace.DeviceRGB,false)
 try{
 pm.setResolution(dpi,dpi)
 if(out){
 const im=out.addStream(pm.asJPEG(quality),{Type:'XObject',Subtype:'Image',Width:pm.getWidth(),Height:pm.getHeight(),BitsPerComponent:8,ColorSpace:'DeviceRGB'})
 im.put('Filter','DCTDecode')
 out.insertPage(-1,out.addPage([0,0,w,h],0,{XObject:{Photo:im}},'q '+w.toFixed(5)+' 0 0 '+h.toFixed(5)+' 0 0 cm /Photo Do Q'))
 }else if(fmt==='print'){
 if(options?.printFormat==='png')add(name+'.png',pm.asPNG(),w,h)
 else add(name+'.jpg',pm.asJPEG(92),w,h)
 }else add(name+'.'+fmt,fmt==='jpg'?pm.asJPEG(quality):pm.asPNG(),w,h)
 }finally{pm.destroy()}
 }finally{p.destroy()}
 }
 if(pages.length)add(base+'.'+fmt,office(pages,fmt==='docx'))
 if(out){
 const b=out.saveToBuffer('compress')
 try{add(base+'-compact.pdf',b.asUint8Array().slice())}finally{b.destroy()}
 }
 }finally{out?.destroy()}
}
