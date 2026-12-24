import {
  isCompatibleNodeVersion,
  parseNodeVersion,
} from '../../../../electron-app/src/utils/nodeVersion';

describe('parseNodeVersion', () => {
  it('parses standard DeFiChain subversion strings', () => {
    expect(parseNodeVersion('/DeFiChain:4.2.7/')?.version).toBe('4.2.7');
    expect(parseNodeVersion('/DeFiChain:4.2.7-beta9/')?.version).toBe(
      '4.2.7-beta.9'
    );
    expect(parseNodeVersion('/DeFiChain:4.2.7-rc.1/')?.version).toBe(
      '4.2.7-rc.1'
    );
    expect(parseNodeVersion('/DeFiChain:4.2.7(custom comment)/')?.version).toBe(
      '4.2.7'
    );
  });

  it('normalizes 4-part version strings to X.Y.Z', () => {
    expect(parseNodeVersion('/DeFiChain:4.2.7.0/')?.version).toBe('4.2.7');
    expect(parseNodeVersion('4.2.5.1')?.version).toBe('4.2.5');
  });

  it('returns null for invalid, empty, or integer-only inputs', () => {
    expect(parseNodeVersion('')).toBeNull();
    expect(parseNodeVersion('unknown')).toBeNull();
    expect(parseNodeVersion('4020700')).toBeNull();
    expect(parseNodeVersion('4.2')).toBeNull();
    expect(parseNodeVersion(undefined as any)).toBeNull();
    expect(parseNodeVersion(null as any)).toBeNull();
  });
});

describe('isCompatibleNodeVersion', () => {
  it('rejects versions older than 4.2.7', () => {
    expect(isCompatibleNodeVersion('/DeFiChain:4.2.5/', '4.2.7')).toBe(false);
    expect(isCompatibleNodeVersion('/DeFiChain:4.2.6/', '4.2.7')).toBe(false);
    expect(isCompatibleNodeVersion('4.2.5', '4.2.7')).toBe(false);
    expect(isCompatibleNodeVersion('4.2.6', '4.2.7')).toBe(false);
    expect(isCompatibleNodeVersion('/DeFiChain:3.2.10/', '4.2.7')).toBe(false);
    expect(isCompatibleNodeVersion('/DeFiChain:4.2.5/', '4.2.7-beta9')).toBe(
      false
    );
    expect(isCompatibleNodeVersion('/DeFiChain:4.2.6/', '4.2.7-beta9')).toBe(
      false
    );
  });

  it('accepts 4.2.7 and newer compatible versions in the same major line', () => {
    expect(isCompatibleNodeVersion('/DeFiChain:4.2.7/', '4.2.7')).toBe(true);
    expect(isCompatibleNodeVersion('4.2.7', '4.2.7')).toBe(true);
    expect(isCompatibleNodeVersion('/DeFiChain:4.2.8/', '4.2.7')).toBe(true);
    expect(isCompatibleNodeVersion('/DeFiChain:4.3.0/', '4.2.7')).toBe(true);
  });

  it('handles prerelease subversion strings using semver precedence', () => {
    expect(
      isCompatibleNodeVersion('/DeFiChain:4.2.7-beta8/', '4.2.7-beta9')
    ).toBe(false);
    expect(
      isCompatibleNodeVersion('/DeFiChain:4.2.7-beta9/', '4.2.7-beta9')
    ).toBe(true);
    expect(
      isCompatibleNodeVersion('/DeFiChain:4.2.7-beta10/', '4.2.7-beta9')
    ).toBe(true);
    expect(
      isCompatibleNodeVersion('/DeFiChain:4.2.7-rc1/', '4.2.7-beta9')
    ).toBe(true);
    expect(isCompatibleNodeVersion('/DeFiChain:4.2.7/', '4.2.7-beta9')).toBe(
      true
    );
    expect(isCompatibleNodeVersion('/DeFiChain:4.2.7-beta9/', '4.2.7')).toBe(
      false
    );
  });

  it('handles subversion comments and 4-part strings', () => {
    expect(
      isCompatibleNodeVersion('/DeFiChain:4.2.7(custom)/', '4.2.7')
    ).toBe(true);
    expect(isCompatibleNodeVersion('/DeFiChain:4.2.7.0/', '4.2.7')).toBe(true);
    expect(isCompatibleNodeVersion('/DeFiChain:4.2.6.9/', '4.2.7')).toBe(false);
  });

  it('rejects incompatible major versions and fails closed on invalid inputs', () => {
    expect(isCompatibleNodeVersion('/DeFiChain:5.0.0/', '4.2.7')).toBe(false);
    expect(isCompatibleNodeVersion('', '4.2.7')).toBe(false);
    expect(isCompatibleNodeVersion('unknown', '4.2.7')).toBe(false);
    expect(isCompatibleNodeVersion('4020700', '4.2.7')).toBe(false);
    expect(isCompatibleNodeVersion('/DeFiChain:4.2.7/', '')).toBe(false);
    expect(isCompatibleNodeVersion('/DeFiChain:4.2.7/', 'invalid')).toBe(false);
  });
});
