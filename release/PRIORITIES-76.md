# Production improvement track following 3.45.0

## Current trial

In Export, choose TIFF and enable Flex RIP. For the reported job choose 72 dpi, Custom, Inches, 60 × 36 and Fit. Export RGB first. Use CMYK only when the RIP is configured to accept it. A selected CMYK printer profile is embedded. Confirm that colour conversion occurs only once in your workflow.

Import the two sample files independently without scaling or printing. Each should measure 60 by 36 inches, show red on the left and blue on the right, and have no white seams. These are import checks, not colour references. Record the RIP name, build, import message, actual dimensions and which file works. For a production proof use a known control target and check measurements on the actual substrate.

Flex RIP uses classic little-endian TIFF, a leading directory and a single contiguous uncompressed strip per file. Rendering still uses bounded chunks. Some older RIPs have a 2 GiB file limit. For files beyond classic TIFF capacity use standard mode with a BigTIFF-capable RIP or split the job. This option never reduces resolution automatically.

Run node release/rip76.mjs and node release/icc76.mjs with the path to a CMYK printer ICC as the latter command's argument. Run release/rip76.py with Playwright, PyMuPDF and Pillow against the app served on local port 8245. The large-tiff test requires a separate temporary file with at least 5 GB free.

## Remaining release checks and development

| Priority | Acceptance test |
|---|---|
| RIP interoperability | Import RGB and CMYK samples and the previously failing artwork into the named production RIP. Confirm scaling and compare a printed crop. |
| Colour and PDF/X | Check process and spot separations, overprints, transparency, output intent and ink limits against a reference RIP and validated PDF/X-1a and PDF/X-4 fixtures. Profile checks alone cannot certify compliance. |
| Recovery | Design opt-in encrypted, per-tab Windows recovery with atomic checkpoints, explicit restore and discard, expiry, and no retention of pending redactions. Test crash, disk-full and interrupted-save recovery. |
| Paragraph editing | Preserve layout and embedded fonts on multiline English, Hindi and Bengali test pages. Verify text extraction and visual differences outside edits. |
| Nesting | Benchmark stock consumption, time, cut order and duplex alignment across mixed shapes, runs and roll widths against saved reference plans. |
| Preflight automation | Show before and after results on a copy. Never apply an unreviewed colour conversion, flattening or bleed correction to the original. |
| Memory and interface | Measure peak memory on large multi-tab jobs. Exercise undo and redo after tab switches. Test keyboard access, scaling at 125–200% and narrow Windows layouts. |
| Signing and updates | Use a verified publisher certificate. Verify publisher, update integrity and rollback with offline, interrupted and invalid downloads before enabling unattended installs. |
| Batch and hot folders | Validate stable-file detection, retries, duplicate suppression, conflict handling and quarantine with isolated input and output paths. |
| JDF/JMF | Agree on device capabilities and validate job tickets and status messages against a test controller before connecting to a live queue. |
