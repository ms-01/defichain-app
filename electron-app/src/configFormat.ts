import { ADDNODE, MASTERNODE_OPERATOR } from '../../typings/rpcConfig';

export const REGTEST_SECTION_ALIAS = '__defi_section_regtest__';

const REGTEST_SECTION_HEADER_RE = /^([ \t]*)\[regtest\]([ \t]*\r?)$/gim;
const REGTEST_ALIAS_HEADER_RE = new RegExp(
  `^([ \\t]*)\\[${REGTEST_SECTION_ALIAS}\\]([ \\t]*\\r?)$`,
  'gim'
);

// Add squarebrackets masternode_operator/addnode in config file and alias [regtest]
// section headers so ini.parse does not collide with the root-level regtest=0/1 option.
export const formatConfigFileRead = (fileData: string) => {
  return fileData
    .replace(REGTEST_SECTION_HEADER_RE, `$1[${REGTEST_SECTION_ALIAS}]$2`)
    .replace(new RegExp(MASTERNODE_OPERATOR, 'gi'), `${MASTERNODE_OPERATOR}[]`)
    .replace(new RegExp(ADDNODE, 'gi'), `${ADDNODE}[]`);
};

// Remove squarebrackets masternode_operator/addnode in config file and restore
// [regtest] section headers.
export const formatConfigFileWrite = (fileData: string) => {
  return fileData
    .replace(REGTEST_ALIAS_HEADER_RE, '$1[regtest]$2')
    .replace(/masternode_operator[\[\]']+/g, MASTERNODE_OPERATOR)
    .replace(/addnode[\[\]']+/g, ADDNODE);
};
