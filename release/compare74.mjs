import * as M from 'mupdf'
import {comparePDFs,diffHighlightPDF} from '../prepress_extra.js'
import assert from 'node:assert/strict'
function make(w,h,content=''){
 const d=new M.PDFDocument()
 d.insertPage(-1,d.addPage([0,0,w,h],0,{},content))
 return d
}
const a=make(600,700),b=make(600,700,'0 g 10 10 1 1 re f')
const times=[]
for(let i=0;i<6;i++){
 const start=performance.now()
 const report=comparePDFs(a,b)
 if(!i)console.log(report.pages[0])
 else times.push(performance.now()-start)
}
console.log('median ms',times.sort((a,b)=>a-b)[2])
assert.equal(comparePDFs(a,b).changedPages,1)
const c=make(12000,9000,'0 g 10000 2000 500 500 re f')
const out=M.Document.openDocument(diffHighlightPDF(a,c),'application/pdf')
const page=out.loadPage(0)
assert.deepEqual(page.getBounds(),[0,0,12000,9000])
assert.equal(comparePDFs(a,c).pages[0].sizeChanged,true)
page.destroy();out.destroy();a.destroy();b.destroy();c.destroy()
const first=make(144,144),second=make(144,144)
second.insertPage(-1,second.addPage([0,0,150,100],0,{},''))
for(const [left,right,label] of [[first,second,'added'],[second,first,'removed']]){
 const report=comparePDFs(left,right)
 assert.equal(report.changedPages,1)
 assert.equal(report.pages[1].status,label)
 const pdf=M.Document.openDocument(diffHighlightPDF(left,right),'application/pdf')
 assert.equal(pdf.countPages(),2)
 pdf.destroy()
}
first.destroy();second.destroy()
