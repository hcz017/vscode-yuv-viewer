# YUV Viewer for VS Code

[![CI](https://github.com/hcz017/vscode-yuv-viewer/actions/workflows/ci.yml/badge.svg)](https://github.com/hcz017/vscode-yuv-viewer/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

View raw YUV frames inside VS Code / Cursor. Works with local files and Remote SSH via `vscode.workspace.fs`.

[中文说明](README.zh-CN.md)

## Features

- Formats: **NV12**, **NV21**, **YV12**, **I420**, **P010**
- Stride-aware viewing
- Parse width/height (and stride/format hints) from filenames
- Infer resolution from file size when missing
- Manual width/height/stride/format/matrix controls with live re-decode
- Color matrices: **BT.601** (default) / **BT.709**, full range
- Side-by-side compare with synced pan/zoom (optional per-side zoom unlock)
- Pixel probe: YUV + BGR (+ ΔBGR in compare mode)

## Install

Requires VS Code 1.85 or newer. Cursor and other VS Code based editors work too.

Build and install the extension from source:

```bash
npm ci
npm run package
code --install-extension yuv-viewer-0.1.0.vsix
```

## Open a file

Open any `.yuv` / `.nv12` / `.nv21` / `.yv12` / `.i420` / `.p010` file, or run **YUV: Open File**.

Filename examples:

- `frame_1920x1080.nv12`
- `w1280_h720_stride1536.yuv`
- `dump_1920x1080_nv21.yuv`

## Compare

With a YUV editor focused, start a comparison from any of:

- the **compare icon** in the editor title bar (top right)
- the **Compare** button in the left pane toolbar
- **YUV: Compare With...** in the Command Palette

Then pick a second file; it opens in the right pane.

You can also select exactly two YUV files in the Explorer, right-click, and choose **YUV: Compare Selected Files**. The clicked file becomes the left image and the other one the right. If only one file is selected, the command asks for the second file.

## Develop

```bash
npm ci
npm run build
npm test
```

Then press F5 (Run Extension) from the Extension Development Host, or use `.vscode/launch.json`.

Small fixtures live in `samples/` (`node scripts/gen-sample.mjs` regenerates them). See [CONTRIBUTING.md](CONTRIBUTING.md) for the project layout and pull request expectations.

## Manual verification checklist

See [docs/manual-verification.md](docs/manual-verification.md).

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE). Security issues: see [SECURITY.md](SECURITY.md).

