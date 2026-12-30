import path from 'path';

export interface NodeConfLike {
  datadir?: string;
  testnet?: string | boolean | number;
  regtest?: string | boolean | number;
}

export const isConfigFlagEnabled = (val: unknown): boolean =>
  val === true || val === 1 || val === '1';

/**
 * Resolves the directory containing defid's active debug.log.
 *
 * Uses custom `datadir` from defi.conf when set, otherwise falls back to the
 * platform default data directory (`%APPDATA%\DeFi Blockchain` on Windows,
 * `~/.defi` on Linux, `~/Library/Application Support/Defi` on macOS), and
 * appends network subdirectories (`testnet3` or `regtest`) when active.
 */
export function resolveNodeLogDir(
  defaultBaseDir: string,
  conf?: NodeConfLike | null
): string {
  const rawDatadir =
    typeof conf?.datadir === 'string' ? conf.datadir.trim() : '';
  const baseDir = rawDatadir || defaultBaseDir;
  if (isConfigFlagEnabled(conf?.regtest)) {
    return path.join(baseDir, 'regtest');
  }
  if (isConfigFlagEnabled(conf?.testnet)) {
    return path.join(baseDir, 'testnet3');
  }
  return baseDir;
}
