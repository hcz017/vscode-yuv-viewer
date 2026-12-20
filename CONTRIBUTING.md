# Contributing

Thanks for taking the time to contribute. This document covers the local workflow and the expectations for pull requests.

## Requirements

- Node.js 20 or newer (CI runs on 20 and 22; `.nvmrc` pins 22)
- npm 10 or newer
- VS Code 1.85 or newer for manual testing

## Setup

```bash
npm ci
npm run build
npm test
```

Press **F5** in VS Code (or use `.vscode/launch.json`) to start an Extension Development Host, then open any file from `samples/`.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run build` | Bundle `src/` and `media/webview/` into `dist/` with esbuild |
| `npm run watch` | Rebuild on change |
| `npm run lint` | TypeScript type check (`tsc --noEmit`) |
| `npm test` | Unit tests (Vitest) |
| `npm run package` | Produce a `.vsix` with `vsce` |
| `bash scripts/build-extension.sh` | Install dependencies and package in one step |

## Project layout

| Path | Contents |
| --- | --- |
| `src/extension.ts` | Activation, command registration |
| `src/editor/` | Custom editor provider, webview HTML/CSS, host ↔ webview messaging |
| `src/meta/` | File-name parsing, frame size math, resolution inference |
| `src/shared/` | Types shared by the extension host and the webview |
| `media/webview/` | Canvas rendering, toolbar UI, viewport, compare logic, decoders |
| `tests/` | Unit tests for `src/meta` and the color conversion |
| `samples/` | Tiny generated YUV fixtures (`node scripts/gen-sample.mjs` regenerates them) |
| `docs/` | Manual verification checklist |

Useful test files: `samples/gray_64x48.nv12`, `samples/redish_64x48.nv12`, `samples/gray_64x48.i420`.

## Making changes

- Keep changes focused; avoid unrelated refactors in the same pull request.
- Match the existing code style (2 spaces, single quotes, explicit return types on exported functions).
- Comments are only needed where the logic is not self-evident.
- Add or update tests when you touch `src/meta/` or the color conversion code.
- Update `README.md`, `README.zh-CN.md`, and `CHANGELOG.md` when behavior or UI changes.
- Webview code must not load remote resources; keep the CSP in `yuvEditorProvider.ts` intact.

## Manual verification

Before opening a pull request that touches rendering or compare behavior, walk through [docs/manual-verification.md](docs/manual-verification.md) and mention which items you checked.

## Commit messages

- Use the imperative mood and a short subject line (`Add title-bar compare entry`).
- Reference the affected area in the body when it helps (`webview`, `editor`, `meta`).
- Keep one logical change per commit.

## Pull requests

- Describe the problem, the approach, and how you tested it.
- Include before/after screenshots for UI changes when possible.
- Link the issue the pull request addresses, if any.
- CI must pass (`lint`, `test`, `build`, `package`).

## Reporting bugs and requesting features

Use the issue templates in `.github/ISSUE_TEMPLATE/`. For security issues, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.
