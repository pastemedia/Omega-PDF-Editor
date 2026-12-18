// SPDX-License-Identifier: AGPL-3.0-or-later
// Reverse only unambiguous one-character mappings. No font substitution.
const hex=(v,width)=>v.toString(16).toUpperCase().padStart(width,'0')
function bytes(token){
 if(token[0]==='<'){
 const s=token.slice(1,-1).replace(/\s/g,'').toUpperCase()
 return s.length%2?s+'0':s
 }
 if(token[0]!=='(')return null
 const s=token.slice(1,-1).replace(/\r\n?/g,'\n').replace(/\\([0-7]{1,3}|[\s\S])/g,(_,x)=>{
 if(/^[0-7]/.test(x))return String.fromCharCode(parseInt(x,8)&255)
 return ({n:'\n',r:'\r',t:'\t',b:'\b',f:'\f','\n':''})[x]??x
 })
 return Array.from(s,c=>hex(c.charCodeAt(0),2)).join('')
}
function cmap(stream,width){
 const buf=stream.readStream()
 let s
 try{if(buf.length>4000000)return null;s=new TextDecoder().decode(buf.asUint8Array()).replace(/%[^\n\r]*/g,'')}finally{buf.destroy()}
 if(/usecmap/.test(s))return null
 const map=new Map()
 let budget=131072
 for(const match of s.matchAll(/beginbf(char|range)\b([\s\S]*?)endbf\1/g)){
 const tokens=match[2].match(/<[\da-fA-F]+>|\[|\]/g)||[]
 let i=0
 const read=()=>tokens[i++]?.slice(1,-1)
 while(i<tokens.length){
 const first=read(),last=match[1]==='char'?first:read()
 if(first?.length!==width||last?.length!==width)return null
 const start=parseInt(first,16),end=parseInt(last,16)
 if(start>end||(budget-=end-start+1)<0)return null
 const array=tokens[i]==='['
 if(array)i++
 const dest=array?null:read()
 for(let k=start;k<=end;k++){
 const v=array?read():dest
 if(!v)return null
 if(v.length!==4)continue
 const u=parseInt(v,16)+(array?0:k-start)
 if(u<32||u>65533||u>=0xd800&&u<=0xdfff)continue
 map.set(hex(k,width),String.fromCharCode(u))
 }
 if(array&&tokens[i++]!==']')return null
 }
 }
 return map
}
export function codec(font){
 const type=font.get('Subtype').asName(),base=font.get('BaseFont').asName(),enc=font.get('Encoding')
 const wide=type==='Type0'
 if(wide?enc.asName()!=='Identity-H':!['Type1','TrueType'].includes(type))return null
 const width=wide?4:2,unicode=font.get('ToUnicode')
 let map
 if(unicode.isStream())map=cmap(unicode,width)
 else if(type==='Type1'&&/^(Helvetica|Courier|Times)(-|$)/.test(base)&&font.get('FontDescriptor').isNull()&&(enc.isNull()||['WinAnsiEncoding','StandardEncoding'].includes(enc.asName()))){
 map=new Map(Array.from({length:95},(_,i)=>[hex(i+32,2),String.fromCharCode(i+32)]))
 }
 if(!map?.size)return null
 const reverse=new Map()
 for(const [code,ch] of map)reverse.set(ch,reverse.has(ch)?null:code)
 return {base,width,map,reverse}
}
export function decodeRun(c,args,op){
 if(!c)return null
 const parts=op==='TJ'?args.slice(1,-1):args
 if(!parts.length)return null
 let value=''
 const layout=[]
 for(const {v} of parts){
 const data=bytes(v)
 if(data===null){
 if(op!=='TJ'||!Number.isFinite(Number(v)))return null
 layout.push(v);continue
 }
 if(data.length%c.width)return null
 const count=data.length/c.width
 for(let j=0;j<data.length;j+=c.width){
 const k=data.slice(j,j+c.width),ch=c.map.get(k)
 if(!ch||c.reverse.get(ch)!==k)return null
 value+=ch
 }
 layout.push(count)
 }
 return value.trim()?{value,layout,codec:c}:null
}
export function encodeRun(item,text){
 if(!text.length)throw Error('Enter replacement text or select Remove object.')
 const missing=[...new Set(Array.from(text).filter(ch=>!item.codec.reverse.get(ch)))]
 if(missing.length)throw Error('Unavailable in this font map: '+missing.slice(0,10).join(' ') +'. No change applied.')
 const data=Array.from(text,ch=>item.codec.reverse.get(ch))
 if(item.op==='Tj')return '<'+data.join('')+'> Tj'
 const chunks=item.layout.filter(n=>typeof n==='number')
 if(chunks.length>1&&text.length!==item.value.length)throw Error('Keep the same character count for this spaced run to preserve kerning.')
 let at=0
 return '['+item.layout.map(n=>{
 if(typeof n==='string')return n
 const count=chunks.length===1?data.length:n
 const segment=data.slice(at,at+count);at+=count
 return '<'+segment.join('')+'>'
 }).join(' ')+'] TJ'
}
