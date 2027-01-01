import axios from 'axios';
import store from '../app/rootStore';
import {
  RPC_V,
  MAX_TXN_SIZE,
  MAXIMUM_COUNT,
  MAXIMUM_AMOUNT,
  FEE_RATE,
  DEFAULT_MAXIMUM_AMOUNT,
  DEFAULT_MAXIMUM_COUNT,
  DEFAULT_FEE_RATE,
  MASTERNODE_PARAMS_INCLUDE_FROM_START,
  MASTERNODE_PARAMS_MASTERNODE_LIMIT,
  LP_DAILY_DFI_REWARD,
  DEFAULT_BTC_FEE,
} from './../constants';
import * as methodNames from '@defi_types/rpcMethods';
import { rpcResponseSchemaMap } from './schemas/rpcMethodSchemaMapping';
import {
  ITxn,
  IBlock,
  IParseTxn,
  IMasternodeCreatorInfo,
  ITokenCreatorInfo,
  ITokenUpdatorInfo,
  ITokenMintInfo,
} from './interfaces';
import {
  validateSchema,
  getTxnDetails,
  getBlockDetails,
  parseTxn,
  getRpcMethodName,
  getParams,
  getTxnSize,
} from './utility';
import { getFullRawTxInfo } from './transactionProcessor';
import { construct } from './cutxo';
import PersistentStore from './persistentStore';
import { BigNumber } from 'bignumber.js';
import {
  CreateNewWalletModel,
  ListUnspentModel,
  PeerInfoModel,
  SPVSendModel,
  WalletInfo,
} from '../constants/rpcModel';
import { TimeoutLockEnum } from '../containers/SettingsPage/types';
import { PaymentRequestModel } from '@defi_types/rpcConfig';
import lruCache from './lruCache';

export const WALLET_CACHE_PREFIXES = [
  'rpc.getBalance.',
  'rpc.getPendingBalance.',
  'rpc.getWalletInfo.',
  'rpc.getWalletTxnCount.',
  'rpc.getWalletTxns.',
  'rpc.listWalletTransactions.',
  'rpc.listUnspent.',
  'rpc.getTokenBalances.',
  'rpc.getAccount.',
  'rpc.listAccounts.',
  'rpc.getListAccountHistory.',
  'rpc.accountHistoryCount.',
  'rpc.getMempoolEntry.',
  'rpc.getCustomTx.',
  'history.externalOutgoingSends.',
];

/**
 * Clears tip-keyed wallet balance, UTXO, account, and history cache entries so
 * newly broadcast unconfirmed transactions are reflected immediately without
 * waiting for the next block hash.
 */
export const invalidateWalletCaches = (): void => {
  for (const prefix of WALLET_CACHE_PREFIXES) {
    lruCache.deleteByPrefix(prefix);
  }
};

export default class RpcClient {
  client: any;

  constructor(cancelToken?) {
    const state = store.getState();
    const { rpcuser, rpcpassword, rpcconnect } = state.app.rpcConfig;
    const activeNetwork = state.app.rpcConfig[state.app.activeNetwork];
    const rpcport = activeNetwork?.rpcport;

    if (!rpcuser || !rpcpassword || !rpcconnect || !rpcport) {
      throw new Error('Invalid configuration');
    }
    this.client = axios.create({
      baseURL: `http://${rpcconnect}:${rpcport}`,
      auth: {
        username: rpcuser,
        password: rpcpassword,
      },
      cancelToken: cancelToken,
    });
  }

  call = async (path: string, method: string, params: any[] = []): Promise<any> => {
    return await this.client.post(path, {
      jsonrpc: RPC_V,
      id: Math.random().toString().substr(2),
      method,
      params,
    });
  };

