# Omega PDF Editor

Omega Press PDF is a free, offline PDF editor for Windows x64. Open PDFs and images in tabs, edit text and objects, and prepare files for digital or large-format printing.

[Latest published Windows release](https://github.com/pastemedia/Omega-PDF-Editor/releases/latest) · [Releases and checksums](https://github.com/pastemedia/Omega-PDF-Editor/releases) · [User guide](README.txt)

Version 3.22 supports paired duplex layouts for Combine, Repeat and Cut & Stack, separate front and back exports, sheet proofs and mixed quantities for same-size labels.

![Selecting pages in Omega Press PDF](docs/workspace.png)

## Features
- Compare digital and offset stock, pair front and back designs, and estimate paper weight, sheet counts and production costs in Imposition.
- Use File → Watermark to position, resize and rotate text or image watermarks. Adjust opacity and apply to one page or all pages.
- Use File for Save As, image-only compression and lossless optimization. Collapse either sidebar for more workspace.
- Find text across pages with Ctrl+F. Use Enter and Shift+Enter to move between matches.
- Sign using a PFX file or a Windows certificate provider. Validate a single detached signature and optionally check Windows trust and revocation online. Hardware token testing is pending.

- Preview imposed artwork, zoom and pan, compare label stocks and adjust horizontal and vertical gaps. [View imposition preview](docs/imposition.png)

- Crop to the selected area using mm, cm or inches. Hover over a page to see its current size in inches.

- Drag selected thumbnails to reorder pages. Rotate, extract or delete a group in one operation.
- Combine PDFs, JPEGs, PNGs and multipage TIFFs. Run offline OCR in English, Hindi or Bengali.
- Check CMYK ink coverage, prepare label sheets and add print-and-cut marks.
- Export lossless TIFF or BigTIFF at a specified print size and resolution.

The Windows build is unsigned. Native Windows installation and physical printer testing are pending. Work on a copy and check output before production. See [audit notes](AUDIT.md).

## Development

Install Node.js and run the following commands from the repository root.

```sh
npm ci
node release/regression.mjs
npx electron@45.8.2 .
```

The repository includes offline OCR and signing assets. For Windows packaging, see [the build instructions](README.txt) and [release scripts](release/).

Licensed under [AGPL-3.0-or-later](LICENSE). Third-party components retain their own licenses.
