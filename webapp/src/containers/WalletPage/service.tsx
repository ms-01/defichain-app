import * as log from '../../utils/electronLogger';
import RpcClient from '../../utils/rpc-client';
import {
  fetchOwnedHistoryAddresses,
  getMergedAccountHistory,
  getMergedAccountHistoryCount,
} from '../../utils/accountHistoryQueue';
import {
  PAYMENT_REQUEST,
  BLOCKCHAIN_INFO_CHAIN_TEST,
  LIST_TOKEN_PAGE_SIZE,
  LIST_ACCOUNTS_PAGE_SIZE,
  RECIEVE_CATEGORY_LABEL,
  SENT_CATEGORY_LABEL,
  TX_TYPES,
  AMOUNT_SEPARATOR,
  DFI_SYMBOL,
} from '../../constants';
import PersistentStore from '../../utils/persistentStore';
import { IToken } from 'src/utils/interfaces';
import cloneDeep from 'lodash/cloneDeep';
import isEmpty from 'lodash/isEmpty';
import orderBy from 'lodash/orderBy';
import compact from 'lodash/compact';
import { difference } from 'lodash';
import {
  fetchAccountsDataWithPagination,
  fetchTokenDataWithPagination,
  getAddressAndAmountListForAccount,
  getHighestAmountAddressForSymbol,
  getBalanceForSymbol,
  getErrorMessage,
  handleFetchTokenBalanceList,
  hdWalletCheck,
  getNetworkType,
  convertEpochToJSDate,
} from '../../utils/utility';
import {
  getMixWordsObject,
  getMnemonicObject,
  getRandomWordObject,
} from '../../utils/utility';
import BigNumber from 'bignumber.js';
import {
  ON_FILE_SELECT_REQUEST,
  ON_WALLET_RESTORE_VIA_BACKUP,
  ON_WRITE_CONFIG_REQUEST,
  ON_FILE_EXIST_CHECK,
} from '@defi_types/ipcEvents';
import { ipcRendererFunc } from '../../utils/isElectron';
import {
  backupWallet,
  updatePaymentAddresses,
  updateWalletMap,
} from '../../app/service';
import { IPCResponseModel } from '@defi_types/common';
import { PaymentRequestModel } from '@defi_types/rpcConfig';
import { readHiddenWalletAddresses } from './hiddenAddressStore';
import {
  assertSolvableWalletAddress,
  filterSolvableAddresses,
} from '../../utils/walletAddress';
import lruCache from '../../utils/lruCache';
import store from '../../app/rootStore';
import { uid } from 'uid';
import { uniqBy } from 'lodash';
import { addHdSeedCheck } from './saga';
import { WalletPathEnum } from './types';
import { fetchUtxoDfiSuccess } from './reducer';

const handleLocalStorageName = (networkName) => {
  if (networkName === BLOCKCHAIN_INFO_CHAIN_TEST) {
    return `${PAYMENT_REQUEST}-${BLOCKCHAIN_INFO_CHAIN_TEST}`.toLowerCase();
  }
  return PAYMENT_REQUEST;
};

export const processWalletMapAddresses = (
  addresses: PaymentRequestModel[]
): PaymentRequestModel[] => {
  return addresses?.map((s) => {
    const address = { ...s };
    delete address.txids;
    delete address.confirmations;
    delete address.amount;
    return address;
  });
};

export const getPaymentRequestsRPC = async (): Promise<
  PaymentRequestModel[]
> => {
  try {
    const rpcClient = new RpcClient();
    const receivedAddress = await rpcClient.getListreceivedAddress(0, false);
    const paymentRequests = await handleGetPaymentRequest(
      receivedAddress,
      true
    );
    const final = await addHdSeedCheck(paymentRequests);
    return final;
  } catch (error) {
    log.error(error);
    return [];
  }
};

export const filterMyAddresses = (
  list: any[],
  item: PaymentRequestModel,
  myAddress: boolean
): boolean => {
  const found = list.find(
    (ele) =>
      ele.address === item.address &&
      (myAddress ? ele.ismine : !myAddress) &&
      !ele.iswatchonly
  );
  const isNotEmpty = !isEmpty(found);
  if (isNotEmpty) {
    item.ismine = found.ismine;
    item.time = item.time ?? convertEpochToJSDate(found.timestamp);
  }
  return isNotEmpty;
};

export const getWalletMapPaymentRequests = (): PaymentRequestModel[] => {
  const { wallet } = store.getState();
  return [...(wallet?.walletMap?.paymentRequests ?? [])];
};

export const handleGetPaymentRequest = async (
  receivedAddress?: PaymentRequestModel[],
  allAddress = false
): Promise<PaymentRequestModel[]> => {
  let paymentRequests = getWalletMapPaymentRequests();
  if (receivedAddress) {
    paymentRequests = [...paymentRequests, ...receivedAddress];
  }
  paymentRequests = uniqBy(paymentRequests, 'address');
  const finalAddresses = paymentRequests.map((pr) => {
    return { ...pr };
  });
  return Promise.all(
    finalAddresses.map((item) => {
      item.id = item.id ?? uid();
      item.ismine = false;
      return getAddressInfo(item.address);
    })
  )
    .then((list) => {
      if (!allAddress) {
        const result = finalAddresses.filter((item) => {
          return filterMyAddresses(list, item, allAddress);
        });
        return result;
      } else {
        return finalAddresses.map((item) => {
          filterMyAddresses(list, item, allAddress);
          return item;
        });
      }
    })
    .catch((error) => {
      log.error(error);
      return [];
    });
};

