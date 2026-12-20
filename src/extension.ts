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
    vscode.commands.registerCommand(
      'yuvViewer.compareFiles',
      async (uri?: vscode.Uri, selected?: vscode.Uri[]) => {
        // The clicked file becomes the left image; the other selection is the right one.
        const unique = new Map<string, vscode.Uri>();
        for (const candidate of [uri, ...(selected ?? [])]) {
          if (candidate) {
            unique.set(candidate.toString(), candidate);
          }
        }
        const files = [...unique.values()];
        if (files.length > 2) {
          void vscode.window.showWarningMessage('Select exactly two YUV files to compare.');
          return;
        }
        const left = files[0];
        if (!left) {
          void vscode.window.showWarningMessage('Select two YUV files to compare.');
          return;
        }
        let right: vscode.Uri | undefined = files[1];
        if (!right) {
          right = (
            await vscode.window.showOpenDialog({
              canSelectMany: false,
              filters: {
                YUV: ['yuv', 'nv12', 'nv21', 'yv12', 'i420', 'p010'],
              },
              openLabel: 'Compare',
            })
          )?.[0];
          if (!right) {
            return;
          }
        }
        await provider.openCompare(left, right);
      }
    )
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
