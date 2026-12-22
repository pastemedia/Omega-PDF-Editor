OMEGA PRESS PDF | Windows x64 | version 3.47

Double-click a PDF text line to edit. Open a static SVG and choose Edit SVG to save a vector copy.
Flex RIP · Export > TIFF > Flex RIP for single-page, uncompressed classic TIFF. Use standard mode for BigTIFF.
Select Text · Use T beside Hand to select and copy page text. Ctrl+A selects the page. Esc exits. Use OCR for scans.
Extract the whole folder and open OmegaPress.exe. Keep the DLLs and resources together.
No installation, account, server or Internet required. Unsigned build.

Open a PDF, select an edit mode, drag on the page and choose Apply edit.
Point at artwork to inspect approximate rendered CMYK. The sum is a screen sample,
not a press profile, separation proof or preflight. Check final plates independently.
Crop changes the visible box only. Text replacement removes intersecting original
characters and overlapping FreeText annotations. Use Latin text and allow enough space for each line.
Artwork removal can delete entire background images and overlapping stamps.
Use Undo (six steps) and inspect before saving. Work with copies of trusted PDFs.
Save a copy keeps additions as printable annotations. Flatten copy bakes annotations
including existing comments into page content. Forms are left interactive.
Confirm the download completed before closing. Signed files can lose signature validity.
Avoid large jobs on low memory systems. No OCR or editing of individual vector nodes.