  getBlockHash = async (blockNumber: number): Promise<string> => {
    const cacheKey = `rpc.getBlockHash.${blockNumber}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_BLOCK_HASH, [
        blockNumber,
      ]);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  getBlock = async (blockHash: string, verbose: number): Promise<IBlock> => {
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.getBlock.${bestBlockHash}.${blockHash}.${verbose}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_BLOCK, [
        blockHash,
        verbose,
      ]);
      const isValid = validateSchema(
        rpcResponseSchemaMap.get(methodNames.GET_BLOCK),
        data
      );
      if (!isValid) {
        throw new Error(
          `Invalid response from node, ${
            methodNames.GET_BLOCK
          }: ${JSON.stringify(data)}`
        );
      }
      const blockDetails = getBlockDetails(data.result);
      lruCache.put(cacheKey, blockDetails);
      return blockDetails;
    }
    return result;
  };

  getWalletInfo = async (): Promise<WalletInfo> => {
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.getWalletInfo.${bestBlockHash}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_WALLET_INFO, []);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  getRawTransactionOfBlock = async (
    txid: string,
    verbose: boolean,
    blockHash: string
  ): Promise<IParseTxn> => {
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.getRawTransactionOfBlock.${bestBlockHash}.${txid}.${verbose}.${blockHash}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_RAW_TRANSACTION, [
        txid,
        verbose,
        blockHash,
      ]);

      const isValid = validateSchema(
        rpcResponseSchemaMap.get(methodNames.GET_RAW_TRANSACTION),
        data
      );

      if (!isValid) {
        throw new Error(
          `Invalid response from node, ${
            methodNames.GET_RAW_TRANSACTION
          }: ${JSON.stringify(data)}`
        );
      }

      const fullRawTx = getFullRawTxInfo(data.result);
      const parsedTxn = parseTxn(fullRawTx);
      lruCache.put(cacheKey, parsedTxn);
      return parsedTxn;
    }
    return result;
  };

  getLatestSyncedBlock = async (): Promise<number> => {
    const { data } = await this.call('/', methodNames.GET_BLOCK_COUNT, []);
    const isValid = validateSchema(
      rpcResponseSchemaMap.get(methodNames.GET_BLOCK_COUNT),
      data
    );
    if (!isValid) {
      throw new Error(
        `Invalid response from node, ${
          methodNames.GET_BLOCK_COUNT
        }: ${JSON.stringify(data)}`
      );
    }
    return data.result;
  };

  getPeerInfo = async (
    shouldAllowEmptyPeers?: boolean
  ): Promise<PeerInfoModel[]> => {
    const { data } = await this.call('/', methodNames.GET_PEER_INFO, []);
    const schema = rpcResponseSchemaMap.get(methodNames.GET_PEER_INFO) as any;
    if (shouldAllowEmptyPeers && schema?.properties?.result?.minItems) {
      schema.properties.result.minItems = 0;
    }
    const isValid = validateSchema(schema, data);
    if (!isValid) {
      throw new Error(
        `Invalid response from node, ${
          methodNames.GET_PEER_INFO
        }: ${JSON.stringify(data)}`
      );
    }
    return data.result;
  };

  getBalance = async (): Promise<number> => {
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.getBalance.wallet.${bestBlockHash}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_BALANCE, ['*']);
      const isValid = validateSchema(
        rpcResponseSchemaMap.get(methodNames.GET_BALANCE),
        data
      );
      if (!isValid) {
        throw new Error(
          `Invalid response from node, ${
            methodNames.GET_BALANCE
          }: ${JSON.stringify(data)}`
        );
      }
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  getPendingBalance = async (): Promise<number> => {
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.getPendingBalance.${bestBlockHash}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_BALANCES, []);
      const isValid = validateSchema(
        rpcResponseSchemaMap.get(methodNames.GET_BALANCES),
        data
      );
      if (!isValid) {
        throw new Error(
          `Invalid response from node, ${
            methodNames.GET_BALANCES
          }: ${JSON.stringify(data)}`
        );
      }
      lruCache.put(cacheKey, data.result.mine.untrusted_pending);
      return data.result.mine.untrusted_pending;
    }
    return result;
  };

  getNewAddress = async (label, addressType = ''): Promise<string> => {
    const params = [label];
    if (!!addressType && addressType.length > 0) {
      params.push(addressType);
    }
    const { data } = await this.call('/', methodNames.GET_NEW_ADDRESS, params);
    const isValid = validateSchema(
      rpcResponseSchemaMap.get(methodNames.GET_NEW_ADDRESS),
      data
    );
    if (!isValid) {
      throw new Error(
        `Invalid response from node, ${
          methodNames.GET_NEW_ADDRESS
        }: ${JSON.stringify(data)}`
      );
    }
    return data.result;
  };

  accountToUtxos = async (
    fromAddress: string | null,
    toAddress: string,
    amount: string
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.ACCOUNT_TO_UTXOS, [
      fromAddress,
      {
        [toAddress]: amount,
      },
      [],
    ]);
    invalidateWalletCaches();
    return data.result;
  };

  utxosToAccount = async (toAddress: string, amount: string) => {
    const { data } = await this.call('/', methodNames.UTXOS_TO_ACCOUNT, [
      {
        [toAddress]: amount,
      },
    ]);
    invalidateWalletCaches();
    return data.result;
  };

  getTransaction = async (txId: string): Promise<any> => {
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.getTransaction.${bestBlockHash}.${txId}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_TRANSACTION, [
        txId,
      ]);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  setLabel = async (address: string, label: string): Promise<any> => {
    const { data } = await this.call('/', methodNames.SET_LABEL, [
      address,
      label,
    ]);
    return data.result;
  };

  sendToAddress = async (
    toAddress: string | null,
    amount: BigNumber,
    subtractfeefromamount = false
  ): Promise<string> => {
    const txnSize = await getTxnSize();
    if (txnSize >= MAX_TXN_SIZE) {
      await construct({
        maximumAmount: new BigNumber(
          PersistentStore.get(MAXIMUM_AMOUNT) || DEFAULT_MAXIMUM_AMOUNT
        ),
        maximumCount: new BigNumber(
          PersistentStore.get(MAXIMUM_COUNT) || DEFAULT_MAXIMUM_COUNT
        ),
        feeRate: new BigNumber(
          PersistentStore.get(FEE_RATE) || DEFAULT_FEE_RATE
        ),
      });
    }

    const { data } = await this.call('/', methodNames.SEND_TO_ADDRESS, [
      toAddress,
      amount.toFixed(8),
      '',
      '',
      subtractfeefromamount,
    ]);
    invalidateWalletCaches();
    return data.result;
  };

  sendMany = async (amounts: any) => {
    const { data } = await this.call('/', methodNames.SEND_MANY, ['', amounts]);
    invalidateWalletCaches();
    return data.result;
  };

  accountToAccount = async (
    fromAddress: string | null,
    toAddress: string,
    amount: string
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.ACCOUNT_TO_ACCOUNT, [
      fromAddress,
      {
        [toAddress]: amount,
      },
      [],
    ]);
    invalidateWalletCaches();
    return data.result;
  };

  sendTokensToAddress = async (
    toAddress: string,
    amount: string
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.SEND_TOKENS_TO_ADDRESS, [
      {},
      {
        [toAddress]: amount,
      },
    ]);
    invalidateWalletCaches();
    return data.result;
  };

  isValidAddress = async (address: string): Promise<boolean> => {
    const cacheKey = `rpc.isValidAddress.${address}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.VALIDATE_ADDRESS, [
        address,
      ]);

      const isValid = validateSchema(
        rpcResponseSchemaMap.get(methodNames.VALIDATE_ADDRESS),
        data
      );

