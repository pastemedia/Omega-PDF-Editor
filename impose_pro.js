// SPDX-License-Identifier: AGPL-3.0-or-later
// Commercial Offset & Digital Prepress Imposition Formulas Engine
// Implements the mathematical specification: caliper/creep/bottling, exact Dutch-Cut
// T-cut optimization, gang-run slot balancing, LTR/RTL saddle-stitch, multi-fold
// 4/8/12/16/32pp signatures, penultimate fractional signature rule, duplex cut-and-stack,
// paperback/hardcover spine & case geometry, asymmetric bleed clipping & collating marks.
import * as M from './node_modules/mupdf/dist/mupdf.js'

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
// 1. Standard Commercial Offset & Indian Press Sheet Sizes (§10 Table 5)
// ---------------------------------------------------------------------------
export const OFFSET_SHEETS = [
 { name: 'SRA3 (Digital)', wMm: 320, hMm: 450, wIn: 12.60, hIn: 17.72 },
 { name: 'SRA2 / RA2', wMm: 450, hMm: 640, wIn: 17.72, hIn: 25.20 },
 { name: 'SRA1 / B1', wMm: 640, hMm: 900, wIn: 25.20, hIn: 35.43 },
 { name: 'Crown', wMm: 381, hMm: 508, wIn: 15.0, hIn: 20.0 },
 { name: 'Demy', wMm: 445, hMm: 572, wIn: 17.5, hIn: 22.5 },
 { name: 'Royal', wMm: 508, hMm: 635, wIn: 20.0, hIn: 25.0 },
 { name: 'Double Crown', wMm: 508, hMm: 762, wIn: 20.0, hIn: 30.0 },
 { name: 'Double Demy', wMm: 572, hMm: 889, wIn: 22.5, hIn: 35.0 },
 { name: '23 × 36 (Indian/Intl)', wMm: 584, hMm: 914, wIn: 23.0, hIn: 36.0 },
 { name: '25 × 36', wMm: 635, hMm: 914, wIn: 25.0, hIn: 36.0 },
 { name: '28 × 40', wMm: 711, hMm: 1016, wIn: 28.0, hIn: 40.0 }
]

// ---------------------------------------------------------------------------
// 2. Paper Caliper, Creep (Shingling) & Bottling Compensation (§5.1–5.3)
// ---------------------------------------------------------------------------
export const BULK_FACTORS = {
 coated: 0.82,      // Gloss / Matt Coated Art Paper (0.75–0.90)
 uncoated: 1.25,    // Uncoated Offset / Maplitho (1.15–1.35)
 bulky: 1.65,       // Cream / Bulky Book Paper (1.50–1.85)
 newsprint: 1.60    // Newsprint (1.50–1.70)
}

export const KAPPA_PRESETS = {
 soft: 0.50,        // Tight saddle-stitch on soft uncoated stock
 coated: 0.70,      // Standard coated stock (0.65–0.75)
 board: 1.00        // Heavy cover / board stocks
}

export function paperCaliperMm(gsm, bulkFactor = BULK_FACTORS.uncoated) {
 return (Math.max(1, Number(gsm) || 80) * Math.max(0.1, Number(bulkFactor) || 1.25)) / 1000
}

export function computeTotalCreepMm(sheetCount, caliperMm, kappa = KAPPA_PRESETS.coated) {
 const M = Math.max(1, Math.floor(sheetCount || 1))
 return Math.max(0, Number(kappa) || 0.7) * Math.max(0, Number(caliperMm) || 0) * Math.max(0, M - 1)
}

export function perSheetCreepMm(sheetIdx, sheetCount, totalCreepMm, mode = 'inward') {
 if (sheetCount <= 1 || !(totalCreepMm > 0)) return 0
 const frac = Math.max(0, Math.min(1, sheetIdx / (sheetCount - 1)))
 if (mode === 'split') return (frac - 0.5) * totalCreepMm
 return frac * totalCreepMm
}

export function bottlingAngleDeg(foldShiftMm, trimHeightMm) {
 if (!(trimHeightMm > 0)) return 0
 return (Math.atan((Number(foldShiftMm) || 0) / trimHeightMm) * 180) / Math.PI
}

