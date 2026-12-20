# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-20

### Added

- **YUV: Compare Selected Files**: select two YUV files in the Explorer, right-click, and open them directly in compare mode.
- Simplified Chinese UI strings (`package.nls.zh-cn.json`) and a Chinese README.
- Screenshots for single-frame viewing, compare mode, Hold A/B, the Explorer menu, and size suggestions.

### Changed

- Compare is started from the Explorer context menu or the Command Palette; the editor title-bar icon and the toolbar button were removed to keep the viewer chrome minimal.
- Validation warnings now appear as an overlay on the canvas and dismiss themselves, so they no longer shift the layout.
- Extension metadata: real `publisher`, `repository`, `bugs`, `homepage`, `keywords`, and Marketplace packaging without placeholder URLs.

## [0.1.0] - 2026-11-15

### Added

- Custom editor for raw YUV files: NV12, NV21, YV12, I420, P010.
- Stride-aware rendering with manual width / height / stride / format / matrix controls.
- Resolution parsing from file names (`1920x1080`, `1440_1080_1536_1088`, `w1280_h720`, `stride2048`) and inference from file size.
- BT.601 (default) and BT.709 color matrices, full range.
- Side-by-side compare with synchronized pan/zoom, optional per-side zoom, and Hold A/B.
- Pixel probe showing YUV and BGR values, plus ΔBGR in compare mode.
- Remote SSH support through `vscode.workspace.fs`.
- `yuvViewer.maxFileSizeMB` setting to reject oversized files.

[Unreleased]: https://github.com/hcz017/vscode-yuv-viewer/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/hcz017/vscode-yuv-viewer/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/hcz017/vscode-yuv-viewer/releases/tag/v0.1.0
