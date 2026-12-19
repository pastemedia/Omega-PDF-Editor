// SPDX-License-Identifier: AGPL-3.0-or-later
const sheets=['Premium coated · gloss','Premium coated · matte / silk','White wood-free uncoated','Textured / cream','Recycled','Newsprint','Coated board','Uncoated board','Adhesive paper']
const vinyl=['Vinyl · gloss','Vinyl · matte','Clear film','One-way vision','Canvas','Backlit film','Photo paper','Wallpaper']
const other='Other / custom'
export const machines=[
 ['Manual profile',[],0,''],
 ['Heidelberg SM102 · offset colour',sheets,0,'Match ink set, plate curves, screening and paper white. Check a measured press sheet under D50.'],
 ['Other offset colour press',sheets,0,'Check press curves, screening, ink set and paper white before adopting a reference.'],
 ['Konica Minolta · digital colour',[...sheets.slice(0,5),...sheets.slice(6),'Synthetic film','Transparency'],2,'Use the calibrated controller profile for this tray stock, coating, weight and screen. Avoid a second conversion in the RIP.'],
 ['Solvent flex',['Frontlit flex','Backlit flex','Blockout flex','Mesh',...vinyl],3,'Use the RIP profile for the printer, solvent ink, media lot, passes, resolution and heat. Check backlit work illuminated.'],
 ['Eco-solvent',[...vinyl,'Frontlit flex','Backlit flex','Heat transfer film'],3,'Match RIP ink limits, passes, resolution and heater settings. Verify colour after drying and any lamination.'],
 ['UV · flatbed or roll',['PVC foam board','Acrylic · clear','Acrylic · white','ACP','Glass','Wood','Corrugated board','UV DTF film',...vinyl],3,'Use the profile for this substrate, white underbase, ink order, pass count and curing. White and varnish require RIP channels.'],
 ['Non-woven bags',['White non-woven','Coloured non-woven'],2,'Confirm the printing method. Use measured drawdowns for spot ink. Only load CMYK profiles for a characterised four-colour process.'],
 ['Offset monochrome',['White wood-free uncoated','Newsprint','Coated paper','Recycled'],1,'Use the plate curve for this stock and a single black separation. Check K-only production with your plate operator.'],
 ['Digital monochrome',['White wood-free uncoated','Coated paper','Recycled'],2,'Select the matching paper catalogue and grayscale calibration in the controller. Check toner density and fine text.']
]
export function condition(machine,media){
 const [name,stocks,preset,guide]=machines[machine]
 const stock=stocks[media]||other
 const ref=(machine===1||machine===2)?(media<2?51:media===2?52:null):null
 const mono=machine===8||machine===9
 const advice=ref?(ref===51?'PSO Coated v3 · FOGRA51':'PSO Uncoated v3 · FOGRA52')+' · 300% reference ink limit. Use only if calibrated to this condition.':mono?'Single black process. No CMYK output profile.':machine?'Use a measured machine and media profile.':''
 return {name,stock,ref,mono,preset:ref?0:preset,advice,guide}
}
export function library41(action,item){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('OmegaPressMedia',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('stock',{keyPath:'key'})
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result
   const tx=db.transaction('stock',action==='get'||action==='getAllKeys'?'readonly':'readwrite')
   const store=tx.objectStore('stock')
   const result=action==='getAllKeys'?store.getAllKeys():store[action](item)
   tx.oncomplete=()=>{db.close();resolve(result.result)}
   tx.onabort=()=>{db.close();reject(tx.error||Error('Cannot store setup.'))}
  }
 })
}
