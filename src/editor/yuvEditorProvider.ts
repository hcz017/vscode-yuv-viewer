import * as vscode from 'vscode';
import type { HostToWebviewMessage, WebviewToHostMessage } from '../shared/types';
import { resolveOpenParams } from '../meta/resolveOpenParams';

const VIEW_TYPE = 'yuvViewer.editor';

interface YuvDocument extends vscode.CustomDocument {
  readonly uri: vscode.Uri;
}

class YuvCustomDocument implements YuvDocument {
  constructor(public readonly uri: vscode.Uri) {}
  dispose(): void {
    /* no-op */
  }
}

export class YuvEditorProvider implements vscode.CustomReadonlyEditorProvider<YuvDocument> {
  public static readonly viewType = VIEW_TYPE;

  private readonly panels = new Map<string, vscode.WebviewPanel>();
  /** Panels whose webview finished loading and can accept messages. */
  private readonly readyPanels = new Set<string>();
  /** Right-side file waiting for its panel to become ready (compare from Explorer). */
  private readonly pendingRight = new Map<string, vscode.Uri>();

  constructor(private readonly context: vscode.ExtensionContext) {}

  async openCustomDocument(
    uri: vscode.Uri,
    _openContext: vscode.CustomDocumentOpenContext,
    _token: vscode.CancellationToken
  ): Promise<YuvDocument> {
    return new YuvCustomDocument(uri);
  }

  async resolveCustomEditor(
    document: YuvDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void> {
    const key = document.uri.toString();
    this.panels.set(key, webviewPanel);
    webviewPanel.onDidDispose(() => {
      this.panels.delete(key);
      this.readyPanels.delete(key);
      this.pendingRight.delete(key);
    });

    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview')],
    };

    // Register message handler BEFORE assigning html to avoid missing the 'ready' event.
    let loaded = false;
    const tryLoad = (): void => {
      if (loaded) {
        return;
      }
      loaded = true;
      this.readyPanels.add(key);
      void (async () => {
        await this.loadSide(webviewPanel, document.uri, 'left');
        await this.loadPendingRight(key, webviewPanel);
      })();
    };

    webviewPanel.webview.onDidReceiveMessage((msg: WebviewToHostMessage) => {
      if (msg.type === 'ready') {
        tryLoad();
      } else if (msg.type === 'requestCompare') {
        void vscode.commands.executeCommand('yuvViewer.compareWith');
      }
    });

    webviewPanel.webview.html = this.getHtml(webviewPanel.webview);

    // Fallback: if ready was lost or delayed, still attempt load shortly after.
    setTimeout(() => tryLoad(), 500);
  }

  getActivePanel(): vscode.WebviewPanel | undefined {
    for (const panel of this.panels.values()) {
      if (panel.active) {
        return panel;
      }
    }
    for (const panel of this.panels.values()) {
      if (panel.visible) {
        return panel;
      }
    }
    return undefined;
  }

  /** Open `left` in a YUV editor and load `right` into its compare pane once the webview is ready. */
  async openCompare(left: vscode.Uri, right: vscode.Uri): Promise<void> {
    const key = left.toString();
    this.pendingRight.set(key, right);
    await vscode.commands.executeCommand('vscode.openWith', left, VIEW_TYPE);

    const panel = this.panels.get(key);
    if (!panel) {
      this.pendingRight.delete(key);
      void vscode.window.showWarningMessage('Could not open a YUV editor for the selected file.');
      return;
    }
    if (this.readyPanels.has(key)) {
      await this.loadPendingRight(key, panel);
    }
  }

  private async loadPendingRight(key: string, panel: vscode.WebviewPanel): Promise<void> {
    const right = this.pendingRight.get(key);
    if (!right) {
      return;
    }
    this.pendingRight.delete(key);
    await this.loadSide(panel, right, 'right');
  }

  async loadSide(
    webviewPanel: vscode.WebviewPanel,
    uri: vscode.Uri,
    side: 'left' | 'right'
  ): Promise<void> {
    try {
      const maxMb = vscode.workspace.getConfiguration('yuvViewer').get<number>('maxFileSizeMB', 256);
      const stat = await vscode.workspace.fs.stat(uri);
      const maxBytes = Math.max(1, maxMb) * 1024 * 1024;
      if (stat.size > maxBytes) {
        const msg: HostToWebviewMessage = {
          type: 'loadError',
          side,
          message: `File too large (${stat.size} bytes). Limit is ${maxMb} MB.`,
        };
        await webviewPanel.webview.postMessage(msg);
        return;
      }

      const data = await vscode.workspace.fs.readFile(uri);
      // Copy into a fresh ArrayBuffer for reliable structured-clone transfer.
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      const fileName = uri.path.split('/').pop() ?? uri.fsPath;
      const { params, warnings, suggestions } = resolveOpenParams(fileName, data.byteLength);

      const msg: HostToWebviewMessage = {
        type: 'load',
        side,
        uri: uri.toString(),
        fileName,
        bytes: copy.buffer,
        params,
        warnings,
        suggestions: suggestions.map(({ width, height, strideY, strideH, label }) => ({
          width,
          height,
          strideY,
          strideH,
          label,
        })),
      };
      await webviewPanel.webview.postMessage(msg);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const msg: HostToWebviewMessage = {
        type: 'loadError',
        side,
        message: `Failed to read file: ${message}`,
      };
      await webviewPanel.webview.postMessage(msg);
    }
  }

