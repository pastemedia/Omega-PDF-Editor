// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
import {inspect} from './inspect.js'
const mm=25.4/72
function box(obj,key){
 const b=obj.getInheritable(key)
 if(b.isNull())return null
 if(b.length!==4)throw Error('Malformed '+key)
 const a=[0,1,2,3].map(i=>b.get(i).asNumber())
 if(!(a[0]<a[2]&&a[1]<a[3]))throw Error('Invalid '+key+' geometry')
 return a
}
const margins=(outer,inner)=>inner.map((v,i)=>(v-outer[i])*(i<2?1:-1))
const contains=(outer,inner)=>Math.min(...margins(outer,inner))>=-.01
export function documentChecks(d,add,cfg={}){
 const trailer=d.getTrailer(),root=trailer.get('Root'),intents=root.get('OutputIntents')
 const version=trailer.get('Info','GTS_PDFXVersion').asString()||''
 const expected=cfg.x1?'PDF/X-1a':'PDF/X-4'
 const declaration=version+' '+trailer.get('Info','GTS_PDFXConformance').asString()
 if(!declaration.includes(expected))add('Review','Identification','Info dictionary does not declare '+expected+'. Check XMP identification separately.')
 if(!trailer.get('Info','Title').asString()?.trim())add('Review','Metadata','Missing document title in Info.')
 if(!['True','False'].includes(trailer.get('Info','Trapped').asName()))add('Review','Trapping','Missing explicit True or False trapping declaration in Info.')
 if(d.getVersion()>(cfg.x1?14:16))add('Review','PDF version','PDF version exceeds the usual '+expected+' version. Confirm target edition.')
 if(!root.get('AA').isNull()||!root.get('Names','JavaScript').isNull())add('Issue','Actions','Document actions or JavaScript found.')
 if(!root.get('OpenAction','S').isNull())add('Review','Actions','Check document open action.')
 if(!root.get('OCProperties').isNull())add(cfg.x1?'Issue':'Review','Layers','Optional content present. Confirm printed layer visibility.')
 let count=0
 if(!trailer.get('Encrypt').isNull())add('Issue','Security','Encryption present. Prepare an unencrypted print file.')
 let found=false
 for(let i=0;i<intents.length;i++){
 const intent=intents.get(i),profile=intent.get('DestOutputProfile')
 if(intent.get('S').asName()!=='GTS_PDFX')continue
 count++
 if(!intent.get('OutputConditionIdentifier').asString()?.trim())add('Issue','Output intent','Missing output condition identifier.')
 if(profile.isStream()&&profile.get('N').asNumber()===4){
 const buffer=profile.readStream()
 try{
 const bytes=buffer.asUint8Array(),tag=i=>String.fromCharCode(...bytes.slice(i,i+4))
 if(bytes.length<132||tag(36)!=='acsp'||tag(16)!=='CMYK'||tag(12)!=='prtr'||new DataView(bytes.buffer,bytes.byteOffset).getUint32(0)!==bytes.length)
 add('Issue','ICC header','Invalid CMYK printer profile header or length.')
 else {
 found=true
 const target=cfg.target
 if(target){
 const same=target.length===bytes.length&&bytes.every((v,i)=>v===target[i])
 add(same?'Info':'Review','ICC comparison',same?'Selected output profile matches the embedded PDF/X profile byte for byte.':'Selected profile differs from the embedded PDF/X profile. Confirm the intended press condition before converting.')
 }
 }
 }finally{buffer.destroy()}
 }
 }
 if(count>1)add('Issue','Output intent','Multiple PDF/X output intents.')
 if(!found)add('Issue','Output intent','No embedded four-channel PDF/X output profile found for this CMYK workflow.')
 if(root.get('Metadata').isNull())add('Review','Metadata','No document XMP stream. Check PDF/X identification and metadata.')
 if(!root.get('AcroForm','Fields').isNull())add('Review','Forms','Check form fields and signatures before print preparation.')
 if(!root.get('Names','EmbeddedFiles').isNull())add('Review','Attachments','Check embedded files before delivery.')
}
export function pageChecks(p,num,cfg,add){
 const o=p.getObject(),unit=(o.get('UserUnit').asNumber()||1)*mm
 const media=box(o,'MediaBox'),trim=box(o,'TrimBox'),art=box(o,'ArtBox'),bleed=box(o,'BleedBox'),crop=box(o,'CropBox')||media
 if(!media)throw Error('Missing MediaBox')
 if(!trim&&!art)add('Issue','Trim','No explicit TrimBox or ArtBox. Confirm the finished size.')
 if(trim&&art)add('Issue','Trim','Both TrimBox and ArtBox are present. Choose one finished boundary.')
 for(const [key,b] of Object.entries({TrimBox:trim,ArtBox:art,BleedBox:bleed,CropBox:crop})){
 if(b&&!contains(media,b))add('Issue','Geometry',key+' extends outside MediaBox.')
 }
 const cut=trim||art
 if(!bleed&&cfg.bleed>0)add('Review','Bleed','No explicit BleedBox. Confirm artwork extends beyond trim.')
 if(cut&&bleed){
 const edges=margins(bleed,cut).map(v=>v*unit),least=Math.min(...edges)
 if(least<-.01)add('Issue','Bleed','BleedBox does not contain the finished boundary.')
 else if(least+.01<cfg.bleed)add('Review','Bleed','Below '+cfg.bleed+' mm. Left / bottom / right / top: '+edges.map(n=>n.toFixed(2)).join(' / ')+' mm.')
 if(!contains(crop,bleed))add('Review','Crop','CropBox hides part of BleedBox.')
 }
 if(cut){
 const size=[cut[2]-cut[0],cut[3]-cut[1]].map(n=>n*unit)
 if(o.getInheritable('Rotate').asNumber()%180)size.reverse()
 if(!cfg.first)cfg.first=size
 else if(size.some((v,i)=>Math.abs(v-cfg.first[i])>.1))add('Review','Size','Finished size differs from first defined size. '+size.map(v=>v.toFixed(2)).join(' × ')+' mm.')
 }
 const seen=new Set(),fontNames=new Set()
 let transparency=o.get('Group','S').asName()==='Transparency'
 function resources(r,depth){
 if(depth>12)throw Error('Resource nesting exceeds 12 levels.')
 r.get('Font').forEach((f,key)=>{
 const name=f.get('BaseFont').asName()||key
 if(f.get('Subtype').asName()==='Type3')return
 const sub=f.get('DescendantFonts').length?f.get('DescendantFonts',0):f
 if(!['FontFile','FontFile2','FontFile3'].some(k=>sub.get('FontDescriptor',k).isStream()))fontNames.add(name)
 })
 r.get('ExtGState').forEach(g=>{
 const mask=g.get('SMask')
 if(['ca','CA'].some(k=>!g.get(k).isNull()&&g.get(k).asNumber()<1)||(!mask.isNull()&&mask.asName()!=='None')||!['','Normal','Compatible'].includes(g.get('BM').asName()))transparency=true
 })
 r.get('XObject').forEach(x=>{
 if(x.get('SMask').isStream()||x.get('SMaskInData').asNumber()>0||x.get('Group','S').asName()==='Transparency')transparency=true
 if(x.get('Subtype').asName()==='Form'&&!seen.has(x.asIndirect())){
 seen.add(x.asIndirect());resources(x.get('Resources'),depth+1)
 }
 })
 }
 resources(o.getInheritable('Resources'),0)

 if(transparency)add(cfg.x1?'Issue':'Info','Transparency',cfg.x1?'Transparency resources found. Flatten live transparency for PDF/X-1a.':'Transparency resources found. Check the blend space and RIP support.')
 if(!o.get('AA').isNull())add('Issue','Actions','Additional page actions present.')
 if(!o.get('PresSteps').isNull()||!o.get('Trans').isNull())add('Review','Presentation','Presentation steps or transitions present.')
 const annotations=p.getAnnotations()
 if(annotations.some(a=>a.getType()==='Redact'))add('Issue','Redaction','Pending marks can expose sensitive content. Use Export redacted PDF first.')
 if(annotations.length)add('Review','Annotations','Review '+annotations.length+' annotations for print visibility.')
 const paints=new Map()
 const used=new Set()
 inspect(p,num,paints,cfg.limit,cfg.ppi,used)
 for(const name of fontNames){
 if(used.has(name))add('Issue','Font',name+' appears in page text without an embedded font program. Embed at source.')
 else add('Info','Font resource',name+' is unembedded. Usage could not be confirmed by name.')
 }
 let rgb=0,over=0,shade=0,op=0
 let richText=0,rgbBlack=0,registration=0
 const spots=new Set()
 for(const r of paints.values()){
 if(r.flag?.includes('Registration /All')||r.flag?.includes('Four-colour 400%'))registration+=r.count
 if(r.kind.startsWith('Text')&&r.flag?.includes('Rich black'))richText+=r.count
 if(r.flag?.includes('RGB black text'))rgbBlack+=r.count
 if(r.type==='RGB')rgb+=r.count
 if(r.kind==='Shading')shade+=r.count
 if(r.type==='Overprint')op++
 if(r.type==='Spot / DeviceN')spots.add(r.name)
 if(r.low)add('Review','Image',r.count+' placement(s) at '+r.detail+' below '+cfg.ppi+' ppi. Check original resolution.')
 if(r.flag?.includes('Over '))over+=r.count
 }
 if(richText)add('Review','Rich black text',richText+' text operations use 100% K plus process colour. Check fine lettering for misregistration.')
 if(rgbBlack)add('Review','RGB black text',rgbBlack+' text operations use RGB black. Confirm K-only conversion for fine type.')
 if(registration)add('Review','Registration ink',registration+' operations use /All or 400% CMYK. Verify that these are intended printer marks.')
 if(rgb)add(cfg.x1?'Issue':'Review','RGB',rgb+' RGB paint operations. '+(cfg.x1?'Convert to the intended CMYK space.':'Check source profiles and colour management.'))
 if(over)add('Review','Ink',over+' CMYK paint operations above '+cfg.limit+'%. Run rendered ink coverage.')
 if(shade)add('Review','Shading','Gradient colours require separate inspection.')
 if(op)add('Review','Overprint','Enabled overprint settings found. Confirm object usage on the production RIP.')
 for(const name of spots)add('Info','Spot ink',name)
}
export function csvReport(findings,summary){
 const cell=x=>{
 let s=String(x)
 if(/^[\s]*[=+@-]/.test(s))s="'"+s
 return '"'+s.replaceAll('"','""')+'"'
 }
 return '\ufeff'+[['Page','Priority','Check','Finding','Settings'],...findings.map(row=>[...row,summary])].map(row=>row.map(cell).join(',')).join('\r\n')
}
export function reportPDF(findings,title,summary){
 const out=new M.PDFDocument()
 try{
 const font=out.addObject({Type:'Font',Subtype:'Type1',BaseFont:'Helvetica',Encoding:'WinAnsiEncoding'})
 const clean=s=>String(s).replaceAll('×','x').replaceAll('·','-').normalize('NFKD').replace(/[^ -~]/g,'?').replace(/[()\\]/g,'\\$&')
 const lines=[]
 for(const [page,level,kind,msg] of findings){
 const line=(typeof page==='number'?'Page '+page:page)+'   /   '+level+'   /   '+kind+'   /   '+msg
 const wrapped=line.match(/.{1,78}(?:\s|$)|.{1,78}/g)||[]
 wrapped.forEach((s,i)=>lines.push([level,(i?'     ':'')+s]))
 lines.push(['',''])
 }
 if(!lines.length)lines.push(['Info','No findings in the selected checks.'])
 for(let offset=0;offset<lines.length;offset+=43){
 let stream='0.07 0.16 0.29 rg 0 737 595 105 re f\n'
 function line(y,s,size,colour){stream+=colour+' rg BT /F '+size+' Tf 32 '+y+' Td ('+clean(s)+') Tj ET\n'}
 line(800,'Omega Press   /   Preflight review',19,'1 1 1')
 line(776,title.slice(0,65),11,'1 1 1')
 line(752,summary,10,'.76 .87 1')
 lines.slice(offset,offset+43).forEach(([level,text],i)=>line(712-i*15,text,10,level==='Issue'?'.66 .11 .1':'.1 .2 .3'))
 line(36,'Preparation checks only. Verify PDF/X with a dedicated validator. See CSV for Unicode names.',9,'.3 .35 .4')
 line(19,'Report page '+(1+offset/43),9,'.3 .35 .4')
 out.insertPage(-1,out.addPage([0,0,595,842],0,{Font:{F:font}},stream))
 }
 const b=out.saveToBuffer('compress')
 try{return b.asUint8Array().slice()}finally{b.destroy()}
 }finally{out.destroy()}
}
