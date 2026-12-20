# Omega Press PDF 3.43 engineering audit

## Findings and changes

- Sheet comparison read PDF geometry and built complete placements on every candidate. The new comparison reads geometry once per command and returns after checking the run size and placement limit. It shares no state between documents. Creep adjustments still run when building a selected layout.
- Hidden result buttons, comparison exports and fold navigation retained references to previous plans. Switching workspaces now detaches their handlers and resets the preview canvas. Full document buffers, open tabs and undo history still consume memory.
- Offset rendering previously passed through controls for white and varnish inks. Offset rendering and export now use the offset settings directly.
- Colour validation queried the PDF page count for each listed page. The scan and validation now reuse the count. A scan stops when its workspace is hidden.
- The cropping regression attempted to edit a hidden control. It now selects the resize group before checking unit conversion and saved dimensions.

## Measurements and reproduction

Run node release/bench73.mjs in the application directory. The benchmark uses 400 pages, three sheets in two orientations, sample mixed-colour rates, one warmup and five measured comparisons. The median in separate local runs was 107.4 ms before and 28.1 ms after. Page lookups fell from 2,400 to 400. The six ranked estimates stayed identical. Timings vary with machine and concurrent work. This measures sheet comparison alone.

Run node release/parity73.mjs for 216 comparisons with complete layouts, including rejected fits. Run node release/stream73.mjs for a 4,752,014,712-byte uncompressed BigTIFF stream. The test checks colour samples, header, directory offsets and strip continuity using a counting sink. It does not write the full file to disk.

Serve the application on localhost port 8245 for the Playwright tests. Set CHROMIUM to the browser executable. The lifecycle73 test exercises repeated changes between offset, mixed sizes and simple mode.

## Remaining production checks

Run a native Windows installation and upgrade, check Explorer integration, verify signing hardware and test an actual large disk export. Check RIP separations and a folded dummy before production. Colour suggestions are sampled. The application does not automatically convert K-labelled artwork to grayscale. This review does not certify PDF/X, security, colour accuracy or physical press compatibility.