  private getHtml(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview', 'main.js')
    );
    const workerUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview', 'decoder-worker.js')
    );
    const nonce = getNonce();
    const csp = [
      `default-src 'none'`,
      `img-src ${webview.cspSource} data: blob:`,
      `style-src ${webview.cspSource} 'unsafe-inline'`,
      `script-src 'nonce-${nonce}' ${webview.cspSource}`,
      `worker-src ${webview.cspSource} blob:`,
      `connect-src ${webview.cspSource}`,
    ].join('; ');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title></title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: var(--vscode-editor-background);
      --fg: var(--vscode-editor-foreground);
      --border: var(--vscode-panel-border, #444);
      --input-bg: var(--vscode-input-background);
      --input-fg: var(--vscode-input-foreground);
      --btn-bg: var(--vscode-button-background);
      --btn-fg: var(--vscode-button-foreground);
      --warn: var(--vscode-inputValidation-warningForeground, #cca700);
      --error: var(--vscode-errorForeground, #f14c4c);
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; height: 100%; width: 100%;
      background: var(--bg); color: var(--fg);
      font: 12px/1.4 var(--vscode-font-family, system-ui, sans-serif);
      overflow: hidden;
    }
    #app { display: flex; flex-direction: column; height: 100%; }
    .toolbar {
      display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
      padding: 6px 8px; border-bottom: 1px solid var(--border);
      background: var(--bg);
    }
    .toolbar label { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
    .toolbar input[type="number"], .toolbar select {
      background: var(--input-bg); color: var(--input-fg);
      border: 1px solid var(--border); border-radius: 2px; padding: 2px 4px; width: 72px;
    }
    .toolbar select { width: auto; min-width: 72px; }
    .toolbar button {
      background: var(--btn-bg); color: var(--btn-fg);
      border: none; border-radius: 2px; padding: 3px 8px; cursor: pointer;
    }
    .toolbar button.secondary {
      background: transparent; color: var(--fg); border: 1px solid var(--border);
    }
    .toolbar button.active {
      background: var(--btn-bg); color: var(--btn-fg);
      outline: 1px solid var(--vscode-focusBorder, #007fd4);
    }
    .toolbar .grow { flex: 1; }
    .warn {
      position: absolute; top: 8px; left: 8px; right: 8px;
      z-index: 5;
      padding: 6px 10px;
      background: var(--vscode-editorWidget-background, #252526);
      border: 1px solid var(--border);
      border-left: 3px solid var(--warn);
      border-radius: 2px;
      color: var(--fg);
      font-size: 11px;
      pointer-events: none;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
    }
    .suggestions {
      display: flex; flex-wrap: wrap; gap: 4px;
      padding: 0 8px 6px;
    }
    .suggestions button {
      background: transparent; color: var(--fg);
      border: 1px solid var(--border); border-radius: 2px;
      padding: 2px 6px; cursor: pointer; font-size: 11px;
    }
    .suggestions button:hover {
      background: var(--btn-bg); color: var(--btn-fg);
    }
    .error { color: var(--error); padding: 8px; }
    .stages { display: flex; flex: 1; min-height: 0; }
    .pane {
      flex: 1; display: flex; flex-direction: column; min-width: 0;
      border-right: 1px solid var(--border);
    }
    .pane:last-child { border-right: none; }
    .pane.hidden { display: none; }
    .pane-title {
      padding: 4px 8px; border-bottom: 1px solid var(--border);
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .canvas-wrap {
      flex: 1; position: relative; overflow: hidden; background: #111;
      cursor: crosshair;
    }
    canvas.view {
      position: absolute; left: 0; top: 0;
      image-rendering: pixelated;
      transform-origin: 0 0;
    }
    .probe {
      border-top: 1px solid var(--border);
      padding: 6px 8px;
      font-family: var(--vscode-editor-font-family, ui-monospace, monospace);
      font-size: 11px;
      white-space: pre-wrap;
      min-height: 42px;
    }
    #boot {
      padding: 12px;
      color: var(--fg);
      opacity: 0.7;
    }
  </style>
</head>
<body>
  <div id="boot">Loading…</div>
  <div id="app" data-worker-uri="${workerUri}" style="display:none"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function getNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < 32; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}
