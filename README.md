# YUV Viewer for VS Code

View raw YUV frames inside VS Code / Cursor. Works with local files and Remote SSH via `vscode.workspace.fs`.

## Features

- Formats: **NV12**, **NV21**, **YV12**, **I420**, **P010**
- Stride-aware viewing
- Parse width/height (and stride/format hints) from filenames
- Infer resolution from file size when missing
- Manual width/height/stride/format/matrix controls with live re-decode
- Color matrices: **BT.601** (default) / **BT.709**, full range
- Side-by-side compare with synced pan/zoom (optional per-side zoom unlock)
- Pixel probe: YUV + BGR (+ ΔBGR in compare mode)

## Open a file

Open any `.yuv` / `.nv12` / `.nv21` / `.yv12` / `.i420` / `.p010` file, or run **YUV: Open File**.

Filename examples:

- `frame_1920x1080.nv12`
- `w1280_h720_stride1536.yuv`
- `dump_1920x1080_nv21.yuv`

## Compare

With a YUV editor focused, run **YUV: Compare With...** (also in the editor title menu) and pick a second file.

## Develop

```bash
npm install
npm run build
npm test
```

Then press F5 (Run Extension) from the Extension Development Host, or use `.vscode/launch.json`.

## Manual verification checklist

See [docs/manual-verification.md](docs/manual-verification.md).
