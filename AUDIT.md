# Omega Press PDF 2.20 desktop audit

This is an engineering review and regression pass. It does not certify PDF/X compliance, security, colour accuracy or printer compatibility.

## Findings and changes

| Area | Finding | Change |
|---|---|---|
| Document privacy | Flattening, extracting, merging or producing print copies could retain content hidden by pending marks. | Added checks to these workflows, including signing, protection, optimization and imposition. Ordinary Save still permits an explicitly confirmed private working copy. Use Review to rasterize a redacted copy. |
| Viewer | Rapid navigation rendered two full previews and scanned ink on each page. | Delay composite ink analysis until 150 ms of inactivity. Request it immediately on hover or plate selection. Skip RGB rendering in plate mode. Clear the last closed canvas. |
| Memory | Image exports copied already independent encoded buffers. Temporary pixmaps could survive errors. | Removed redundant PNG/JPEG copies, reused proof plane storage and added cleanup on failures in OCR, conversions, thumbnails and redaction. |
| Editing | An async image read could finish after changing document or page. | Check the destination and selection before applying edits. Validate the first page before switching tabs. |
| Desktop | Multiple Explorer opens could queue large PDF byte arrays behind dialogs. | Deliver one file at a time. Bound recent-file retention to eight files and 128 MiB. This does not bound memory for open documents or undo history. |
| TIFF | A close attempt could discard a running export. | Require finish or cancel before closing. Keep temporary writes separate until success. Preserve strip rendering and automatic BigTIFF. |
| Offline security | No explicit document content policy. | Restrict scripts, workers and connections to local app resources and necessary blob/data sources. Deny permission checks. Keep renderer isolation. |
| Build | Lockfile listed obsolete packages and mismatched app identity. | Match the lockfile to the pinned MuPDF dependency and include it in the release. |

## Evidence

- In a local Chromium run at 1440 × 1000, six immediate alternating page changes on a two-page colour fixture took a median 121.3 ms in 2.19 and 17.7 ms in 2.20 across five timed batches after warm-up. This measures synchronous navigation work, excluding delayed ink analysis, display refresh and printer output. RGB, cyan, total ink and black canvas snapshots matched.
- A display-list optimization was rejected after a 12 × 18 imposed sheet differed from the reference. The shipping renderer still replays page content for each strip.
- UI checks covered measured text, embedded font retention, undo/redo, object duplication, profile matching, process and spot previews, ink coverage, preflight PDF and CSV, forms, verification of signed and altered files, redaction, TIFF layout and digital label imposition on four stock sizes.
- Linux Electron smoke test opened three PDFs in order, ran English OCR and saved a TIFF with an automated destination. Browser tests also exercised Hindi and Bengali OCR.
- Run node release/regression.mjs from the application folder for repeatable checks. The optional node release/large-tiff.mjs destination.tiff test needs a new filename and at least 5 GB free.

## Remaining risks and release checks

- Windows installer and portable builds are unsigned. Test install, upgrade, Open With, printing and uninstall on native Windows before deployment. Keep the original PDF and check output at actual size.
- Check media, output profile, overprint, ink limits, spot colours and BigTIFF support with the intended RIP. The preview and sampled ink estimates cannot certify press output.
- Lossless TIFF preserves the raster at the chosen DPI. Vector text, live text and spot separations are not preserved as editable PDF objects. Extreme jobs still depend on memory, storage, renderer coordinates and filesystem limits.
- Searchable OCR output and private working copies can expose source text. Review redacted copies visually. Signature integrity does not establish issuer trust, certificate revocation status or a trusted signing time.
- This pass did not include a full third-party dependency vulnerability review, long-duration soak tests or independent penetration testing.

## 2.23 UI follow-up

The page navigator previously allocated one button per page. It now renders
nearby pages and shares a 40-entry preview cache with the organizer. A local
1,500-page test at 1600 × 720 used six sidebar and eight organizer buttons
at the tested scroll positions. Tests covered compact mode, first and last
page jumps, keyboard focus, rotation, and combined JPG, PNG, PDF and TIFF
preview order. Header, navigation and inspector controls fit tested widths
of 960, 1070, 1150, 1320 and 1600 CSS pixels. Windows display scaling and
native accessibility tools still need on-device checks.

## 2.24 thumbnail actions
Tested a non-contiguous group in the sidebar and a contiguous range in
Pages. Reopened exported PDFs to verify sequence and rotation. Checked
batch deletion, undo, extraction, select-all and the last-page guard.
In a 1,500-page fixture, edge scrolling moved page 3 beyond the initial
viewport. The repeatable Chromium test is in release/thumbnails.py.

