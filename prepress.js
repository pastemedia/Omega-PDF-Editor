// SPDX-License-Identifier: AGPL-3.0-or-later
// Complete Prepress, Imposition, Products, VDP & PDF Utilities Engine for Omega Press PDF.
import * as M from './node_modules/mupdf/dist/mupdf.js'

const PT_PER_MM = 72 / 25.4
const PT_PER_IN = 72

function boxOf(o, key, fallback = null) {
 const a = o.getInheritable(key)
 if (a.isNull()) return fallback
 if (a.length !== 4) return fallback
 return [0, 1, 2, 3].map(i => a.get(i).asNumber())
}

function copyResources(dst, srcRes, map) {
 const out = dst.newDictionary()
 if (srcRes && !srcRes.isNull()) {
  srcRes.forEach((v, k) => out.put(k, map ? map.graftObject(v) : v))
 }
 return out
}

function formFromPage(out, map, srcPageObj, bbox) {
 const contents = srcPageObj.get('Contents')
 const buf = new M.Buffer()
 const append = st => {
  if (!st || st.isNull()) return
  if (!st.isStream()) return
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

function saveBytes(d) {
 const b = d.saveToBuffer('compress')
 try { return b.asUint8Array().slice() } finally { b.destroy() }
}

// ---------------------------------------------------------------------------
// 1. Standard Press Sheets & Least-Waste Optimizer
// ---------------------------------------------------------------------------
export const PRESS_SHEETS = [
 { name: '12 × 18 in', wMm: 304.8, hMm: 457.2 },
 { name: '11.5 × 18 in', wMm: 292.1, hMm: 457.2 },
 { name: '13 × 19 in', wMm: 330.2, hMm: 482.6 },
 { name: 'SRA3 · 12.6 × 17.7 in', wMm: 320, hMm: 450 },
 { name: 'A3 · 11.7 × 16.5 in', wMm: 297, hMm: 420 },
 { name: 'US Letter · 8.5 × 11 in', wMm: 215.9, hMm: 279.4 },
 { name: 'A4 · 8.3 × 11.7 in', wMm: 210, hMm: 297 },
 { name: 'SRA2 · 17.7 × 25.2 in', wMm: 450, hMm: 640 },
 { name: 'B2 · 19.7 × 27.6 in', wMm: 500, hMm: 700 },
 { name: '30 × 20 in', wMm: 762, hMm: 508 }
]

export function suggestBestSheet(itemWMm, itemHMm, marginMm = 6, gapMm = 3) {
 let best = null
 for (const sheet of PRESS_SHEETS) {
  for (const [W, H] of [[sheet.wMm, sheet.hMm], [sheet.hMm, sheet.wMm]]) {
   const aw = W - 2 * marginMm, ah = H - 2 * marginMm
   if (aw <= 0 || ah <= 0) continue
   for (const rot of [false, true]) {
    const iw = rot ? itemHMm : itemWMm, ih = rot ? itemWMm : itemHMm
    const cols = Math.floor((aw + gapMm + 1e-6) / (iw + gapMm))
    const rows = Math.floor((ah + gapMm + 1e-6) / (ih + gapMm))
    const count = cols * rows
    if (count < 1) continue
    const yieldPct = (count * itemWMm * itemHMm * 100) / (W * H)
    if (!best || yieldPct > best.yieldPct || (Math.abs(yieldPct - best.yieldPct) < 0.01 && count > best.count)) {
     best = { name: sheet.name, W, H, cols, rows, count, rotated: rot, yieldPct: +yieldPct.toFixed(1), wastePct: +(100 - yieldPct).toFixed(1) }
    }
   }
  }
 }
 return best
}

// ---------------------------------------------------------------------------
// 2. Ready-to-Use Print Job Presets (All 10 from Specification)
// ---------------------------------------------------------------------------
export const JOB_PRESETS = [
 { id: 'cards', name: 'Business cards (3 × 3)', layout: 'grid', cols: 3, rows: 3, wIn: 12, hIn: 18, pageWIn: 3.5, pageHIn: 2.0, marginIn: 0.394, gapIn: 0.394, marks: true, scaleToFit: false, binding: 'saddle', creepIn: 0, duplexFlip: 'long' },
 { id: 'flyers', name: 'Flyers & leaflets (12 × 18)', layout: 'repeat', cols: 2, rows: 2, wIn: 12, hIn: 18, pageWIn: 0, pageHIn: 0, marginIn: 0.25, gapIn: 0.25, marks: true, scaleToFit: true, binding: 'saddle', creepIn: 0, duplexFlip: 'long' },
 { id: 'booklet', name: 'Booklet / magazine (saddle)', layout: 'book', cols: 2, rows: 1, wIn: 18, hIn: 12, pageWIn: 0, pageHIn: 0, marginIn: 0.25, gapIn: 0, marks: true, scaleToFit: true, binding: 'saddle', creepIn: 0, duplexFlip: 'long' },
 { id: 'labels', name: 'Labels & stickers sheet', layout: 'labels', cols: 4, rows: 6, wIn: 12, hIn: 18, pageWIn: 2.0, pageHIn: 1.2, marginIn: 0.2, gapIn: 0.125, marks: false, scaleToFit: false, binding: 'saddle', creepIn: 0, duplexFlip: 'long' },
 { id: 'tickets', name: 'Numbered tickets (cut & stack)', layout: 'stack', cols: 2, rows: 5, wIn: 12, hIn: 18, pageWIn: 0, pageHIn: 0, marginIn: 0.25, gapIn: 0.125, marks: true, scaleToFit: true, binding: 'saddle', creepIn: 0, duplexFlip: 'long' },
 { id: 'letter_booklet', name: 'Classic Letter booklet', layout: 'book', cols: 2, rows: 1, wIn: 11, hIn: 8.5, pageWIn: 0, pageHIn: 0, marginIn: 0.2, gapIn: 0.2, marks: false, scaleToFit: true, binding: 'saddle', creepIn: 0, duplexFlip: 'long' },
 { id: 'perfect_bound', name: 'Perfect-bound book (signatures)', layout: 'book', cols: 2, rows: 1, wIn: 18, hIn: 12, pageWIn: 0, pageHIn: 0, marginIn: 0.25, gapIn: 0, marks: true, scaleToFit: true, binding: 'perfect', creepIn: 0, duplexFlip: 'long' },
 { id: 'brochure', name: 'Brochure spreads (actual size)', layout: 'grid', cols: 2, rows: 1, wIn: 17.717, hIn: 12.598, pageWIn: 0, pageHIn: 0, marginIn: 0.25, gapIn: 0, marks: true, scaleToFit: false, binding: 'saddle', creepIn: 0, duplexFlip: 'long' },
 { id: 'poster_2x2', name: 'Tiled poster (2 × 2)', layout: 'poster', cols: 2, rows: 2, wIn: 8.5, hIn: 11, pageWIn: 0, pageHIn: 0, marginIn: 0.25, gapIn: 0, marks: true, scaleToFit: true, binding: 'saddle', creepIn: 0, duplexFlip: 'long' },
 { id: 'grid_3x2', name: 'Grid layout (3 × 2)', layout: 'grid', cols: 3, rows: 2, wIn: 18, hIn: 12, pageWIn: 0, pageHIn: 0, marginIn: 0.25, gapIn: 0.25, marks: true, scaleToFit: true, binding: 'saddle', creepIn: 0, duplexFlip: 'long' },
 { id: 'folded_card', name: 'Folded cards / Invitations (2 × 2)', layout: 'grid', cols: 2, rows: 2, wIn: 18, hIn: 12, pageWIn: 7.0, pageHIn: 5.0, marginIn: 0.25, gapIn: 0.25, marks: true, scaleToFit: true, binding: 'saddle', creepIn: 0, duplexFlip: 'short' }
]

export function suggestLayout(doc) {
 const n = doc.countPages()
 const p = doc.loadPage(0)
 let wMm, hMm
 try {
  const [x0, y0, x1, y1] = p.getBounds()
  wMm = (x1 - x0) / PT_PER_MM; hMm = (y1 - y0) / PT_PER_MM
 } finally { p.destroy() }
 const bestSheet = suggestBestSheet(wMm, hMm)
 let preset = 'grid_3x2'
 if (wMm <= 95 && hMm <= 60) preset = 'cards'
 else if (n >= 8 && n % 4 === 0) preset = 'booklet'
 else if (n === 1 || n === 2) preset = 'flyers'
 else if (n >= 20) preset = 'perfect_bound'
 return { preset, pages: n, widthMm: +wMm.toFixed(2), heightMm: +hMm.toFixed(2), bestSheet }
}

// ---------------------------------------------------------------------------
// 3. Poster Tiling (Enlarge across cols x rows with pasting overlap)
// ---------------------------------------------------------------------------
export function tilePoster(src, opt = {}) {
 const cols = Math.max(1, Math.min(10, Math.floor(opt.cols || 2)))
 const rows = Math.max(1, Math.min(10, Math.floor(opt.rows || 2)))
 const overlap = Math.max(0, Number(opt.overlapMm ?? 10)) * PT_PER_MM
 const pageIds = opt.ids ?? Array.from({ length: src.countPages() }, (_, i) => i)
 const out = new M.PDFDocument()
 const map = out.newGraftMap()
 try {
  for (const idx of pageIds) {
   const pgObj = src.findPage(idx)
   const media = boxOf(pgObj, 'MediaBox', [0, 0, 595, 842])
   const [mx0, my0, mx1, my1] = media
   const srcW = mx1 - mx0, srcH = my1 - my0
   const targetW = opt.tileWMm ? opt.tileWMm * PT_PER_MM : srcW
   const targetH = opt.tileHMm ? opt.tileHMm * PT_PER_MM : srcH
   const totalW = targetW * cols, totalH = targetH * rows
   const scaleX = totalW / srcW, scaleY = totalH / srcH
   const scale = Math.min(scaleX, scaleY)
   const full = formFromPage(out, map, pgObj, media)
   for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
     const tx = -mx0 * scale - c * targetW + overlap
     const ty = -my0 * scale - (rows - 1 - r) * targetH + overlap
     const sheetW = targetW + 2 * overlap
     const sheetH = targetH + 2 * overlap
     const label = `P${idx + 1} Tile R${r + 1}C${c + 1} (${cols}x${rows})`
     const content =
      `q ${scale.toFixed(5)} 0 0 ${scale.toFixed(5)} ${tx.toFixed(3)} ${ty.toFixed(3)} cm /Tile Do Q\n` +
      (opt.marks !== false
       ? `q 0.5 G 0.3 w [2 2] 0 d ${overlap.toFixed(2)} ${overlap.toFixed(2)} ${targetW.toFixed(2)} ${targetH.toFixed(2)} re S Q\n` +
         `q 0.25 g BT /F1 7 Tf 1 0 0 1 ${(overlap + 4).toFixed(2)} 4 Tm (${label}) Tj ET Q\n`
       : '')
     const res = {
      XObject: { Tile: full },
      Font: { F1: { Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding' } }
     }
     out.insertPage(-1, out.addPage([0, 0, sheetW, sheetH], 0, res, content))
    }
   }
  }
  return saveBytes(out)
 } finally { map.destroy(); out.destroy() }
}

// ---------------------------------------------------------------------------
// 4. Top-Bound Wall Calendar Imposition (2 panels per side, back rotated 180°)
// ---------------------------------------------------------------------------
export function calendarSheets(src, opt = {}) {
 const W = (opt.wMm || 304.8) * PT_PER_MM
 const H = (opt.hMm || 457.2) * PT_PER_MM
 const n = src.countPages()
 const total = Math.ceil(n / 4) * 4
 const out = new M.PDFDocument()
 const map = out.newGraftMap()
 try {
  const halfH = H / 2
  const cache = new Map()
  const getForm = idx => {
   if (idx < 0 || idx >= n) return null
   if (!cache.has(idx)) {
    const o = src.findPage(idx)
    cache.set(idx, { form: formFromPage(out, map, o, boxOf(o, 'MediaBox', [0, 0, 595, 842])), box: boxOf(o, 'MediaBox', [0, 0, 595, 842]) })
   }
   return cache.get(idx)
  }
  const drawPanel = (item, x, y, pw, ph, flip180, key) => {
   if (!item) return ''
   const [bx0, by0, bx1, by1] = item.box
   const sw = bx1 - bx0, sh = by1 - by0
   const s = Math.min(pw / sw, ph / sh)
   const ox = x + (pw - sw * s) / 2, oy = y + (ph - sh * s) / 2
   if (flip180) {
    return `q -${s.toFixed(5)} 0 0 -${s.toFixed(5)} ${(ox + sw * s + bx0 * s).toFixed(3)} ${(oy + sh * s + by0 * s).toFixed(3)} cm /${key} Do Q\n`
   }
   return `q ${s.toFixed(5)} 0 0 ${s.toFixed(5)} ${(ox - bx0 * s).toFixed(3)} ${(oy - by0 * s).toFixed(3)} cm /${key} Do Q\n`
  }
  for (let i = 0; i < total / 2; i += 2) {
   for (const [topIdx, botIdx, flipTop] of [
    [total - 1 - i, i, true],
    [1 + i, total - 2 - i, true]
   ]) {
    const res = { XObject: {} }
    let content = ''
    const top = getForm(topIdx), bot = getForm(botIdx)
    if (top) { res.XObject.T = top.form; content += drawPanel(top, 0, halfH, W, halfH, flipTop, 'T') }
    if (bot) { res.XObject.B = bot.form; content += drawPanel(bot, 0, 0, W, halfH, false, 'B') }
    // Fold line across the horizontal center
    content += `q 0.5 G 0.35 w [3 3] 0 d 0 ${halfH.toFixed(2)} m ${W.toFixed(2)} ${halfH.toFixed(2)} l S Q\n`
    out.insertPage(-1, out.addPage([0, 0, W, H], 0, res, content))
   }
  }
  return saveBytes(out)
 } finally { map.destroy(); out.destroy() }
}

// ---------------------------------------------------------------------------
// 5. Dutch Cut / Mixed-Orientation Gang Sheet Packer
// ---------------------------------------------------------------------------
export function dutchCutLayout(items, sheetWMm, sheetHMm, marginMm = 5, gapMm = 3) {
 const W = sheetWMm * PT_PER_MM, H = sheetHMm * PT_PER_MM
 const m = marginMm * PT_PER_MM, g = gapMm * PT_PER_MM
 const availW = W - 2 * m, availH = H - 2 * m
 const placed = []
 const overflow = []
 let cx = m, cy = m, rowH = 0
 // Expand items by quantity and sort tallest first (shelf heuristic)
 const expanded = []
 for (const it of items) {
  const qty = Math.max(1, Math.floor(it.qty || 1))
  for (let k = 0; k < qty; k++) {
   expanded.push({ ...it, w: it.wMm * PT_PER_MM, h: it.hMm * PT_PER_MM })
  }
 }
 expanded.sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h))

 for (const item of expanded) {
  const fitNormal = item.w <= availW - (cx - m) + 1e-4 && item.h <= availH - (cy - m) + 1e-4
  const fitRot = !item.lock && item.h <= availW - (cx - m) + 1e-4 && item.w <= availH - (cy - m) + 1e-4
  let rotated = false
  let w = item.w, h = item.h
  if (fitNormal && fitRot) {
   rotated = item.h < item.w ? false : (rowH > 0 && Math.abs(item.w - rowH) < Math.abs(item.h - rowH))
  } else if (!fitNormal && fitRot) {
   rotated = true
  } else if (!fitNormal && !fitRot) {
   // Start new shelf
   cx = m; cy += rowH + g; rowH = 0
   const n2 = item.w <= availW + 1e-4 && item.h <= availH - (cy - m) + 1e-4
   const r2 = !item.lock && item.h <= availW + 1e-4 && item.w <= availH - (cy - m) + 1e-4
   if (!n2 && !r2) { overflow.push(item); continue }
   rotated = !n2 && r2
  }
  if (rotated) { w = item.h; h = item.w }
  placed.push({ ...item, x: cx, y: cy, w, h, rotated })
  cx += w + g
  rowH = Math.max(rowH, h)
 }
 const usedArea = placed.reduce((s, p) => s + p.w * p.h, 0)
 return {
  W, H, placed, overflow,
  utilisationPct: +(usedArea * 100 / (W * H)).toFixed(1),
  wastePct: +(100 - usedArea * 100 / (W * H)).toFixed(1)
 }
}