export const handleAddReceiveTxns = async (
  data: PaymentRequestModel
): Promise<PaymentRequestModel[]> => {
  const { wallet } = store.getState();
  const paymentRequests = getWalletMapPaymentRequests();
  data.hdSeed = await hdWalletCheck(data.address);
  const paymentData = [data, ...paymentRequests];
  if (!data.automaticallyGenerateNewAddress) {
    const rpcClient = new RpcClient();
    await rpcClient.setLabel(data.address, data.label);
  }
  updatePaymentAddresses(wallet, paymentData);
  return paymentData;
};

export const handleRemoveReceiveTxns = (id: string): PaymentRequestModel[] => {
  const { wallet } = store.getState();
  const paymentRequests = getWalletMapPaymentRequests();
  const paymentData = paymentRequests.filter(
    (ele) => ele.id && ele.id.toString() !== id.toString()
  );
  updatePaymentAddresses(wallet, paymentData);
  return paymentData;
};

export const getInitialTokenInfo = () => {
  return JSON.parse(PersistentStore.get('tokenInfo') || '{}');
};

export const handleAddToken = (tokenData) => {
  const networkType = getNetworkType();
  const initialData = getInitialTokenInfo();
  const keyData = [...(initialData[networkType] || []), tokenData];
  initialData[networkType] = keyData;
  PersistentStore.set('tokenInfo', initialData);
  return initialData[networkType];
};

export const handleRemoveToken = (tokenData) => {
  const networkType = getNetworkType();
  const initialData = getInitialTokenInfo();
  const keyData = (initialData[networkType] || []).filter(
    (data) => data.symbol !== tokenData.symbol
  );
  initialData[networkType] = keyData;
  PersistentStore.set('tokenInfo', initialData);
  return initialData[networkType];
};

export const handleCheckToken = (tokenData) => {
  const initialTokenData = getWalletToken();
  const data = initialTokenData.find(
    (data) => data.symbol === tokenData.symbol
  );
  if (data) {
    return !!Number(tokenData.amount);
  }
  return true;
};

export const getWalletToken = () => {
  const networkType = getNetworkType();
  const initialData = getInitialTokenInfo();
  return initialData[networkType] || [];
};

export const updateWalletToken = (clone) => {
  const allTokenArray = clone.map((token) => token.symbolKey);
  if (allTokenArray.length !== [...new Set(allTokenArray)].length) {
    const duplicateArray = allTokenArray.filter(
      (value, index) => allTokenArray.indexOf(value) === index
    );
    const networkType = getNetworkType();
    const initialData = getInitialTokenInfo();
    const filteredData = initialData[networkType].filter(
      (element) => !duplicateArray.includes(element.symbolKey)
    );
    initialData[networkType] = filteredData;
    PersistentStore.set('tokenInfo', initialData);
  }
};

export const getTokenForWalletDropDown = (totalTokenData, tokenData) => {
  const existingTokenArray = totalTokenData.map((value) => value.symbolKey);
  const filteredTokenMap = new Map<string, any>();
  tokenData.forEach((value, key) => {
    if (!existingTokenArray.includes(key)) {
      filteredTokenMap.set(key, value);
    }
  });
  return filteredTokenMap;
};

export const isWalletDropdown = (totalTokenData, tokenData) => {
  const existingTokenArray = totalTokenData.map((value) => value.symbolKey);
  let tokenDataArray: any[] = [];
  tokenData.forEach((value) => {
    tokenDataArray = [...tokenDataArray, value.symbolKey];
  });
  const differenceArray = difference(existingTokenArray, tokenData);
  return differenceArray.length > 1;
};

export const getVerifiedTokens = (tokens, accountTokens) => {
  const accountTokenSymbol = accountTokens.map((t) => t.symbolKey);
  const verifiedTokens = cloneDeep<IToken[]>(tokens || []).filter((t) => {
    t.amount = 0;
    return t.isDAT && !t.isLPS && !accountTokenSymbol.includes(t.symbolKey);
  });
  return verifiedTokens;
};

export const handelFetchWalletTxns = async (
  pageNo: number,
  pageSize: number
) => {
  const rpcClient = new RpcClient();
  const walletTxns = await rpcClient.getWalletTxns(pageNo - 1, pageSize);
  const walletTxnCount = await rpcClient.getWalletTxnCount();
  const data = { walletTxns: walletTxns.reverse(), walletTxnCount };
  return data;
};

export const handleSendData = async () => {
  const walletBalance = await handleFetchWalletBalance();
  const data = {
    walletBalance,
    amountToSend: '',
    amountToSendDisplayed: 0,
    toAddress: '',
    scannerOpen: false,
    flashed: '',
    showBackdrop: '',
    sendStep: 'default',
    waitToSend: 5,
  };
  return data;
};

export const handleFetchRegularDFI = async () => {
  const rpcClient = new RpcClient();
  const regularDFI = await rpcClient.getBalance();
  return new BigNumber(regularDFI);
};

