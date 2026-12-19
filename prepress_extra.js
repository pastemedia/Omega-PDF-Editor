// SPDX-License-Identifier: AGPL-3.0-or-later
// Extended Prepress Engines: OCG Layers, PDF Diff, XLSX VDP, Crop-to-Box,
// Split by Bookmark / File Size, Filtered Rotation, Tri-Fold Marks & Multi-File Gang Sheet.
import * as M from './node_modules/mupdf/dist/mupdf.js'
import { unzipSync, strFromU8 } from './archive/browser.js'
import { dutchCutLayout } from './prepress.js'

const PT_PER_MM = 72 / 25.4

function saveBytes(d) {
 const b = d.saveToBuffer('compress')
 try { return b.asUint8Array().slice() } finally { b.destroy() }
}

function boxOf(o, key, fallback = null) {
 const a = o.getInheritable(key)
 if (!a || a.isNull() || a.length !== 4) return fallback
 return [0, 1, 2, 3].map(i => a.get(i).asNumber())
}

function formFromPage(out, map, srcPageObj, bbox) {
 const contents = srcPageObj.get('Contents')
 const buf = new M.Buffer()
 const append = st => {
  if (!st || st.isNull() || !st.isStream()) return
  const d = st.readStream()
  buf.writeBuffer(d); buf.writeByte(10); d.destroy()
 }
 if (contents.isArray()) {
  for (let i = 0; i < contents.length; i++) append(contents.get(i))
 } else append(contents)
 const spec = { Type: 'XObject', Subtype: 'Form', BBox: bbox }
 const res = srcPageObj.getInheritable('Resources')
 if (!res.isNull()) spec.Resources = map.graftObject(res)
 if (!srcPageObj.get('Group').isNull()) spec.Group = map.graftObject(srcPageObj.get('Group'))
 const form = out.addStream(buf, spec)
 buf.destroy()
 return form
}

// ---------------------------------------------------------------------------
// 1. PDF Layers (Optional Content Groups / OCG)
// ---------------------------------------------------------------------------
export function listLayers(doc) {
 const root = doc.getTrailer().get('Root')
 const oc = root.get('OCProperties')
 if (oc.isNull()) return []
 const ocgs = oc.get('OCGs')
 if (ocgs.isNull() || !ocgs.isArray()) return []
 const d = oc.get('D')
 const offSet = new Set()
 const onSet = new Set()
 const collect = (arr, target) => {
  if (!arr || arr.isNull() || !arr.isArray()) return
  for (let i = 0; i < arr.length; i++) {
   const ref = arr.get(i)
   if (!ref.isNull()) target.add(ref.isIndirect() ? ref.asIndirect() : ref.get('Name').asString())
  }
 }
 if (!d.isNull()) {
  collect(d.get('OFF'), offSet)
  collect(d.get('ON'), onSet)
 }
 const baseOff = !d.isNull() && d.get('BaseState').asName() === 'OFF'
 const out = []
 for (let i = 0; i < ocgs.length; i++) {
  const g = ocgs.get(i)
  const key = g.isIndirect() ? g.asIndirect() : g.get('Name').asString()
  const name = g.get('Name').asString() || ('Layer ' + (i + 1))
  const visible = baseOff ? onSet.has(key) : !offSet.has(key)
  out.push({ index: i, name, visible })
 }
 return out
}

