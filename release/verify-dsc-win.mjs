// SPDX-License-Identifier: AGPL-3.0-or-later
// Native Windows verification of the temp-file DSC signing path (>2 MB PDF)
// and runtime subarray handling in signing/check.js.
import {execFile, execFileSync} from 'node:child_process'
import {mkdtempSync, readFileSync, rmSync, writeFileSync, unlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {randomBytes, randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import * as M from '../node_modules/mupdf/dist/mupdf.js'
import {signWindows} from '../review.js'
import {verifyFile} from '../verification.js'
import {checkCMS} from '../signing/check.js'

if (process.platform !== 'win32') {
  console.log('Skipping native Windows DSC test on', process.platform)
  process.exit(0)
}

const psExe = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
const scriptText = readFileSync(path.join(process.cwd(), 'signing', 'windows.ps1'), 'utf8')
const scriptEncoded = Buffer.from(scriptText, 'utf16le').toString('base64')

function callWindowsDsc(request) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      psExe,
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', scriptEncoded],
      {windowsHide: true, timeout: 60000, maxBuffer: 2097152},
      (err, out, errOut) => {
        if (err) return reject(new Error(`PowerShell failed: ${errOut || err.message}`))
        try {
          const parsed = JSON.parse(out.trim())
          if (parsed.error) return reject(new Error(parsed.error))
          resolve(parsed)
        } catch (e) {
          reject(new Error(`Unexpected response: ${out.slice(0, 200)}`))
        }
      }
    )
    child.stdin.on('error', reject)
    child.stdin.end(JSON.stringify(request) + '\n')
  })
}

const subject = 'CN=OmegaDSCTempTest-' + randomUUID().slice(0, 8)
const thumbprint = execFileSync(
  psExe,
  [
    '-NoProfile', '-NonInteractive', '-Command',
    `$c = New-SelfSignedCertificate -Type CodeSigningCert -Subject '${subject}' -KeyAlgorithm RSA -KeyLength 2048 -HashAlgorithm SHA256 -NotAfter (Get-Date).AddDays(1) -CertStoreLocation 'Cert:\\CurrentUser\\My'; $c.Thumbprint`
  ],
  {encoding: 'utf8'}
).trim().toUpperCase()

assert.match(thumbprint, /^[0-9A-F]{40}$/, 'Invalid temporary certificate thumbprint')
const workDir = mkdtempSync(path.join(tmpdir(), 'omega-dsc-win-'))

try {
  // 1. Verify certificate listing returns our temporary cert.
  const listed = await callWindowsDsc({op: 'list'})
  assert(Array.isArray(listed.items), 'Expected list.items array')
  assert(listed.items.some(i => i.id.toUpperCase() === thumbprint), 'Temporary cert missing from windows.ps1 list')
  console.log('1. windows.ps1 list: PASS (temp cert discovered)')

  // 2. Build a valid >2.5 MB PDF to bypass PowerShell 5.1's ~2 MB ConvertFrom-Json limit.
  const doc = new M.PDFDocument()
  const payload = randomBytes(Math.ceil(2.6 * 1024 * 1024))
  const streamObj = doc.addStream(payload, {})
  const res = {XObject: {}}
  doc.insertPage(-1, doc.addPage([0, 0, 595, 842], 0, res, 'q 100 100 200 200 re f Q'))
  // Keep stream referenced in catalog so MuPDF retains the >2.5 MB payload when saving.
  doc.getTrailer().get('Root').put('OmegaPad', streamObj)

  let lastCms = null
  let signedInputSize = 0
  const signedPdf = await signWindows(doc, thumbprint, async (op, id, bytes) => {
    assert.equal(op, 'sign')
    assert.equal(id, thumbprint)
    signedInputSize = bytes.byteLength
    const tempFile = path.join(workDir, '.omega-dsc-' + randomUUID() + '.bin')
    writeFileSync(tempFile, bytes, {mode: 0o600})
    try {
      const res = await callWindowsDsc({op: 'sign', id, file: tempFile})
      lastCms = new Uint8Array(Buffer.from(res.cms, 'base64'))
      return lastCms
    } finally {
      try { unlinkSync(tempFile) } catch {}
    }
  })

  assert(signedInputSize > 2.5 * 1024 * 1024, `Expected >2.5 MB signed input, got ${signedInputSize}`)
  assert(signedPdf.byteLength > 2.5 * 1024 * 1024, `Expected >2.5 MB signed PDF, got ${signedPdf.byteLength}`)
  console.log(`2. windows.ps1 temp-file sign (>2 MB PDF): PASS (${(signedPdf.byteLength / 1024 / 1024).toFixed(2)} MB)`)

  // 3. Verify signature via verification.js + rebuilt signing/check.js.
  const info = await verifyFile(signedPdf)
  assert.equal(info.name, subject.slice(3))
  assert(info.der.byteLength > 0)
  assert(info.current === true)
  console.log('3. verifyFile(signedPdf): PASS (signer:', info.name, ')')

  // 4. Directly verify checkCMS accepts a non-zero byteOffset subarray view (runtime fix check).
  const d2 = M.Document.openDocument(signedPdf, 'application/pdf')
  const sigDict = d2.getTrailer().get('Root', 'AcroForm', 'Fields').get(0).get('V')
  const r = sigDict.get('ByteRange')
  const [a, b, c, e] = [0, 1, 2, 3].map(i => r.get(i).asNumber())
  const encoded = sigDict.get('Contents').asByteString().slice()
  const padded = new Uint8Array(b + e + 100)
  padded.fill(0xFF)
  padded.set(signedPdf.subarray(a, b), 37)
  padded.set(signedPdf.subarray(c, c + e), 37 + b)
  const view = padded.subarray(37, 37 + b + e)
  assert.equal(view.byteOffset, 37)
  const viewCheck = await checkCMS(view, encoded)
  assert.equal(viewCheck.fingerprint, info.fingerprint)
  d2.destroy()
  console.log('4. signing/check.js non-zero byteOffset subarray check: PASS')

  // 5. Reject tampered PDF and appended trailing byte.
  const tampered = signedPdf.slice()
  tampered[7] = tampered[7] === 54 ? 55 : 54
  await assert.rejects(verifyFile(tampered))
  await assert.rejects(verifyFile(new Uint8Array([...signedPdf, 32])))
  console.log('5. Tamper rejection (modified & trailing byte): PASS')

  // 6. Verify windows.ps1 trust check returns structured response.
  const trust = await callWindowsDsc({
    op: 'trust',
    bytes: Buffer.from(info.der).toString('base64'),
    extra: info.extra.map(x => Buffer.from(x).toString('base64'))
  })
  assert.equal(typeof trust.trusted, 'boolean')
  assert(Array.isArray(trust.flags))
  console.log(`6. windows.ps1 trust check: PASS (trusted=${trust.trusted}, flags=${trust.flags.join(',') || 'none'})`)

  doc.destroy()
  console.log('ALL native Windows DSC checks passed.')
} finally {
  rmSync(workDir, {recursive: true, force: true})
  try {
    execFileSync(
      psExe,
      ['-NoProfile', '-NonInteractive', '-Command', `Remove-Item -LiteralPath 'Cert:\\CurrentUser\\My\\${thumbprint}' -Force -ErrorAction SilentlyContinue`],
      {stdio: 'ignore'}
    )
  } catch {}
}