// ---------------------------------------------------------------------------
// 3. Exact Closed-Form Dutch-Cut T-Cut Sheet Optimizer (§2.2 Eq. 3–6)
// ---------------------------------------------------------------------------
export function dutchCutOptimal(Wp, Hp, wt, ht, bleed = 0, dx = null, dy = null) {
 const gx = dx === null ? 2 * bleed : dx
 const gy = dy === null ? 2 * bleed : dy
 const aw = Wp - 2 * bleed, ah = Hp - 2 * bleed
 const fit = (span, size, g) => span <= 0 || size <= 0 ? 0 : Math.max(0, Math.floor((span + g + 1e-6) / (size + g)))
 const nx0 = fit(aw, wt, gx), ny0 = fit(ah, ht, gy), Y0 = nx0 * ny0
 const nx90 = fit(aw, ht, gx), ny90 = fit(ah, wt, gy), Y90 = nx90 * ny90

 let bestV = { yield: 0, k: 0, rCols: 0, ny0, ny90 }
 for (let k = 0; k <= nx0; k++) {
  const remW = aw - k * (wt + gx)
  const rCols = fit(remW, ht, gx)
  const y = k * ny0 + rCols * ny90
  if (y > bestV.yield) bestV = { yield: y, k, rCols, ny0, ny90 }
 }

 let bestH = { yield: 0, m: 0, rRows: 0, nx0, nx90 }
 for (let m = 0; m <= ny0; m++) {
  const remH = ah - m * (ht + gy)
  const rRows = fit(remH, wt, gy)
  const y = m * nx0 + rRows * nx90
  if (y > bestH.yield) bestH = { yield: y, m, rRows, nx0, nx90 }
 }

 const candidates = [
  { method: '0° Uniform', yield: Y0, cols: nx0, rows: ny0 },
  { method: '90° Uniform', yield: Y90, cols: nx90, rows: ny90 },
  { method: 'Dutch-Cut Vertical', yield: bestV.yield, splitCols0: bestV.k, splitCols90: bestV.rCols, rows0: ny0, rows90: ny90 },
  { method: 'Dutch-Cut Horizontal', yield: bestH.yield, splitRows0: bestH.m, splitRows90: bestH.rRows, cols0: nx0, cols90: nx90 }
 ]
 const best = candidates.reduce((a, b) => b.yield > a.yield ? b : a)
 const sheetArea = Wp * Hp
 const efficiencyPct = sheetArea > 0 ? +((best.yield * wt * ht * 100) / sheetArea).toFixed(1) : 0
 return { Y0, Y90, YDutchV: bestV.yield, YDutchH: bestH.yield, best, efficiencyPct, wastePct: +(100 - efficiencyPct).toFixed(1) }
}

// ---------------------------------------------------------------------------
// 4. Gang-Run Impression Balancing Formula (§2.4 Eq. 11–12)
// ---------------------------------------------------------------------------
export function balanceGangRun(quantities, totalSlots, runWastePct = 3, makereadySheets = 50) {
 const Q = quantities.map(q => Math.max(1, Math.floor(Number(q) || 0)))
 const J = Q.length
 if (!J) throw Error('Provide at least one job quantity.')
 const K = Math.max(J, Math.floor(Number(totalSlots) || J))
 const sumQ = Q.reduce((a, b) => a + b, 0)
 const k = Q.map(q => Math.max(1, Math.round((K * q) / sumQ)))

 // Normalize sum(k) == K
 while (k.reduce((a, b) => a + b, 0) > K) {
  let maxI = 0
  for (let i = 1; i < J; i++) if (k[i] > 1 && (k[i] >= k[maxI] || k[maxI] <= 1)) maxI = i
  k[maxI]--
 }
 while (k.reduce((a, b) => a + b, 0) < K) {
  let botI = 0
  for (let i = 1; i < J; i++) if (Math.ceil(Q[i] / k[i]) > Math.ceil(Q[botI] / k[botI])) botI = i
  k[botI]++
 }

 const runOf = arr => Math.max(...Q.map((q, i) => Math.ceil(q / arr[i])))
 let R = runOf(k)
 // Iterative slot transfer from max-slack job to bottleneck job
 for (let iter = 0; iter < K * 4; iter++) {
  let botI = 0, slackI = -1, maxSlack = -1
  for (let i = 0; i < J; i++) {
   if (Math.ceil(Q[i] / k[i]) > Math.ceil(Q[botI] / k[botI])) botI = i
   if (k[i] > 1) {
    const sl = R * k[i] - Q[i]
    if (sl > maxSlack) { maxSlack = sl; slackI = i }
   }
  }
  if (slackI < 0 || slackI === botI) break
  const trial = k.slice()
  trial[slackI]--; trial[botI]++
  const trialR = runOf(trial)
  if (trialR < R) { k[slackI]--; k[botI]++; R = trialR }
  else break
 }
 const netSheets = R
 const grossSheets = Math.ceil(R * (1 + Math.max(0, runWastePct) / 100)) + Math.max(0, Math.floor(makereadySheets))
 const slack = Q.map((q, i) => R * k[i] - q)
 return { slots: k, netSheets, grossSheets, slack }
}

