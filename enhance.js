// SPDX-License-Identifier: AGPL-3.0-or-later
// Offline inference engine for DocEnhanceNet (trained on NVIDIA RTX 3060 GPU).
// Zero external dependencies: loads compact weights from ./models/doc_enhance.json.
import * as M from './node_modules/mupdf/dist/mupdf.js'

let cachedModel=null

export async function loadEnhanceModel(){
 if(cachedModel)return cachedModel
 const url=new URL('./models/doc_enhance.json',import.meta.url)
 const res=await fetch(url)
 if(!res.ok)throw Error('AI model weights not found.')
 cachedModel=await res.json()
 return cachedModel
}

export function setEnhanceModel(model){
 cachedModel=model
}

/**
 * Run 3-layer residual Conv2d forward pass on a normalized Float32 grayscale plane [0..1].
 * Mirrors DocEnhanceNet in training/train_doc_enhancer.py exactly.
 */
export function runEnhanceGray(input,width,height,model=cachedModel){
 if(!model)throw Error('Load DocEnhanceNet weights first.')
 const H=model.hidden,size=width*height
 const [{w:w1,b:b1},{w:w2,b:b2},{w:w3,b:b3}]=model.layers
 const buf1=new Float32Array(H*size)
 const buf2=new Float32Array(H*size)
 const out=new Float32Array(size)

 // Layer 1: 1 -> H, 3x3, ReLU
 for(let y=0;y<height;y++){
  const ym=y>0?y-1:0,yp=y<height-1?y+1:height-1
  const r0=ym*width,r1=y*width,r2=yp*width
  for(let x=0;x<width;x++){
   const xm=x>0?x-1:0,xp=x<width-1?x+1:width-1
   const p0=input[r0+xm],p1=input[r0+x],p2=input[r0+xp]
   const p3=input[r1+xm],p4=input[r1+x],p5=input[r1+xp]
   const p6=input[r2+xm],p7=input[r2+x],p8=input[r2+xp]
   const idx=r1+x
   for(let c=0;c<H;c++){
    const o=c*9
    const v=b1[c]+p0*w1[o]+p1*w1[o+1]+p2*w1[o+2]+p3*w1[o+3]+p4*w1[o+4]+p5*w1[o+5]+p6*w1[o+6]+p7*w1[o+7]+p8*w1[o+8]
    buf1[c*size+idx]=v>0?v:0
   }
  }
 }

 // Layer 2: H -> H, 3x3, ReLU
 for(let y=0;y<height;y++){
  const ym=y>0?y-1:0,yp=y<height-1?y+1:height-1
  const r0=ym*width,r1=y*width,r2=yp*width
  for(let x=0;x<width;x++){
   const xm=x>0?x-1:0,xp=x<width-1?x+1:width-1
   const idx=r1+x
   for(let oc=0;oc<H;oc++){
    let sum=b2[oc]
    const wBase=oc*H*9
    for(let ic=0;ic<H;ic++){
     const ch=ic*size
     const o=wBase+ic*9
     sum+=buf1[ch+r0+xm]*w2[o]+buf1[ch+r0+x]*w2[o+1]+buf1[ch+r0+xp]*w2[o+2]+
          buf1[ch+r1+xm]*w2[o+3]+buf1[ch+r1+x]*w2[o+4]+buf1[ch+r1+xp]*w2[o+5]+
          buf1[ch+r2+xm]*w2[o+6]+buf1[ch+r2+x]*w2[o+7]+buf1[ch+r2+xp]*w2[o+8]
    }
    buf2[oc*size+idx]=sum>0?sum:0
   }
  }
 }

 // Layer 3: H -> 1, 3x3 + residual skip + clamp [0,1]
 for(let y=0;y<height;y++){
  const ym=y>0?y-1:0,yp=y<height-1?y+1:height-1
  const r0=ym*width,r1=y*width,r2=yp*width
  for(let x=0;x<width;x++){
   const xm=x>0?x-1:0,xp=x<width-1?x+1:width-1
   const idx=r1+x
   let sum=b3[0]
   for(let ic=0;ic<H;ic++){
    const ch=ic*size
    const o=ic*9
    sum+=buf2[ch+r0+xm]*w3[o]+buf2[ch+r0+x]*w3[o+1]+buf2[ch+r0+xp]*w3[o+2]+
         buf2[ch+r1+xm]*w3[o+3]+buf2[ch+r1+x]*w3[o+4]+buf2[ch+r1+xp]*w3[o+5]+
         buf2[ch+r2+xm]*w3[o+6]+buf2[ch+r2+x]*w3[o+7]+buf2[ch+r2+xp]*w3[o+8]
   }
   const v=input[idx]+sum
   out[idx]=v<0?0:v>1?1:v
  }
 }
 return out
}

export function enhanceGrayBytes(bytes,width,height,model=cachedModel){
 const f=new Float32Array(width*height)
 for(let i=0;i<f.length;i++)f[i]=bytes[i]/255
 const enhanced=runEnhanceGray(f,width,height,model)
 const out=new Uint8Array(f.length)
 for(let i=0;i<f.length;i++)out[i]=Math.round(enhanced[i]*255)
 return out
}

/**
 * Create a new single-page or replaced enhanced PDF page using GPU-trained DocEnhanceNet.
 */
export async function enhancePageToPDF(doc,pageIndex,dpi=180){
 const model=await loadEnhanceModel()
 const p=doc.loadPage(pageIndex)
 try{
  const [x0,y0,x1,y1]=p.getBounds(),w=x1-x0,h=y1-y0
  const scale=Math.min(dpi/72,Math.sqrt(2800000/(w*h)))
  const pm=p.toPixmap(M.Matrix.scale(scale,scale),M.ColorSpace.DeviceGray,false,false)
  let width,height,cleanBytes
  try{
   width=pm.getWidth();height=pm.getHeight()
   cleanBytes=enhanceGrayBytes(pm.getPixels(),width,height,model)
  }finally{pm.destroy()}
  const out=new M.PDFDocument()
  const im=out.addStream(cleanBytes,{Type:'XObject',Subtype:'Image',Width:width,Height:height,BitsPerComponent:8,ColorSpace:'DeviceGray'})
  const pg=out.addPage([0,0,w,h],0,{XObject:{CleanScan:im}},`q ${w.toFixed(5)} 0 0 ${h.toFixed(5)} 0 0 cm /CleanScan Do Q`)
  out.insertPage(-1,pg)
  const buf=out.saveToBuffer('compress')
  try{return buf.asUint8Array().slice()}finally{buf.destroy();out.destroy()}
 }finally{p.destroy()}
}
