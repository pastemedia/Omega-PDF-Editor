// Exercise detached PDF signing with a temporary OpenSSL provider.
import {execFileSync as run} from 'node:child_process'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import * as M from '../node_modules/mupdf/dist/mupdf.js'
import {signWindows} from '../review.js'
import {verifyFile} from '../verification.js'
const cwd=mkdtempSync(tmpdir()+'/omega-dsc-')
try{
 run('openssl','req -x509 -newkey rsa:2048 -nodes -subj /CN=OmegaTest -keyout key.pem -out test.pem -days 1'.split(' '),{cwd,stdio:'ignore'})
 const doc=new M.PDFDocument()
 doc.insertPage(-1,doc.addPage([0,0,300,300],0,{},''))
 const pdf=await signWindows(doc,'test',(op,id,input)=>{
  assert.equal(op,'sign')
  return run('openssl','cms -sign -binary -md sha256 -signer test.pem -inkey key.pem -outform DER'.split(' '),{cwd,input})
 })
 const signer=await verifyFile(pdf)
 assert.equal(signer.name,'OmegaTest')
 assert(signer.der.byteLength>0)
 writeFileSync(cwd+'/out.pdf',pdf)
 const result=run('pdfsig',['out.pdf'],{cwd,encoding:'utf8'})
 console.log(result)
 assert.match(result,/Signature is Valid/i)
 const edited=pdf.slice();edited[7]=edited[7]===54?55:54
 await assert.rejects(verifyFile(edited))
 await assert.rejects(verifyFile(new Uint8Array([...pdf,32])))
 doc.destroy()
}finally{rmSync(cwd,{recursive:true,force:true})}
