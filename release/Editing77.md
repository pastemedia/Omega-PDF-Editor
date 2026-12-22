# Omega Press PDF 3.47.0 editing guide

Install the Windows x64 setup or extract the portable ZIP and run OmegaPress.exe.

## Edit PDF text

Choose Edit and double-click a line on the page, or choose Edit on page and select the line followed by Edit text. Press Enter to apply, Esc to cancel, or Ctrl+Z after applying to undo. Save a copy and inspect it. Leave Select Text mode first if you were copying text.

The editor first tries the original PDF font and drawing commands. Repeated or fragmented horizontal text may use a substitute Latin font. The hint identifies rebuilt lines. Check spacing, colour and reading order because a rebuilt line is appended to the page content. Overlapping text and links can block replacement. Scans need OCR and outlined letters are shapes. This feature is for editing, not confidential redaction.

## Edit SVG vectors

Open a static SVG and click Edit SVG beside the Hand tool. Select an object, then edit the available properties. Text and tspan elements with child elements must be edited at the individual text span level. Use Undo to revert a field change and Save SVG copy to download the vector file.

The vector editor is separate from PDF editing. The PDF preview remains a raster image of the imported file. Open the exported SVG in another tab to refresh that preview. External resources, animation, scripts and some document types are unsupported. CSS rules may override presentation attributes. Check the saved SVG in your usual vector application.

## Verification

The Chromium regression opens generated PDF and SVG fixtures, edits and undoes changes, and exports copies. PyMuPDF checks the saved PDF text, placement, rendered ink and preserved link. XML parsing verifies the SVG text and rectangle colour. Native Windows testing is pending.
