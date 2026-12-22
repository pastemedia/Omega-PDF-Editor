// SPDX-License-Identifier: AGPL-3.0-or-later
import {fromBER} from 'asn1js'
import {ContentInfo,SignedData} from 'pkijs'
export async function checkCMS(data,encoded){
 const asn=fromBER(encoded)
 if(asn.offset<=0||encoded.subarray(asn.offset).some(b=>b!==0))throw Error('Unexpected signature container.')
 const info=new ContentInfo({schema:asn.result})
 if(info.contentType!=='1.2.840.113549.1.7.2')throw Error('Unsupported signature container.')
 const cms=new SignedData({schema:info.content})
 if(cms.signerInfos.length!==1||cms.encapContentInfo.eContent)throw Error('Expected one detached signer.')
 const exact=(data.byteOffset===0&&data.byteLength===data.buffer.byteLength)?data.buffer:data.slice().buffer
 const result=await cms.verify({signer:0,data:exact,checkChain:false,extendedMode:true})
 if(!result.signatureVerified)throw Error('Signature mismatch.')
 const cert=result.signerCertificate
 if(!cert)throw Error('Missing signer certificate.')
 const raw=cert.toSchema().toBER(false)
 const hash=await crypto.subtle.digest('SHA-256',raw)
 const fingerprint=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase()
 const cn=field=>field.typesAndValues.find(x=>x.type==='2.5.4.3')?.value.valueBlock.value||'Unnamed'
 const from=cert.notBefore.value,to=cert.notAfter.value,now=new Date()
 return {der:new Uint8Array(raw),extra:(cms.certificates||[]).filter(c=>c!==cert&&c.subject).map(c=>new Uint8Array(c.toSchema().toBER(false))),name:cn(cert.subject),issuer:cn(cert.issuer),fingerprint,from:from.toISOString(),to:to.toISOString(),current:now>=from&&now<=to}
}
