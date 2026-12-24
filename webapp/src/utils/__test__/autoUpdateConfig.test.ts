import { describe, expect, it } from 'vitest';
import { getAutoUpdateConfig } from '../../../../electron-app/src/utils/autoUpdateConfig';
import {
  REGTEST_SECTION_ALIAS,
  formatConfigFileRead,
  formatConfigFileWrite,
} from '../../../../electron-app/src/configFormat';

describe('getAutoUpdateConfig', () => {
  it('fails closed for empty and invalid versions', () => {
    expect(getAutoUpdateConfig('')).toEqual({ allowPrerelease: false });
    expect(getAutoUpdateConfig('not-a-version')).toEqual({
      allowPrerelease: false,
    });
  });

  it('disables prereleases for GA versions', () => {
    expect(getAutoUpdateConfig('4.2.7')).toEqual({ allowPrerelease: false });
    expect(getAutoUpdateConfig('4.3.0')).toEqual({ allowPrerelease: false });
  });

  it('enables prereleases and beta channel for beta builds', () => {
    expect(getAutoUpdateConfig('4.2.7-beta9')).toEqual({
      allowPrerelease: true,
      channel: 'beta',
    });
    expect(getAutoUpdateConfig('4.2.7-beta.10')).toEqual({
      allowPrerelease: true,
      channel: 'beta',
    });
  });

  it('enables prereleases without custom beta channel for rc builds', () => {
    expect(getAutoUpdateConfig('4.2.7-rc.1')).toEqual({
      allowPrerelease: true,
    });
  });
});

describe('configFormat [regtest] alias round-trip', () => {
  it('aliases [regtest] cleanly without colliding with regtest=1', () => {
    const raw =
      'regtest=1\nserver=1\n[regtest]\nrpcport=19554\n[main]\nrpcport=8554\n';
    const encoded = formatConfigFileRead(raw);
    expect(encoded).toContain(`[${REGTEST_SECTION_ALIAS}]`);
    expect(encoded).toContain('regtest=1');
    const decoded = formatConfigFileWrite(encoded);
    expect(decoded).toBe(raw);
  });
});
