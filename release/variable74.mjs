import assert from 'node:assert/strict'
import {zipSync,strToU8} from '../archive/browser.js'
import {parseXLSX,xlsxToCSV} from '../prepress_extra.js'
import {parseCSV} from '../prepress.js'
const raw='<row r="1"><c r="A1"><v>Name</v></c><c r="C1"><v>Code</v></c></row><row r="2"/><row r="3"><c r="A3"><v>Alice</v></c><c r="B3"/><c r="C3"><v>105</v></c></row>'
const data=zipSync({'xl/worksheets/sheet1.xml':strToU8(raw)})
assert.deepEqual(parseXLSX(data).records,[{Name:'Alice',Code:'105'}])
assert.deepEqual(parseCSV(xlsxToCSV(data)),parseXLSX(data))
assert.throws(()=>parseCSV('ID,ID\nA,B'),/Duplicate/)
assert.throws(()=>parseCSV('ID,,Tag\nA,B,C'),/column 2/)
assert.throws(()=>parseCSV('ID\n"abc'),/Unclosed/)
assert.deepEqual(parseCSV('ID,Name\n1,"A,B"').records,[{ID:'1',Name:'A,B'}])
