import ini from 'ini';
import {
  formatConfigFileRead,
  formatConfigFileWrite,
  REGTEST_SECTION_ALIAS,
} from '../../../../electron-app/src/configFormat';

function roundTripConfig(
  input: string,
  transform?: (parsed: Record<string, any>) => Record<string, any>
): string {
  const parsed = ini.parse(formatConfigFileRead(input)) as Record<string, any>;
  const updated = transform ? transform(parsed) : parsed;
  return formatConfigFileWrite(ini.encode(updated));
}

describe('defi.conf [regtest] section preservation', () => {
  it('preserves [regtest], [test], and [main] alongside root regtest=0', () => {
    const input = [
      'rpcuser=u',
      'rpcpassword=p',
      'rpcauth=a',
      'testnet=0',
      'regtest=0',
      '',
      '[main]',
      'rpcbind=127.0.0.1',
      'rpcport=8554',
      '',
      '[test]',
      'rpcbind=127.0.0.1',
      'rpcport=18554',
      '',
      '[regtest]',
      'rpcbind=127.0.0.1',
      'rpcport=19554',
      'addnode=127.0.0.1:19555',
      '',
    ].join('\n');

    const parsed = ini.parse(formatConfigFileRead(input)) as Record<string, any>;
    expect(parsed.regtest).toBe('0');
    expect(parsed.testnet).toBe('0');
    expect(parsed.main).toEqual({ rpcbind: '127.0.0.1', rpcport: '8554' });
    expect(parsed.test).toEqual({ rpcbind: '127.0.0.1', rpcport: '18554' });
    expect(parsed[REGTEST_SECTION_ALIAS]).toEqual({
      rpcbind: '127.0.0.1',
      rpcport: '19554',
      addnode: ['127.0.0.1:19555'],
    });

    const output = roundTripConfig(input);
    expect(output).not.toContain(REGTEST_SECTION_ALIAS);
    expect(output).toContain('regtest=0');
    expect(output).toContain('[main]');
    expect(output).toContain('[test]');
    expect(output).toContain('[regtest]');
    expect(output).toContain('rpcport=19554');
    expect(output).toContain('addnode=127.0.0.1:19555');
  });

  it('preserves [regtest] alongside root regtest=1', () => {
    const input = [
      'rpcuser=u',
      'rpcpassword=p',
      'regtest=1',
      '',
      '[regtest]',
      'rpcbind=127.0.0.1',
      'rpcport=19554',
      '',
    ].join('\n');

    const output = roundTripConfig(input);
    expect(output).not.toContain(REGTEST_SECTION_ALIAS);
    expect(output).toContain('regtest=1');
    expect(output).toContain('[regtest]');
    expect(output).toContain('rpcport=19554');
  });

  it('preserves [regtest]-only config when saveUiConfig merges root regtest=0', () => {
    const input = [
      'rpcuser=u',
      'rpcpassword=p',
      '',
      '[regtest]',
      'rpcbind=127.0.0.1',
      'rpcport=19554',
      '',
    ].join('\n');

    const output = roundTripConfig(input, (parsed) => ({
      ...parsed,
      testnet: parsed.testnet ?? '0',
      regtest: parsed.regtest ?? '0',
    }));

    expect(output).not.toContain(REGTEST_SECTION_ALIAS);
    expect(output).toContain('regtest=0');
    expect(output).toContain('[regtest]');
    expect(output).toContain('rpcbind=127.0.0.1');
    expect(output).toContain('rpcport=19554');
  });

  it('handles Windows CRLF line endings', () => {
    const input = [
      'rpcuser=u',
      'regtest=0',
      '',
      '[regtest]',
      'rpcbind=127.0.0.1',
      'rpcport=19554',
      '',
    ].join('\r\n');

    const aliased = formatConfigFileRead(input);
    expect(aliased).toContain(`[${REGTEST_SECTION_ALIAS}]\r\n`);

    const output = roundTripConfig(input);
    expect(output).not.toContain(REGTEST_SECTION_ALIAS);
    expect(output).toContain('[regtest]');
    expect(output).toContain('rpcport=19554');
  });

  it('does not rewrite commented headers or values containing [regtest]', () => {
    const input = [
      '; [regtest]',
      '# [regtest]',
      'comment=[regtest]',
      'regtest=0',
      '[regtest]',
      'rpcport=19554',
    ].join('\n');

    const aliased = formatConfigFileRead(input);
    expect(aliased).toContain('; [regtest]');
    expect(aliased).toContain('# [regtest]');
    expect(aliased).toContain('comment=[regtest]');
    expect(aliased).toContain(`\n[${REGTEST_SECTION_ALIAS}]\n`);

    const output = roundTripConfig(input);
    expect(output).not.toContain(REGTEST_SECTION_ALIAS);
    expect(output).toContain('comment="[regtest]"');
    expect(output).toContain('[regtest]');
    expect(output).toContain('rpcport=19554');
  });

  it('preserves masternode_operator and addnode entries alongside [regtest]', () => {
    const input = [
      'regtest=0',
      '[main]',
      'masternode_operator=op1',
      'masternode_operator=op2',
      'addnode=10.0.0.1',
      '[regtest]',
      'rpcport=19554',
      'addnode=127.0.0.1',
    ].join('\n');

    const output = roundTripConfig(input);
    expect(output).not.toContain(REGTEST_SECTION_ALIAS);
    expect(output).toContain('masternode_operator=op1');
    expect(output).toContain('masternode_operator=op2');
    expect(output).toContain('addnode=10.0.0.1');
    expect(output).toContain('[regtest]');
    expect(output).toContain('rpcport=19554');
    expect(output).toContain('addnode=127.0.0.1');
  });
});