export function dutchCutSheets(src, { sheetWMm = 304.8, sheetHMm = 457.2, itemWMm = 0, itemHMm = 0, qtyPerPage = 4, marginMm = 5, gapMm = 3, lock = false, marks = true } = {}) {
 const n = src.countPages()
 if (!n) throw Error('Document has no pages.')
 const items = []
 for (let i = 0; i < n; i++) {
  const o = src.findPage(i)
  const media = boxOf(o, 'MediaBox', [0, 0, 252, 144])
  const wMm = itemWMm > 0 ? itemWMm : (media[2] - media[0]) / PT_PER_MM
  const hMm = itemHMm > 0 ? itemHMm : (media[3] - media[1]) / PT_PER_MM
  items.push({ pageIndex: i, media, wMm, hMm, qty: qtyPerPage, lock })
 }
 const out = new M.PDFDocument()
 const map = out.newGraftMap()
 try {
  const forms = new Map()
  let remaining = items.flatMap(it => Array.from({ length: Math.max(1, Math.floor(it.qty || 1)) }, () => ({ ...it, qty: 1 })))
  let safety = 0
  while (remaining.length && safety++ < 200) {
   const pack = dutchCutLayout(remaining, sheetWMm, sheetHMm, marginMm, gapMm)
   if (!pack.placed.length) throw Error('Item size exceeds printable sheet area.')
   const res = { XObject: {} }
   let content = ''
   pack.placed.forEach((p, k) => {
    if (!forms.has(p.pageIndex)) {
     forms.set(p.pageIndex, formFromPage(out, map, src.findPage(p.pageIndex), p.media))
    }
    const key = 'G' + k
    res.XObject[key] = forms.get(p.pageIndex)
    const [bx0, by0, bx1, by1] = p.media
    const sw = bx1 - bx0, sh = by1 - by0
    const yPdf = pack.H - p.y - p.h
    if (p.rotated) {
     const sx = p.w / sh, sy = p.h / sw
     const s = Math.min(sx, sy)
     const ox = p.x + (p.w - sh * s) / 2, oy = yPdf + (p.h - sw * s) / 2
     content += `q 0 ${(-s).toFixed(5)} ${s.toFixed(5)} 0 ${(ox - by0 * s).toFixed(3)} ${(oy + (sw + bx0) * s).toFixed(3)} cm /${key} Do Q\n`
    } else {
     const s = Math.min(p.w / sw, p.h / sh)
     const ox = p.x + (p.w - sw * s) / 2, oy = yPdf + (p.h - sh * s) / 2
     content += `q ${s.toFixed(5)} 0 0 ${s.toFixed(5)} ${(ox - bx0 * s).toFixed(3)} ${(oy - by0 * s).toFixed(3)} cm /${key} Do Q\n`
    }
    if (marks) {
     content += `q 0.65 G 0.25 w ${p.x.toFixed(2)} ${yPdf.toFixed(2)} ${p.w.toFixed(2)} ${p.h.toFixed(2)} re S Q\n`
    }
   })
   out.insertPage(-1, out.addPage([0, 0, pack.W, pack.H], 0, res, content))
   remaining = pack.overflow.map(ov => ({ pageIndex: ov.pageIndex, media: ov.media, wMm: ov.wMm, hMm: ov.hMm, qty: 1, lock: ov.lock }))
  }
  return saveBytes(out)
 } finally { map.destroy(); out.destroy() }
}

