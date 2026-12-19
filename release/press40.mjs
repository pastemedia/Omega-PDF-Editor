import * as M from '../node_modules/mupdf/dist/mupdf.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {profile,embeddedProfile,outputIntents} from '../proof.js'
import {comparePress,pressChecks,assignTarget} from '../pressroom.js'
const path=process.argv[2]||'/usr/share/color/icc/ghostscript/default_cmyk.icc'
const icc=profile(new Uint8Array(fs.readFileSync(path)),'test.icc')
console.log(icc.info)
const broken=icc.bytes.slice()
broken.fill(255,136,140)
assert.throws(()=>profile(broken,'bad'),/bounds/)
const src=new M.PDFDocument()
src.insertPage(-1,src.addPage([0,0,300,200],0,{},'1 1 1 1 k 0 0 150 200 re f 1 0 0 rg 150 0 150 200 re f'))
src.findPage(0).put('TrimBox',[10,10,290,190])
const bytes=assignTarget(src,icc)
const d=M.Document.openDocument(bytes,'application/pdf')
assert.equal(outputIntents(d).length,1)
const target=embeddedProfile(d,0)
assert.deepEqual(target.bytes,icc.bytes)
assert.equal(d.findPage(0).get('TrimBox',0).asNumber(),10)
assert.match(d.findPage(0).get('Contents').readStream().asString(),/1 0 0 rg/)
const pair=comparePress(d,0,target)
assert.equal(pair.ink.length,pair.width*pair.height*4)
const cfg={limit:220,ppi:300,dpi:72,bleed:3,x1:false}
const rows=await pressChecks(d,target,cfg,()=>true)
console.log(rows.filter(r=>r[2].includes('ink')||r[2].includes('Incomplete')))
assert(rows.some(r=>r[2]==='ICC comparison'&&r[1]==='Info'))
assert(rows.some(r=>r[2]==='Rendered ink'&&r[1]==='Issue'))
assert.equal(await pressChecks(d,target,cfg,()=>false),null)
target.space.destroy();icc.space.destroy();d.destroy();src.destroy()