export const handleFetchAccountDFI = async () => {
  const accountTokens = await handleFetchAccounts();
  const DFIToken = accountTokens.find((token) => token.hash === DFI_SYMBOL);
  const tempDFI = DFIToken && DFIToken.amount;
  const accountDFI = tempDFI || 0;
  return new BigNumber(accountDFI);
};

export const handleFetchWalletBalance = async () => {
  const regularDFI = await handleFetchRegularDFI();
  store.dispatch(fetchUtxoDfiSuccess(new BigNumber(regularDFI || 0)));
  const accountDFI = await handleFetchAccountDFI();
  return new BigNumber(regularDFI).plus(accountDFI).toFixed(8);
};

export const handleFetchPendingBalance = async (): Promise<number> => {
  const rpcClient = new RpcClient();
  return await rpcClient.getPendingBalance();
};

export const getTransactionInfo = async (txId): Promise<any> => {
  const rpcClient = new RpcClient();
  const txInfo = await rpcClient.getTransaction(txId);
  if (!txInfo.blockhash && txInfo.confirmations === 0) {
    await sleep(1000);
    await getTransactionInfo(txId);
  } else {
    return;
  }
};

export const estimateSendFee = async (
  toAddress: string,
  amount: BigNumber,
  subtractFeeFromAmount: boolean = false
): Promise<BigNumber | null> => {
  try {
    const regularDFI = await handleFetchRegularDFI();
    if (regularDFI.isZero() || amount.gt(regularDFI)) {
      return null;
    }
    const rpcClient = new RpcClient();
    const res = await rpcClient.walletCreateFundedPsbt(
      [],
      [{ [toAddress]: amount.toFixed(8) }],
      undefined,
      subtractFeeFromAmount ? [0] : []
    );
    return new BigNumber(res.fee);
  } catch (err) {
    log.error(`Got error in estimateSendFee: ${getErrorMessage(err)}`);
    return null;
  }
};

export const sendToAddress = async (
  toAddress: string,
  amount: BigNumber,
  subtractfeefromamount: boolean = false
) => {
  const rpcClient = new RpcClient();
  const regularDFI = await handleFetchRegularDFI();

  log.info({
    toAddress,
    sendAmount: amount,
    subtractfeefromamount,
    utxoDFI: regularDFI,
  });
  if (amount.lte(regularDFI)) {
    try {
      const data = await rpcClient.sendToAddress(
        toAddress,
        amount,
        subtractfeefromamount
      );
      log.info(`sent dfi successfull=======${data}`);
      return data;
    } catch (err) {
      const errorMessage = getErrorMessage(err);
      log.error(errorMessage);
      throw new Error(errorMessage);
    }
  } else {
    try {
      const accountBalance = await handleFetchAccountDFI();
      const addressesList = await getAddressAndAmountListForAccount();
      const { address: fromAddress, amount: maxAmount } =
        await getHighestAmountAddressForSymbol(DFI_SYMBOL, addressesList);
      log.info({ address: fromAddress, maxAmount, accountBalance });

      //* Consolidate tokens to a single address
      if (amount.gt(maxAmount)) {
        try {
          const txHash = await sendTokensToAddress(
            fromAddress,
            `${accountBalance.toFixed(8)}@DFI`
          );
          log.info({ accountBalance, sendTokenTxHash: txHash });
          await getTransactionInfo(txHash);
        } catch (error) {
          const errorMessage = getErrorMessage(error);
          log.error(errorMessage, `sendTokensToAddress`);
        }
      }

      const balance = await getBalanceForSymbol(fromAddress, DFI_SYMBOL);
      log.info({ consolidateAccountBalance: balance });

      const hash = await rpcClient.accountToUtxos(
        fromAddress,
        fromAddress,
        `${balance}@DFI`
      );
      log.info(`account to utxo tx id=======${hash}`);
      await getTransactionInfo(hash);
      const regularDFIAfterTxFee = await handleFetchRegularDFI();
      log.info({ regularDFIAfterTxFee });
      if (new BigNumber(regularDFIAfterTxFee).lt(amount)) {
        throw new Error('Insufficient DFI in account');
      } else if (new BigNumber(regularDFIAfterTxFee).isEqualTo(amount)) {
        return await sendToAddress(toAddress, amount, true);
      } else {
        return await sendToAddress(toAddress, amount, false);
      }
    } catch (error) {
      const errorMessage = getErrorMessage(error);
      log.error(errorMessage);
      throw new Error(errorMessage);
    }
  }
};

export const handleFallbackSendToken = async (
  sendAddress: string,
  sendAmount: BigNumber,
  hash: string
): Promise<string> => {
  try {
    const addressesList = await getAddressAndAmountListForAccount();
    const { address: fromAddress, amount: maxAmount } =
      await getHighestAmountAddressForSymbol(hash, addressesList, sendAmount);
    if (new BigNumber(maxAmount).gte(sendAmount)) {
      try {
        const txHash = await accountToAccount(
          fromAddress,
          sendAddress,
          `${sendAmount.toFixed(8)}@${hash}`
        );
        log.info({ handleFallbackSendToken: txHash });
        return txHash;
      } catch (error) {
        const errorMessage = getErrorMessage(error);
        log.error(errorMessage, `handleFallbackSendToken`);
        throw new Error(
          `Got error in accountToAccount - handleFallbackSendToken: ${errorMessage}`
        );
      }
    } else {
      throw new Error('Insufficient token in account');
    }
  } catch (error) {
    const errorMessage = getErrorMessage(error);
    log.error(`${errorMessage}`, 'handleFallbackSendToken');
    throw new Error(`Got error in handleFallbackSendToken: ${errorMessage}`);
  }
};

