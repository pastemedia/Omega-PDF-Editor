// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'
export async function verifyFile(bytes){
 const d=M.Document.openDocument(bytes,'application/pdf')
 try{
 if(d.needsPassword())throw Error('Encrypted files are unsupported.')
 const signatures=[]
 const fields=d.getTrailer().get('Root','AcroForm','Fields')
 const visit=(arr,depth)=>{
 if(depth>12)throw Error('Excessive field nesting.')
 arr.forEach(f=>{
 if(f.get('FT').asName()==='Sig'&&!f.get('V').isNull())signatures.push(f.get('V'))
 if(!f.get('Kids').isNull())visit(f.get('Kids'),depth+1)
 })
 }
 visit(fields,0)
 if(!signatures.length)throw Error('No signed signature field found.')
 if(signatures.length!==1)throw Error('Multiple signatures require an independent validator.')
 const sig=signatures[0],r=sig.get('ByteRange')
 if(!['adbe.pkcs7.detached','ETSI.CAdES.detached'].includes(sig.get('SubFilter').asName()))throw Error('Unsupported signature format.')
 const [a,b,c,e]=[0,1,2,3].map(i=>r.get(i).asNumber())
 if(r.length!==4||a!==0||!(b>0&&c>b&&e>0&&c+e===bytes.length))throw Error('Signature does not cover the complete current file.')
 const hex=new TextDecoder().decode(bytes.slice(b,c))
 if(!/^<[a-f0-9\s]+>$/i.test(hex)||! /\/Contents\s*$/.test(new TextDecoder().decode(bytes.slice(Math.max(0,b-64),b))))throw Error('Unexpected signature placeholder.')
 const body=hex.slice(1,-1).replace(/\s/g,''),encoded=sig.get('Contents').asByteString().slice()
 if(body.length!==2*encoded.length||encoded.some((v,i)=>v!==parseInt(body.slice(i*2,i*2+2),16)))throw Error('Signature contents differ from the excluded bytes.')
 const data=new Uint8Array(b+e);data.set(bytes.subarray(0,b));data.set(bytes.subarray(c),b)
 const {checkCMS}=await import('./signing/check.js')
 return await checkCMS(data,encoded)
 }finally{d.destroy()}
}