      if (!isValid) {
        throw new Error(
          `Invalid response from node, ${
            methodNames.VALIDATE_ADDRESS
          }: ${JSON.stringify(data.result)}`
        );
      }
      lruCache.put(cacheKey, data.result.isvalid);
      return data.result.isvalid;
    }
    return result;
  };

  getWalletTxnCount = async () => {
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.getWalletTxnCount.${bestBlockHash}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_WALLET_INFO, []);

      const isValid = validateSchema(
        rpcResponseSchemaMap.get(methodNames.GET_WALLET_INFO),
        data
      );
      if (!isValid) {
        throw new Error(
          `Invalid response from node, ${
            methodNames.GET_WALLET_INFO
          }: ${JSON.stringify(data.result)}`
        );
      }
      lruCache.put(cacheKey, data.result.txcount);
      return data.result.txcount;
    }
    return result;
  };

  getWalletTxns = async (pageNo = 0, pageSize = 1): Promise<ITxn[]> => {
    const count = pageSize;
    const skip = pageNo * pageSize;
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.getWalletTxns.${bestBlockHash}.${pageNo}.${pageSize}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.LIST_TRANSACTIONS, [
        '*',
        count,
        skip,
      ]);

      const isValid = validateSchema(
        rpcResponseSchemaMap.get(methodNames.LIST_TRANSACTIONS),
        data
      );

      if (!isValid) {
        throw new Error(
          `Invalid response from node, ${
            methodNames.LIST_TRANSACTIONS
          }: ${JSON.stringify(data.result)}`
        );
      }

      const txnList: ITxn[] = await getTxnDetails(data.result);
      lruCache.put(cacheKey, txnList);
      return txnList;
    }
    return result;
  };

  listWalletTransactions = async (
    count = 500,
    skip = 0
  ): Promise<any[]> => {
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.listWalletTransactions.${bestBlockHash}.${count}.${skip}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.LIST_TRANSACTIONS, [
        '*',
        count,
        skip,
        false,
      ]);
      const entries = Array.isArray(data?.result) ? data.result : [];
      lruCache.put(cacheKey, entries);
      return entries;
    }
    return result;
  };

  getMempoolEntry = async (txId: string): Promise<any | null> => {
    const trimmed = (txId || '').trim();
    if (!trimmed) {
      return null;
    }
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.getMempoolEntry.${bestBlockHash}.${trimmed}`;
    const cached = lruCache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }
    try {
      const { data } = await this.call('/', methodNames.GET_MEMPOOL_ENTRY, [
        trimmed,
      ]);
      if (data?.error) {
        if (
          data.error.code === -5 ||
          /not in mempool/i.test(String(data.error.message || ''))
        ) {
          lruCache.put(cacheKey, null);
          return null;
        }
        throw new Error(String(data.error.message || 'getmempoolentry failed'));
      }
      const entry = data?.result ?? null;
      lruCache.put(cacheKey, entry);
      return entry;
    } catch (err: any) {
      const rpcErr = err?.response?.data?.error;
      const errMsg = String(rpcErr?.message || err?.message || '');
      if (rpcErr?.code === -5 || /not in mempool/i.test(errMsg)) {
        lruCache.put(cacheKey, null);
        return null;
      }
      throw err;
    }
  };

  getCustomTx = async (txId: string): Promise<any | null> => {
    const trimmed = (txId || '').trim();
    if (!trimmed) {
      return null;
    }
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.getCustomTx.${bestBlockHash}.${trimmed}`;
    const cached = lruCache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }
    try {
      const { data } = await this.call('/', methodNames.GET_CUSTOM_TX, [
        trimmed,
      ]);
      const result = data?.result;
      if (
        result &&
        typeof result === 'object' &&
        typeof result.type === 'string' &&
        result.type.trim()
      ) {
        lruCache.put(cacheKey, result);
        return result;
      }
      lruCache.put(cacheKey, null);
      return null;
    } catch {
      lruCache.put(cacheKey, null);
      return null;
    }
  };

  abandonTransaction = async (txId: string): Promise<void> => {
    const trimmed = (txId || '').trim();
    if (!trimmed) {
      throw new Error('Transaction ID is required');
    }
    const { data } = await this.call('/', methodNames.ABANDON_TRANSACTION, [
      trimmed,
    ]);
    if (data?.error) {
      throw new Error(
        String(data.error.message || 'abandontransaction failed')
      );
    }
    invalidateWalletCaches();
  };

  listUnspent = async (
    maximumAmount: BigNumber,
    maximumCount?: BigNumber
  ): Promise<ListUnspentModel[]> => {
    const queryOptions = maximumCount
      ? { maximumAmount, maximumCount }
      : { maximumAmount };

    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.listUnspent.${bestBlockHash}.${maximumAmount}.${maximumCount}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.LIST_UNSPENT, [
        1,
        9999999,
        [],
        true,
        queryOptions,
      ]);
      const isValid = validateSchema(
        rpcResponseSchemaMap.get(methodNames.LIST_UNSPENT),
        data
      );
      if (!isValid) {
        throw new Error(
          `Invalid response from node, ${
            methodNames.LIST_UNSPENT
          }: ${JSON.stringify(data.result)}`
        );
      }
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  // need to look into psbt rpc calls where used and why we are using those
  walletCreateFundedPsbt = async (
    inputs,
    outputs,
    feeRate?: number,
    subtractFeeFromOutputs: number[] = [0]
  ) => {
    const options: {
      subtractFeeFromOutputs: number[];
      feeRate?: number;
    } = {
      subtractFeeFromOutputs,
    };
    if (feeRate !== undefined) {
      options.feeRate = feeRate;
    }

    const { data } = await this.call(
      '/',
      methodNames.WALLET_CREATE_FUNDED_PSBT,
      [inputs, outputs, 0, options]
    );

    const isValid = validateSchema(
      rpcResponseSchemaMap.get(methodNames.WALLET_CREATE_FUNDED_PSBT),
      data
    );
    if (!isValid) {
      throw new Error(
        `Invalid response from node, ${
          methodNames.WALLET_CREATE_FUNDED_PSBT
        }: ${JSON.stringify(data.result)}`
      );
    }
    return data.result;
  };

  walletProcessPsbt = async (psbt: string) => {
    const { data } = await this.call('/', methodNames.WALLET_PROCESS_PSBT, [
      psbt,
    ]);

    const isValid = validateSchema(
      rpcResponseSchemaMap.get(methodNames.WALLET_PROCESS_PSBT),
      data
    );
    if (!isValid) {
      throw new Error(
        `Invalid response from node, ${
          methodNames.WALLET_PROCESS_PSBT
        }: ${JSON.stringify(data.result)}`
      );
    }
    return data.result;
  };

  finalizePsbt = async (psbt: string) => {
    const { data } = await this.call('/', methodNames.FINALIZE_PSBT, [psbt]);

    const isValid = validateSchema(
      rpcResponseSchemaMap.get(methodNames.FINALIZE_PSBT),
      data
    );
    if (!isValid) {
      throw new Error(
        `Invalid response from node, ${
          methodNames.FINALIZE_PSBT
        }: ${JSON.stringify(data.result)}`
      );
    }
    return data.result;
  };

  decodeRawTransaction = async (hex: string) => {
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.decodeRawTransaction.${bestBlockHash}.${hex}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call(
        '/',
        methodNames.DECODE_RAW_TRANSACTION,
        [hex]
      );
      const isValid = validateSchema(
        rpcResponseSchemaMap.get(methodNames.DECODE_RAW_TRANSACTION),
        data
      );
      if (!isValid) {
        throw new Error(
          `Invalid response from node, ${
            methodNames.DECODE_RAW_TRANSACTION
          }: ${JSON.stringify(data.result)}`
        );
      }
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  getDataForCLIQuery = async (query: string) => {
    const methodName = getRpcMethodName(query);
    const params = getParams(query);

    try {
      const { data } = await this.call('/', methodName, params);
      return data.result;
    } catch (e: any) {
      throw new Error(
        (e.response &&
          e.response.data &&
          e.response.data.error &&
          e.response.data.error.message) ||
          'Bad Request'
      );
    }
  };

  createMasterNode = async (
    masternodeCreatorInfo: IMasternodeCreatorInfo,
    tx: any = []
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.CREATE_MASTER_NODE, [
      masternodeCreatorInfo.collateralAddress,
      masternodeCreatorInfo.operatorAuthAddress,
      tx,
    ]);
    return data.result;
  };

  resignMasterNode = async (
    masternodeCreatorInfo: string,
    tx: any = []
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.RESIGN_MASTER_NODE, [
      masternodeCreatorInfo,
      tx,
    ]);
    return data.result;
  };

  listMasterNodes = async (): Promise<string> => {
    const { data } = await this.call('/', methodNames.LIST_MASTER_NODE, [
      {
        including_start: MASTERNODE_PARAMS_INCLUDE_FROM_START,
        limit: MASTERNODE_PARAMS_MASTERNODE_LIMIT,
      },
    ]);
    return data.result;
  };

  createToken = async (
    tokenCreatorInfo: ITokenCreatorInfo,
    tx: any = []
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.CREATE_TOKEN, [
      tokenCreatorInfo,
    ]);
    return data.result;
  };

  mintToken = async (
    tokenMintInfo: ITokenMintInfo,
    tx: any = []
  ): Promise<string> => {
    // no need to d it here but need to make changes in service accepts amount this way 10@symbol
    const { hash, amount } = tokenMintInfo;
    const { data } = await this.call('/', methodNames.MINT_TOKEN, [
      `${amount}@${hash}`,
    ]);
    return data.result;
  };

  updateToken = async (
    tokenUpdatorInfo: ITokenUpdatorInfo,
    tx: any = []
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.UPDATE_TOKEN, [
      tokenUpdatorInfo,
    ]);
    return data.result;
  };

  destroyToken = async (tokenId: string, tx: any = []): Promise<string> => {
    // it can be removed as it is no longer available
    const { data } = await this.call('/', methodNames.DESTROY_TOKEN, [tokenId]);
    return data.result;
  };

  tokenInfo = async (key: string): Promise<any> => {
    const blockhash = await this.getBestBlockHash();
    const cacheKey = `rpc.tokenInfo.${blockhash}.${key}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_TOKEN_NODE, [key]);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  getTokenBalances = async (): Promise<string[]> => {
    const blockhash = await this.getBestBlockHash();
    const cacheKey = `rpc.getTokenBalances.${blockhash}`;
    const result = lruCache.get(cacheKey);

    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_TOKEN_BALANCES);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  listTokens = async (
    start: number,
    includingStart: boolean,
    limit: number
  ): Promise<string> => {
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.listTokens.${bestBlockHash}.${start}.${includingStart}.${limit}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.LIST_TOKEN, [
        { start, including_start: includingStart, limit },
      ]);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  getBlockChainInfo = async () => {
    const { data } = await this.call('/', methodNames.GET_BLOCKCHAIN_INFO, []);
    const isValid = validateSchema(
      rpcResponseSchemaMap.get(methodNames.GET_BLOCKCHAIN_INFO),
      data
    );
    if (!isValid) {
      throw new Error(
        `Invalid response from node, ${
          methodNames.GET_BLOCKCHAIN_INFO
        }: ${JSON.stringify(data.result)}`
      );
    }
    return data.result;
  };

  getBestBlockHash = async (): Promise<string> => {
    const cacheKey = 'rpc.getBestBlockHash';
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_BEST_BLOCK_HASH);
      // 5 sec cash time
      lruCache.put(cacheKey, data.result, 5000);
      return data.result;
    }
    return result;
  };

  getAccount = async (ownerAddress: string) => {
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.getAccount.${bestBlockHash}.${ownerAddress}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_ACCOUNT, [
        ownerAddress,
      ]);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  listAccounts = async (
    includingStart: boolean,
    limit: number,
    start?: string
  ) => {
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.listAccounts.${bestBlockHash}.${start}.${includingStart}.${limit}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.LIST_ACCOUNTS, [
        {
          start,
          including_start: includingStart,
          limit,
        },
        true,
        true,
        true,
      ]);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  dumpPrivKey = async (address: string) => {
    const { data } = await this.call('/', methodNames.DUMP_PRIV_KEY, [address]);
    return data.result;
  };

  importPrivKey = async (address: string) => {
    const { data } = await this.call('/', methodNames.IMPORT_PRIV_KEY, [
      address,
    ]);
    return data.result;
  };

  setHdSeed = async (hdSeed: string, newkeypool = true) => {
    const { data } = await this.call('/', methodNames.SET_HD_SEED, [
      newkeypool,
      hdSeed,
    ]);
    return data.result;
  };

  getaddressInfo = async (address: string) => {
    const blockhash = await this.getBestBlockHash();
    const cacheKey = `rpc.getaddressInfo.${blockhash}.${address}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_ADDRESS_INFO, [
        address,
      ]);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  getListreceivedAddress = async (
    minConf = 0,
    allAddresses = true
  ): Promise<PaymentRequestModel[]> => {
    const { data } = await this.call(
      '/',
      methodNames.LIST_RECEIVED_BY_ADDRESS,
      [minConf, allAddresses]
    );
    const isValid = validateSchema(
      rpcResponseSchemaMap.get(methodNames.LIST_RECEIVED_BY_ADDRESS),
      data
    );
    if (!isValid) {
      throw new Error(
        `Invalid response from node, ${
          methodNames.LIST_RECEIVED_BY_ADDRESS
        }: ${JSON.stringify(data.result)}`
      );
    }
    return data.result;
  };

  stop = async () => {
    const { data } = await this.call('/', methodNames.STOP, []);
    return data.result;
  };

  encryptWallet = async (passphrase: string) => {
    const { data } = await this.call('/', methodNames.ENCRYPT_WALLET, [
      passphrase,
    ]);
    return data.result;
  };

  walletPassphrase = async (passphrase: string, timeout?: number) => {
    const { data } = await this.call('/', methodNames.WALLET_PASSPHRASE, [
      passphrase,
      timeout || TimeoutLockEnum.FIVE_MINUTES,
    ]);
    return data.result;
  };

  changeWalletPassphrase = async (
    currentPassphrase: string,
    newPassphrase: string
  ): Promise<string> => {
    const { data } = await this.call(
      '/',
      methodNames.WALLET_PASSPHRASE_CHANGE,
      [currentPassphrase, newPassphrase]
    );
    return data.result;
  };

  walletlock = async () => {
    const { data } = await this.call('/', methodNames.WALLET_LOCK, []);
    return data.result;
  };

  // LP RPC call

  listPoolPairs = async (
    start: number,
    including_start: boolean,
    limit: number
  ) => {
    const blockhash = await this.getBestBlockHash();
    const cacheKey = `rpc.listPoolPairs.${blockhash}.${start}.${including_start}.${limit}`;
    const result = lruCache.get(cacheKey);

    if (result === undefined) {
      const { data } = await this.call('/', methodNames.LIST_POOL_PAIRS, [
        { start, including_start, limit },
      ]);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  listPoolShares = async (
    start: number,
    including_start: boolean,
    limit: number
  ) => {
    const blockhash = await this.getBestBlockHash();
    const cacheKey = `rpc.listPoolShares.${blockhash}.${start}.${including_start}.${limit}`;
    const result = lruCache.get(cacheKey);

    if (result === undefined) {
      const { data } = await this.call('/', methodNames.LIST_POOL_SHARES, [
        { start, including_start, limit },
        true, // verbose
        true, // is mine only
      ]);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  getPoolPair = async (poolID: string) => {
    const blockhash = await this.getBestBlockHash();
    const cacheKey = `rpc.getPoolPair.${blockhash}.${poolID}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_POOL_PAIR, [
        poolID,
      ]);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  /**
   *
   * @param address1
   * @param amount1 - Amount is in format "1.0@1"
   * @param address2
   * @param amount2 - Amount is in format "1.0@1"
   * @param shareAddress
   */
  addPooLiquidity = async (
    address1: string,
    amount1: string,
    address2: string,
    amount2: string,
    shareAddress: string
  ): Promise<string> => {
    const from =
      address1 === address2
        ? { [address1]: [amount1, amount2] }
        : { [address1]: amount1, [address2]: amount2 };

    const { data } = await this.call('/', methodNames.ADD_POOL_LIQUIDITY, [
      from,
      shareAddress,
    ]);
    return data.result;
  };

  poolSwap = async (
    from: string,
    tokenFrom: string,
    amountFrom: BigNumber,
    to: string,
    tokenTo: string,
    maxPrice: BigNumber
  ): Promise<string> => {
    // amount from needs to be a bignumber here
    const { data } = await this.call('/', methodNames.POOL_SWAP, [
      {
        from,
        tokenFrom,
        amountFrom: amountFrom.toFixed(8),
        to,
        tokenTo,
        maxPrice: maxPrice.toFixed(8),
      },
      [],
    ]);
    return data.result;
  };

  removePoolLiquidity = async (from: string, amount: string) => {
    //1.0@LpSymbol no need to do it here need to make this changes in service
    const { data } = await this.call('/', methodNames.REMOVE_POOL_LIQUIDITY, [
      from,
      amount,
      [],
    ]);
    return data.result;
  };

  testPoolSwap = async (
    from: string,
    tokenFrom: string,
    amountFrom: BigNumber,
    to: string,
    tokenTo: string
  ) => {
    // amountfrom will need to be in the bigNumber
    const { data } = await this.call('/', methodNames.TEST_POOL_SWAP, [
      { from, tokenFrom, amountFrom, to, tokenTo },
      'auto',
    ]);
    return data.result;
  };

  getGov = async () => {
    const blockhash = await this.getBestBlockHash();
    const cacheKey = `rpc.getGov.${blockhash}.LP_DAILY_DFI_REWARD`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_GOV, [
        LP_DAILY_DFI_REWARD,
      ]);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  getListAccountHistory = async (params: {
    owner: string;
    blockHeight?: number;
    limit?: number;
    no_rewards?: boolean;
    token: string;
  }) => {
    const { owner, blockHeight, limit, no_rewards, token } = params;
    const targetOwner = owner?.trim();
    if (!targetOwner || targetOwner === 'mine' || targetOwner === 'all') {
      throw new Error('Explicit wallet address owner is required for listaccounthistory');
    }
    const blockhash = await this.getBestBlockHash();
    const cacheKey = `rpc.getListAccountHistory.${blockhash}.${targetOwner}.${blockHeight}.${limit}.${no_rewards}.${token}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.LIST_ACCOUNT_HISTORY, [
        targetOwner,
        {
          maxBlockHeight: blockHeight,
          limit,
          no_rewards,
          token,
        },
      ]);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  accountHistoryCount = async (
    no_rewards: boolean,
    token: string,
    owner: string
  ): Promise<string> => {
    const targetOwner = owner?.trim();
    if (!targetOwner || targetOwner === 'mine' || targetOwner === 'all') {
      throw new Error('Explicit wallet address owner is required for accounthistorycount');
    }
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.accountHistoryCount.${bestBlockHash}.${targetOwner}.${no_rewards}.${token}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.ACCOUNT_HISTORY_COUNT, [
        targetOwner,
        {
          no_rewards,
          token,
        },
      ]);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  createWallet = async (
    walletPath: string,
    passphrase: string
  ): Promise<CreateNewWalletModel> => {
    const { data } = await this.call('/', methodNames.CREATE_WALLET, [
      walletPath,
      false,
      false,
      passphrase,
    ]);
    return data?.result;
  };

  listWallets = async (): Promise<string[]> => {
    const { data } = await this.call('/', methodNames.LIST_WALLETS, []);
    return Array.isArray(data?.result) ? data.result : [];
  };

  listWalletDir = async (): Promise<Array<{ name: string }>> => {
    const { data } = await this.call('/', methodNames.LIST_WALLET_DIR, []);
    return Array.isArray(data?.result?.wallets) ? data.result.wallets : [];
  };

  loadWallet = async (
    filename: string
  ): Promise<{ name: string; warning?: string }> => {
    const { data } = await this.call('/', methodNames.LOAD_WALLET, [filename]);
    return data?.result;
  };

  unloadWallet = async (walletName: string): Promise<void> => {
    await this.call('/', methodNames.UNLOAD_WALLET, [walletName]);
  };

  getSPVBalance = async (): Promise<number> => {
    const blockhash = await this.getBestBlockHash();
    const cacheKey = `rpc.getSPVBalance.${blockhash}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.SPV_GETBALANCE, []);
      lruCache.put(cacheKey, data?.result);
      return data?.result;
    }
    return result;
  };

  listReceivedBySPVAddresses = async (
    minConf = 0
  ): Promise<PaymentRequestModel[]> => {
    const { data } = await this.call(
      '/',
      methodNames.SPV_LISTRECEIVEDBYADDRESS,
      [minConf]
    );
    const isValid = validateSchema(
      rpcResponseSchemaMap.get(methodNames.LIST_RECEIVED_BY_ADDRESS),
      data
    );
    if (!isValid) {
      throw new Error(
        `Invalid response from node, ${
          methodNames.SPV_LISTRECEIVEDBYADDRESS
        }: ${JSON.stringify(data.result)}`
      );
    }
    return data.result;
  };

  isValidSPVAddress = async (address: string): Promise<boolean> => {
    const cacheKey = `rpc.isValidSPVAddress.${address}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.SPV_VALIDATEADDRESS, [
        address,
      ]);

      const isValid = validateSchema(
        rpcResponseSchemaMap.get(methodNames.VALIDATE_ADDRESS),
        data
      );
      if (!isValid) {
        throw new Error(
          `Invalid response from node, ${
            methodNames.SPV_VALIDATEADDRESS
          }: ${JSON.stringify(data.result)}`
        );
      }
      lruCache.put(cacheKey, data.result.isvalid);
      return data.result.isvalid;
    }
    return result;
  };

  getNewSPVAddress = async (): Promise<string> => {
    const { data } = await this.call('/', methodNames.SPV_GETNEWADDRESS);
    const isValid = validateSchema(
      rpcResponseSchemaMap.get(methodNames.GET_NEW_ADDRESS),
      data
    );
    if (!isValid) {
      throw new Error(
        `Invalid response from node, ${
          methodNames.SPV_GETNEWADDRESS
        }: ${JSON.stringify(data)}`
      );
    }
    return data.result;
  };

  sendSPVToAddress = async (
    toAddress: string,
    amount: BigNumber,
    fee = new BigNumber(DEFAULT_BTC_FEE)
  ): Promise<SPVSendModel> => {
    const { data } = await this.call('/', methodNames.SPV_SENDTOADDRESS, [
      toAddress,
      amount.toFixed(8),
      fee.toNumber(),
    ]);
    return data.result;
  };

  getAllSPVAddress = async (): Promise<string> => {
    const bestBlockHash = await this.getBestBlockHash();
    const cacheKey = `rpc.getAllSPVAddress.${bestBlockHash}`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.SPV_GETALLADDRESSES);
      lruCache.put(cacheKey, data.result);
      return data.result;
    }
    return result;
  };

  getNodeVersion = async (): Promise<string> => {
    const cacheKey = `rpc.getNodeVersion`;
    const result = lruCache.get(cacheKey);
    if (result === undefined) {
      const { data } = await this.call('/', methodNames.GET_NETWORK_INFO);
      lruCache.put(cacheKey, data?.result?.subversion);
      return data?.result?.subversion;
    }
    return result;
  };

  getNetworkInfo = async (): Promise<any> => {
    const { data } = await this.call('/', methodNames.GET_NETWORK_INFO, []);
    return data?.result ?? null;
  };

  getNetTotals = async (): Promise<any> => {
    const { data } = await this.call('/', methodNames.GET_NET_TOTALS, []);
    return data?.result ?? null;
  };

  getMempoolInfo = async (): Promise<any> => {
    const { data } = await this.call('/', methodNames.GET_MEMPOOL_INFO, []);
    return data?.result ?? null;
  };

  getRawPeerInfo = async (): Promise<any[]> => {
    const { data } = await this.call('/', methodNames.GET_PEER_INFO, []);
    return Array.isArray(data?.result) ? data.result : [];
  };

  getBlockSummary = async (
    blockHash: string
  ): Promise<{
    height: number;
    hash: string;
    time: number;
    size: number;
    nTx: number;
  } | null> => {
    const cacheKey = `rpc.getBlockSummary.${blockHash}`;
    const cached = lruCache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }
    const { data } = await this.call('/', methodNames.GET_BLOCK, [blockHash, 1]);
    const raw = data?.result;
    if (!raw || typeof raw.height !== 'number') {
      return null;
    }
    const summary = {
      height: raw.height,
      hash: String(raw.hash ?? blockHash),
      time: Number(raw.time ?? 0),
      size: Number(raw.size ?? 0),
      nTx: Number(raw.nTx ?? (Array.isArray(raw.tx) ? raw.tx.length : 0)),
    };
    lruCache.put(cacheKey, summary);
    return summary;
  };

  listGovProposals = async (
    type: string = 'all',
    status: string = 'all',
    cycle: number = 0,
    pagination?: {
      start?: string;
      including_start?: boolean;
      limit?: number;
    }
  ): Promise<any[]> => {
    const params: any[] = [type, status, cycle];
    if (pagination) {
      params.push(pagination);
    }
    const { data } = await this.call('/', methodNames.LIST_GOV_PROPOSALS, params);
    return Array.isArray(data?.result) ? data.result : [];
  };

  getGovProposal = async (proposalId: string): Promise<any> => {
    const { data } = await this.call('/', methodNames.GET_GOV_PROPOSAL, [
      proposalId,
    ]);
    return data?.result;
  };

  listGovProposalVotes = async (
    proposalId: string,
    masternode: string = 'mine',
    cycle: number = 0,
    pagination?: {
      start?: number;
      including_start?: boolean;
      limit?: number;
    }
  ): Promise<any[]> => {
    const params: any[] = [proposalId, masternode, cycle];
    if (pagination) {
      params.push(pagination);
    }
    const { data } = await this.call(
      '/',
      methodNames.LIST_GOV_PROPOSAL_VOTES,
      params
    );
    return Array.isArray(data?.result) ? data.result : [];
  };

  voteGov = async (
    proposalId: string,
    masternodeId: string,
    decision: 'yes' | 'no' | 'neutral'
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.VOTE_GOV, [
      proposalId,
      masternodeId,
      decision,
    ]);
    return data?.result;
  };

  listVaults = async (
    options?: {
      ownerAddress?: string;
      loanSchemeId?: string;
      state?: string;
      verbose?: boolean;
    },
    pagination?: {
      start?: string;
      including_start?: boolean;
      limit?: number;
    }
  ): Promise<any[]> => {
    const params: any[] = [];
    if (options || pagination) {
      params.push(options ?? {});
    }
    if (pagination) {
      params.push(pagination);
    }
    const { data } = await this.call('/', methodNames.LIST_VAULTS, params);
    return Array.isArray(data?.result) ? data.result : [];
  };

  getVault = async (vaultId: string, verbose: boolean = true): Promise<any> => {
    const { data } = await this.call('/', methodNames.GET_VAULT, [
      vaultId,
      verbose,
    ]);
    return data?.result;
  };

  createVault = async (
    ownerAddress: string,
    loanSchemeId?: string
  ): Promise<string> => {
    const params: any[] = [ownerAddress];
    if (loanSchemeId) {
      params.push(loanSchemeId);
    }
    const { data } = await this.call('/', methodNames.CREATE_VAULT, params);
    invalidateWalletCaches();
    return data?.result;
  };

  updateVault = async (
    vaultId: string,
    parameters: { ownerAddress?: string; loanSchemeId?: string }
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.UPDATE_VAULT, [
      vaultId,
      parameters,
    ]);
    invalidateWalletCaches();
    return data?.result;
  };

  closeVault = async (
    vaultId: string,
    returnAddress: string
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.CLOSE_VAULT, [
      vaultId,
      returnAddress,
    ]);
    invalidateWalletCaches();
    return data?.result;
  };

  depositToVault = async (
    vaultId: string,
    from: string,
    amount: string
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.DEPOSIT_TO_VAULT, [
      vaultId,
      from,
      amount,
    ]);
    invalidateWalletCaches();
    return data?.result;
  };

  withdrawFromVault = async (
    vaultId: string,
    to: string,
    amount: string
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.WITHDRAW_FROM_VAULT, [
      vaultId,
      to,
      amount,
    ]);
    invalidateWalletCaches();
    return data?.result;
  };

  takeLoan = async (metadata: {
    vaultId: string;
    amounts: string;
    to?: string;
  }): Promise<string> => {
    const { data } = await this.call('/', methodNames.TAKE_LOAN, [metadata]);
    invalidateWalletCaches();
    return data?.result;
  };

  paybackLoan = async (metadata: {
    vaultId: string;
    from: string;
    amounts: string;
  }): Promise<string> => {
    const { data } = await this.call('/', methodNames.PAYBACK_LOAN, [metadata]);
    invalidateWalletCaches();
    return data?.result;
  };

  listLoanSchemes = async (): Promise<any[]> => {
    const { data } = await this.call('/', methodNames.LIST_LOAN_SCHEMES, []);
    return Array.isArray(data?.result) ? data.result : [];
  };

  listCollateralTokens = async (): Promise<any[]> => {
    const { data } = await this.call(
      '/',
      methodNames.LIST_COLLATERAL_TOKENS,
      []
    );
    return Array.isArray(data?.result) ? data.result : [];
  };

  listLoanTokens = async (): Promise<any[]> => {
    const { data } = await this.call('/', methodNames.LIST_LOAN_TOKENS, []);
    return Array.isArray(data?.result) ? data.result : [];
  };

  getLoanInfo = async (): Promise<any> => {
    const { data } = await this.call('/', methodNames.GET_LOAN_INFO, []);
    return data?.result;
  };

  listAuctions = async (pagination?: {
    start?: { vaultId?: string; height?: number };
    including_start?: boolean;
    limit?: number;
  }): Promise<any[]> => {
    const params: any[] = pagination ? [pagination] : [];
    const { data } = await this.call('/', methodNames.LIST_AUCTIONS, params);
    return Array.isArray(data?.result) ? data.result : [];
  };

  placeAuctionBid = async (
    vaultId: string,
    index: number,
    from: string,
    amount: string
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.PLACE_AUCTION_BID, [
      vaultId,
      index,
      from,
      amount,
    ]);
    invalidateWalletCaches();
    return data?.result;
  };

  listAuctionHistory = async (
    owner: string = 'mine',
    pagination?: {
      maxBlockHeight?: number;
      vaultId?: string;
      index?: number;
      limit?: number;
    }
  ): Promise<any[]> => {
    const params: any[] = [owner];
    if (pagination) {
      params.push(pagination);
    }
    const { data } = await this.call(
      '/',
      methodNames.LIST_AUCTION_HISTORY,
      params
    );
    return Array.isArray(data?.result) ? data.result : [];
  };

  getTokenBalancesBySymbol = async (): Promise<string[]> => {
    const { data } = await this.call('/', methodNames.GET_TOKEN_BALANCES, [
      {},
      false,
      true,
    ]);
    return Array.isArray(data?.result) ? data.result : [];
  };

  listMineAccountsBySymbol = async (
    limit: number = 1000
  ): Promise<Array<{ owner: string; amount: string }>> => {
    const { data } = await this.call('/', methodNames.LIST_ACCOUNTS, [
      { limit },
      false,
      false,
      true,
    ]);
    return Array.isArray(data?.result) ? data.result : [];
  };

  getGovAttribute = async (
    name: string
  ): Promise<Record<string, any> | null> => {
    const { data } = await this.call('/', methodNames.GET_GOV, [name]);
    return data?.result ?? null;
  };

  icxListOrders = async (by?: {
    token?: string;
    chain?: string;
    orderTx?: string;
    limit?: number;
    closed?: boolean;
  }): Promise<Record<string, any>> => {
    const params = by ? [by] : [];
    const { data } = await this.call('/', methodNames.ICX_LIST_ORDERS, params);
    return data?.result && typeof data.result === 'object' ? data.result : {};
  };

  icxListHtlcs = async (by?: {
    offerTx?: string;
    limit?: number;
    closed?: boolean;
  }): Promise<Record<string, any>> => {
    const params = by ? [by] : [];
    const { data } = await this.call('/', methodNames.ICX_LIST_HTLCS, params);
    return data?.result && typeof data.result === 'object' ? data.result : {};
  };

  icxGetOrder = async (orderTx: string): Promise<Record<string, any>> => {
    const { data } = await this.call('/', methodNames.ICX_GET_ORDER, [
      { orderTx },
    ]);
    return data?.result && typeof data.result === 'object' ? data.result : {};
  };

  icxCreateOrder = async (order: {
    tokenFrom?: string;
    chainTo?: string;
    chainFrom?: string;
    tokenTo?: string;
    ownerAddress: string;
    receivePubkey?: string;
    amountFrom: number;
    orderPrice: number;
    expiry?: number;
  }): Promise<string> => {
    const { data } = await this.call('/', methodNames.ICX_CREATE_ORDER, [
      order,
    ]);
    return data?.result;
  };

  icxMakeOffer = async (offer: {
    orderTx: string;
    amount: number;
    ownerAddress: string;
    receivePubkey?: string;
  }): Promise<string> => {
    const { data } = await this.call('/', methodNames.ICX_MAKE_OFFER, [offer]);
    return data?.result;
  };

  icxCloseOrder = async (orderTx: string): Promise<string> => {
    const { data } = await this.call('/', methodNames.ICX_CLOSE_ORDER, [
      orderTx,
    ]);
    return data?.result;
  };

  icxCloseOffer = async (offerTx: string): Promise<string> => {
    const { data } = await this.call('/', methodNames.ICX_CLOSE_OFFER, [
      offerTx,
    ]);
    return data?.result;
  };

  icxSubmitDfcHtlc = async (dfchtlc: {
    offerTx: string;
    amount: number;
    hash: string;
    timeout?: number;
  }): Promise<string> => {
    const { data } = await this.call('/', methodNames.ICX_SUBMIT_DFC_HTLC, [
      dfchtlc,
    ]);
    return data?.result;
  };

  icxSubmitExtHtlc = async (exthtlc: {
    offerTx: string;
    amount: number;
    hash: string;
    htlcScriptAddress: string;
    ownerPubkey: string;
    timeout?: number;
  }): Promise<string> => {
    const { data } = await this.call('/', methodNames.ICX_SUBMIT_EXT_HTLC, [
      exthtlc,
    ]);
    return data?.result;
  };

  icxClaimDfcHtlc = async (claim: {
    dfchtlcTx: string;
    seed: string;
  }): Promise<string> => {
    const { data } = await this.call('/', methodNames.ICX_CLAIM_DFC_HTLC, [
      claim,
    ]);
    return data?.result;
  };

  spvSyncStatus = async (): Promise<Record<string, any> | null> => {
    const { data } = await this.call('/', methodNames.SPV_SYNCSTATUS, []);
    return data?.result ?? null;
  };

  spvGetBalance = async (): Promise<number> => {
    const { data } = await this.call('/', methodNames.SPV_GETBALANCE, []);
    return Number(data?.result ?? 0);
  };

  spvGetNewAddress = async (): Promise<string> => {
    const { data } = await this.call('/', methodNames.SPV_GETNEWADDRESS, []);
    return String(data?.result ?? '');
  };

  spvGetAddressPubkey = async (address: string): Promise<string> => {
    const { data } = await this.call('/', methodNames.SPV_GETADDRESSPUBKEY, [
      address,
    ]);
    return String(data?.result ?? '');
  };

  spvCreateHtlc = async (
    receiverPubkey: string,
    ownerPubkey: string,
    timeout: string,
    seedHash?: string
  ): Promise<Record<string, any>> => {
    const params: any[] = [receiverPubkey, ownerPubkey, timeout];
    if (seedHash) {
      params.push(seedHash);
    }
    const { data } = await this.call('/', methodNames.SPV_CREATEHTLC, params);
    return data?.result ?? {};
  };

  spvClaimHtlc = async (
    scriptAddress: string,
    destinationAddress: string,
    seed: string
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.SPV_CLAIMHTLC, [
      scriptAddress,
      destinationAddress,
      seed,
    ]);
    return String(data?.result ?? '');
  };

  spvRefundHtlc = async (
    scriptAddress: string,
    destinationAddress: string
  ): Promise<string> => {
    const { data } = await this.call('/', methodNames.SPV_REFUNDHTLC, [
      scriptAddress,
      destinationAddress,
    ]);
    return String(data?.result ?? '');
  };

  spvGetHtlcSeed = async (address: string): Promise<string> => {
    const { data } = await this.call('/', methodNames.SPV_GETHTLCSEED, [
      address,
    ]);
    return String(data?.result ?? '');
  };
}