export const accountToAccount = async (
  fromAddress: string | null,
  toAddress: string,
  amount: string
) => {
  try {
    const rpcClient = new RpcClient();

    const data = await rpcClient.accountToAccount(
      fromAddress,
      toAddress,
      amount
    );
    return data;
  } catch (err) {
    log.error(`Got error in accounttoaccount: ${err}`);
    throw new Error(getErrorMessage(err));
  }
};

export const sendTokensToAddress = async (
  toAddress: string,
  amount: string
) => {
  try {
    const rpcClient = new RpcClient();
    const data = await rpcClient.sendTokensToAddress(toAddress, amount);
    return data;
  } catch (err) {
    log.error(`Got error in sendTokensToAddress: ${err}`);
    throw new Error(getErrorMessage(err));
  }
};

export const getNewAddress = async (
  label: string,
  addressTypeChecked: boolean
) => {
  const rpcClient = new RpcClient();
  try {
    const params: string[] = [];
    addressTypeChecked && params.push('legacy');
    return rpcClient.getNewAddress(label, ...params);
  } catch (err) {
    log.error(`Got error in getNewAddress: ${err}`);
    throw err;
  }
};

export const handleFetchTokens = async () => {
  const rpcClient = new RpcClient();
  return await fetchTokenDataWithPagination(
    0,
    LIST_TOKEN_PAGE_SIZE,
    rpcClient.listTokens
  );
};

export const handleFetchToken = async (id: string) => {
  const rpcClient = new RpcClient();
  const tokens = await rpcClient.tokenInfo(id);
  if (isEmpty(tokens)) {
    return {};
  }
  const transformedData = Object.keys(tokens).map((item) => ({
    hash: item,
    ...tokens[item],
  }));

  return transformedData[0];
};

export const handleAccountFetchTokens = async (ownerAddress) => {
  const rpcClient = new RpcClient();
  const tokens = await rpcClient.getAccount(ownerAddress);
  if (isEmpty(tokens)) {
    return [];
  }

  const transformedData = Object.keys(tokens).map(async (item) => {
    let data = {};
    async function getData() {
      data = await handleFetchToken(item);
    }
    await getData();
    return {
      ...data,
      amount: tokens[item],
    };
  });

  return await Promise.all(transformedData);
};

export const handleFetchAccountHistoryCount = async (
  no_rewards,
  token,
  isCancelled?: () => boolean
) => {
  const rpcClient = new RpcClient();
  const paymentRequests = store.getState()?.wallet?.walletMap?.paymentRequests ?? [];
  const ownedAddresses = await fetchOwnedHistoryAddresses(
    rpcClient,
    paymentRequests
  );
  const shouldAbort = () =>
    Boolean(store.getState()?.app?.isAppClosing) ||
    Boolean(isCancelled && isCancelled());
  const count = await getMergedAccountHistoryCount(
    rpcClient,
    no_rewards,
    token,
    ownedAddresses,
    shouldAbort
  );
  return count;
};

export const handleFetchAccounts = async () => {
  const rpcClient = new RpcClient();
  const accounts = await fetchAccountsDataWithPagination(
    '',
    LIST_ACCOUNTS_PAGE_SIZE,
    rpcClient.listAccounts
  );

  const tokensData = accounts.map(async (account) => {
    return {
      amount: account.amount,
      address: account.owner.addresses[0],
    };
  });

  const resolvedData: any = compact(await Promise.all(tokensData));

  const transformedData: any =
    resolvedData &&
    resolvedData.map(async (item) => {
      let data = {};
      async function getData() {
        data = await handleFetchToken(Object.keys(item.amount)[0]);
      }
      await getData();
      return {
        ...data,
        amount: item.amount[Object.keys(item.amount)[0]],
        address: item.address,
      };
    });

  const transformedDataResolved: any = await Promise.all(transformedData);

  const result: any = [];
  Array.from(new Set(transformedDataResolved.map((x) => x.hash))).forEach(
    (x: any) => {
      let maxAmountAddress;
      let maxAmount = 0;
      result.push(
        transformedDataResolved
          .filter((y) => y.hash === x)
          .reduce((output, item) => {
            if (item.amount > maxAmount) {
              maxAmount = item.amount;
              maxAmountAddress = item.address;
            }
            const val = output['amount'] === undefined ? 0 : output['amount'];
            output = { ...item };
            output['amount'] = item.amount + val;
            output['address'] = maxAmountAddress;
            return output;
          }, {})
      );
    }
  );

  return result;
};

export const getAddressInfo = (address) => {
  const rpcClient = new RpcClient();
  return rpcClient.getaddressInfo(address);
};

export const getBlockChainInfo = () => {
  const rpcClient = new RpcClient();
  return rpcClient.getBlockChainInfo();
};

export const setHdSeed = (hdSeed: string) => {
  const rpcClient = new RpcClient();
  return rpcClient.setHdSeed(hdSeed);
};

export const importPrivKey = (privKey: string) => {
  const rpcClient = new RpcClient();
  return rpcClient.importPrivKey(privKey);
};