// ---------------------------------------------------------------------------
// 6. Sticker CutContour Spot Line & White Border Generator
// ---------------------------------------------------------------------------
export function addCutContour(src, opt = {}) {
 const border = Math.max(0, Number(opt.borderMm ?? 2)) * PT_PER_MM
 const shape = opt.shape === 'oval' ? 'oval' : 'rect'
 const out = new M.PDFDocument()
 const map = out.newGraftMap()
 try {
  for (let i = 0; i < src.countPages(); i++) {
   const o = src.findPage(i)
   const media = boxOf(o, 'MediaBox', [0, 0, 144, 144])
   const [x0, y0, x1, y1] = media
   const w = x1 - x0, h = y1 - y0
   const nw = w + 2 * border, nh = h + 2 * border
   const form = formFromPage(out, map, o, media)
   const cutPath = shape === 'oval'
    ? (() => {
     const a = nw / 2, b = nh / 2, cx = a, cy = b, k = 0.5522847498
     const pts = [[a, k * b, k * a, b, 0, b], [-k * a, b, -a, k * b, -a, 0], [-a, -k * b, -k * a, -b, 0, -b], [k * a, -b, a, -k * b, a, 0]]
     return `${(cx + a).toFixed(3)} ${cy.toFixed(3)} m ` + pts.map(r => r.map((v, j) => (v + (j % 2 ? cy : cx)).toFixed(3)).join(' ') + ' c').join(' ') + ' h S'
    })()
    : `0.25 0.25 ${(nw - 0.5).toFixed(3)} ${(nh - 0.5).toFixed(3)} re S`
   const content =
    `q 1 g 0 0 ${nw.toFixed(3)} ${nh.toFixed(3)} re f Q\n` +
    `q 1 0 0 1 ${(border - x0).toFixed(3)} ${(border - y0).toFixed(3)} cm /Art Do Q\n` +
    `q /Cut CS 1 SCN 0.5 w ${cutPath} Q\n`
   const res = {
    XObject: { Art: form },
    ColorSpace: { Cut: ['Separation', 'CutContour', 'DeviceCMYK', { FunctionType: 2, Domain: [0, 1], C0: [0, 0, 0, 0], C1: [0, 1, 0, 0], N: 1 }] }
   }
   out.insertPage(-1, out.addPage([0, 0, nw, nh], 0, res, content))
  }
  return saveBytes(out)
 } finally { map.destroy(); out.destroy() }
}

