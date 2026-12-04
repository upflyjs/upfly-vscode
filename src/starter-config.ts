/**
 * The words of the Create config command, which runs `upfly init`: the CLI writes the starter
 * `upfly.config.json`, with the `$schema` line and the settings it could work out, and never
 * writes over a config that is there.
 */

import type { InitResult } from './contract.js';

/**
 * What the person is told once `upfly init` ran, and what the log keeps: each setting with
 * the CLI's reason for it.
 *
 * @param folder the workspace folder's name
 * @param result the CLI's result
 */
export function starterText(folder: string, result: InitResult): { told: string; logged: string } {
  if (result.file === null) {
    const told = `${folder} has an Upfly config already, which Upfly left as it is.`;
    return { told, logged: told };
  }
  return {
    told: `Upfly wrote upfly.config.json in ${folder}, with the settings it could work out. The Upfly output says why each one is there.`,
    logged: [
      `Upfly wrote upfly.config.json in ${folder}:`,
      ...result.reasons.map((reason) =>
        reason.value === null
          ? `  ${reason.setting}, not written: ${reason.why}`
          : `  ${reason.setting} ${reason.value}: ${reason.why}`,
      ),
    ].join('\n'),
  };
}
