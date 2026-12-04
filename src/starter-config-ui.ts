/**
 * The Create config command: `upfly init` writes a starter `upfly.config.json` in a workspace
 * folder the person chooses, in a workspace VS Code trusts. The CLI never writes over a config
 * that is there, and its refusal reaches the person in its own words, with the next step.
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import type { AgentsPart } from './agents-ui.js';
import type { InitResult } from './contract.js';
import type { Host } from './host.js';
import { CODE_CONFIG_FILES, JSON_CONFIG_FILE, isOldExtensionConfig } from './project-config.js';
import { type StepAction, nextStep } from './refusals.js';
import { starterText } from './starter-config.js';

/**
 * Registers the command.
 *
 * @param context the extension's context
 * @param host the shared runner and log
 * @param agents the coding agents' part, told when a folder gains a config
 */
export function registerStarterConfig(
  context: vscode.ExtensionContext,
  host: Host,
  agents: AgentsPart,
): void {
  async function create(target?: unknown): Promise<string | undefined> {
    if (!vscode.workspace.isTrusted) {
      host.refuse(
        {
          message:
            'This workspace is not trusted, so Upfly changes no file in it. Trust the workspace to create its config.',
          next: null,
          actions: [{ kind: 'trust', title: 'Manage Workspace Trust' }],
        },
        () => void vscode.commands.executeCommand('workbench.trust.manage'),
      );
      return undefined;
    }
    const folder = await folderFor(target);
    if (folder === undefined) return undefined;
    const outcome = await host.run(folder, 'init', [], { label: 'writing upfly.config.json' });
    if (outcome.kind === 'stopped') {
      const old =
        outcome.error.reason === 'CONFIG_EXISTS' &&
        isOldExtensionConfig(readText(path.join(folder.uri.fsPath, JSON_CONFIG_FILE)) ?? '');
      const step = nextStep(
        old ? { ...outcome.error, reason: 'V2_EXTENSION_CONFIG' } : outcome.error,
        'init',
      );
      host.refuse(step, (kind) => void act(folder, kind));
      return step.message;
    }
    if (outcome.kind !== 'result') return undefined;
    const said = starterText(folder.name, outcome.result as InitResult);
    host.log.info(said.logged);
    void vscode.window.showInformationMessage(said.told);
    agents.changed();
    host.refresh(folder);
    await vscode.window.showTextDocument(vscode.Uri.joinPath(folder.uri, JSON_CONFIG_FILE));
    return said.told;
  }

  async function act(folder: vscode.WorkspaceFolder, kind: StepAction['kind']): Promise<unknown> {
    switch (kind) {
      case 'open-config': {
        const file = [JSON_CONFIG_FILE, ...CODE_CONFIG_FILES].find((name) =>
          existsSync(path.join(folder.uri.fsPath, name)),
        );
        return file === undefined
          ? undefined
          : vscode.window.showTextDocument(vscode.Uri.joinPath(folder.uri, file));
      }
      case 'convert-config':
        return vscode.commands.executeCommand('upfly.convertOldConfig', folder.uri);
      case 'output':
        host.log.show();
        return undefined;
      default:
        return undefined;
    }
  }

  context.subscriptions.push(vscode.commands.registerCommand('upfly.createConfig', create));
}

/** The folder named, the only one, or one the person picks. */
async function folderFor(target: unknown): Promise<vscode.WorkspaceFolder | undefined> {
  if (target instanceof vscode.Uri) return vscode.workspace.getWorkspaceFolder(target);
  const folders = (vscode.workspace.workspaceFolders ?? []).filter(
    (folder) => folder.uri.scheme === 'file',
  );
  if (folders.length <= 1) return folders[0];
  return (
    await vscode.window.showQuickPick(
      folders.map((folder) => ({ label: folder.name, description: folder.uri.fsPath, folder })),
      { placeHolder: 'Create the config of which folder?' },
    )
  )?.folder;
}

function readText(file: string): string | null {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}