export function setLayerVisible(doc, layerIndex, visible) {
 const root = doc.getTrailer().get('Root')
 const oc = root.get('OCProperties')
 if (oc.isNull()) throw Error('This PDF has no optional content layers.')
 const ocgs = oc.get('OCGs')
 if (!ocgs.isArray() || layerIndex < 0 || layerIndex >= ocgs.length) throw Error('Invalid layer index.')
 const target = ocgs.get(layerIndex)
 const targetId = target.isIndirect() ? target.asIndirect() : -1
 if (oc.get('D').isNull()) oc.put('D', doc.newDictionary())
 const d = oc.get('D')
 const rebuild = (key, shouldContain) => {
  const next = doc.newArray()
  const old = d.get(key)
  let found = false
  if (old.isArray()) {
   for (let i = 0; i < old.length; i++) {
    const item = old.get(i)
    const match = targetId >= 0 && item.isIndirect() ? item.asIndirect() === targetId : item.get('Name').asString() === target.get('Name').asString()
    if (match) {
     found = true
     if (shouldContain) next.push(item)
    } else next.push(item)
   }
  }
  if (shouldContain && !found) next.push(target)
  d.put(key, next)
 }
 rebuild('ON', Boolean(visible))
 rebuild('OFF', !visible)
}

export function addLayer(doc, name = 'Proof Layer') {
 const root = doc.getTrailer().get('Root')
 if (root.get('OCProperties').isNull()) {
  const d = doc.newDictionary()
  d.put('ON', doc.newArray())
  d.put('OFF', doc.newArray())
  const oc = doc.newDictionary()
  oc.put('OCGs', doc.newArray())
  oc.put('D', d)
  root.put('OCProperties', oc)
 }
 const oc = root.get('OCProperties')
 const layer = doc.addObject({ Type: 'OCG', Name: doc.newString(name) })
 if (oc.get('OCGs').isNull()) oc.put('OCGs', doc.newArray())
 oc.get('OCGs').push(layer)
 if (oc.get('D').isNull()) oc.put('D', doc.newDictionary())
 const d = oc.get('D')
 if (d.get('ON').isNull()) d.put('ON', doc.newArray())
 d.get('ON').push(layer)
 return oc.get('OCGs').length - 1
}

// ---------------------------------------------------------------------------
// 2. PDF File Comparison (Prepress Inspector Diff)
// ---------------------------------------------------------------------------
export function comparePDFs(docA, docB, dpi = 72) {
 const nA = docA.countPages(), nB = docB.countPages()
 const max = Math.max(nA, nB)
 const pages = []
 for (let i = 0; i < max; i++) {
  if (i >= nA || i >= nB) {
   pages.push({ page: i + 1, status: i >= nA ? 'added' : 'removed', sizeChanged: true, textChanged: true, diffPct: 100 })
   continue
  }
  const pA = docA.loadPage(i), pB = docB.loadPage(i)
  let pmA, pmB, stA, stB
  try {
   const bA = pA.getBounds(), bB = pB.getBounds()
   const wA = bA[2] - bA[0], hA = bA[3] - bA[1]
   const wB = bB[2] - bB[0], hB = bB[3] - bB[1]
   const sizeChanged = Math.abs(wA - wB) > 0.5 || Math.abs(hA - hB) > 0.5
   stA = pA.toStructuredText(''); stB = pB.toStructuredText('')
   const textChanged = stA.asText().trim() !== stB.asText().trim()
   const s = Math.min(dpi / 72, Math.sqrt(450000 / Math.max(1, wA * hA)))
   pmA = pA.toPixmap(M.Matrix.scale(s, s), M.ColorSpace.DeviceRGB, false, false)
   pmB = pB.toPixmap(M.Matrix.scale(s, s), M.ColorSpace.DeviceRGB, false, false)
   const rw = Math.min(pmA.getWidth(), pmB.getWidth())
   const rh = Math.min(pmA.getHeight(), pmB.getHeight())
   const pxA = pmA.getPixels(), pxB = pmB.getPixels()
   let changed = 0
   const total = Math.max(1, rw * rh)
   for (let y = 0; y < rh; y++) {
    for (let x = 0; x < rw; x++) {
     const a = (y * pmA.getWidth() + x) * 3
     const b = (y * pmB.getWidth() + x) * 3
     if (Math.abs(pxA[a] - pxB[b]) + Math.abs(pxA[a + 1] - pxB[b + 1]) + Math.abs(pxA[a + 2] - pxB[b + 2]) > 24) changed++
    }
   }
   const diffPct = +((changed * 100) / total).toFixed(2)
   pages.push({ page: i + 1, status: diffPct > 0 || sizeChanged || textChanged ? 'changed' : 'identical', sizeChanged, textChanged, diffPct })
  } finally {
   stA?.destroy(); stB?.destroy(); pmA?.destroy(); pmB?.destroy(); pA.destroy(); pB.destroy()
  }
 }
 return { pageCountA: nA, pageCountB: nB, changedPages: pages.filter(p => p.status !== 'identical').length, pages }
}

