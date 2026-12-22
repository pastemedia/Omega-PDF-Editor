// SPDX-License-Identifier: AGPL-3.0-or-later
// Production CSV ticket builders extracted from edit.js.
export const instruction62 = {
  sheetwise: 'Separate forms · Turn left to right',
  turn: 'Same form twice · Turn left to right',
  tumble: 'Same form twice · Tumble top to bottom'
}

export const grain62 = {
  height: 'Grain follows the spine.',
  width: 'Warning · Grain crosses the spine. Confirm folding with bindery.',
  '': 'Check grain along the vertical spine before printing.'
}

export function buildOffsetTicket(plan, opt, {mm, ranges44}) {
  const {run} = plan
  const rows = [
    ['Method', opt.method], ['Instruction', instruction62[opt.method]],
    ['Binding', opt.rtl ? 'Right' : 'Left'], ['Grain', grain62[opt.grain]],
    ['Sheet mm', opt.W, opt.H], ['Margin mm', opt.margin], ['Gap mm', opt.gutter],
    ['Bleed mm', opt.bleed], ['Copies', opt.copies], ['Copies per sheet', run.yieldPerSheet],
    ['Blank pages', plan.blanks], ['Forms', run.forms],
    ['Inks per form', plan.counts70 ? 'Mixed CMYK and K' : opt.inks],
    ['Plates', run.plates], ['Net sheets', run.net], ['Setup sheets', run.forms * opt.setup],
    ['Total sheets', run.stock], ['Production impressions', run.impressions],
    ['Finishing', 'Separate spreads and fold once. Nest folios in order from outermost to innermost. Gather sections in order.'],
    [],
    ['PDF page', 'Section', 'First page', 'Last page', 'Folio', 'Face', 'Sheets per pass', 'Passes for this form', 'Inward shift mm', 'Pages across in rows (clockwise rotation)']
  ]
  rows.splice(3, 0,
    ['Caliper mm', opt.caliper63], ['Creep factor', opt.factor63],
    ['Spine guide mm', plan.multi64 ? opt.inset69 : opt.safe63],
    ['Outer edge check', plan.short63 ? 'Inspect for reduced bleed or white edges' : 'OK']
  )
  if (plan.multi64) {
    rows.splice(3, 0,
      ['Mill per leaf mm', opt.mill69], ['Spine fold gap mm', 2 * opt.mill69],
      ['Safe inset from finished spine mm', opt.inset69],
      ['Section', 'Flat width mm', 'Flat height mm', 'Folded width before milling mm', 'Finished width mm'],
      ...plan.info.filter(v => v.face === 'Front').map(({sig, section: t}) => [sig, ...[t.width, t.height, t.width / t.fold.cols, plan.pages[0].w].map(v => (v * mm).toFixed(3))]),
      []
    )
    if (run.parts) {
      rows.find(row => row[0] === 'Copies per sheet')[1] = 'See each section'
      rows.find(row => row[0] === 'Finishing')[1] = 'Cut repeats apart. Fold front up as listed. Trim and gather in section order.'
      rows.splice(3, 0,
        ['Signature mix', run.label],
        ['Section', 'Pages', 'Copies per sheet', 'Sheets per side', 'Columns', 'Rows', 'Folds'],
        ...run.parts.map((t, i) => [i + 1, t.size, t.yieldPerSheet, t.passes, t.fold.cols, t.fold.rows, t.fold.names.join(' then ')]),
        []
      )
    } else {
      rows.find(row => row[0] === 'Finishing')[1] = 'Cut repeats apart. Front face up. ' + run.fold.names.join(' then ') + '. Trim closed edges and gather in order.'
      rows.splice(3, 0, ['Signature pages', run.size], ['Grid columns and rows', run.fold.cols, run.fold.rows], ['Signature blanks', plan.blanks])
    }
    rows.at(-1)[4] = 'Section copy'
  }
  if (opt.rates63) {
    rows.splice(3, 0,
      [plan.counts70 ? 'Rates per sheet / plate / 1000 CMYK' : 'Rates per sheet / plate / 1000 impressions', ...opt.rates63],
      ['Method', 'Paper cost', 'Plate cost', 'Press cost', 'Estimated total'],
      ...plan.alternatives.map(a => [a.key, ...a.costs.map(v => v.toFixed(2)), a.total.toFixed(2)]),
      []
    )
  }
  if (plan.counts70) {
    const [k, c] = plan.counts70
    rows.splice(3, 0,
      ['CMYK source pages', 'Pages ' + (ranges44([...opt.colour70].sort((a, b) => a - b)).replaceAll(', ', ' / ') || 'none')],
      ['CMYK forms', c], ['K forms', k]
    )
    rows.splice(3, 0, ['CMYK impressions', run.cmyk], ['K impressions', run.k])
    if (opt.rates63) {
      const cRate = opt.rates63[2], bRate = opt.black71 ?? cRate
      rows.splice(3, 0,
        ['CMYK per 1000', cRate], ['K per 1000', bRate],
        ['CMYK press cost', (run.cmyk * cRate / 1000).toFixed(2)],
        ['K press cost', (run.k * bRate / 1000).toFixed(2)],
        ['Estimated per copy', (run.total / opt.copies).toFixed(3)]
      )
    }
    rows.at(-1).push('Ink plan', 'Plates', 'Page in separate PDF')
  }
  plan.info.forEach((v, n) => rows.push([
    n + 1, v.sig, v.first, v.last, v.folio, v.face,
    v.section?.passes ?? run.passes, plan.duplex ? 1 : 2, v.creep.toFixed(3),
    plan.bins[n].map(r => (r.i < 0 ? 'blank' : r.i + 1) + '@' + r.rot).join(' '),
    ...(v.ink70 ? [v.ink70, v.ink70 === 'K' ? 1 : 4, v.index70] : [])
  ]))
  return {content: '\uFEFF' + rows.map(row => row.join(',')).join('\r\n'), suffix: '-offset-ticket.csv'}
}

