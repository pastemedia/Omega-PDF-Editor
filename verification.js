// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
export async function verifyFile(bytes){
 const d=M.Document.openDocument(bytes,'application/pdf')
 try{
 if(d.needsPassword())throw Error('Encrypted files are unsupported.')
 const signatures=[]
 const fields=d.getTrailer().get('Root','AcroForm','Fields')
 const visit=(arr,depth,inheritedFT='')=>{
 if(arr.isNull()||!arr.isArray())return
 if(depth>12)throw Error('Excessive field nesting.')
 arr.forEach(f=>{
 const ft=f.get('FT').isNull()?inheritedFT:f.get('FT').asName()
 if(ft==='Sig'&&!f.get('V').isNull())signatures.push(f.get('V'))
 if(!f.get('Kids').isNull())visit(f.get('Kids'),depth+1,ft)
 })
 }
 visit(fields,0)
 if(!signatures.length)throw Error('No signed signature field found.')
 if(signatures.length!==1)throw Error('Found '+signatures.length+' signatures. Multiple signatures require an independent validator.')
 const sig=signatures[0],r=sig.get('ByteRange')
 if(!['adbe.pkcs7.detached','ETSI.CAdES.detached'].includes(sig.get('SubFilter').asName()))throw Error('Unsupported signature format.')
 if(r.isNull()||r.length!==4)throw Error('Invalid signature ByteRange.')
 const [a,b,c,e]=[0,1,2,3].map(i=>r.get(i).asNumber())
 if(![a,b,c,e].every(Number.isInteger)||a!==0||!(b>0&&c>b&&e>0&&c+e===bytes.length))throw Error('Signature does not cover the complete current file.')
 const dec=new TextDecoder()
 const hex=dec.decode(bytes.subarray(b,c))
 if(!/^<[a-f0-9\s]+>$/i.test(hex)||!/\/Contents\s*$/.test(dec.decode(bytes.subarray(Math.max(0,b-64),b))))throw Error('Unexpected signature placeholder.')
 const body=hex.slice(1,-1).replace(/\s/g,''),encoded=sig.get('Contents').asByteString().slice()
 if(body.length!==2*encoded.length)throw Error('Signature contents differ from the excluded bytes.')
 for(let i=0;i<encoded.length;i++){
 const hi=body.charCodeAt(i*2),lo=body.charCodeAt(i*2+1)
 const nib=ch=>ch>=48&&ch<=57?ch-48:(ch>=65&&ch<=70?ch-55:(ch>=97&&ch<=102?ch-87:-1))
 const v=(nib(hi)<<4)|nib(lo)
 if(v!==encoded[i])throw Error('Signature contents differ from the excluded bytes.')
 }
 const data=new Uint8Array(b+e);data.set(bytes.subarray(0,b));data.set(bytes.subarray(c),b)
 const {checkCMS}=await import('./signing/check.js')
 return await checkCMS(data,encoded)
 }finally{d.destroy()}
}