export const sleep = (ms: number) => {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
};

export const getMnemonic = () => {
  return getMnemonicObject();
};

export const getRandomWords = () => {
  return getRandomWordObject();
};

export const getMixWords = (mnemonicObject: any, randomWordObject: any) => {
  return getMixWordsObject(mnemonicObject, randomWordObject);
};

export const getListAccountHistory = async (query: {
  limit: number;
  offset?: number;
  token: string;
  no_rewards?: boolean;
  cancelToken?: string;
  blockHeight?: number;
  isCancelled?: () => boolean;
}) => {
  const rpcClient = new RpcClient(query.cancelToken);
  const paymentRequests = store.getState()?.wallet?.walletMap?.paymentRequests ?? [];
  const ownedAddresses = await fetchOwnedHistoryAddresses(
    rpcClient,
    paymentRequests
  );
  const shouldAbort = () =>
    Boolean(store.getState()?.app?.isAppClosing) ||
    Boolean(query.isCancelled && query.isCancelled());
  return getMergedAccountHistory(
    rpcClient,
    {
      limit: query.limit,
      offset: query.offset,
      token: query.token,
      no_rewards: query.no_rewards,
      blockHeight: query.blockHeight,
    },
    ownedAddresses,
    shouldAbort
  );
};

export const prepareTxDataRows = (data: any[]) => {
  return data.map((item) => {
    const items = Array.isArray(item.amounts) ? item.amounts : [item.amounts];
    const amounts = items.map((ele) => ({
      value: new BigNumber(
        ele.slice(0, ele.indexOf(AMOUNT_SEPARATOR))
      ).toFixed(),
      symbolKey: ele.slice(ele.indexOf(AMOUNT_SEPARATOR) + 1),
    }));
    const { category, isValid } = validTrx(item);
    return {
      ...item,
      category,
      isValid,
      amounts: orderBy(amounts, 'value', 'desc'),
    };
  });
};

export const handleBlockData = async (blockHeight: number) => {
  const rpcClient = new RpcClient();
  const blockHash = await rpcClient.getBlockHash(blockHeight);
  const block = await rpcClient.getBlock(blockHash, 1);
  return block;
};

const validTrx = (item) => {
  const SendReceiveValidTxTypeArray = [
    TX_TYPES.UtxosToAccount,
    TX_TYPES.AccountToUtxos,
    TX_TYPES.AccountToAccount,
  ];
  let isValid =
    item.type === TX_TYPES.NonTxRewards || item.type === TX_TYPES.PoolSwap;
  let category = item.type;
  if (!isValid) {
    isValid = SendReceiveValidTxTypeArray.indexOf(item.type) !== 1;
    if (isValid) {
      const value = Array.isArray(item.amounts)
        ? item.amounts[0].value
        : item.amounts?.value;
      category = new BigNumber(value).gte(0)
        ? RECIEVE_CATEGORY_LABEL
        : SENT_CATEGORY_LABEL;
    }
  }
  return {
    category,
    isValid,
  };
};

export const handleRestartCriteria = async () => {
  const rpcClient = new RpcClient();
  const balance = await rpcClient.getBalance();
  const txCount = await rpcClient.getWalletTxnCount();
  const tokenBalance = await handleFetchTokenBalanceList();
  return (
    new BigNumber(balance).gt(0) ||
    new BigNumber(txCount).gt(0) ||
    tokenBalance.length > 0
  );
};

export const startRestoreViaBackup = async (network: string) => {
  try {
    const ipcRenderer = ipcRendererFunc();
    const resp = ipcRenderer.sendSync(ON_WALLET_RESTORE_VIA_BACKUP, network);
    if (resp?.success && resp?.data) {
      updateWalletMap(resp.data);
    }
    return resp;
  } catch (error: any) {
    log.error(error, 'handleRestoreWalletViaBackup');
    return {
      success: false,
      message: error?.message,
    };
  }
};

export const checkRestoreRecentIfExisting = async (path: string) => {
  try {
    const ipcRenderer = ipcRendererFunc();
    const resp = ipcRenderer.sendSync(ON_FILE_EXIST_CHECK, path);
    if (!resp?.success) {
      updateWalletMap(path, true);
    }
    return resp;
  } catch (error: any) {
    log.error(error, 'checkRestoreIfExisting');
    return {
      success: false,
      message: error?.message,
    };
  }
};

export const startRestoreViaRecent = async (path: string, network: string) => {
  try {
    const ipcRenderer = ipcRendererFunc();
    const resp = ipcRenderer.sendSync(ON_WRITE_CONFIG_REQUEST, path, network);
    if (resp?.success) {
      updateWalletMap(path);
    }
    return resp;
  } catch (error: any) {
    log.error(error, 'startRestoreViaRecent');
    return {
      success: false,
      message: error?.message,
    };
  }
};

export const startBackupViaExitModal = async () => {
  try {
    const ipcRenderer = ipcRendererFunc();
    const resp = ipcRenderer.sendSync(ON_FILE_SELECT_REQUEST);
    if (resp?.success) {
      await backupWallet(resp?.data?.paths);
    }
    return resp;
  } catch (error: any) {
    log.error(error, 'startRestoreViaRecent');
    return {
      success: false,
      message: error?.message,
    };
  }
};