// ---------------------------------------------------------------------------
// 7. Add Bleed (BleedMaker) — Mirrors edge pixels, keeps TrimBox unchanged
// ---------------------------------------------------------------------------
export function addMirrorBleed(src, bleedMm = 3, dpi = 150) {
 const bleedPt = Math.max(0.5, bleedMm) * PT_PER_MM
 const out = new M.PDFDocument()
 const map = out.newGraftMap()
 try {
  for (let i = 0; i < src.countPages(); i++) {
   const p = src.loadPage(i)
   const o = src.findPage(i)
   try {
    const [x0, y0, x1, y1] = p.getBounds()
    const w = x1 - x0, h = y1 - y0
    const s = Math.min(dpi / 72, Math.sqrt(4000000 / (w * h)))
    const bPx = Math.max(1, Math.round(bleedPt * s))
    const pm = p.toPixmap(M.Matrix.scale(s, s), M.ColorSpace.DeviceRGB, false, false)
    let extBytes, ew, eh
    try {
     const sw = pm.getWidth(), sh = pm.getHeight(), srcPx = pm.getPixels()
     ew = sw + 2 * bPx; eh = sh + 2 * bPx
     extBytes = new Uint8Array(ew * eh * 3)
     for (let y = 0; y < eh; y++) {
      let sy = y - bPx
      if (sy < 0) sy = Math.min(sh - 1, -sy)
      else if (sy >= sh) sy = Math.max(0, 2 * sh - 1 - sy)
      for (let x = 0; x < ew; x++) {
       let sx = x - bPx
       if (sx < 0) sx = Math.min(sw - 1, -sx)
       else if (sx >= sw) sx = Math.max(0, 2 * sw - 1 - sx)
       const si = (sy * sw + sx) * 3, di = (y * ew + x) * 3
       extBytes[di] = srcPx[si]; extBytes[di + 1] = srcPx[si + 1]; extBytes[di + 2] = srcPx[si + 2]
      }
     }
    } finally { pm.destroy() }
    const im = out.addStream(extBytes, { Type: 'XObject', Subtype: 'Image', Width: ew, Height: eh, BitsPerComponent: 8, ColorSpace: 'DeviceRGB' })
    const nw = w + 2 * bleedPt, nh = h + 2 * bleedPt
    const form = formFromPage(out, map, o, boxOf(o, 'MediaBox', [x0, y0, x1, y1]))
    // Draw mirrored raster bleed underneath, crisp original vector art on top!
    const content =
     `q ${nw.toFixed(3)} 0 0 ${nh.toFixed(3)} 0 0 cm /BG Do Q\n` +
     `q 1 0 0 1 ${(bleedPt - x0).toFixed(3)} ${(bleedPt - y0).toFixed(3)} cm /Orig Do Q\n`
    const pg = out.addPage([0, 0, nw, nh], 0, { XObject: { BG: im, Orig: form } }, content)
    pg.put('TrimBox', [bleedPt, bleedPt, bleedPt + w, bleedPt + h])
    pg.put('BleedBox', [0, 0, nw, nh])
    out.insertPage(-1, pg)
   } finally { p.destroy() }
  }
  return saveBytes(out)
 } finally { map.destroy(); out.destroy() }
}

