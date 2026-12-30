import { ADDNODE, MASTERNODE_OPERATOR } from '../../typings/rpcConfig';

export const REGTEST_SECTION_ALIAS = '__defi_section_regtest__';

/**
 * Maps a network name ("main", "test"/"testnet", "regtest") to the parsed INI
 * object key used for its section in defi.conf. Regtest sections are stored
 * under REGTEST_SECTION_ALIAS so they never collide with top-level `regtest=1`.
 */
export const getConfigSectionKey = (network?: string): string => {
  if (!network) return 'main';
  const normalized = network.toLowerCase();
  if (normalized === 'regtest') return REGTEST_SECTION_ALIAS;
  if (normalized === 'testnet' || normalized === 'test') return 'test';
  return normalized;
};

const REGTEST_SECTION_HEADER_RE = /^([ \t]*)\[regtest\]([ \t]*\r?)$/gim;
const REGTEST_ALIAS_HEADER_RE = new RegExp(
  `^([ \\t]*)\\[${REGTEST_SECTION_ALIAS}\\]([ \\t]*\\r?)$`,
  'gim'
);

// Add squarebrackets masternode_operator/addnode in config file and alias [regtest]
// section headers so ini.parse does not collide with the root-level regtest=0/1 option.
// Idempotent: calling formatConfigFileRead more than once never double-brackets keys.
export const formatConfigFileRead = (fileData: string) => {
  return fileData
    .replace(REGTEST_SECTION_HEADER_RE, `$1[${REGTEST_SECTION_ALIAS}]$2`)
    .replace(
      new RegExp(`${MASTERNODE_OPERATOR}(?!\\[\\])`, 'gi'),
      `${MASTERNODE_OPERATOR}[]`
    )
    .replace(new RegExp(`${ADDNODE}(?!\\[\\])`, 'gi'), `${ADDNODE}[]`);
};

// Remove squarebrackets masternode_operator/addnode in config file and restore
// [regtest] section headers.
export const formatConfigFileWrite = (fileData: string) => {
  return fileData
    .replace(REGTEST_ALIAS_HEADER_RE, '$1[regtest]$2')
    .replace(/masternode_operator[\[\]']+/g, MASTERNODE_OPERATOR)
    .replace(/addnode[\[\]']+/g, ADDNODE);
};