// ---------------------------------------------------------------------------
// 5. Saddle-Stitch Pagination (LTR & RTL) + Multi-Fold Signature Matrices (§4)
// ---------------------------------------------------------------------------
export function saddleStitchPagination(rawPages, { rtl = false } = {}) {
 const Ppad = Math.max(4, Math.ceil(rawPages / 4) * 4)
 const M = Ppad / 4
 const sheets = []
 for (let k = 0; k < M; k++) {
  const front = rtl ? [2 * k + 1, Ppad - 2 * k] : [Ppad - 2 * k, 2 * k + 1]
  const back = rtl ? [Ppad - 2 * k - 1, 2 * k + 2] : [2 * k + 2, Ppad - 2 * k - 1]
  sheets.push({ sheet: k + 1, front, back, checksumOk: front[0] + front[1] === Ppad + 1 && back[0] + back[1] === Ppad + 1 })
 }
 return { Ppad, blanks: Ppad - rawPages, sheetCount: M, rtl, sheets }
}

// Table 3: Standard Sheetwise Right-Angle Signature Imposition Matrices
// Negative values indicate 180° head-to-head inverted orientation.
export const SIGNATURE_MATRICES = {
 4: {
  cols: 2, rows: 1,
  front: [[4, 1]],
  back: [[2, 3]]
 },
 8: {
  cols: 2, rows: 2,
  front: [[-5, -4], [8, 1]],
  back: [[-3, -6], [2, 7]]
 },
 12: {
  cols: 3, rows: 2,
  front: [[-5, -8, -9], [4, 12, 1]],
  back: [[-10, -7, -6], [2, 11, 3]]
 },
 16: {
  cols: 4, rows: 2,
  front: [[-5, -12, -9, -8], [4, 13, 16, 1]],
  back: [[-7, -10, -11, -6], [2, 15, 14, 3]]
 },
 32: {
  cols: 4, rows: 4,
  front: [[-13, -20, -17, -16], [12, 21, 24, 9], [-5, -28, -25, -8], [4, 29, 32, 1]],
  back: [[-15, -18, -19, -14], [10, 23, 22, 11], [-7, -26, -27, -6], [2, 31, 30, 3]]
 }
}

// §4.3 Fractional Signature Rule: places remainder signature penultimate (second-to-last)
export function gatheredSignatures(rawPages, sigSize = 16) {
 const S = [4, 8, 12, 16, 32].includes(sigSize) ? sigSize : 16
 const Ppad = Math.ceil(rawPages / 4) * 4
 const fullCount = Math.floor(Ppad / S)
 const rem = Ppad % S
 const sizes = Array(fullCount).fill(S)
 if (rem > 0) {
  // Insert fractional signature as penultimate (before last full signature) if >= 1 full exists
  if (sizes.length >= 1) sizes.splice(sizes.length - 1, 0, rem)
  else sizes.push(rem)
 }
 let offset = 0
 return sizes.map((size, idx) => {
  const sig = { signature: idx + 1, size, startPage: offset + 1, endPage: offset + size, fractional: size !== S }
  offset += size
  return sig
 })
}

