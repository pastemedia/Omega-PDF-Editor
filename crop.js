// SPDX-License-Identifier: AGPL-3.0-or-later
import * as M from './node_modules/mupdf/dist/mupdf.js'

// Selection uses visible, top-left page coordinates. Resolve it once before
// modifying boxes, since the page transform depends on the current crop.
export function cropToSelection(p,selection){
 const box=M.Rect.transform(selection,M.Matrix.invert(p.getTransform()))
 const obj=p.getObject()
 obj.put('MediaBox',box)
 obj.put('CropBox',box)
 for(const key of ['ArtBox','TrimBox','BleedBox']){
  if(!obj.getInheritable(key).isNull())obj.put(key,box)
 }
}
