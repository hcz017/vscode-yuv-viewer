# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 0.1.x | Yes |

## Reporting a vulnerability

Please do not open a public issue for security problems. Use GitHub's private
vulnerability reporting for this repository:

<https://github.com/hcz017/vscode-yuv-viewer/security/advisories/new>

Include the extension version, VS Code version, operating system, and whether
the file was opened locally or over Remote SSH, plus a minimal reproduction
(a small synthetic YUV file when possible).

You can expect an initial response within a few days. Once a fix is available it
will be released as a new version and the advisory will be published.

## Scope and threat model

- The extension only reads files the user explicitly opens (through the custom
  editor, the `YUV: Open File` command, or the compare commands). It never scans
  the workspace or the file system on its own.
- Decoding happens in a webview worker. The webview runs with a restrictive
  Content-Security-Policy and does not load remote resources, evaluate inline
  scripts, or make network requests.
- The extension does not collect telemetry and does not send file contents or
  metadata anywhere.
- Files larger than `yuvViewer.maxFileSizeMB` (default 256 MB) are rejected
  before being read into memory. Malformed frame parameters (odd dimensions,
  inconsistent strides) are validated before decoding.
- Over Remote SSH, file access goes through `vscode.workspace.fs` and therefore
  inherits the trust and permissions of the remote workspace. Treat remote files
  with the same caution as local ones.

Reports about vulnerabilities in VS Code itself, or in third-party dependencies,
should go to the respective upstream projects. Dependency issues that affect
this extension are still welcome here.