export interface WalletHotSwitchRpcClient {
  listWallets: () => Promise<string[]>;
  loadWallet: (filename: string) => Promise<{ name: string; warning?: string }>;
  unloadWallet: (walletName: string) => Promise<void>;
}

/**
 * Unloads every currently loaded wallet via RPC so exiting the wallet returns
 * to the create/restore screen immediately without restarting defid.
 * Returns true on success, or false so callers can fall back to a restart.
 */
export const hotUnloadAllWallets = async (
  rpcClient: WalletHotSwitchRpcClient = new RpcClient()
): Promise<boolean> => {
  try {
    const loaded = await rpcClient.listWallets();
    if (!Array.isArray(loaded)) {
      return false;
    }
    for (const walletName of loaded) {
      await rpcClient.unloadWallet(walletName);
    }
    const remaining = await rpcClient.listWallets();
    if (!Array.isArray(remaining) || remaining.length !== 0) {
      log.info(
        `hotUnloadAllWallets: unexpected remaining wallets ${JSON.stringify(
          remaining
        )}`,
        'hotUnloadAllWallets'
      );
      return false;
    }
    lruCache.clear();
    log.info(
      'Hot-unloaded all wallets without restarting node',
      'hotUnloadAllWallets'
    );
    return true;
  } catch (error: any) {
    log.error(
      `hotUnloadAllWallets failed, falling back to node restart: ${getErrorMessage(
        error
      )}`,
      'hotUnloadAllWallets'
    );
    return false;
  }
};

/**
 * Unloads every loaded wallet except `keepWalletName` so that single-wallet
 * RPC calls to `/` route immediately to the newly created/loaded wallet
 * without restarting defid.
 */
export const hotSwitchToLoadedWallet = async (
  keepWalletName: string,
  rpcClient: WalletHotSwitchRpcClient = new RpcClient()
): Promise<boolean> => {
  try {
    const loaded = await rpcClient.listWallets();
    if (!Array.isArray(loaded) || !loaded.includes(keepWalletName)) {
      log.info(
        `hotSwitchToLoadedWallet: target "${keepWalletName}" not in loaded wallets (${JSON.stringify(
          loaded
        )})`,
        'hotSwitchToLoadedWallet'
      );
      return false;
    }

    for (const walletName of loaded) {
      if (walletName !== keepWalletName) {
        await rpcClient.unloadWallet(walletName);
      }
    }

    const remaining = await rpcClient.listWallets();
    if (remaining.length !== 1 || remaining[0] !== keepWalletName) {
      log.info(
        `hotSwitchToLoadedWallet: unexpected remaining wallets ${JSON.stringify(
          remaining
        )}`,
        'hotSwitchToLoadedWallet'
      );
      return false;
    }

    lruCache.clear();
    log.info(
      `Hot-switched active wallet to "${keepWalletName}" without restarting node`,
      'hotSwitchToLoadedWallet'
    );
    return true;
  } catch (error: any) {
    log.error(
      `hotSwitchToLoadedWallet failed, falling back to node restart: ${getErrorMessage(
        error
      )}`,
      'hotSwitchToLoadedWallet'
    );
    return false;
  }
};

/**
 * Hot-switches defid to an existing wallet file or directory using loadwallet +
 * unloadwallet. Returns true on success, or false so callers can fall back to
 * a full node restart.
 */
export const hotSwitchToWalletFile = async (
  walletFilePath: string,
  rpcClient: WalletHotSwitchRpcClient = new RpcClient()
): Promise<boolean> => {
  const target = String(walletFilePath || '').trim();
  if (!target) {
    return false;
  }

  try {
    const loadedBefore = await rpcClient.listWallets();
    const candidates = [target];
    const stripped = target.replace(/[\\/]+wallet\.dat$/i, '');
    if (stripped && stripped !== target) {
      candidates.push(stripped);
    }

    // Already the sole loaded wallet?
    if (loadedBefore.length === 1 && candidates.includes(loadedBefore[0])) {
      lruCache.clear();
      return true;
    }

    let loadedName: string | null = null;
    for (const candidate of candidates) {
      try {
        const res = await rpcClient.loadWallet(candidate);
        if (res && typeof res.name === 'string') {
          loadedName = res.name;
          break;
        }
      } catch (err: any) {
        const msg = String(getErrorMessage(err) || err?.message || '').toLowerCase();
        // Already loaded under another alias
        if (msg.includes('already loaded') && loadedBefore.length === 1) {
          lruCache.clear();
          return true;
        }
      }
    }

    if (loadedName === null) {
      return false;
    }

    return await hotSwitchToLoadedWallet(loadedName, rpcClient);
  } catch (error: any) {
    log.error(
      `hotSwitchToWalletFile failed, falling back to node restart: ${getErrorMessage(
        error
      )}`,
      'hotSwitchToWalletFile'
    );
    return false;
  }
};

