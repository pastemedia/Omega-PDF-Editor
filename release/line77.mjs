import * as M from 'mupdf'
import {canvasModel} from '../canvas42.js'
import {includeLines,replaceLine} from '../line77.js'
import assert from 'node:assert/strict'
const d=new M.PDFDocument()
const font=d.addObject({Type:'Font',Subtype:'Type1',BaseFont:'Helvetica',Encoding:'WinAnsiEncoding'})
d.insertPage(-1,d.addPage([0,0,400,400],0,{Font:{F1:font}},'0 0 1 rg 10 10 20 20 re f BT /F1 18 Tf 60 270 Td (Repeat) Tj 0 -30 Td (Repeat) Tj ET'))
const p=d.loadPage(0),model=canvasModel(d,0,p)
includeLines(p,model)
const items=model.hits.filter(i=>i.substitute)
assert.equal(items.length,2)
p.destroy()
replaceLine(d,0,items[1].line,'Edited text')
const b=d.saveToBuffer('compress'),copy=M.Document.openDocument(b,'application/pdf')
const q=copy.loadPage(0),st=q.toStructuredText('')
console.log(st.asText())
assert.equal(st.asText().match(/Repeat/g)?.length,1)
assert.match(st.asText(),/Edited text/)
assert.equal(q.getObject().get('Resources','Font','F1').isNull(),false)
st.destroy();q.destroy();copy.destroy();b.destroy();d.destroy()