export function diffHighlightPDF(docA, docB, dpi = 72) {
 const n = Math.min(docA.countPages(), docB.countPages())
 const out = new M.PDFDocument()
 try {
  for (let i = 0; i < n; i++) {
   const pA = docA.loadPage(i), pB = docB.loadPage(i)
   let pmA, pmB
   try {
    const [, , w, h] = pA.getBounds()
    const s = Math.min(dpi / 72, Math.sqrt(600000 / Math.max(1, w * h)))
    pmA = pA.toPixmap(M.Matrix.scale(s, s), M.ColorSpace.DeviceRGB, false, false)
    pmB = pB.toPixmap(M.Matrix.scale(s, s), M.ColorSpace.DeviceRGB, false, false)
    const rw = Math.min(pmA.getWidth(), pmB.getWidth()), rh = Math.min(pmA.getHeight(), pmB.getHeight())
    const pxA = pmA.getPixels(), pxB = pmB.getPixels()
    const diff = new Uint8Array(rw * rh * 3)
    for (let y = 0; y < rh; y++) {
     for (let x = 0; x < rw; x++) {
      const a = (y * pmA.getWidth() + x) * 3, b = (y * pmB.getWidth() + x) * 3, o = (y * rw + x) * 3
      const delta = Math.abs(pxA[a] - pxB[b]) + Math.abs(pxA[a + 1] - pxB[b + 1]) + Math.abs(pxA[a + 2] - pxB[b + 2])
      if (delta > 24) {
       diff[o] = 235; diff[o + 1] = 35; diff[o + 2] = 50
      } else {
       const g = Math.round(255 - (255 - Math.round((pxA[a] + pxA[a + 1] + pxA[a + 2]) / 3)) * 0.35)
       diff[o] = diff[o + 1] = diff[o + 2] = g
      }
     }
    }
    const im = out.addStream(diff, { Type: 'XObject', Subtype: 'Image', Width: rw, Height: rh, BitsPerComponent: 8, ColorSpace: 'DeviceRGB' })
    out.insertPage(-1, out.addPage([0, 0, w, h], 0, { XObject: { D: im } }, `q ${w.toFixed(3)} 0 0 ${h.toFixed(3)} 0 0 cm /D Do Q\n`))
   } finally { pmA?.destroy(); pmB?.destroy(); pA.destroy(); pB.destroy() }
  }
  return saveBytes(out)
 } finally { out.destroy() }
}

// ---------------------------------------------------------------------------
// 3. Zero-Dependency Excel .xlsx Parser for VDP (uses bundled fflate unzipSync)
// ---------------------------------------------------------------------------
function xmlDecode(s) {
 return String(s)
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&')
}

function colRefToIndex(ref) {
 const letters = String(ref || '').replace(/[^A-Z]/gi, '').toUpperCase()
 let idx = 0
 for (const ch of letters) idx = idx * 26 + (ch.charCodeAt(0) - 64)
 return Math.max(0, idx - 1)
}