export const createNewWallet = async (
  passphrase: string,
  network: string
): Promise<IPCResponseModel<string> & { walletName?: string }> => {
  try {
    const ipcRenderer = ipcRendererFunc();
    const resp = ipcRenderer.sendSync(ON_FILE_SELECT_REQUEST, false, true);
    const walletDir = resp?.data?.paths;
    const walletPath = resp?.data?.walletPath;
    if (resp?.success && walletPath) {
      const rpcClient = new RpcClient();
      const createWalletResp = await rpcClient.createWallet(
        walletDir,
        passphrase
      );
      if (createWalletResp.warning == null || createWalletResp.warning == '') {
        const configResp = await startRestoreViaRecent(walletPath, network);
        return {
          ...configResp,
          walletName:
            typeof createWalletResp?.name === 'string'
              ? createWalletResp.name
              : walletDir,
        };
      } else {
        throw new Error(createWalletResp.warning);
      }
    }
    return resp;
  } catch (error: any) {
    const errMsg = getErrorMessage(error);
    log.error(error, 'createNewWallet');
    return {
      success: false,
      message: errMsg || error?.message,
    };
  }
};

export const getWalletPathAddress = (
  basePath: string,
  tokenSymbol: string,
  tokenHash: string,
  tokenAmount: string,
  tokenAddress: string,
  isLPS: boolean,
  isSPV?: boolean,
  displayName?: string,
  isDAT?: boolean
): string => {
  return `${basePath}?${WalletPathEnum.hash}=${tokenHash}&${
    WalletPathEnum.amount
  }=${tokenAmount.toString()}&${WalletPathEnum.address}=${tokenAddress}&${
    WalletPathEnum.isLPS
  }=${isLPS}&${WalletPathEnum.symbol}=${tokenSymbol}&${
    WalletPathEnum.isSPV
  }=${isSPV}&${WalletPathEnum.displayName}=${displayName}&${
    WalletPathEnum.isDAT
  }=${isDAT}`;
};

export type ConvertDirection = 'utxosToAccount' | 'accountToUtxos';

export const DEFAULT_CONVERT_FEE = new BigNumber('0.0001');

export interface SolvableAccountDfiSummary {
  solvableDfi: BigNumber;
  unsolvableDfi: BigNumber;
  solvableEntries: Array<{ address: string; amount: BigNumber }>;
}

export const getSolvableAccountDfiSummary = async (
  rpcClient: RpcClient = new RpcClient()
): Promise<SolvableAccountDfiSummary> => {
  const addressesList = await getAddressAndAmountListForAccount();
  const dfiEntries: Array<{ address: string; amount: BigNumber }> = [];
  for (const entry of addressesList || []) {
    const addr = typeof entry?.address === 'string' ? entry.address.trim() : '';
    const amountObj = entry?.amount;
    if (!addr || !amountObj || typeof amountObj !== 'object') {
      continue;
    }
    const rawVal = amountObj[DFI_SYMBOL];
    if (rawVal === undefined || rawVal === null) {
      continue;
    }
    const bn = new BigNumber(rawVal);
    if (bn.isFinite() && bn.gt(0)) {
      dfiEntries.push({ address: addr, amount: bn });
    }
  }

  if (dfiEntries.length === 0) {
    return {
      solvableDfi: new BigNumber(0),
      unsolvableDfi: new BigNumber(0),
      solvableEntries: [],
    };
  }

  const solvableSet = new Set(
    await filterSolvableAddresses(
      rpcClient,
      dfiEntries.map((e) => e.address)
    )
  );

  let solvableDfi = new BigNumber(0);
  let unsolvableDfi = new BigNumber(0);
  const byAddress = new Map<string, BigNumber>();

  for (const entry of dfiEntries) {
    if (solvableSet.has(entry.address)) {
      solvableDfi = solvableDfi.plus(entry.amount);
      byAddress.set(
        entry.address,
        (byAddress.get(entry.address) || new BigNumber(0)).plus(entry.amount)
      );
    } else {
      unsolvableDfi = unsolvableDfi.plus(entry.amount);
    }
  }

  const solvableEntries = Array.from(byAddress.entries())
    .map(([address, amount]) => ({ address, amount }))
    .sort((a, b) => b.amount.comparedTo(a.amount));

  return { solvableDfi, unsolvableDfi, solvableEntries };
};

export const fetchConvertBalances = async (): Promise<{
  utxoDfi: BigNumber;
  accountDfi: BigNumber;
  unsolvableAccountDfi: BigNumber;
}> => {
  const [utxoDfi, summary] = await Promise.all([
    handleFetchRegularDFI(),
    getSolvableAccountDfiSummary(),
  ]);
  return {
    utxoDfi: new BigNumber(utxoDfi || 0),
    accountDfi: summary.solvableDfi,
    unsolvableAccountDfi: summary.unsolvableDfi,
  };
};

export const abandonWalletTransaction = async (txId: string): Promise<void> => {
  const rpcClient = new RpcClient();
  await rpcClient.abandonTransaction(txId);
};

export const resolveExistingWalletAddress = async (
  rpcClient: RpcClient = new RpcClient()
): Promise<string> => {
  let hiddenScope = 'main';
  try {
    hiddenScope = getNetworkType() || 'main';
  } catch {
    hiddenScope = 'main';
  }
  const hiddenSet = new Set(readHiddenWalletAddresses(hiddenScope));
  try {
    const received = await rpcClient.getListreceivedAddress(0, true);
    if (Array.isArray(received)) {
      const visibleCandidates = received
        .map((item) =>
          typeof item?.address === 'string' ? item.address.trim() : ''
        )
        .filter((addr) => addr && !hiddenSet.has(addr));
      const solvable = await filterSolvableAddresses(
        rpcClient,
        visibleCandidates
      );
      if (solvable.length > 0) {
        return solvable[0];
      }
    }
  } catch {
    // Fall through to account addresses
  }

  try {
    const accounts = await rpcClient.listMineAccountsBySymbol(100);
    if (Array.isArray(accounts)) {
      const accountCandidates = accounts
        .map((acc) => (typeof acc?.owner === 'string' ? acc.owner.trim() : ''))
        .filter(Boolean);
      const solvable = await filterSolvableAddresses(
        rpcClient,
        accountCandidates
      );
      if (solvable.length > 0) {
        return solvable[0];
      }
    }
  } catch {
    // Non-fatal
  }

  return '';
};