// ---------------------------------------------------------------------------
// 8. Shift / Nudge / Rotate / Scale Content Inside Fixed Page
// ---------------------------------------------------------------------------
export function transformPageContent(src, pageIds, { dxMm = 0, dyMm = 0, angleDeg = 0, scale = 1 } = {}) {
 const dx = dxMm * PT_PER_MM, dy = dyMm * PT_PER_MM
 const rad = (angleDeg * Math.PI) / 180
 const cos = Math.cos(rad) * scale, sin = Math.sin(rad) * scale
 const out = new M.PDFDocument()
 const map = out.newGraftMap()
 const idSet = new Set(pageIds ?? Array.from({ length: src.countPages() }, (_, i) => i))
 try {
  for (let i = 0; i < src.countPages(); i++) {
   const o = src.findPage(i)
   const media = boxOf(o, 'MediaBox', [0, 0, 595, 842])
   if (!idSet.has(i)) { out.insertPage(-1, map.graftObject(o)); continue }
   const [x0, y0, x1, y1] = media
   const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
   const form = formFromPage(out, map, o, media)
   const m = [cos, sin, -sin, cos, cx + dx - (cos * cx - sin * cy), cy + dy - (sin * cx + cos * cy)]
   const content = `q ${m.map(v => v.toFixed(5)).join(' ')} cm /C Do Q\n`
   out.insertPage(-1, out.addPage(media, 0, { XObject: { C: form } }, content))
  }
  return saveBytes(out)
 } finally { map.destroy(); out.destroy() }
}

