import * as vscode from 'vscode';
import { YuvEditorProvider } from './editor/yuvEditorProvider';

export function activate(context: vscode.ExtensionContext): void {
  const provider = new YuvEditorProvider(context);

  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(YuvEditorProvider.viewType, provider, {
      webviewOptions: { retainContextWhenHidden: true },
      supportsMultipleEditorsPerDocument: false,
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('yuvViewer.open', async (uri?: vscode.Uri) => {
      const target =
        uri ??
        (
          await vscode.window.showOpenDialog({
            canSelectMany: false,
            filters: {
              YUV: ['yuv', 'nv12', 'nv21', 'yv12', 'i420', 'p010'],
            },
          })
        )?.[0];
      if (!target) {
        return;
      }
      await vscode.commands.executeCommand('vscode.openWith', target, YuvEditorProvider.viewType);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('yuvViewer.compareWith', async () => {
      const panel = provider.getActivePanel();
      if (!panel) {
        void vscode.window.showWarningMessage('Open a YUV image first.');
        return;
      }
      const picked = await vscode.window.showOpenDialog({
        canSelectMany: false,
        filters: {
          YUV: ['yuv', 'nv12', 'nv21', 'yv12', 'i420', 'p010'],
        },
        openLabel: 'Compare',
      });
      const uri = picked?.[0];
      if (!uri) {
        return;
      }
      await provider.loadSide(panel, uri, 'right');
    })
  );
}

export function deactivate(): void {
  /* no-op */
}