export const estimateConvertFee = async (
  utxoDfi?: BigNumber,
  probeAddress?: string
): Promise<BigNumber> => {
  try {
    const balance =
      utxoDfi !== undefined ? utxoDfi : await handleFetchRegularDFI();
    if (balance.isZero() || balance.lte(DEFAULT_CONVERT_FEE)) {
      return DEFAULT_CONVERT_FEE;
    }
    const address =
      (probeAddress || '').trim() || (await resolveExistingWalletAddress());
    if (!address) {
      return DEFAULT_CONVERT_FEE;
    }
    const probeAmount = BigNumber.min(
      balance.minus(DEFAULT_CONVERT_FEE),
      new BigNumber(1)
    );
    const fee = await estimateSendFee(address, probeAmount, true);
    return fee && fee.gt(0) ? fee : DEFAULT_CONVERT_FEE;
  } catch (err) {
    log.error(`Got error in estimateConvertFee: ${getErrorMessage(err)}`);
    return DEFAULT_CONVERT_FEE;
  }
};

export const convertUtxosToAccount = async (
  amount: BigNumber,
  targetAddress?: string
): Promise<string> => {
  const rpcClient = new RpcClient();
  const toAddress =
    (targetAddress || '').trim() ||
    (await resolveExistingWalletAddress(rpcClient));
  if (!toAddress) {
    throw new Error(
      'A wallet address is required to convert UTXO DFI to Token DFI. Please create an address in Address Book or Receive first.'
    );
  }
  await assertSolvableWalletAddress(rpcClient, toAddress);
  const txId = await rpcClient.utxosToAccount(
    toAddress,
    `${amount.toFixed(8)}@DFI`
  );
  log.info(`utxosToAccount tx id=${txId}`);
  return txId;
};

export const convertAccountToUtxos = async (
  amount: BigNumber,
  onConsolidating?: () => void
): Promise<string> => {
  const rpcClient = new RpcClient();
  const { solvableDfi, unsolvableDfi, solvableEntries } =
    await getSolvableAccountDfiSummary(rpcClient);

  if (amount.gt(solvableDfi)) {
    if (unsolvableDfi.gt(0) && amount.lte(solvableDfi.plus(unsolvableDfi))) {
      throw new Error(
        `Insufficient signable DFI in account (${solvableDfi.toFixed(
          8
        )} DFI signable; ${unsolvableDfi.toFixed(
          8
        )} DFI is on an address this wallet cannot sign for)`
      );
    }
    throw new Error('Insufficient DFI in account');
  }

  const best = solvableEntries[0];
  if (!best?.address) {
    throw new Error('No signable account address found with DFI balance');
  }
  const fromAddress = best.address;
  const maxAmount = best.amount;

  if (amount.gt(maxAmount)) {
    if (onConsolidating) {
      onConsolidating();
    }
    if (unsolvableDfi.gt(0)) {
      // Consolidate explicitly from other solvable addresses only so defid never
      // attempts to spend from an unsolvable address.
      let remaining = amount.minus(maxAmount);
      for (const entry of solvableEntries.slice(1)) {
        if (remaining.lte(0)) {
          break;
        }
        const moveAmount = BigNumber.min(entry.amount, remaining);
        const consolidateTxHash = await accountToAccount(
          entry.address,
          fromAddress,
          `${moveAmount.toFixed(8)}@DFI`
        );
        log.info(`convert solvable consolidation tx id=${consolidateTxHash}`);
        await getTransactionInfo(consolidateTxHash);
        remaining = remaining.minus(moveAmount);
      }
    } else {
      const consolidateTxHash = await sendTokensToAddress(
        fromAddress,
        `${solvableDfi.toFixed(8)}@DFI`
      );
      log.info(`convert consolidation tx id=${consolidateTxHash}`);
      await getTransactionInfo(consolidateTxHash);
    }
  }

  const txId = await rpcClient.accountToUtxos(
    fromAddress,
    fromAddress,
    `${amount.toFixed(8)}@DFI`
  );
  log.info(`accountToUtxos tx id=${txId}`);
  return txId;
};

/**
 * Checks whether a freshly submitted transaction is present in the local node's
 * mempool. Returns `true` if in mempool, `false` if absent (for example when
 * `walletbroadcast=0` is configured), or `null` if mempool status could not be
 * queried.
 */
export const isTransactionInMempool = async (
  txId: string,
  rpcClient: RpcClient = new RpcClient()
): Promise<boolean | null> => {
  const trimmed = (txId || '').trim();
  if (!trimmed) {
    return null;
  }
  try {
    const entry = await rpcClient.getMempoolEntry(trimmed);
    return entry !== null;
  } catch {
    return null;
  }
};
