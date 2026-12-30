import { describe, expect, it } from 'vitest';
import ini from 'ini';
import { getAutoUpdateConfig } from '../../../../electron-app/src/utils/autoUpdateConfig';
import {
  REGTEST_SECTION_ALIAS,
  formatConfigFileRead,
  formatConfigFileWrite,
  getConfigSectionKey,
} from '../../../../electron-app/src/configFormat';

describe('getAutoUpdateConfig', () => {
  it('fails closed for empty and invalid versions with allowDowngrade disabled', () => {
    expect(getAutoUpdateConfig('')).toEqual({
      allowPrerelease: false,
      allowDowngrade: false,
    });
    expect(getAutoUpdateConfig('not-a-version')).toEqual({
      allowPrerelease: false,
      allowDowngrade: false,
    });
  });

  it('disables prereleases and downgrades for GA versions', () => {
    expect(getAutoUpdateConfig('4.2.7')).toEqual({
      allowPrerelease: false,
      allowDowngrade: false,
    });
    expect(getAutoUpdateConfig('4.3.0')).toEqual({
      allowPrerelease: false,
      allowDowngrade: false,
    });
  });

  it('enables prereleases and beta channel with allowDowngrade disabled for beta builds', () => {
    expect(getAutoUpdateConfig('4.2.7-beta9')).toEqual({
      allowPrerelease: true,
      allowDowngrade: false,
      channel: 'beta',
    });
    expect(getAutoUpdateConfig('4.2.7-beta.14')).toEqual({
      allowPrerelease: true,
      allowDowngrade: false,
      channel: 'beta',
    });
  });

  it('enables prereleases without custom beta channel for rc builds', () => {
    expect(getAutoUpdateConfig('4.2.7-rc.1')).toEqual({
      allowPrerelease: true,
      allowDowngrade: false,
    });
  });
});

describe('configFormat [regtest] alias & wallet section writes', () => {
  it('aliases [regtest] cleanly without colliding with regtest=1', () => {
    const raw =
      'regtest=1\nserver=1\n[regtest]\nrpcport=19554\n[main]\nrpcport=8554\n';
    const encoded = formatConfigFileRead(raw);
    expect(encoded).toContain(`[${REGTEST_SECTION_ALIAS}]`);
    expect(encoded).toContain('regtest=1');
    const decoded = formatConfigFileWrite(encoded);
    expect(decoded).toBe(raw);
  });

  it('is idempotent on addnode and masternode_operator without double-bracketing', () => {
    const raw =
      'regtest=1\naddnode=defi-node-0:19555\nmasternode_operator=abc\n[regtest]\nrpcport=19554\n';
    const once = formatConfigFileRead(raw);
    const twice = formatConfigFileRead(once);
    expect(twice).toBe(once);
    const parsed: any = ini.parse(twice);
    expect(parsed.addnode).toEqual(['defi-node-0:19555']);
    expect(parsed.masternode_operator).toEqual(['abc']);
    expect(parsed['addnode[]']).toBeUndefined();
  });

  it('maps network names to safe INI section keys and persists restored wallet under [regtest]', () => {
    expect(getConfigSectionKey('main')).toBe('main');
    expect(getConfigSectionKey('test')).toBe('test');
    expect(getConfigSectionKey('testnet')).toBe('test');
    expect(getConfigSectionKey('regtest')).toBe(REGTEST_SECTION_ALIAS);

    const raw = 'regtest=1\nserver=1\n[regtest]\nrpcport=19554\n';
    const parsed: any = ini.parse(formatConfigFileRead(raw));
    const sectionKey = getConfigSectionKey('regtest');
    parsed[sectionKey] = parsed[sectionKey] || {};
    parsed[sectionKey].wallet = 'restored.dat';
    parsed[sectionKey].walletdir = '/wallets/regtest';

    const written = formatConfigFileWrite(ini.encode(parsed));
    expect(written).toContain('regtest=1');
    expect(written).toContain('[regtest]');
    expect(written).toContain('wallet=restored.dat');
    expect(written).toContain('walletdir=/wallets/regtest');
  });
});