// ---------------------------------------------------------------------------
// 9. Mirror / Flip Pages Horizontally or Vertically
// ---------------------------------------------------------------------------
export function mirrorPages(src, horizontal = true, pageIds = null) {
 const out = new M.PDFDocument()
 const map = out.newGraftMap()
 const idSet = new Set(pageIds ?? Array.from({ length: src.countPages() }, (_, i) => i))
 try {
  for (let i = 0; i < src.countPages(); i++) {
   const o = src.findPage(i)
   const media = boxOf(o, 'MediaBox', [0, 0, 595, 842])
   if (!idSet.has(i)) { out.insertPage(-1, map.graftObject(o)); continue }
   const [x0, y0, x1, y1] = media
   const form = formFromPage(out, map, o, media)
   const mat = horizontal ? [-1, 0, 0, 1, x0 + x1, 0] : [1, 0, 0, -1, 0, y0 + y1]
   out.insertPage(-1, out.addPage(media, 0, { XObject: { M: form } }, `q ${mat.join(' ')} cm /M Do Q\n`))
  }
  return saveBytes(out)
 } finally { map.destroy(); out.destroy() }
}

// ---------------------------------------------------------------------------
// 10. Split 2-Page Spreads into Single Pages
// ---------------------------------------------------------------------------
export function splitSpreads(src) {
 const out = new M.PDFDocument()
 const map = out.newGraftMap()
 try {
  for (let i = 0; i < src.countPages(); i++) {
   const o = src.findPage(i)
   const media = boxOf(o, 'MediaBox', [0, 0, 595, 842])
   const [x0, y0, x1, y1] = media
   const w = x1 - x0, h = y1 - y0
   const half = w / 2
   const form = formFromPage(out, map, o, media)
   out.insertPage(-1, out.addPage([0, 0, half, h], 0, { XObject: { S: form } }, `q 1 0 0 1 ${(-x0).toFixed(3)} ${(-y0).toFixed(3)} cm /S Do Q\n`))
   out.insertPage(-1, out.addPage([0, 0, half, h], 0, { XObject: { S: form } }, `q 1 0 0 1 ${(-x0 - half).toFixed(3)} ${(-y0).toFixed(3)} cm /S Do Q\n`))
  }
  return saveBytes(out)
 } finally { map.destroy(); out.destroy() }
}