// Multi-Fold Signature PDF Exporter (4pp / 8pp / 12pp / 16pp / 32pp) with 180° top-row rotation & collating marks
export function signatureImposePDF(src, { sigSize = 16, sheetWMm = 450, sheetHMm = 320, marks = true, collatingMarks = true } = {}) {
 const S = SIGNATURE_MATRICES[sigSize] ? sigSize : 16
 const spec = SIGNATURE_MATRICES[S]
 const W = sheetWMm * PT_PER_MM, H = sheetHMm * PT_PER_MM
 const n = src.countPages()
 const sigList = gatheredSignatures(n, S)
 const out = new M.PDFDocument(), map = out.newGraftMap()
 try {
  const forms = new Map()
  const getForm = pNo => {
   const idx = pNo - 1
   if (idx < 0 || idx >= n) return null
   if (!forms.has(idx)) {
    const o = src.findPage(idx)
    const mb = boxOf(o, 'MediaBox', [0, 0, 288, 432])
    forms.set(idx, { form: formFromPage(out, map, o, mb), box: mb })
   }
   return forms.get(idx)
  }
  const margin = (marks ? 8 : 2) * PT_PER_MM
  const availW = W - 2 * margin, availH = H - 2 * margin
  for (const sig of sigList) {
   const matSpec = SIGNATURE_MATRICES[sig.size] || spec
   const cw = availW / matSpec.cols, ch = availH / matSpec.rows
   for (const [sideIdx, grid] of [matSpec.front, matSpec.back].entries()) {
    const res = { XObject: {} }
    let content = ''
    for (let r = 0; r < matSpec.rows; r++) {
     for (let c = 0; c < matSpec.cols; c++) {
      const signedLocal = grid[r][c]
      const inverted = signedLocal < 0
      const globalPage = sig.startPage - 1 + Math.abs(signedLocal)
      const item = getForm(globalPage)
      const x = margin + c * cw
      const y = margin + (matSpec.rows - 1 - r) * ch
      if (!item) continue
      const [bx0, by0, bx1, by1] = item.box
      const sw = bx1 - bx0, sh = by1 - by0
      const s = Math.min(cw / sw, ch / sh)
      const ox = x + (cw - sw * s) / 2, oy = y + (ch - sh * s) / 2
      const key = `S${r}_${c}`
      res.XObject[key] = item.form
      if (inverted) {
       content += `q -${s.toFixed(5)} 0 0 -${s.toFixed(5)} ${(ox + (sw + bx0) * s).toFixed(3)} ${(oy + (sh + by0) * s).toFixed(3)} cm /${key} Do Q\n`
      } else {
       content += `q ${s.toFixed(5)} 0 0 ${s.toFixed(5)} ${(ox - bx0 * s).toFixed(3)} ${(oy - by0 * s).toFixed(3)} cm /${key} Do Q\n`
      }
      if (marks) content += `q 0.7 G 0.25 w ${x.toFixed(2)} ${y.toFixed(2)} ${cw.toFixed(2)} ${ch.toFixed(2)} re S Q\n`
     }
    }
    // §8 Table 4: Stepped collating mark on back side spine
    if (collatingMarks && sideIdx === 1) {
     const cm = collatingMarkRect(H, sig.signature - 1)
     content += `q 0 0 0 1 k ${(W / 2 - cm.w / 2).toFixed(2)} ${cm.y.toFixed(2)} ${cm.w.toFixed(2)} ${cm.h.toFixed(2)} re f Q\n`
    }
    out.insertPage(-1, out.addPage([0, 0, W, H], 0, res, content))
   }
  }
  return saveBytes(out)
 } finally { map.destroy(); out.destroy() }
}

