import { describe, expect, it } from 'vitest';
import path from 'path';
import { resolveNodeLogDir } from '../../../../electron-app/src/utils/nodeLogDir';

describe('resolveNodeLogDir', () => {
  it('uses platform default base directory on mainnet when datadir is not set', () => {
    const winDefault = 'C:\\Users\\user\\AppData\\Roaming\\DeFi Blockchain';
    expect(resolveNodeLogDir(winDefault, {})).toBe(winDefault);
    expect(resolveNodeLogDir(winDefault, null)).toBe(winDefault);
  });

  it('honors custom datadir from defi.conf', () => {
    expect(
      resolveNodeLogDir('/default/.defi', { datadir: '  /mnt/ssd/defichain  ' })
    ).toBe('/mnt/ssd/defichain');
  });

  it('appends testnet3 subdirectory when testnet is enabled', () => {
    expect(
      resolveNodeLogDir('/data/defi', { testnet: '1' })
    ).toBe(path.join('/data/defi', 'testnet3'));
    expect(
      resolveNodeLogDir('/data/defi', { testnet: true })
    ).toBe(path.join('/data/defi', 'testnet3'));
  });

  it('appends regtest subdirectory when regtest is enabled', () => {
    expect(
      resolveNodeLogDir('/data/defi', { regtest: '1' })
    ).toBe(path.join('/data/defi', 'regtest'));
    expect(
      resolveNodeLogDir('/data/defi', { datadir: '/custom', regtest: 1 })
    ).toBe(path.join('/custom', 'regtest'));
  });
});
