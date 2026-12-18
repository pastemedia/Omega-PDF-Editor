// Run manually with a destination on a volume with 5 GB free.
import {exportTIFF} from '../tiff.js'
import * as M from 'mupdf'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const doc=new M.PDFDocument()
doc.insertPage(-1,doc.addPage([0,0,110,10],0,{},'1 0 0 rg 0 0 55 10 re f 0 0 1 rg 55 0 55 10 re f'))
let file
const sink={
 async begin(){file=await fs.open(process.argv[2],'wx');return true},
 async write(bytes){await file.writeFile(bytes)},
 async finish(header,big){assert(big);await file.write(header,0,16,0);await file.close()},
 async abort(){await file.close()}
}
await exportTIFF(doc,[0],'large',100,null,()=>{},{size:{width:1320,height:120,fit:'stretch'},compressed:false,sink})
doc.destroy()