// ---------------------------------------------------------------------------
// 6. Duplex Cut-and-Stack (2-Sided VDP) (§6.2 Eq. 20–21)
// ---------------------------------------------------------------------------
export function duplexCutAndStack(totalItems, cols, rows, { flip = 'long', faceUp = false } = {}) {
 const K = cols * rows
 const D = Math.ceil(totalItems / K)
 const sheets = []
 for (let s0 = 0; s0 < D; s0++) {
  const s = faceUp ? D - 1 - s0 : s0
  const front = Array(K), back = Array(K)
  for (let r = 0; r < rows; r++) {
   for (let c = 0; c < cols; c++) {
    const seq = (r * cols + c) * D + s
    const fPage = seq < totalItems ? 2 * seq + 1 : 0
    const bPage = seq < totalItems ? 2 * seq + 2 : 0
    front[r * cols + c] = fPage
    const bc = flip === 'long' ? cols - 1 - c : c
    const br = flip === 'long' ? r : rows - 1 - r
    back[br * cols + bc] = bPage
   }
  }
  sheets.push({ sheet: s0 + 1, front, back, backFlip180: flip === 'short' })
 }
 return { depth: D, slots: K, flip, sheets }
}

// ---------------------------------------------------------------------------
// 7. Book Cover Spine Width & Hardcover Case Geometry (§7.1–7.2 Eq. 22–26)
// ---------------------------------------------------------------------------
export function paperbackCoverGeometry({ pages = 100, textGsm = 80, bulkFactor = BULK_FACTORS.uncoated, glueMm = 0.5, trimWMm = 148, trimHMm = 210, bleedMm = 3, hingeMm = 7 } = {}) {
 const tText = paperCaliperMm(textGsm, bulkFactor)
 const spineMm = (Math.max(2, pages) / 2) * tText + Math.max(0, glueMm)
 const wrapWMm = 2 * trimWMm + spineMm + 2 * bleedMm
 const wrapHMm = trimHMm + 2 * bleedMm
 const s1 = bleedMm + trimWMm
 const s2 = s1 + spineMm
 return {
  caliperMm: +tText.toFixed(4),
  spineMm: +spineMm.toFixed(2),
  wrapWMm: +wrapWMm.toFixed(2),
  wrapHMm: +wrapHMm.toFixed(2),
  scoresMm: { backHinge: +(s1 - hingeMm).toFixed(2), spineLeft: +s1.toFixed(2), spineRight: +s2.toFixed(2), frontHinge: +(s2 + hingeMm).toFixed(2) }
 }
}

export function hardcoverCaseGeometry({ spineMm = 12, trimWMm = 148, trimHMm = 210, overhangMm = 3, boardMm = 2.5, jointMm = 8, turnInMm = 18, hollowBack = false } = {}) {
 const boardHMm = trimHMm + 2 * overhangMm
 const boardWMm = trimWMm + overhangMm - jointMm
 const caseSpineMm = spineMm + (hollowBack ? 1.5 : 2.0) * boardMm
 const caseWMm = 2 * boardWMm + 2 * jointMm + caseSpineMm + 2 * turnInMm
 const caseHMm = boardHMm + 2 * turnInMm
 return {
  boardWMm: +boardWMm.toFixed(2),
  boardHMm: +boardHMm.toFixed(2),
  caseSpineMm: +caseSpineMm.toFixed(2),
  caseWMm: +caseWMm.toFixed(2),
  caseHMm: +caseHMm.toFixed(2)
 }
}

// ---------------------------------------------------------------------------
// 8. Asymmetric Bleed Clipping Rectangle & Collating Marks (§8 & §9.2 Eq. 32)
// ---------------------------------------------------------------------------
export function asymmetricBleedClip(x, y, w, h, bleedPt, { left = null, right = null, top = null, bottom = null } = {}) {
 const bL = left ?? bleedPt
 const bR = right ?? bleedPt
 const bT = top ?? bleedPt
 const bB = bottom ?? bleedPt
 return [x - bL, y - bB, x + w + bR, y + h + bT]
}

export function collatingMarkRect(sheetHPt, sigIndex = 0, stepMm = 8, barWMm = 2) {
 const h = stepMm * PT_PER_MM, w = barWMm * PT_PER_MM
 const baseY = sheetHPt * 0.72
 const y = Math.max(20, baseY - sigIndex * h)
 return { w, h, y }
}
