import assert from 'node:assert/strict'
import {compare67,ticket67} from '../planning67.js'
import * as M from '../node_modules/mupdf/dist/mupdf.js'
const front=[{i:0,x:12},{i:1,x:62}],back=[{i:2,x:12}]
const p={W:210,H:297,bins:[front,back,[...front].reverse(),back],methods:['Digital','Offset'],duplex:true,sheetCount:2,cost:6,count:4,usage:80}
const rates={click:10,setup:5,press:1000,extra:1}
const [o,d]=compare67([p],rates)
assert.equal(o.quote.method,'Offset')
assert.deepEqual(o.quote.runs,[[1,2]])
assert.equal(o.quote.total,9+10+6)
assert.equal(d.quote.total,46)
assert.equal(d.quote.waste,20)
assert.equal(compare67([{...p,bins:[front,back,front,[{i:3,x:12}]]}],rates)[0].quote.forms,4)
assert.throws(()=>compare67([p],{...rates,extra:0.1}))
assert.throws(()=>compare67([{...p,methods:[]}],rates))
assert.equal(compare67([p,{...p,W:215,cost:2}],rates)[0].W,215)
const bytes=ticket67('Sample (test).pdf',o,{quantities:Array(90).fill(1),pair54:'split',flip54:'long',margin:5,gap:2,bleed:1})
const doc=M.Document.openDocument(bytes,'application/pdf')
assert.equal(doc.countPages(),3)
doc.destroy()
console.log('Press ranking, duplex forms, rates and paginated job ticket passed')
