import {condition,machines} from '../media41.js'
import {reference} from '../eci.cjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
for(let i=0;i<machines.length;i++){
 for(let j=0;j<=machines[i][1].length;j++){
  const expected=[1,2].includes(i)?(j<2?51:j===2?52:null):null
  assert.equal(condition(i,j).ref,expected)
 }
}
await assert.rejects(reference(53))
await assert.rejects(reference(51,async()=>({ok:true,body:[Buffer.alloc(100)]})),/archive changed/)
if(process.argv[2])for(const code of [51,52]){
 const data=await reference(code,async url=>({ok:true,body:fs.createReadStream(process.argv[2]+'/'+url.split('/').pop())}))
 assert.equal(data.toString('ascii',16,20),'CMYK')
}
console.log('Media reference selection and download safeguards passed.')