Source in resources/app. Omega Press PDF is AGPL-3.0-or-later, see LICENSE.
Uses MuPDF.js 1.28.6 (https://github.com/ArtifexSoftware/mupdf.js)
and Electron 45.8.2 (https://github.com/electron/electron/releases/tag/v45.8.2).
Keep license notices. For rebuilding, extract Electron win32-x64, rename electron.exe
to OmegaPress.exe and copy this source folder including node_modules to resources/app.

1.1 | Prepress checks
Select a process channel for a grayscale preview (dark = more ink), or highlight
pixels above the selected total ink limit in red. Limit defaults to 300%. Choose
the correct limit for your press and stock. Peak and area depend on zoom, colour
conversion, antialiasing and 8-bit rounding. These views do not change exported files.
Inspect source colours lists grouped drawing operations. Scan all pages for the
whole job. RGB and low-resolution image rows are amber. PPI uses placed dimensions.
Source values are rounded to two decimals. Spot and DeviceN names come from MuPDF.
This is not an overprint simulation or a PDF/X compliance check.

Test with Ink-check.pdf. Page 1 has a 95/85/75/65 CMYK rectangle and Orange Ink.
Page 2 has RGB text and a 144 ppi image. At 300% the dark rectangle should turn red
in Highlight excess ink. A 320% source total can read about 319% in the preview.

1.2 | Pages
Open Pages in the header. Select a thumbnail, move earlier or later, rotate,
delete, or insert another PDF immediately after the selected page. Close with
Done. Use Undo in the header to reverse recent edits. Save a copy to keep changes.
Resize changes the visible width in millimetres and scales height, content and
page boxes proportionally. Pages with annotation or link objects are blocked.
Split after current page requests two downloads. Extract accepts ranges like
1-3,5 and keeps the first occurrence of each page in the requested order.
Inserted and extracted pages flatten annotations and form appearances. Links,
bookmarks, layers, signatures and document-level colour profiles may be lost.
Use copies, verify print output, and never rely on deletion for secure redaction.

1.3 | Editable objects
Choose Add text, Draw rectangle, Draw ellipse or Insert image. Drag a box and
apply. For multiline text choose Helvetica, Times Roman or Courier, set point
size, alignment and colour. Inspect the result for clipping or missing glyphs.
Edit objects selects FreeText, Square, Circle and Stamp annotations by list or
click. Drag a new box or change position and size in mm. Centre X and Centre Y
use the visible page. Apply commits geometry and style. Stroke extents can
increase the saved bounding box. Changing image proportions can distort artwork.
Save a copy retains editable annotations. Flatten copy removes their editability.
Changing third-party annotations can replace custom appearances and fonts.
Original flattened text and paths are not directly selectable. Replace text
removes intersecting characters and places new text in the selected box.

1.4 | Print production
Choose Print production in the sidebar. Load a local CMYK printer ICC profile
or leave DeviceCMYK selected. The setting affects the ink preview and proof
exports across open files until reset or quit. The RGB composite is unchanged.
Export CMYK proof renders visible pages to 8-bit CMYK images and embeds the
chosen profile as ICCBased. Export four channels produces grayscale pages in
C, M, Y, K order for each original page, dark means more ink. Choose 72, 150
or 300 ppi. Proofs are limited to 24 megapixels per page and 48 per job.
These are raster proofs. Text, layers and paths are flattened and spot inks
become process colour. No PDF/X certification or press overprint simulation.
Inspect source colours flags solid K with other inks, 400% process colour,
registration /All and above-limit source CMYK paint. Image pixels are excluded.
Overprint checks list enabled ExtGState resources on pages and nested forms
up to ten levels. Unused resources can appear. Check actual usage separately.

1.5 | Imposition and marks
Open Imposition & marks. Set sheet size in mm. Grid reads across then down.
Booklet uses two positions per side, left binding, front then back, blank
padding to four pages. No creep compensation. Test duplex orientation before
production. Layout uses 100% size, uniform trim and no automatic scaling.
Auto trim uses TrimBox or CropBox. A numeric inset overrides the source trim
and cuts in from the visible crop. Bleed requires existing space inside CropBox.
Inspect actual artwork coverage. Booklet inner bleed stops at the fold.
Marks use Separation /All and need 6 mm beyond bleed. Verify printer margins.
Single-cell sheets have TrimBox and BleedBox. Multi-cell sheets use marks.
Output intents are preserved or explicitly replaced with the loaded profile.
Assignment does not convert ink values or establish PDF/X compliance. Verify
fonts, layers, transparency, colour and overprint in a production preflight.

1.6 | PDF tools
Use Ctrl+F and Enter for forward text search with wraparound. Up to 500
highlight quads per page. PDF tools runs offline English OCR on the current
page or all pages, skipping pages that already have extractable text. Review
recognition and save a copy to keep the searchable layer. OCR can make text
under visual masks searchable. Do not use it on incompletely redacted files.
Lossless optimization compresses streams and removes unused or duplicate
objects. Already compressed PDFs may see little benefit or grow.
Export encrypted copy uses AES-256. Keep both passwords. Use the owner password
to reopen for editing here. Opening password is for viewing in compatible readers.
Restrictions depend on reader support. Normal saves, proofs and other exports
are NOT encrypted. Use Export encrypted copy again for protected revisions.
The ocr folder includes Tesseract.js 6.0.1, tesseract.js-core 6.1.2 and
@tesseract.js-data/eng 1.0.0 (4.0.0_best_int), Apache 2.0. See ocr/LICENSE,
bundled notices and https://github.com/naptha/tesseract.js.

1.7 | Desktop workspace
Open PDFs in tabs with Ctrl+O or drop files onto the window. Recent lists up to
eight original files in this session only. Clear via Recent. A dot marks edited
tabs. Desktop Save As updates the tab name and clears the edited indicator after a successful write.
Use Ctrl+S for a copy, Ctrl+Z and Ctrl+Y for undo/redo, Ctrl+0 to fit, Ctrl
plus/minus to zoom, Page Up/Down to navigate and Ctrl+F to search. The sidebar
button toggles thumbnails. Inspect shows print tools. Edit shows page editing.
Toggle the ruler icon for mm scales. Drag a selection to read dimensions in
the footer. The moon button switches light and dark and remembers your choice.

1.8 | Edit > Edit source objects
Select an entry in page drawing order. Preview, inspect and apply. Undo is
available from the main toolbar. Existing simple standard Type 1 Helvetica,
Courier and Times text runs support printable ASCII replacement. Check spacing
after edits since changing glyph widths can shift following text. No reflow.
Move, scale or replace a placed image XObject. Offsets are local, so 0.1
usually shifts by one tenth of the image dimension. Shape positions use local
PDF units. Edit one segment at a time (rectangle x y width height, cubic curve
x1 y1 x2 y2 x3 y3). Colours affect both existing stroke and fill paint.
Nested forms, inline-image pages, clipping paths and complex fonts are excluded.
Removal is not secure redaction. Check complex jobs before printing.

1.9 | Inspect > Colour & preflight
PDF/X checks report explicit page boxes, font resource embedding, presence
of a four-channel output profile and direct RGB settings. This is a limited
preparation checklist, not a PDF/X validator. Save report exports text.
Spot ink shows single-colour source tints on text, paths and painted masks.
This is not a final plate. Images, shading, knockout and blending are excluded.
Overprint approximates simple process artwork by replaying grayscale channels.
Use the two-page overprint example. The overlap is blue on page 1 and
magenta on page 2. Complex content is excluded. Verify against a press RIP.
Convert RGB rewrites direct rg/RG settings at 8-bit precision to DeviceCMYK
using the default or loaded profile. It does not convert all RGB objects.
Check skipped pages, output intent, images, forms and overprint before use.

2.0 | Review
Drag a rectangle to add a comment, highlight, underline, strikeout, HTTPS
link, text field or redaction mark. Bookmarks use the current page. Fill
simple writable text fields using Update field. Check links in a PDF reader.
Only Export redacted PDF burns marked rectangles into the image pixels.
All other exports may retain confidential data. The original stays unchanged.
Redaction exports visible page content at 200 ppi RGB, excluding annotations
and widgets. Maximum 60 megapixels per export. Review every page visually,
especially margins, duplicate information and scanned pages. No automatic
sensitive content detection. Protect the exported file separately if needed.
Sign a final unsigned PDF with a trusted local PKCS#12 file containing one
RSA private key. Creates a detached invisible SHA-256 CMS signature on a
separate unencrypted PDF. Verify it independently. Editing a signed file
can invalidate signatures. No trusted timestamp or incremental co-signing. No certificate
or key is supplied. Includes node-forge 1.4.5 (BSD, signing/LICENSE).

2.1 | Export & print
Choose a format and source. Multiple outputs share one ZIP. Files from
different tabs use numeric prefixes. Word extracts text with simple line
formatting. Excel groups text by baseline and horizontal position, one
sheet per page. Check reading order, column alignment and numeric types.
Use OCR first for scans. No conversion recreates complex Office layouts.
Page images are RGB PNG, JPEG or lossless TIFF. Embedded image export
returns painted raster occurrences as PNG and can expose cropped content.
Compact PDF is a lossy RGB image-only copy. Compare size and quality. It
can increase small vector files. PDF tools retains lossless and flatten options.
Ctrl+P prepares RGB page images for the system print dialog. Check paper
size, orientation, scaling and printer margins. For offset work use the
original vector PDF in your RIP. Exports are unencrypted. Marked redaction
pages are blocked. Verify every page before sending documents externally.
Large jobs are memory limited. Reduce resolution or export fewer pages.
Uses fflate 0.8.4 for offline ZIP and Office packaging (archive/LICENSE).

2.2 | Windows x64 release candidate
The setup program installs for the current user. Start menu shortcut included.
Open with registration is optional. Existing PDF defaults are left unchanged.
For portable use, extract all files to a folder before launching OmegaPress.exe.
Open a local PDF up to 256 MB from Explorer or drop it in the app. Shell
opening of network paths is disabled. Additional opens use the current window.
Undo stores up to six snapshots per tab with a 96 MiB target, always keeping
the latest snapshot. The build is unsigned. Test on copies before production.
Build from source: extract Electron 45.8.2 Windows x64 to Omega and move
Omega/electron.exe to the build root. Copy application sources and bundled
dependencies into Omega/resources/app. Install resedit 3.1.1 as a build tool.
Copy release scripts to the build root. Run node brand.mjs, python manifest.py
and makensis setup.nsi (NSIS 3.11). The source archive includes the icon.

2.3 | Source text and object editing
Edit > Edit source objects. Filter by type or search the text, object number
or font name. Locate temporarily compares a page without that object and
outlines the affected area. Preview before applying. Fully hidden objects
may have no visible difference. Preview and Locate do not change the file.
The editor supports simple one-byte TrueType and Type 1 fonts and two-byte
Identity-H Type 0 fonts with usable single-character ToUnicode mappings.
Unsupported runs are omitted. Only unambiguously mapped characters can be
entered. Check glyph appearance and line fit. This cannot reflow paragraphs,
shape complex scripts, resolve ligatures or add missing glyphs. Spaced TJ
runs retain their spacing numbers and require the same character count.
Path and image rotation is local to the object's PDF coordinate system.
Unequal axis scaling may change the apparent proportions. Check the preview.

2.4 | Inspect > Colour & preflight
Ink coverage scans all visible pages at 72, 150 or 300 ppi. Choose the ink
limit specified for your paper and printing process. CSV reports peak total
area coverage, percentage of sampled page above limit, average C/M/Y/K and
first peak coordinates in mm. Includes annotations and converts spots to
process equivalents. No overprint simulation in this report. Sampling can
miss fine detail. The 24-megapixel page limit is reported as unscanned.
Convert RGB defaults to exact RGB black to K only on direct text and path
paint. Optional neutral mode maps equal RGB components to K=1-R. Other colours
use the selected CMYK printer profile or DeviceCMYK. Existing CMYK is left
alone. Optional image conversion handles direct, unmasked 8-bit DeviceRGB
image XObjects. Image blacks use the profile. Nested forms, transparency
masks, inline images and other colour spaces need further checks.
Spot ink can isolate named DeviceN components in supported paint operations.
Overprint can compare simulated and forced knockout process channels for
simple pages. Save preview PNG exports the on-screen sample at preview
resolution. It is not a production separation. Verify with your press RIP.

2.5 | Inspect > Colour & preflight > PDF/X checks
Select PDF/X-1a or PDF/X-4 and adjust desired bleed, image resolution and ink
limit. Run checks. Filter findings by priority and click page numbers to jump.
The reports always include all findings. PDF uses a basic Latin font. CSV and
text preserve Unicode. Unembedded fonts are matched to page text by name.
Unconfirmed names are listed separately. Font substitutions and duplicate
names need manual review. Resource flags may include unused transparency.
Geometry checks measure boxes only. Verify visible artwork extends into bleed.
The embedded four-channel output profile check targets a CMYK workflow.
These are preparation checks only. They do not create, certify or fully
validate PDF/X. Use an independent standards validator and production RIP.

Version 2.6
Choose English, Bengali, Hindi or a mixed English option for offline OCR. Proofread the searchable text before use.
For radio buttons use the same group name and a different option code at each position. Separate dropdown choices with commas. Fill the fields and save a copy. Review comments can be edited or removed unless locked.
Verify signature checks the selected file on disk. It supports a single detached CMS signature covering the entire file. It does not validate certificate trust, identity, revocation or timestamps. Later revisions and unsupported formats may fail verification.
Verification dependency notices are in signing/verification-notices.txt. Rebuild signing/check.js from signing/check.mjs using pkijs 4.0.1, asn1js 4.1.0 and esbuild --bundle --platform=browser --format=esm. Bengali and Hindi trained data come from @tesseract.js-data/ben and hin 1.0.0 (Apache 2.0).

Version 2.7 — Print run estimates
Under Colour & preflight choose Ink coverage and scan all pages. Change Copies to update the totals and CSV without rescanning. Each copy prints every visible page once. Solid-equivalent area is the page area times the mean rendered ink fraction, summed per channel. This is not ink weight or a purchasing estimate. Allow separately for make-ready, waste, marks, ink film and substrate. Failed pages are omitted and totals labelled partial.

Version 2.8
Edit > Edit source objects. Text supports manual breaks, approximate character wrapping and optional kerning reset. New lines use the PDF line origin. Preview carefully because edits can move later text in the same block. Fonts still need matching mapped characters. No automatic document-wide reflow.
Path and image tools add horizontal and vertical mirroring, independent scaling and duplication. Paths can use separate fill and stroke percentages in C M Y K order. Overrides affect existing painting operations. Coordinates are local to each object. Nested forms and inline image editing remain unsupported.
Colour & preflight > Overprint > Rendered CMYK uses the selected printer profile. Combine process plates using the four switches. Rendered plates include annotations and process equivalents of spot inks. This mode does not simulate overprint. Other modes provide approximate overprint and knockout previews for simple artwork.
RGB conversion now handles explicit DeviceRGB colour spaces with sc, scn, SC and SCN, including direct resource aliases. Check nested resources, shadings, ICC spaces and masks independently.
Print production > Export flattened CMYK copy requires a printer ICC profile and a visible TrimBox or ArtBox. Check all pages and the resolution before export. Visible annotations are rendered. The copy loses live text, paths, signatures, layers and spot channels. No PDF/X conformance is asserted. Verify with an independent standards checker and press RIP. The PDF/X checks include additional metadata, actions, layers, ICC header and output intent diagnostics.
Verify signature accepts a SHA-256 certificate fingerprint from an independent trusted source. A match identifies that certificate only. Dates are compared with the local clock. Certificate trust, timestamp, revocation and multiple signatures require a separate validator.

Version 2.9
Open Edit > Edit source objects, select a text run and enable Fit to a measured width. Fit original width reads its horizontal advance, including PDF spacing adjustments, rounds up to 0.01 mm and sets a single left-aligned line. Or enter a width, maximum lines and alignment. Optional shrinking uses half-unit steps down to 6 text units. The specified line spacing remains fixed. Preview reports the resulting size, line count and widest advance. Overflow stops the edit.
Works on independent horizontal text runs with available widths and mapped characters. New lines use the current line origin and reset original kerning. Negative spacing, nonuniform transforms, complex scripts and linked runs can require manual editing. This tool measures advances, not visible ink edges. Always preview overhangs and nearby artwork. It does not move neighbouring objects or reflow later pages.
Run node release/regression.mjs in the source folder for automated checks.

Version 2.10
Choose Edit > Edit source objects. Text previews update after a brief typing pause. Uncheck Live text for manual previews on slower machines. Use Preview for path and image changes. Original and Edited switch views without committing. Zoom to change renders the changed region directly from the PDF. Small differences may not register at the initial comparison resolution.
Apply commits the pending edit even when viewing Original. Close discards the pending edit. Invalid text restores the original view and displays an error. Use Undo after applying an edit.

Version 2.11 — Colour inspection and PDF preflight
Inspect > Black ink map highlights rendered pixels with at least 90% K. Blue marks near K-only pixels with each other process ink at or below 1%. Orange marks mixed black. Red marks all four inks at or above 99%. Percentages refer to the visible rendered page and vary with zoom, antialiasing and the selected profile. The map includes images and cannot identify original object colours.
Inspect source colours > Scan all pages. Filter by space, print warnings or black text risks. Search ink names and object types, filter by page or click a page number to open it. The CSV includes all matching rows and CMYK totals where available. The text report covers the complete scan. Swatches are approximate. Black text risks include pure RGB black, full K plus other inks, 400% CMYK and registration colour. Check printer marks separately.
Print production > PDF output intent. Select an embedded four-channel printer profile and click Use embedded profile. The chosen profile remains active across documents until reset. PDF/X checks compare its bytes with embedded CMYK PDF/X output intents. Different bytes warrant review even when a difference is limited to metadata. The check does not establish PDF/X compliance or press accuracy.

Version 2.12 — Ink sample review
Choose Colour & preflight > Ink coverage. Set the total ink limit and sample resolution, then scan all pages. For pages above the limit the review panel shows up to 12 points, using the highest sampled pixel per roughly 10 mm cell and suppressing nearby peaks. These are representative samples. They do not enumerate every affected region. The overall coverage statistics still use every rendered pixel.
Use the arrows, page selector and sort order to review samples. Toggle the red overlay to see the composite. Save samples CSV includes individual process components, total ink, page, position from the visible top left in mm, limit and ppi. Show on page closes the scan and marks the selected position. Click the ring to dismiss. The overlay does not change the PDF.
Values are rendered estimates using the active profile and include visible annotations. Spot equivalents, transparency and screen resolution can affect appearance. Confirm production separations and overprint on the press RIP.

Version 2.13 — Production and imposition
Choose Imposition & marks. Enter stock in mm or use a preset. Sheet orientation swaps with Swap. Auto fit compares uniform upright and clockwise 90-degree grids at actual size, up to 12 rows by 12 columns. It does not mix orientations. All pages need the same finished dimensions. Trim inset replaces the automatic TrimBox or CropBox. Bleed clips existing content and does not generate new artwork.
Gripper reserves a full strip at the bottom. The optional DeviceCMYK control strip reserves 9 mm at the top with 5 mm patches at 100%, 75%, 50%, 25% per ink. It is a basic visual aid, not a calibrated colour standard. Extra gutter adds to twice the bleed and 10 mm for marks when enabled. Booklets have no gutter at the fold.
Grid, repeat and cut-and-stack assume single-sided production. Repeat fills one side per design. Cut-and-stack requires the first sheet on top, then collect trimmed piles in row order, omitting blanks. Booklets assume duplex with a vertical centre fold. Choose one booklet or separate folded sections, padded to multiples of four. Verify the press flip direction and impose a physical dummy. No creep compensation.
Stock estimates apply the number of copies and round up the extra stock percentage. Exports contain one set. Use the repetition count on press. Layout CSV coordinates are trim origins measured from the sheet top left. Layout numbers and gripper shading are guides only. Preview artwork renders a selected imposed side. Forms and annotations flatten. Verify separations, output intent, bleed content and press clearance before printing.

Version 2.14 — Digital stickers and labels
Open a PDF with one design per page. Choose Stickers & labels or Imposition & marks > Digital. Select 12 × 18 inches (304.8 × 457.2 mm), 11.5 × 18 inches (292.1 × 457.2 mm), A3, A4 or custom stock. Swap rotates the stock. All numeric dimensions are in mm.
Select a finished size or enter width and height. Choose Rectangle or Circle / oval. Equal dimensions give a circle. Best fit compares two uniform grid orientations. Each label uses its source TrimBox or visible crop, scaled proportionally into the finished area. Fill and crop centres and enlarges the artwork to cover the item plus bleed. Fit inside adds white space where needed and requires zero bleed. Always check Preview artwork for clipping, especially with oval shapes.
Edge margin is a symmetric non-printable border. Cut spacing is measured between finished edges and must accommodate both bleeds. Allow extra clearance for cutter error. A 5 mm starting margin is only an example. Confirm your machine's printable area. Digital mode does not use offset gripper settings or press marks.
Full sheets fill one side per source page. Exact copies separate designs or interleave them on shared sheets. Copies are per design. Export includes required sheets, including a partial final side when needed. Extra stock is an estimate. Limits are 10,000 positions per sheet, 200,000 items and 5,000 sheets per job.
Export sheets contains print artwork. Cut guides PDF is a separate matching PDF with 0.25 pt CutContour spot paths and no machine-specific registration marks. Import both files at identical scale and origin in your cutter workflow. Confirm spot naming, optical registration and physical alignment on a test sheet before the run. Print at actual size. Layout CSV uses top-left coordinates.

Version 2.16 — Black corner circles
Stickers & labels now defaults to four solid black vector circles per print sheet. Each has 2.5 mm radius (5 mm diameter) and uses DeviceCMYK 0/0/0/100. Uncheck Four black circles to remove them. The layout chooses top and bottom or side clearance, keeping at least 2 mm between each mark and the artwork bleed. The marks use the same positions on partial and full sheets. Capacity may decrease. The matching cut guide contains item contours only. Confirm that your cutter accepts this mark geometry and print at actual size.

Version 2.17 — Lossless TIFF export
Open Export & print and choose TIFF. Choose the active PDF, current page or all open PDFs. Multipage output creates one TIFF per PDF. Separate pages are numbered. Multiple files are packaged into a ZIP.
Choose RGB, CMYK or grayscale with 8 bits per channel. Load a printer profile in Print production before choosing CMYK to render through and embed that ICC profile. Without one, DeviceCMYK is untagged. RGB and grayscale output are untagged. The visible page and annotations are rendered on an opaque background. Spot colours become process equivalents. Active redaction marks must be resolved first.
TIFF defaults to 600 dpi. Use 300 for photos or 1200 for fine linework when memory allows. Deflate compresses the rendered samples without loss. Uncompressed output stores identical samples directly. Desktop TIFF export streams to disk.
Rasterizing removes searchable text, vectors, interactive content and infinite zoom. Higher resolution cannot restore missing detail in a low-resolution source. Keep your PDF master for edits and archival use.

2.18 | Large-format and transfer printing
In Export & print choose TIFF and Custom width × height next to Resolution.
Enter the finished size in mm, cm, metres, inches or feet. Lock proportions
to resize both dimensions together. Fit keeps the whole page with margins.
Fill crops to cover the sheet. Stretch changes artwork proportions.
At 6 × 3 ft and 100 dpi, expect 7200 × 3600 pixels. Print at 100% and
check size in your RIP. All selected pages share the custom size.
Use horizontal mirroring only if the RIP does not already mirror transfers.
Transparent RGB keeps unpainted areas transparent. Painted white stays
opaque. Generate white ink and varnish channels in your RIP.
TIFF compression preserves rendered pixels. Vector detail is limited by
the selected resolution. Keep the PDF master.

2.19 | Large-format desktop TIFF
TIFF renders in strips at your selected dimensions and DPI, without the
former page, edge and output caps. Each output has its own Save dialog.
Finished files remain if you cancel a later file. Use multipage mode for
one file per document. Files reaching 4 GiB automatically use BigTIFF.
Check RIP compatibility and use NTFS or exFAT for large files. Allow disk
space for the full new file alongside any existing version. Available
memory, disk, renderer and file system constraints still apply.

2.20 | Desktop review and performance
Page navigation defers background ink analysis by 150 ms. Selecting a plate
or pointing at the artwork requests CMYK immediately. Recent documents
are kept in memory for the session up to eight entries and 128 MiB total.
Larger documents can still be opened. Explorer sends one document at a time.
Finish or cancel TIFF export before closing. An interrupted job can leave
a hidden .omega-*.tmp file if the operating system terminates the process.
Resolve redactions before producing copies, merging or imposing. Save a
working copy only for private editing. A working copy may expose original
data. Use Review to export a redacted copy and inspect it before sharing.
See AUDIT.md for tests and remaining limitations.

2.21 | Images, tabs and page management
Open files or drop PDF, JPG/JPEG, PNG, BMP, GIF or classic TIFF files.
Each file gets a tab. Switch with Ctrl+Tab or Ctrl+Shift+Tab. Ctrl+W closes
the active tab. Images become PDF pages and Save a copy writes a PDF.
Check size before printing when source DPI is missing. GIF is static.
Multipage TIFF opens as multiple pages. BigTIFF remains export only.
Image import needs memory to decode the source. Explorer opens files up
to 256 MiB. Use Open files for larger sources where memory permits.
In Pages, insert files, one tab or all other tabs after the current page.
Select the final page to append. Inserted annotations and fields are
flattened. Check the result before sharing. Delete removes the current
page. For Delete range, enter e.g. 2-4, 7. Keep at least one page.
Close Pages and use Ctrl+Z or Ctrl+Y to undo or redo a batch.

2.22 | Multiple images to PDF, PDF merging and page extraction
Choose Combine files on the start screen, in PDF tools, or in Pages.
Add images, PDFs and open tabs in any combination. Sort by name or move
files up and down. The new tab is a separate PDF. Review and Save a copy.
A multipage TIFF contributes one PDF page per frame. Images use decoded
size and orientation. Check print dimensions before production.
For extraction choose Pages, enter a list such as 5, 1-3, 8 and choose
Extract PDF or Extract to new tab. The first occurrence of each page is
kept in the order entered. The original document remains open.
No fixed page-count limit applies to merging or extraction. Large jobs
depend on available RAM, PDF engine capacity, document complexity and
storage. File-size rules for Explorer and individual tools still apply.
Inserted and extracted pages keep page content, including vector text.
Annotations and form appearances are flattened. Bookmarks, interactive
features and digital signatures may be lost. Keep the originals.

2.23 | Workspace and thumbnail improvements
The page sidebar and organizer render visible pages and a small buffer.
Use the button next to Pages to toggle compact thumbnails. Select a
thumbnail, then use arrow keys, Home or End to navigate. Scroll over the
tab bar to reach more tabs. Hover over icon buttons for their labels.
Combine files now shows first-page previews, file types and page counts.
Drag rows or use Move up and Move down. To avoid loading large sources
twice, files over 64 MiB added from disk show a file icon instead.
This preview rule does not restrict combining or page count.

2.24 | Select and rearrange pages
In the thumbnail sidebar or Pages, click a page to select it. Use Ctrl-click
or the round check mark to toggle individual pages. Shift-click extends a
range. Ctrl+Shift-click adds a range. With thumbnail focus, Ctrl+A selects
all pages and Escape returns to the current page.
Drag any selected thumbnail to the blue insertion line. Hold near a list
edge to scroll. A group moves in document order. In Pages, Earlier and
Later are keyboard-accessible alternatives.
Rotate, extract or delete selected pages using the sidebar buttons or
Pages. Click Extract to new tab to review an extracted copy first.
At least one page must remain. Close Pages and use Ctrl+Z to undo a batch.
Extraction keeps the existing rules for redactions and flattened annotations.

2.25 | Crop page and page units
Choose Edit > Crop page. Drag a rectangle or enter Left, Top, Width and
Height measured from the visible top-left corner. Centre on page positions
the rectangle within the current page. Crop to selection makes the rectangle the new
MediaBox and CropBox and aligns existing print boxes without resampling
artwork. You can also draw in Inspect and click Crop to selection.
Content outside the page may still be recovered from PDF streams.
Use redaction for sensitive content.
Choose mm, cm or inches in Inspect, Edit or Pages. Changing units updates
the display and rulers without resizing the PDF. Page units are saved
locally. Production settings and TIFF export keep their own units.
To crop several pages, select their thumbnails first and check Apply to
selected pages. The same offsets and size are used on every selected page.
If any crop is outside a page the entire operation is cancelled. Ctrl+Z
undoes a batch. To scale artwork use Pages > Resize proportionally.

2.26 | Page size on hover
Hover over the page to see its actual width × height in inches, filename
and page number in the lower-left status bar. The readout uses the current
visible page after crop or rotation, independent of zoom and ruler units.

2.27 | Imposition and proofing
Select thumbnails before opening Imposition, or choose all pages or the current page.
Compare stocks for labels, set separate X and Y gaps and inspect the live artwork.
Zoom and drag to pan. Page IDs and colored trim and bleed overlays are preview only.
Use the separate cut PDF at actual size. Check registration on a test sheet before production.

3.6 | Imposition
Choose a layout or open Job templates. Select pages with comma-separated numbers or ranges.
For labels, Compare stocks ranks exact quantities by paper area including extra sheets.
Full-sheet jobs rank by capacity. Dimensions use the selected units. Inspect scaling and crop warnings.
Saved setups are local. Source pages, hand-arranged order and ICC profile are excluded.
Export PDF for printing, Cut PDF for label contours and Job ticket for a text production record.

3.7 | Simple print layout
Pick Combine to place different pages together, Repeat to fill a sheet with one page,
Stickers for labels and cards, Booklet for folding, or Cut & stack for numbered runs.
Choose paper and pages. Check the artwork, quantity and any warnings, then Save print PDF.
Choose Custom for your own dimensions. Advanced shows press settings and export options.
Switching views keeps the same job. Check a sample at actual size before the full run.

3.8 | Pages per sheet and orientation
In Combine, Repeat or Cut & stack, choose Pages per sheet or a custom grid.
A fixed count fits artwork to the grid. Booklets use two positions and stickers use finished sizes.
Click a preview item or type its original page number. Choose Portrait, Landscape or a turn.
Changes apply to every occurrence of that source page for this layout session.
Orientation adjusts the artwork within the slot. Check margins and bleed before printing.

3.9 | Right-click commands
Run Setup with Explorer right-click menus and Open with enabled. Your default PDF viewer stays unchanged.
In Windows 11 use Show more options or Shift+F10. Select local PDFs or images and choose
Open with Omega Press PDF for separate tabs, or Combine files in Omega Press PDF.
Review the file order before creating a new PDF. Explorer may deliver files in a different order.
For large selections use Add files in the Combine window. The portable ZIP does not register menus.
Right-click a page in the sidebar or Pages window. Ctrl-click or Shift-click first to edit a group.
Insert acts at the clicked page. Rotation, extraction, duplication and deletion apply to the selection.
Duplicates flatten annotations and form fields. Delete requires confirmation and keeps at least one page.

3.10 | Print production
1. Load your press CMYK output profile or choose an embedded one. The selected target
   persists across documents until reset. Assignment labels a copy without changing colour values.
2. Soft proof compares screen RGB with simulated process colour. Hover for CMYK percentages
   and total area coverage. Choose individual channels or highlight ink above the limit.
3. Choose press check settings and confirm thresholds with your printer. Check all pages,
   inspect findings in Soft proof and save a PDF or CSV. Peak coordinates are millimetres
   from the visible top left. Rendered ink estimates include annotations.
4. Export a separate converted PDF to change supported RGB paints and optional images.
   The target replaces PDF/X output intents. Existing CMYK numbers are not reseparated.
   Proof and flattened exports are raster files. Always validate a copy before delivery.

3.11 | Machine and media profiles
Open Print production > Output profile. Select a machine group and stock. Switching clears the active profile.
For offset calibrated to FOGRA51 (premium coated) or FOGRA52 (white wood-free uncoated),
choose Download to retrieve the original ECI ICC directly from https://eci.org on request.
No customer document is sent. Profiles are not bundled. Both profiles specify 300% total dot area.
A lower check threshold does not change the separation. Confirm actual ink limits with the operator.
For other conditions, load a measured CMYK printer ICC. Use a unique setup name including machine,
media brand/GSM, inks and screen or print mode. Set limits in Press checks, then Save profile & limits.
Choose a saved entry and Load to reuse it offline. Saved files remain in this local app user profile.
RGB driver profiles, DeviceLinks, proprietary RIP packages and white/varnish plates stay in the RIP.
Never convert twice. For monochrome, use the controller or CTP black curve and verify a single K separation.
The machine list is a planning aid based on the capacity report. No machine has been physically profiled.

3.12 | On-page editing
Double-click supported text in Inspect, or choose Edit > Edit on page.
Type and press Enter to apply, or Escape to cancel. Drag a single isolated text run,
image or path to move it. Use the corner handle to resize artwork proportionally.
Use Add text for a printable FreeText annotation. Click Done editing on page for other tools.
Copy editing relies on unique lines with supported font mappings. Check spacing, available
glyphs and line length in the saved copy. Scans, nested forms and ambiguous text need other tools.
Deleting an object is not redaction. Use the redaction workflow for confidential material.

3.13  PDF tools and Pages expand below the header. Choose a group to see its commands. Click the active menu again or press Escape to collapse it. File pickers and detailed settings still use dialogs.
3.14  Use the selector at the start of the single command row to change groups. Page navigation and thumbnail selection are in the left sidebar.
3.15  Use the arrow beside Review to fold the right sidebar. Click any mode icon to expand it. The app remembers the sidebar state. Click section headings in Inspect and Review to fold individual groups.
3.16  Fold the left sidebar using the arrow beside Pages or the header sidebar button. Page navigation stays available. Each sidebar remembers its own state.

3.17 | Review > Sign with DSC
For a USB DSC, install the provider driver and connect the token. Choose Windows
certificate or USB DSC token and refresh. Windows PowerShell 5.1 and a signing
certificate with a private key in Current User > Personal are required. A raw
PKCS#11 module alone is insufficient. Confirm the thumbprint and enter your PIN
only in the provider window. The app requests a detached CMS signature without
exporting your key. Windows signing and file validation support up to 128 MiB.
Save the signed copy separately. No visible stamp is added.
Review > Validate signatures checks a single detached signature on the original
file from disk. Windows trust is optional and may contact CA servers for chain
and revocation information. It checks current Windows policy, not historical
validity, legal identity or eligibility for a specific e-filing portal.
3.18  Ctrl+F opens live Find. Aa matches case. Enter or F3 moves forward and Shift reverses direction. Escape clears the search. Ctrl+Shift+F shows up to 200 result snippets. MuPDF returns up to 500 highlight rectangles per page. A plus sign flags potentially incomplete counts. Run OCR first on image-only PDFs.
3.19  File menu. Ctrl+O opens files, Ctrl+S or Ctrl+Shift+S saves as PDF, Ctrl+W closes the active document. Compress PDF creates image-only RGB pages and can increase file size. Optimize PDF keeps text and vectors and compares output size before saving. Keep original signed documents.
3.20  File > Watermark opens a live preview in Edit. Select text or PNG/JPEG, drag to move, pull the corner to scale, and drag the round arrow to rotate. Width and position are relative to the page. Check clipping on mixed sizes. Choose opacity and optional all pages, then Apply watermark before Save As. Ctrl+Z undoes the application. The applied mark becomes page content. Printable ASCII uses Helvetica Bold. Other text uses an image of the locally rendered lettering. Original page content stays intact.

3.21 | Imposition > Press setup
Digital starts at 12 x 18 in and 2% extra stock. Offset starts at B2 (700 x 500 mm), 12 mm bottom gripper, a 9 mm CMYK strip and 5% extra. Choosing a preset resets sheet geometry, scaling, back shifts and marks. These are starting points. Confirm your machine margins, gripper, stock and bleed. Custom keeps current dimensions and shows all stock families.
Compare sheets tests the selected pages in both stock orientations. Picking an option switches to automatic capacity without sheet scaling. Check custom slot sizes and label fitting in preview. Paper area rankings include extra stock and setup sheets. Full-sheet label runs prioritize number up.
For two-sided cards use Repeat and Pair fronts & backs. Select consecutive front and back designs in pairs and print the PDF duplex at actual size for the stated number of sets. Check registration on a proof first. Advanced controls include flip and back offsets. Paper & run estimate uses your sheet and impression rates in the same currency. Cost excludes setup impressions, plates, finishing and taxes.

3.22 | Two-sided jobs and mixed label quantities
In Print layout choose Combine, Repeat or Cut & stack and enable Two-sided printing.
Select alternating fronts and backs, all fronts followed by all backs, or one
common back on the last selected page. The first two options need an even page count.
Choose the sheet flip to match the press. Auto rotates backs 180 degrees for
short-edge jobs and 0 degrees for long-edge jobs. Override this if your driver
rotates the back. Check the paired page numbers and print the current sheet on
both sides before running the job. Moving a paired item moves its reverse too.
For separate passes export fronts, then backs in normal or reversed sheet order
according to how you reload the stack.

In Stickers choose Different quantities per design. Enter one count per selected
page in order, e.g. 10,25,7. Use zero to skip a page. Designs share a finished size.
Check the crop warning and inspect edges before printing.

3.23 | Imposition > Mixed sizes
Use one PDF page per design. Combine files first if needed. This separate
single-sided mode uses all pages at actual trim size (crop size if no trim).
Leave quantities blank for one each or type counts like 20,15,9. Zero skips
a page. Enter millimetres for edge margin, gap between bleeds and source
bleed. Crop space must contain the requested bleed. Marks need 10 mm edge
clearance and 9 mm gaps. Check machine gripper clearance separately.
Choose a fitting sheet or add a custom size. The first result uses the least
total paper area among layouts tried, with fewer sheets breaking ties.
Waste includes all area outside trim. The search uses rectangular straight
cuts and optional 90 degree rotations. It does not trace contours or guarantee
a global optimum. Print the complete export once at actual size. The CSV
lists trim rectangles from the top left, not machine cutting instructions.
Limit 250 active designs, 20,000 pieces and 5,000 sheets per layout.

3.24 | Mixed-size duplex and cut steps
Mixed sizes now also supports alternating pairs or all fronts followed by backs.
Enter one count per pair. Use matching trim sizes and orientations. Flip on
the chosen edge. Print Proof PDF at 100% on both sides to check orientation
and registration. The print PDF contains successive front/back pairs.

Cut steps CSV uses the printed front face up. Keep original sheet orientation.
Each sheet starts with the block named Sheet. Measure from the indicated edge
of the input block. Label the resulting left/top part N and right/bottom part F
with the indicated number. Finished blocks correspond to the Positions CSV.
Discard unused scraps. An exact uncut sheet needs no steps. This is a manual
sequence. Check clamp clearances, minimum cuts and blade tolerances separately.

3.25 | Roll panels and material costs
Imposition > Mixed sizes > Media > Roll compares standard widths and an
optional custom width in mm. Enter the maximum length accepted by the RIP
(up to 5080 mm). Each single-sided PDF page is one variable-length panel.
Margin applies to both ends and sides of every panel. Pieces must fit whole.
Print at 100%. Check RIP page sizing, feed and cutter clearance before running.
For sheets or rolls choose Lowest material cost and enter comparable prices
per physical sheet or per linear metre in one currency. Only priced sizes
participate in cost ranking. Rates are session-only. The estimate excludes
ink, finishing, minimum purchase quantities and equipment setup. Area ranking
uses the full width times the sum of panel lengths. Results compare the
rectangular layouts tried, with no guarantee of a global minimum.

3.26 | Round sticker nesting
In Imposition > Mixed sizes choose Round stickers. Use square trim boxes.
The square width sets the finished diameter. Artwork outside the circle plus
requested bleed is clipped. Inspect each design before printing. This mode
compares staggered rows and columns with rectangular layouts. Different
diameters can share a sheet or roll panel. Waste uses circular trim area.
Optional black dots are 5 mm in diameter with centres 4 mm from the corners.
Allow at least 7 mm margin. These are generic, not device-specific marks.
Export Save print PDF and CutContour PDF. The latter contains 0.25 pt spot
paths at trim, one page per physical sheet (front) or roll panel. Import
at 100% with identical origin and orientation. Verify registration, spot
name and cutter clearance on a proof. Positions CSV gives bounding squares.
This mode does not trace irregular shapes or generate guillotine instructions.

3.27 | Transparent artwork and interlocking
Imposition > Mixed sizes > Cut shape > Transparent artwork. Use one design
per transparent PNG or PDF page, with matching crop and trim boxes. Check
the imported dimensions. Blank and solid pages are unsuitable. Disable
180 degree interlocking when the print direction must stay fixed.
The program samples visible alpha at up to 288 dpi and 1800 pixels on the
long edge and constructs one convex outline per page. Inward curves, holes
and gaps between disconnected elements are bridged. Faint pixels and shadows
can expand the path. Inspect the preview and separate CutContour PDF before
cutting. Offset adds 0–20 mm outside the sampled outline. Gap is measured
between cut lines. There is no added printed bleed. Positions CSV describes
the cut bounds. Area is based on the outer contour. Single-sided sheets or
roll panels, up to 40 selected designs and 2,000 pieces. Print at 100%.

3.28 | Follow artwork edges
Choose Imposition > Mixed sizes > Transparent artwork > Follow artwork edges.
The alpha trace follows inward curves. Enable Cut internal holes if enclosed
transparent areas should also be cut. Detached islands may cut separately.
Offset can close narrow channels or holes. Fine and Medium simplify the
sampled outline within 0.05 and 0.15 mm respectively before resolving overlaps.
Use Off for raw pixel edges. Inspect the pink paths and test on scrap first.
Layout spacing still reserves the convex envelope of each design. The cutter
PDF uses the detailed paths. Sampling and the 3.27 job limits still apply.
Highly complex jobs may need fewer pieces or a cleaner alpha channel.
The bundled clipper-lib 6.4.2 module is distributed with clipper58-LICENSE.txt.

3.29 | Multi-angle nesting
In Mixed sizes > Transparent artwork > Allowed rotations choose upright
only, 0 and 180 degrees (default), or steps of 90, 45 or 30 degrees.
The engine compares opposite angle pairs and mixed angles per row. It
keeps the first layout on a tie. The panel caption lists angles used.
For grain or directional media keep designs upright. Positions CSV reports
clockwise rotation from the visible source page and the upper-left bounds
of the rotated envelope. Artwork stays at actual size. Verify the matching
CutContour PDF at 100% before cutting. The search is heuristic and reserves
convex envelopes, even in Follow artwork edges mode.

3.30 | White ink and UV varnish
In Imposition > Mixed sizes choose Transparent artwork and select Print
output. Artwork only is the default. Save a separate White or Varnish
PDF, or include either or both as overprinting Separation colours with
the artwork. Proof PDF uses the same output choice. Standalone spot PDFs
omit registration dots. Keep page size and origin identical in your RIP.
The cyan and magenta alternate colours identify the spots on screen.
Use a spot-aware RIP. Map names exactly and verify the ink order there.
A viewer or printer converting to process colour may print cyan or magenta.

Masks follow artwork opacity, including opaque white pixels. Alpha is the
minimum opacity included, with uniform tint for included pixels. Edge is
signed in mm from -3 to +3. Negative chokes, positive spreads. White starts
at -0.15 mm, varnish at zero. Paths stop at the selected cut boundaries.
Masks use sampled alpha up to 432 dpi or 2400 pixels on the long edge.
Inspect fine lines and holes and proof before production. Original layers
and existing spot colours are not isolated for mask generation.

3.31 | Production presets and DTF transfers
In Mixed sizes choose Transparent artwork. Pick a production preset or
select Available stock to restrict the search to your machine's media.
DTF presets start with 300 or 600 mm rolls, artwork plus white, and
horizontal mirroring. UV starts with A3, artwork plus white and varnish,
and mirroring off. These are generic starting points. Check RIP spot
names, media, clearance, print order and transfer direction with a proof.
Mirror transfer reflects the full finished sheet or panel including the
print, spot plates, marks, proof and cutting paths. CSV coordinates are
measured after reflection. Apply its indicated rotation before reflection.
Disable RIP mirroring when the PDF is already mirrored.
Use Save machine settings to store named presets on this computer. These
include layout, media, mirror, spot names and masks. They exclude customer
artwork, quantities and rates. Reopening print layout resets mirroring
and output to artwork only until a preset or output is selected again.

3.32 | Imposition > Offset
Use a PDF of equal-size single pages in reading order. This tab prepares
single-fold folios. Cut the repeated spreads apart, fold each once down
the vertical spine, nest from outermost to innermost, then gather sections.
The maximum section length balances four-page folios across sections.
Only the end of the job is padded. Optional creep settings are described in 3.33.
Use a physical dummy to check binding, grain, flip and trim before production.

Dimensions are mm. Margin applies on all sides. Include gripper clearance
on both ends for tumble. Gap separates flat spreads. Bleed requires matching
trim boxes with available artwork outside trim. Preview numbers do not print.
Sheetwise uses separate front and back forms and a left-to-right turn.
Work-and-turn uses the same form twice with a left-to-right turn.
Work-and-tumble uses the same form twice with a top-to-bottom flip.
Folio proof exports two pages for a single folio. For same-form methods the
proof repeats that page. Save press forms exports each unique setup once.
Run ticket CSV lists the printing sequence and pages in row order.
Estimates assume the entered ink count per form, setup sheets per form
and two production passes. They exclude running spoilage, setup impressions,
plate replacements and blank plate removal. Check actual separations.

3.33 | Offset binding, folding guide and cost comparison
Enable Binding and creep to shift each page inward while retaining fixed
trim marks. Measure the thickness of one sheet in mm and set the factor
using a folded dummy. Shift = thickness x factor x nesting depth starting
at zero on each section's outermost folio. No horizontal scaling is used.
Extra image beyond trim is used where available. Check the outer-edge
warning and inspect spine crossovers. The spine safety line is preview only.
The folding guide shows front and back spreads after cutting, upright.
Select a spread to preview its press form. A dash indicates a blank.
Compare costs uses sheet price including setup stock, plate price, and a
rate per thousand production impressions, prorated. Enter all three in one
currency. Explicit zero excludes a cost. Select a method to change output.
Estimates exclude setup labour, spoilage, finishing and taxes. The CSV
includes rates, comparisons, and the shift applied on each press form.

3.34 | Offset multi-fold signatures
Choose Offset > Folding scheme > Auto or select 8, 16 or 32 pages.
Auto compares complete jobs using one signature size throughout. It ranks
by total stock then plates, or by estimated cost when rates are enabled.
It pads the last signature with blanks. Smaller schemes may save paper.
This workflow uses separate sheetwise fronts and backs, turned left to
right. Cut repeated signature blocks apart first. Start front up. Follow
the Folding guide steps without rotating the sheet between steps. Moving
halves fold over the stationary half. Trim closed edges and gather in order.
Blue page labels and pink boundaries are preview only. Marks trim the
outer block. Bleed applies at the outside of each block, with neighbouring
panels meeting at folds. There is no added milling or trim allowance between
panels and no multi-fold creep. Plan finishing allowances in the source.
Check the grain, turns and page order on a physical dummy before production.

3.35 | Imposition > Cover
Build the outside wrap of a perfect-bound book at original size. Supply
front and back page numbers in one PDF. Leave the spine page empty for a
blank strip or select a separate spine page with matching trim dimensions.
Right-edge binding reverses front and back placement. Existing full wraps
retain their artwork and use the estimated spine to position centred guides.
Interior pages must include blanks and exclude covers. The estimate uses
rounded-up leaves times measured thickness plus glue. GSM x bulk / 1000
estimates thickness in mm. A bindery measurement overrides the calculation.
Confirm the actual stock, compression, glue and hinge inset with your binder.
Only request bleed where source image extends beyond the trim box. Inspect
image coverage on the proof. The pink trim and spine and dashed blue hinge
guides appear only in the guide proof. CSV positions include the left bleed.
Save cover PDF produces one wrap with TrimBox and BleedBox. Reopen this
PDF to impose multiple covers on a press sheet.

3.36 | Imposition > Cover > Hardcover case
Select Assembly template, Board pages and background, or Existing case wrap.
Enter trimmed text block dimensions and thickness. The standard estimate
adds two board thicknesses to the block. Hollow uses 1.5. Use a custom strip
for a bindery measurement. Board width is block width plus square minus
joint. Board height adds the square at both ends. Turn-ins are included in
the wrap trim. Press bleed is additional. Confirm all sizes on a physical dummy.
Board artwork must match board trim at actual size. The optional spine
page must match strip width and board height. CMYK background fills joints,
turn-ins and any blank spine. Existing artwork must include the turn-ins.
Assembly proofs show pink trim and spine, cyan board positions and folds.
Only the template and proof include guides. CSV edge positions include bleed.

3.37 | Imposition > Mixed sizes > Rank by > Digital vs offset
Enter paper prices for available sheets and select compatible presses.
Use the same currency throughout. Enter zero for any excluded charge.
Digital charges apply per printed side. Offset setup covers plates and
make-ready per side of each distinct layout. Exact repeated layouts share
setup. Duplex repeats require both sides to match. Extra offset sheets
per layout incur stock and impression charges. The per-thousand rate is
prorated. Waste includes setup sheets. Results compare the nesting layouts
found for each stock and use the same printable margins for both presses.
Verify gripper space and stock compatibility. Finishing and tax are excluded.
Select an estimate and use Job ticket PDF for quantities and repeat groups.
The imposed PDF contains net sheets only. Add setup stock at the press.

3.38 | Imposition > Offset > Folding scheme > Fewest blanks
Combine sheetwise sections of 4, 8, 16 and 32 pages at actual size.
The planner pads the final section to a multiple of four. It compares
plans with this minimum padding by cost when rates are enabled, then
by sheet and plate counts. Auto also considers uniform schemes with more
blanks. The largest sections come first. Check the fold guide separately
for each section and follow its run ticket quantity. Repeated sections on
one sheet must be separated before folding. Allow for finishing and verify
grain, page order and folds with a physical dummy. No creep compensation.

3.39 | Imposition > Offset > Perfect binding
Choose a sheetwise folding scheme (4, 8, 16, 32, Auto or Fewest blanks).
Enter the bindery's milling depth per leaf. A 3 mm mill adds a blank
6 mm strip at each spine fold. Finished pages retain their original size.
Leave milling at zero if it is already included in the source. The safe
inset is measured inward from the finished spine and is a visual guide.
Check blue milling strips and dashed safety lines in Trim preview or the
signature proof. Production forms omit these guides. The run ticket lists
flat, folded and finished widths. Verify a physical dummy before printing.

3.40 | Imposition > Offset > Run estimate > Mixed colour book
Enter source page numbers such as 1, 4-8, 20 or type none. Suggest colour
pages renders a sample in CMYK at up to 144 dpi and 1500 pixels on the
long edge. Review the list against RIP separations before production.
Small marks, spot colours, overprints and colour profiles can affect results.
The ink plan assumes four plates if any listed page appears on a form
and one black plate otherwise. Turn and tumble share one form across passes.
Mixed signature order may change to reduce cost without changing reading
order. All methods use the same press rate per thousand impressions.
Save press forms keeps the complete sequence. CMYK forms and K forms save
subsets without changing artwork. Use the run ticket to pair sheet sides.
K is a planning label. The PDF is not converted to black. Check separations.

3.41 | Offset > Mixed colour book > Compare costs
Enable cost ranking. Enter the CMYK rate per thousand impressions.
Leave the K rate empty to reuse that rate or enter a separate price.
Zero excludes that press charge. Prices are prorated per production
impression. Setup stock is charged as paper. The planner counts each
signature at its own repeat yield and charges both passes for turn
or tumble. The run ticket lists impressions, press costs and cost per copy.

3.42 | Offset > Compare sheet sizes
Compare the active sheet and two editable alternatives in millimetres.
Check both directions only if the press can feed both orientations.
Current margins, setup and press rates apply throughout. Auto evaluates
folding schemes on each sheet. Other modes retain the selected scheme.
Rank by gross paper area or enable cost ranking and price all three sizes.
Download the comparison CSV before selecting a result. Selecting another
stock resets the grain direction to unknown. Verify grain and gripper space.

3.43 | Performance and reliability
Sheet comparisons now share a single geometry pass. The full layout is
built only for the selected sheet. Switching tools clears unused layout
results, fold navigation and the old preview canvas. Offset exports no
longer change the nesting ink controls.

3.44 | Document safety and rendering
Prepress toolbox exports now check for pending redactions, including
secondary PDF files. Apply redactions through Review before sharing.
PDF comparison uses a common bounded sampling grid, includes unmatched
pages in the visual report and preserves small detected changes. A red
area can indicate a missing page or page region. This is a sampled visual
comparison of page contents plus a separate text check, not a byte check.
Process simulation works on isolated page copies. Default device-gray black
uses the K plate. Confirm spot inks and overprint on a production RIP.