// ---------------------------------------------------------------------------
// 11. Overlay PDF (Background letterhead or Foreground die-line/watermark)
// ---------------------------------------------------------------------------
export function overlayPDF(baseDoc, overlayDoc, { above = true } = {}) {
 const out = new M.PDFDocument()
 const mapA = out.newGraftMap(), mapB = out.newGraftMap()
 const ovCount = overlayDoc.countPages()
 if (!ovCount) throw Error('Overlay PDF has no pages.')
 try {
  for (let i = 0; i < baseDoc.countPages(); i++) {
   const bo = baseDoc.findPage(i)
   const oo = overlayDoc.findPage(i % ovCount)
   const media = boxOf(bo, 'MediaBox', [0, 0, 595, 842])
   const bForm = formFromPage(out, mapA, bo, media)
   const oForm = formFromPage(out, mapB, oo, boxOf(oo, 'MediaBox', media))
   const content = above
    ? 'q /Base Do Q\nq /Over Do Q\n'
    : 'q /Over Do Q\nq /Base Do Q\n'
   out.insertPage(-1, out.addPage(media, 0, { XObject: { Base: bForm, Over: oForm } }, content))
  }
  return saveBytes(out)
 } finally { mapA.destroy(); mapB.destroy(); out.destroy() }
}

// ---------------------------------------------------------------------------
// 12. Variable Data Printing (VDP) from CSV
// ---------------------------------------------------------------------------
export function parseCSV(text) {
 const rows = []
 let row = [], field = '', inQuotes = false
 for (let i = 0; i < text.length; i++) {
  const ch = text[i], next = text[i + 1]
  if (inQuotes) {
   if (ch === '"' && next === '"') { field += '"'; i++ }
   else if (ch === '"') inQuotes = false
   else field += ch
  } else {
   if (ch === '"') inQuotes = true
   else if (ch === ',') { row.push(field.trim()); field = '' }
   else if (ch === '\n' || ch === '\r') {
    if (ch === '\r' && next === '\n') i++
    row.push(field.trim()); field = ''
    if (row.some(Boolean)) rows.push(row)
    row = []
   } else field += ch
  }
 }
 if (inQuotes) throw Error('Unclosed quoted field in CSV.')
 if (field || row.length) { row.push(field.trim()); if (row.some(Boolean)) rows.push(row) }
 return variableRows74(rows)
}

// Preserve physical column positions across empty cells. Reject data that
// would otherwise be silently assigned to the wrong printed field.
export function variableRows74(rows) {
 const columns=[],seen=new Set()
 ;(rows[0]||[]).forEach((name,i)=>{
  const key=name.trim()
  if(!key)return
  if(seen.has(key))throw Error('Duplicate field name: '+key)
  seen.add(key)
  columns.push([key,i])
 })
 const positions=new Set(columns.map(([,i])=>i))
 const records=rows.slice(1).map(row=>{
  row.forEach((value,i)=>{
   if(value.trim()&&!positions.has(i))throw Error('Missing field name in column '+(i+1)+'.')
  })
  return Object.fromEntries(columns.map(([key,i])=>[key,row[i]??'']))
 })
 return {headers:columns.map(([key])=>key),records}
}