export function parseXLSX(bytes) {
 const files = unzipSync(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))
 const shared = []
 const ssRaw = files['xl/sharedStrings.xml']
 if (ssRaw) {
  const xml = strFromU8(ssRaw)
  for (const si of xml.matchAll(/<si[^>]*>([\s\S]*?)<\/si>/g)) {
   const parts = [...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m => xmlDecode(m[1]))
   shared.push(parts.join(''))
  }
 }
 const sheetKey = Object.keys(files).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k)).sort()[0]
 if (!sheetKey) throw Error('No worksheet found inside .xlsx file.')
 const sheetXml = strFromU8(files[sheetKey])
 const rows = []
 for (const rm of sheetXml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
  const row = []
  for (const cm of rm[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
   const attrs = cm[1], inner = cm[2]
   const rMatch = /\br="([A-Z]+\d+)"/i.exec(attrs)
   const tMatch = /\bt="([^"]+)"/i.exec(attrs)
   const type = tMatch ? tMatch[1] : ''
   let val = ''
   if (type === 'inlineStr') {
    val = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m => xmlDecode(m[1])).join('')
   } else {
    const vMatch = /<v[^>]*>([\s\S]*?)<\/v>/.exec(inner)
    const raw = vMatch ? xmlDecode(vMatch[1]) : ''
    val = type === 's' ? (shared[Number(raw)] ?? '') : raw
   }
   const ci = rMatch ? colRefToIndex(rMatch[1]) : row.length
   row[ci] = val
  }
  if (row.some(x => String(x || '').trim())) rows.push(row.map(x => String(x ?? '')))
 }
 if (rows.length < 2) return { headers: rows[0] || [], records: [] }
 const headers = rows[0]
 const records = rows.slice(1).map(r => Object.fromEntries(headers.map((h, k) => [h, r[k] ?? ''])))
 return { headers, records }
}

export function xlsxToCSV(bytes) {
 const { headers, records } = parseXLSX(bytes)
 const esc = v => {
  const s = String(v ?? '')
  return /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s
 }
 return [headers.map(esc).join(','), ...records.map(r => headers.map(h => esc(r[h])).join(','))].join('\n')
}

// ---------------------------------------------------------------------------
// 4. One-Click Crop to TrimBox / BleedBox / ArtBox
// ---------------------------------------------------------------------------
export function cropToBox(doc, boxName = 'TrimBox', pageIds = null) {
 if (!['TrimBox', 'BleedBox', 'ArtBox', 'CropBox', 'MediaBox'].includes(boxName)) {
  throw Error('Choose TrimBox, BleedBox, ArtBox, CropBox or MediaBox.')
 }
 const ids = pageIds ?? Array.from({ length: doc.countPages() }, (_, i) => i)
 let count = 0
 for (const i of ids) {
  const o = doc.findPage(i)
  const target = boxOf(o, boxName)
  if (!target) continue
  o.put('MediaBox', target)
  o.put('CropBox', target)
  count++
 }
 if (!count) throw Error(`No explicit ${boxName} found on the selected page(s).`)
 return count
}

// ---------------------------------------------------------------------------
// 5. Split PDF by Bookmarks & Split PDF by Target File Size
// ---------------------------------------------------------------------------
export function splitByBookmarks(src, baseName = 'section') {
 const n = src.countPages()
 const starts = new Set([0])
 const outline = src.loadOutline() || []
 for (const item of outline) {
  if (Number.isInteger(item.page) && item.page >= 0 && item.page < n) starts.add(item.page)
 }
 const sorted = [...starts].sort((a, b) => a - b)
 if (sorted.length < 2) throw Error('No top-level bookmark splits found. Add at least two bookmarks first.')
 const parts = []
 for (let k = 0; k < sorted.length; k++) {
  const from = sorted[k], to = k + 1 < sorted.length ? sorted[k + 1] : n
  const out = new M.PDFDocument(), map = out.newGraftMap()
  try {
   for (let i = from; i < to; i++) out.insertPage(-1, map.graftObject(src.findPage(i)))
   parts.push({ name: `${baseName}-part-${String(k + 1).padStart(2, '0')}.pdf`, bytes: saveBytes(out) })
  } finally { map.destroy(); out.destroy() }
 }
 return parts
}

