// SPDX-License-Identifier: AGPL-3.0-or-later
// Download on explicit request. No ECI profile data is distributed with Omega.
const {createHash}=require('node:crypto')
const {inflateRawSync}=require('node:zlib')
const sources={
 51:['pso-coated_v3',0,'5c8ed32d40949c2e8b84a03642ca7aadc4e3f153237cf439d3cdddffffd4ed95','c30ad2c01e8f93135ec7682c535e0a81bc2d177c301e196376c5f5838b5c8e86'],
 52:['pso-uncoated_v3_fogra52',70,'644cabd621faa6f92c81f5596cd60f8360a7cb520b0061454c8d17e6b94cf08a','7c39f74fbede1e8c85f8fbb9df7d359aea638b9b68dd0854fdd3ba386e3a02c0']
}
const digest=data=>createHash('sha256').update(data).digest('hex')
async function reference(code,request=fetch){
 if(![51,52].includes(code))throw Error('Unknown reference condition.')
 const [name,at,zipHash,iccHash]=sources[code]
 const response=await request('https://eci.org/lib/exe/'+name+'.zip',{signal:AbortSignal.timeout(30000),redirect:'error'})
 if(!response.ok)throw Error('ECI returned '+response.status)
 const chunks=[]
 let size=0
 for await(const chunk of response.body){
  size+=chunk.length
  if(size>4*1024*1024)throw Error('Unexpected archive size.')
  chunks.push(chunk)
 }
 const zip=Buffer.concat(chunks)
 if(digest(zip)!==zipHash)throw Error('ECI archive changed. Check the current release before importing manually.')
 const start=at+30+zip.readUInt16LE(at+26)+zip.readUInt16LE(at+28)
 const bytes=inflateRawSync(zip.subarray(start),{maxOutputLength:4*1024*1024})
 if(digest(bytes)!==iccHash)throw Error('ICC verification failed.')
 return bytes
}
module.exports={reference}
