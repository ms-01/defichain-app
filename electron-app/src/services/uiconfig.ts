import * as log from './electronLogger';
import { randomBytes } from 'crypto';
import ini from 'ini';
import {
  getFileData,
  checkPathExists,
  writeFile,
  getRpcAuth,
  createDir,
  formatConfigFileWrite,
  formatRPCAuth,
  getPlatform,
} from '../utils';
import { REGTEST_SECTION_ALIAS } from '../configFormat';
import {
  APP_DIR,
  CONFIG_FILE_NAME,
  CONFIG_FILE_PATH_LEGACY,
  MAC,
} from '../constants';
import {
  DEFAULT_RPC_BIND,
  DEFAULT_RPC_PORT,
  RANDOM_USERNAME_LENGTH,
} from '@defi_types/settings';
import {
  CONFIG_DISABLED,
  NetworkTypes,
  RPCConfigItem,
  RPCRemotes,
} from '@defi_types/rpcConfig';
export default class UiConfig {
  async get(): Promise<RPCRemotes> {
    try {
      // check app dir exists
      if (!checkPathExists(APP_DIR)) {
        createDir(APP_DIR);
      }

      // check for default defi config paths
      if (checkPathExists(CONFIG_FILE_NAME)) {
        const existingConfigData = this.getExistingConfig(CONFIG_FILE_NAME);
        const configData = this.saveUiConfig(existingConfigData);
        return configData;
      }

      //* Check for mac if it's on old config location
      if (getPlatform() === MAC && checkPathExists(CONFIG_FILE_PATH_LEGACY)) {
        const existingConfigData = this.getExistingConfig(
          CONFIG_FILE_PATH_LEGACY
        );
        const configData = this.saveUiConfig(existingConfigData);
        return configData;
      }

      // If default conf is not available
      const letters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const bytes = randomBytes(RANDOM_USERNAME_LENGTH);
      const username = Array.from(bytes, (b) => letters[b % letters.length]).join('');
      const { rpcauth, rpcuser, rpcpassword } = getRpcAuth(username);
      const defaultConfig = {
        rpcauth,
        rpcuser,
        rpcpassword,
        rpcbind: DEFAULT_RPC_BIND,
        rpcport: DEFAULT_RPC_PORT.toString(),
      };
      const configData = this.saveUiConfig(defaultConfig);
      return configData;
    } catch (err) {
      log.error(err);
      throw err;
    }
  }

  getExistingConfig(path: string): RPCConfigItem {
    // getFileData already applies formatConfigFileRead
    const fileData = getFileData(path);
    const configData = ini.parse(fileData) as RPCConfigItem;
    // check for required data in default config
    const missing = (['rpcauth', 'rpcuser', 'rpcpassword'] as const).filter(
      (key) => !configData[key]
    );

    if (missing.length === 0) {
      return configData;
    }
    throw new Error(
      `Invalid configuration in ${path}: missing required field(s): ${missing.join(
        ', '
      )}. Add them or remove the file to regenerate defaults.`
    );
  }

  saveUiConfig = (
    existingConfigData: Partial<RPCConfigItem> = {}
  ): RPCRemotes => {
    const networks = [NetworkTypes.MAIN, NetworkTypes.TEST];
    const remotes = [];
    const uiConfigData: any = {
      ...existingConfigData,
      rpcauth: formatRPCAuth(
        existingConfigData.rpcuser,
        existingConfigData.rpcpassword
      ),
      rpcuser: existingConfigData.rpcuser,
      rpcpassword: existingConfigData.rpcpassword,
      rpcconnect: existingConfigData.rpcbind ?? DEFAULT_RPC_BIND,
      testnet: existingConfigData.testnet ?? CONFIG_DISABLED,
      regtest: existingConfigData.regtest ?? CONFIG_DISABLED,
    };

    //* Set on respective networks
    delete uiConfigData.rpcbind;
    delete uiConfigData.rpcport;
    delete uiConfigData.addnode;
    delete uiConfigData.masternode_operator;
    delete uiConfigData.spv;
    delete uiConfigData.gen;

    networks.forEach((n: string) => {
      uiConfigData[n] = uiConfigData[n] ?? {};
      uiConfigData[n].rpcbind =
        uiConfigData[n].rpcbind ??
        existingConfigData.rpcbind ??
        DEFAULT_RPC_BIND;
      uiConfigData[n].rpcport =
        uiConfigData[n].rpcport ??
        existingConfigData.rpcport ??
        DEFAULT_RPC_PORT;
      //* If main network, copy root configs to network to prevent startup errors
      if (n === NetworkTypes.MAIN) {
        remapConfigIfExisting(uiConfigData[n], existingConfigData, 'addnode');
        remapConfigIfExisting(
          uiConfigData[n],
          existingConfigData,
          'masternode_operator'
        );
        remapConfigIfExisting(uiConfigData[n], existingConfigData, 'spv');
        remapConfigIfExisting(uiConfigData[n], existingConfigData, 'gen');
      }
    });

    const isRegtestEnabled =
      uiConfigData.regtest === '1' ||
      uiConfigData.regtest === true ||
      uiConfigData.regtest === 1;
    if (isRegtestEnabled || uiConfigData[REGTEST_SECTION_ALIAS]) {
      const regtestSection =
        uiConfigData[REGTEST_SECTION_ALIAS] &&
        typeof uiConfigData[REGTEST_SECTION_ALIAS] === 'object'
          ? uiConfigData[REGTEST_SECTION_ALIAS]
          : {};
      regtestSection.rpcbind =
        regtestSection.rpcbind ??
        existingConfigData.rpcbind ??
        DEFAULT_RPC_BIND;
      regtestSection.rpcport =
        regtestSection.rpcport ??
        existingConfigData.rpcport ??
        '19554';
      remapConfigIfExisting(regtestSection, existingConfigData, 'addnode');
      remapConfigIfExisting(
        regtestSection,
        existingConfigData,
        'masternode_operator'
      );
      remapConfigIfExisting(regtestSection, existingConfigData, 'spv');
      remapConfigIfExisting(regtestSection, existingConfigData, 'gen');
      uiConfigData[REGTEST_SECTION_ALIAS] = regtestSection;
    }

    const defaultConfigData = ini.encode(uiConfigData);
    const newData = formatConfigFileWrite(defaultConfigData);
    writeFile(CONFIG_FILE_NAME, newData);
    remotes.push(uiConfigData);
    return { remotes };
  };
}

const remapConfigIfExisting = (
  configData: any,
  source: any,
  property: string
): void => {
  if (configData[property] != null || source[property] != null) {
    configData[property] = configData[property] ?? source[property];
  }
};
