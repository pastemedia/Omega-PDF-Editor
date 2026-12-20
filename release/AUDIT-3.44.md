# Omega Press PDF 3.44 engineering audit

## Release decision

Suitable for controlled trials. Confirm the new export safeguards against your own documents and verify colour output on your RIP. This is a code review with targeted fixes and regression testing. It is not a PDF/X, security or colour-management certification.

## Findings addressed

| Priority | Area | Finding and remediation |
|---|---|---|
| High | Document privacy | Generated copies could expose content under pending redactions. Added checks to 19 toolbox actions and to the mixed-size, offset and cover workspaces before flattening. Secondary PDFs are checked for comparison highlights, overlays, interleaving and multi-file gang sheets. Confirmed private working-copy Save remains available. |
| High | Comparison | A detected one-pixel change could round to 0% and be called identical. The status now uses the changed-pixel count. Both dimensions are considered when sizing previews. The report covers the union of page areas and added or removed pages. |
| High | Colour proof | Default DeviceGray black appeared on process channels in simulated proofs. Unspecified black now contributes to K only. The simulation uses one temporary page per plate and leaves the source intact. Rendered plate previews use the existing document. |
| High | Variable printing | Sparse worksheet headers and self-closing cells could shift field values or fail import. Excel and CSV now share positional mapping, reject duplicate headers and report populated columns without names. Unclosed CSV quoting stops the import. |
| Medium | Workflow stability | Pending file reads in the toolbox check the active document and dialog again before generating output. The active document is checked before applying a comparison report. |
| Medium | Resource use | Image import avoids redundant byte copies. Print job sizing now accumulates area once per page. Page counts are reused in conversion. Page dictionaries during redaction checks and oversized content streams during editing are released on error. Cancelling flattening avoids serialization. |

## Scope and outstanding work

- Core editor, page actions, browser and workspace. Review covered tab state, undo snapshots, cropping, selection, finding text, annotation and object operations. Undo still holds full PDF snapshots. Measure peak memory on real production jobs before redesigning history.
- Press production. Reviewed the proof, conversion, preflight and imposition paths. Keep manual verification of CMYK/spot separations, grain, fold sequence, finishing allowances and duplex registration. Sampled comparisons can miss fine details, low-contrast changes and annotations. A full red page in a difference report indicates an unmatched page.
- Desktop and signing. Checked preload and main-process handler names, packaging versions and desktop boundaries. Test native Windows installation, upgrade, uninstall, Explorer routing, actual printer output, hardware DSC, certificate trust and Windows update flows in a Windows lab.
- Import, TIFF, OCR and enhancement. Browser export and stream checks do not establish native disk throughput. OCR quality, language packs in the installed app and model accuracy need a representative scan corpus. Training was not rerun.
- Source and dependencies. Static checks cover syntax, release metadata, relative JavaScript paths and HTML identifiers. Vendored libraries and trained models were not independently audited. No claim of exhaustive line coverage or dependency safety.

## Regression commands

From the source root with Node 24, run node release/tree74.mjs, node release/compare74.mjs, node release/colour74.mjs and node release/variable74.mjs. Serve the application on localhost port 8245 and run python release/toolbox74.py with Playwright, PyMuPDF and CHROMIUM set to the browser executable. The BigTIFF stream test uses a counting sink.

## Synthetic benchmark

Alternating 3.43 and 3.44 locally, one warmup and five timed calls per version, median milliseconds. The comparison used two identical 600 by 700 point vector pages. The proof used page 11 from a 250-page CMYK document and an in-memory canvas stub. Background browser activity and machine load affect timing. These results isolate the engine calls and exclude UI and printer latency.

| Operation | 3.43 | 3.44 |
|---|---:|---:|
| Page comparison | 75.48 | 47.10 |
| Four-channel simulation | 301.09 | 114.33 |