export function buildCoverTicket(plan, opt, {mm}) {
  if (plan.case66) {
    const rows = [
      ['Part', 'Quantity', 'Width mm', 'Height mm'],
      ['Cover board', 2, plan.panel, plan.height],
      ['Spine strip', 1, plan.spine, plan.height],
      ['Wrap trim', 1, plan.W - 2 * opt.bleed, plan.H - 2 * opt.bleed],
      ['With bleed', 1, plan.W, plan.H],
      [],
      ['Board thickness', opt.board], ['Block thickness', plan.block],
      ['Square', opt.square], ['Turn-in', opt.turn], ['Joint', opt.joint], ['Bleed', opt.bleed],
      [],
      ['Vertical edges', 'From left mm including bleed']
    ]
    plan.edges.forEach((v, i) => rows.push([['Left board start', 'Left board end', 'Spine start', 'Spine end', 'Right board start', 'Right board end'][i], v]))
    rows.push(['Horizontal edges', 'From top mm including bleed'], ['Board top', plan.start], ['Board bottom', plan.H - plan.start])
    return {content: rows.map(row => row.map(v => typeof v === 'number' ? +v.toFixed(4) : v).join(',')).join('\r\n'), suffix: '-case-cut-list.csv'}
  }
  const rows = [
    ['Outside cover', plan.order], ['Output width mm', plan.W], ['Output height mm', plan.H],
    ['Finished panel width mm', plan.panel], ['Finished height mm', plan.H - 2 * opt.bleed],
    ['Spine mm', plan.spine], ['Bleed mm', opt.bleed], ['Hinge mm', opt.hinge],
    ['Position', 'mm from left including bleed']
  ]
  ;['Left hinge', 'Left spine', 'Right spine', 'Right hinge'].forEach((name, i) => {
    if (opt.hinge || i === 1 || i === 2) rows.push([name, plan.scores[i] * mm])
  })
  return {content: rows.map(([k, v]) => k + ',' + (typeof v === 'number' ? v.toFixed(4) : v)).join('\r\n'), suffix: '-cover-scores.csv'}
}
