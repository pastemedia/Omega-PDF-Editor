// SPDX-License-Identifier: AGPL-3.0-or-later
// Validate tag boundaries before passing the ICC file to the colour engine.
export function describeICC(bytes){
 if(bytes.length<132)throw Error('Incomplete ICC header.')
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const u=i=>view.getUint32(i),sig=i=>String.fromCharCode(...bytes.subarray(i,i+4))
 const count=u(128),end=132+12*count
 if(u(0)!==bytes.length||!count||end>bytes.length||sig(36)!=='acsp'||sig(12)!=='prtr'||sig(16)!=='CMYK'||!['XYZ ','Lab '].includes(sig(20)))throw Error('Choose a CMYK printer ICC with a valid header and tag table.')
 let description=''
 for(let i=132;i<end;i+=12){
  const at=u(i+4),len=u(i+8)
  if(at<end||len<8||at+len>bytes.length)throw Error('Invalid ICC tag bounds.')
  if(sig(i)!=='desc')continue
  if(sig(at)==='desc'&&len>=12){
   const size=Math.min(256,u(at+8),len-12)
   description=new TextDecoder().decode(bytes.subarray(at+12,at+12+size))
  }else if(sig(at)==='mluc'&&len>=28&&u(at+8)){
   const start=u(at+24),size=u(at+20)
   if(start+size<=len)description=new TextDecoder('utf-16be').decode(bytes.subarray(at+start,at+start+Math.min(size,512)))
  }
 }
 const intent=['Perceptual','Relative colorimetric','Saturation','Absolute colorimetric'][u(64)]
 if(!intent)throw Error('Invalid ICC rendering intent.')
 return {description:description.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'').trim(),version:bytes[8]+'.'+(bytes[9]>>4),pcs:sig(20).trim(),intent}
}