## 2.25 selected-area cropping
Verified the new physical MediaBox and CropBox at all four page rotations
with existing crop offsets and UserUnit scaling. Reopened an interactive
crop and checked its rendered pixels against the selected colour region.
The crop defines the page boundary. It is not secure content removal.

## 2.27 imposition
Regression coverage includes original source IDs on selected pages, independent row pitch,
bleed clearance and mixed label quantities. Preview uses the sheet exporter for artwork.
Preview resolution is bounded for screen memory. Export retains PDF artwork.
Windows and physical printer/cutter validation remain outstanding.

## 3.6
Responsive imposition controls, unit-aware stock comparison and page ranges.
Test at actual size on your equipment before production. The preview warnings cover
geometric fill and scaling, not device-specific colour, registration or RIP compatibility.

## 3.9
Per-user Explorer verbs for local PDF and image files. Document selection mode uses one
launch per file and Windows may limit large selections. Installation and uninstallation
require validation in Explorer. Browser tests cover thumbnail selection and page commands.

## 3.10 colour and press checks
Run node release/press40.mjs with a path to a valid CMYK printer ICC (defaults to Ghostscript default_cmyk.icc).
The ICC header, tag table and bounds are checked before use. This is not exhaustive ICC validation.
Screen rendering uses MuPDF defaults. The ICC header's preferred intent is informational.
Proofs do not model physical paper, calibrated displays, overprint or separate spot plates.
Sampled coverage may miss small details. The scan reduces resolution for large pages and reports
actual sampling density. Presets are editable starting values. PDF/X review is not certification.
Conversion supports direct page RGB text and paths, plus optional compatible 8-bit RGB images.
Review masked images, shadings, forms, annotations, existing CMYK, spot inks and signatures separately.

## 3.11
Reference download requires an explicit click. ECI archive and ICC SHA-256 values are verified before use.
PSO Coated v3 and PSO Uncoated v3 (FOGRA52) are supplied directly by ECI, not distributed in this package.
Machine categories and suggested media do not establish compatibility. Confirm stock support, measurement
condition, calibration and proof acceptance for each device. Press limits are preflight thresholds only.

## 3.12
On-page editing uses decoded PDF content operators and structured text. Hit boxes are
approximate for curves, clipping and overlapping artwork. Page-filling backgrounds are excluded.
The inline text field is an editing aid. The actual font and kerning appear after applying.
New text uses a fixed-width Helvetica annotation. Review long lines and non-Latin glyphs.
Regression checks exercise source movement on rotated pages and duplicate-line exclusion.

3.13  PDF tools and Pages expand below the header. Choose a group to see its commands. Click the active menu again or press Escape to collapse it. File pickers and detailed settings still use dialogs.
3.14  Use the selector at the start of the single command row to change groups. Page navigation and thumbnail selection are in the left sidebar.
3.15  Use the arrow beside Review to fold the right sidebar. Click any mode icon to expand it. The app remembers the sidebar state. Click section headings in Inspect and Review to fold individual groups.
3.16  Fold the left sidebar using the arrow beside Pages or the header sidebar button. Page navigation stays available. Each sidebar remembers its own state.
3.17  Detached CMS test using OpenSSL and pdfsig, modified file rejection, PFX signing and file validation. Windows certificate provider and online chain checks pending native testing.
3.18  Ctrl+F opens live Find. Aa matches case. Enter or F3 moves forward and Shift reverses direction. Escape clears the search. Ctrl+Shift+F shows up to 200 result snippets. MuPDF returns up to 500 highlight rectangles per page. A plus sign flags potentially incomplete counts. Run OCR first on image-only PDFs.
3.19  File menu. Ctrl+O opens files, Ctrl+S or Ctrl+Shift+S saves as PDF, Ctrl+W closes the active document. Compress PDF creates image-only RGB pages and can increase file size. Optimize PDF keeps text and vectors and compares output size before saving. Keep original signed documents.
3.20  File > Watermark opens a live preview in Edit. Select text or PNG/JPEG, drag to move, pull the corner to scale, and drag the round arrow to rotate. Width and position are relative to the page. Check clipping on mixed sizes. Choose opacity and optional all pages, then Apply watermark before Save As. Ctrl+Z undoes the application. The applied mark becomes page content. Printable ASCII uses Helvetica Bold. Other text uses an image of the locally rendered lettering. Original page content stays intact.
3.21  Digital and offset stock comparison, duplex repeat and setup estimates. See release/duplex51.mjs and release/press51.py. Confirm press limits and proof physical alignment before production.

### 3.22 imposition
- release/production52.mjs covers paired layouts, mirrored slot swaps, output selection and mixed quantities.
- release/production52.py exercises the browser preview and checks exported PDF page identities.
- Validate feed direction, driver rotation and registration on the target press before production.