export function splitByFileSize(src, maxBytes = 1024 * 1024, baseName = 'chunk') {
 const n = src.countPages()
 if (!n) return []
 const limit = Math.max(1024, Number(maxBytes) || 1048576)
 const parts = []
 let start = 0, partNo = 1
 while (start < n) {
  let end = start
  let lastGoodBytes = null
  while (end < n) {
   const out = new M.PDFDocument(), map = out.newGraftMap()
   let candidate
   try {
    for (let i = start; i <= end; i++) out.insertPage(-1, map.graftObject(src.findPage(i)))
    candidate = saveBytes(out)
   } finally { map.destroy(); out.destroy() }
   if (candidate.byteLength <= limit || end === start) {
    lastGoodBytes = candidate
    end++
   } else break
  }
  parts.push({ name: `${baseName}-${String(partNo++).padStart(2, '0')}.pdf`, bytes: lastGoodBytes })
  start = end
 }
 return parts
}

// ---------------------------------------------------------------------------
// 6. Filtered Page Rotation (all / odd / even / portrait / landscape)
// ---------------------------------------------------------------------------
export function rotateFiltered(doc, filter = 'all', deltaDeg = 90) {
 const n = doc.countPages()
 let changed = 0
 for (let i = 0; i < n; i++) {
  const o = doc.findPage(i)
  const p = doc.loadPage(i)
  let match = false
  try {
   const [x0, y0, x1, y1] = p.getBounds()
   const w = x1 - x0, h = y1 - y0
   match =
    filter === 'all' ? true :
    filter === 'odd' ? (i + 1) % 2 === 1 :
    filter === 'even' ? (i + 1) % 2 === 0 :
    filter === 'portrait' ? h >= w :
    filter === 'landscape' ? w > h : false
  } finally { p.destroy() }
  if (match) {
   const cur = o.getInheritable('Rotate').asNumber() || 0
   o.put('Rotate', (((cur + deltaDeg) % 360) + 360) % 360)
   changed++
  }
 }
 return changed
}

// ---------------------------------------------------------------------------
// 7. Tri-Fold Marks with Shorter Tucked Inner Panel Allowance
// ---------------------------------------------------------------------------
export function triFoldMarksPDF(src, { tuckMm = 2, marginMm = 8 } = {}) {
 const tuck = Math.max(0, Number(tuckMm) || 0) * PT_PER_MM
 const margin = Math.max(4, Number(marginMm) || 8) * PT_PER_MM
 const out = new M.PDFDocument(), map = out.newGraftMap()
 try {
  for (let i = 0; i < src.countPages(); i++) {
   const o = src.findPage(i)
   const media = boxOf(o, 'MediaBox', [0, 0, 792, 612])
   const [x0, y0, x1, y1] = media
   const w = x1 - x0, h = y1 - y0
   const outerPanel = (w + tuck) / 3
   const f1 = outerPanel
   const f2 = outerPanel * 2
   const nw = w + 2 * margin, nh = h + 2 * margin
   const form = formFromPage(out, map, o, media)
   const markLen = Math.max(4, margin - 2 * PT_PER_MM)
   const content =
    `q 1 0 0 1 ${(margin - x0).toFixed(3)} ${(margin - y0).toFixed(3)} cm /Art Do Q\n` +
    `q 0 0 0 1 K 0.35 w [2 2] 0 d ` +
    `${(margin + f1).toFixed(2)} 0 m ${(margin + f1).toFixed(2)} ${markLen.toFixed(2)} l S ` +
    `${(margin + f1).toFixed(2)} ${(nh - markLen).toFixed(2)} m ${(margin + f1).toFixed(2)} ${nh.toFixed(2)} l S ` +
    `${(margin + f2).toFixed(2)} 0 m ${(margin + f2).toFixed(2)} ${markLen.toFixed(2)} l S ` +
    `${(margin + f2).toFixed(2)} ${(nh - markLen).toFixed(2)} m ${(margin + f2).toFixed(2)} ${nh.toFixed(2)} l S Q\n`
   const pg = out.addPage([0, 0, nw, nh], 0, { XObject: { Art: form } }, content)
   pg.put('TrimBox', [margin, margin, margin + w, margin + h])
   out.insertPage(-1, pg)
  }
  return saveBytes(out)
 } finally { map.destroy(); out.destroy() }
}