export function applyVDP(templateDoc, csvText, opt = {}) {
 const { headers, records } = parseCSV(csvText)
 if (!records.length) throw Error('CSV must include a header row and at least one data row.')
 const out = new M.PDFDocument()
 const map = out.newGraftMap()
 const x = (opt.xMm ?? 15) * PT_PER_MM, y = (opt.yMm ?? 15) * PT_PER_MM
 const fontSize = Math.max(6, Math.min(72, Number(opt.fontSize) || 12))
 const lineGap = fontSize * 1.35
 const templateText = opt.template || headers.map(h => `{{${h}}}`).join('  |  ')
 try {
  const baseObj = templateDoc.findPage(0)
  const media = boxOf(baseObj, 'MediaBox', [0, 0, 595, 842])
  const baseForm = formFromPage(out, map, baseObj, media)
  const fontObj = out.addObject({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding' })
  for (const rec of records) {
   const filled = templateText.replace(/\{\{?([^}]+)\}?\}/g, (_, k) => rec[k.trim()] ?? '')
   const lines = filled.split(/\r?\n/)
   let textCmd = `q 0 g BT /F1 ${fontSize.toFixed(2)} Tf\n`
   lines.forEach((line, li) => {
    const safe = line.replace(/[^\x20-\x7e]/g, '?').replace(/[()\\]/g, '\\$&')
    textCmd += `1 0 0 1 ${x.toFixed(2)} ${(media[3] - y - fontSize - li * lineGap).toFixed(2)} Tm (${safe}) Tj\n`
   })
   textCmd += 'ET Q\n'
   out.insertPage(-1, out.addPage(media, 0, { XObject: { Base: baseForm }, Font: { F1: fontObj } }, `q /Base Do Q\n${textCmd}`))
  }
  return saveBytes(out)
 } finally { map.destroy(); out.destroy() }
}

// ---------------------------------------------------------------------------
// 13. Insert Blank Pages Every N Pages & Interleave Two PDFs
// ---------------------------------------------------------------------------
export function insertBlanksEveryN(src, everyN = 1) {
 const step = Math.max(1, Math.floor(everyN))
 const out = new M.PDFDocument()
 const map = out.newGraftMap()
 try {
  for (let i = 0; i < src.countPages(); i++) {
   const o = src.findPage(i)
   const media = boxOf(o, 'MediaBox', [0, 0, 595, 842])
   out.insertPage(-1, map.graftObject(o))
   if ((i + 1) % step === 0 && i < src.countPages() - 1) {
    out.insertPage(-1, out.addPage(media, 0, {}, ' '))
   }
  }
  return saveBytes(out)
 } finally { map.destroy(); out.destroy() }
}

export function interleavePDFs(docA, docB) {
 const out = new M.PDFDocument()
 const mapA = out.newGraftMap(), mapB = out.newGraftMap()
 const max = Math.max(docA.countPages(), docB.countPages())
 try {
  for (let i = 0; i < max; i++) {
   if (i < docA.countPages()) out.insertPage(-1, mapA.graftObject(docA.findPage(i)))
   if (i < docB.countPages()) out.insertPage(-1, mapB.graftObject(docB.findPage(i)))
  }
  return saveBytes(out)
 } finally { mapA.destroy(); mapB.destroy(); out.destroy() }
}

// ---------------------------------------------------------------------------
// 14. Prepress Inspector — Exact Page Boxes Report
// ---------------------------------------------------------------------------
export function inspectPageBoxes(doc, pageIndex = 0, unit = 'in') {
 const o = doc.findPage(pageIndex)
 const uf = unit === 'in' ? 1 / PT_PER_IN : unit === 'cm' ? 1 / (PT_PER_MM * 10) : 1 / PT_PER_MM
 const fmt = arr => arr ? { w: +((arr[2] - arr[0]) * uf).toFixed(3), h: +((arr[3] - arr[1]) * uf).toFixed(3), raw: arr } : null
 const media = boxOf(o, 'MediaBox')
 const crop = boxOf(o, 'CropBox', media)
 const trim = boxOf(o, 'TrimBox')
 const bleed = boxOf(o, 'BleedBox')
 const art = boxOf(o, 'ArtBox')
 return {
  page: pageIndex + 1, unit,
  MediaBox: fmt(media), CropBox: fmt(crop), TrimBox: fmt(trim), BleedBox: fmt(bleed), ArtBox: fmt(art),
  hasExplicitTrim: Boolean(trim),
  hasBleed: Boolean(bleed && trim && (bleed[2] - bleed[0] > trim[2] - trim[0] + 0.1 || bleed[3] - bleed[1] > trim[3] - trim[1] + 0.1)),
  rotation: ((o.getInheritable('Rotate').asNumber() % 360) + 360) % 360
 }
}

// ---------------------------------------------------------------------------
// 15. Compress PDF by Downsampling Pages to Target DPI
// ---------------------------------------------------------------------------
export function compressPDF(src, targetDpi = 150, jpegQuality = 72) {
 const out = new M.PDFDocument()
 try {
  for (let i = 0; i < src.countPages(); i++) {
   const p = src.loadPage(i)
   try {
    const [x0, y0, x1, y1] = p.getBounds()
    const w = x1 - x0, h = y1 - y0
    const s = Math.min(targetDpi / 72, Math.sqrt(12000000 / (w * h)))
    const pm = p.toPixmap(M.Matrix.scale(s, s), M.ColorSpace.DeviceRGB, false)
    try {
     const jpg = pm.asJPEG(jpegQuality)
     const im = out.addStream(jpg, { Type: 'XObject', Subtype: 'Image', Width: pm.getWidth(), Height: pm.getHeight(), BitsPerComponent: 8, ColorSpace: 'DeviceRGB', Filter: 'DCTDecode' })
     out.insertPage(-1, out.addPage([0, 0, w, h], 0, { XObject: { Img: im } }, `q ${w.toFixed(3)} 0 0 ${h.toFixed(3)} 0 0 cm /Img Do Q\n`))
    } finally { pm.destroy() }
   } finally { p.destroy() }
  }
  return saveBytes(out)
 } finally { out.destroy() }
}