// ---------------------------------------------------------------------------
// 8. Multi-File Dutch Cut Gang Sheet Packer (combines multiple PDFs/jobs)
// ---------------------------------------------------------------------------
export function dutchCutMultiPDF(entries, { sheetWMm = 304.8, sheetHMm = 457.2, marginMm = 5, gapMm = 3, marks = true } = {}) {
 if (!entries?.length) throw Error('Add at least one file to gang.')
 const out = new M.PDFDocument()
 const maps = entries.map(() => out.newGraftMap())
 try {
  const forms = new Map()
  let remaining = []
  entries.forEach((ent, eIdx) => {
   const d = ent.doc
   const media = boxOf(d.findPage(0), 'MediaBox', [0, 0, 252, 144])
   const wMm = (media[2] - media[0]) / PT_PER_MM, hMm = (media[3] - media[1]) / PT_PER_MM
   const qty = Math.max(1, Math.floor(ent.qty || 1))
   for (let q = 0; q < qty; q++) remaining.push({ eIdx, media, wMm, hMm, qty: 1, lock: Boolean(ent.lock) })
  })
  let safety = 0
  while (remaining.length && safety++ < 200) {
   const pack = dutchCutLayout(remaining, sheetWMm, sheetHMm, marginMm, gapMm)
   if (!pack.placed.length) throw Error('One or more items exceed the printable sheet area.')
   const res = { XObject: {} }
   let content = ''
   pack.placed.forEach((p, k) => {
    if (!forms.has(p.eIdx)) {
     forms.set(p.eIdx, formFromPage(out, maps[p.eIdx], entries[p.eIdx].doc.findPage(0), p.media))
    }
    const key = 'M' + k
    res.XObject[key] = forms.get(p.eIdx)
    const [bx0, by0, bx1, by1] = p.media
    const sw = bx1 - bx0, sh = by1 - by0
    const yPdf = pack.H - p.y - p.h
    if (p.rotated) {
     const s = Math.min(p.w / sh, p.h / sw)
     const ox = p.x + (p.w - sh * s) / 2, oy = yPdf + (p.h - sw * s) / 2
     content += `q 0 ${(-s).toFixed(5)} ${s.toFixed(5)} 0 ${(ox - by0 * s).toFixed(3)} ${(oy + (sw + bx0) * s).toFixed(3)} cm /${key} Do Q\n`
    } else {
     const s = Math.min(p.w / sw, p.h / sh)
     const ox = p.x + (p.w - sw * s) / 2, oy = yPdf + (p.h - sh * s) / 2
     content += `q ${s.toFixed(5)} 0 0 ${s.toFixed(5)} ${(ox - bx0 * s).toFixed(3)} ${(oy - by0 * s).toFixed(3)} cm /${key} Do Q\n`
    }
    if (marks) content += `q 0.65 G 0.25 w ${p.x.toFixed(2)} ${yPdf.toFixed(2)} ${p.w.toFixed(2)} ${p.h.toFixed(2)} re S Q\n`
   })
   out.insertPage(-1, out.addPage([0, 0, pack.W, pack.H], 0, res, content))
   remaining = pack.overflow.map(ov => ({ eIdx: ov.eIdx, media: ov.media, wMm: ov.wMm, hMm: ov.hMm, qty: 1, lock: ov.lock }))
  }
  return saveBytes(out)
 } finally { maps.forEach(m => m.destroy()); out.destroy() }
}
