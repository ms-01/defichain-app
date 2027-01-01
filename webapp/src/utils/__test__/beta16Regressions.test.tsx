import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import axios from 'axios';
import BigNumber from 'bignumber.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  i18nReducer,
  loadTranslations,
  setLocale,
  syncTranslationWithStore,
} from '../i18n';
import en from '../../translations/languages/en.json';
import de from '../../translations/languages/de.json';
import store from '../../app/rootStore';
import lruCache from '../lruCache';
import {
  AccountHistoryRpcClient,
  getMergedAccountHistory,
  getMergedAccountHistoryCount,
  resetHistoryQueueForTests,
} from '../accountHistoryQueue';
import vaultsReducer, {
  fetchVaultsRequest,
  fetchVaultsSuccess,
  initialState as vaultsInitialState,
  recordPendingVaultAction,
} from '../../containers/VaultsPage/reducer';
import {
  handleGetCurrentBlockHeight,
  handleGetPendingMempoolTxIds,
  parseVaultItem,
} from '../../containers/VaultsPage/service';
import VaultsPage from '../../containers/VaultsPage';
import * as walletService from '../../containers/WalletPage/service';
import SendPage from '../../containers/WalletPage/components/SendPage';
import WalletTxns from '../../containers/WalletPage/components/WalletTxnsNew';
import * as utility from '../utility';

const makeI18nStore = (
  reducers: Record<string, any> = {},
  preloadedState?: any
): any => {
  const s = configureStore({
    reducer: {
      i18n: i18nReducer,
      ...reducers,
    } as any,
    preloadedState,
  });
  syncTranslationWithStore(s);
  s.dispatch(loadTranslations({ en, de }));
  s.dispatch(setLocale('en'));
  return s;
};

describe('beta.16 retest regressions (V1b, B1, B2, B3)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetHistoryQueueForTests();
    vi.spyOn(lruCache, 'get').mockReturnValue(undefined);
  });

  it('V1b: retains pending loan across fetchVaultsSuccess when recorded at live height or still in mempool, and refreshes when syncstatus.latestSyncedBlock advances', async () => {
    const myVault = parseVaultItem(
      {
        vaultId: 'a'.repeat(64),
        loanSchemeId: 'MIN150',
        ownerAddress: 'bcrt1qowner1',
        state: 'active',
        collateralAmounts: ['100.00000000@DFI'],
        loanAmounts: [],
        interestAmounts: [],
        collateralValue: 500,
        loanValue: 0,
        interestValue: 0,
        informativeRatio: -1,
        collateralRatio: -1,
      },
      new Set(['bcrt1qowner1'])
    );

    const bootstrapBase = {
      vaults: [myVault],
      loanSchemes: [
        { id: 'MIN150', mincolratio: 150, interestrate: 5, isDefault: true },
      ],
      collateralTokens: [
        { token: 'DFI', tokenId: '0', factor: 1, fixedIntervalPriceId: 'DFI/USD' },
      ],
      loanTokens: [
        {
          symbol: 'DUSD',
          tokenId: '1',
          name: 'Decentralized USD',
          fixedIntervalPriceId: 'DUSD/USD',
          interest: 5,
          mintable: true,
        },
      ],
      walletAddresses: ['bcrt1qowner1'],
      tokenBalances: { DFI: '100' },
    };

    // 1. Reducer: action submitted after 2 blocks arrived (recorded at live height 102)
    //    must survive fetchVaultsSuccess at 102, remain when still in mempool at 103,
    //    and prune once absent from mempool at 103.
    let state = vaultsReducer(
      vaultsInitialState,
      fetchVaultsSuccess({ ...bootstrapBase, currentBlockHeight: 100 })
    );
    state = vaultsReducer(
      state,
      recordPendingVaultAction({
        vaultId: myVault.vaultId,
        kind: 'takeLoan',
        symbol: 'DUSD',
        amount: '10',
        txId: 'tx-loan-102',
        blockHeight: 102,
        createdAt: Date.now(),
      })
    );
    state = vaultsReducer(
      state,
      fetchVaultsSuccess({
        ...bootstrapBase,
        currentBlockHeight: 102,
        activeMempoolTxIds: ['tx-loan-102'],
      })
    );
    expect(state.pendingActions[myVault.vaultId]).toHaveLength(1);

    // Block 103 arrives, tx still in mempool -> kept
    state = vaultsReducer(
      state,
      fetchVaultsSuccess({
        ...bootstrapBase,
        currentBlockHeight: 103,
        activeMempoolTxIds: ['tx-loan-102'],
      })
    );
    expect(state.pendingActions[myVault.vaultId]).toHaveLength(1);

    // Block 103 confirms tx (no longer in mempool) -> pruned
    state = vaultsReducer(
      state,
      fetchVaultsSuccess({
        ...bootstrapBase,
        currentBlockHeight: 103,
        activeMempoolTxIds: [],
      })
    );
    expect(state.pendingActions).toEqual({});

    // 2. Service helpers query node block height and filter mempool txids
    const mockRpc = {
      getLatestSyncedBlock: vi.fn(async () => 102),
      getMempoolEntry: vi.fn(async (txId: string) =>
        txId === 'tx-in-mempool' ? { vsize: 250 } : null
      ),
    } as any;
    expect(await handleGetCurrentBlockHeight(mockRpc)).toBe(102);
    expect(
      await handleGetPendingMempoolTxIds(
        ['tx-in-mempool', 'tx-confirmed'],
        mockRpc
      )
    ).toEqual(['tx-in-mempool']);

    // 3. VaultsPage watches syncstatus.latestSyncedBlock (not just blockchain.blockCount)
    const dispatchedActions: string[] = [];
    const syncReducer = (
      s = { latestSyncedBlock: 102 },
      a: { type: string; payload?: number }
    ) => (a.type === 'TEST_SET_SYNC_HEIGHT' ? { latestSyncedBlock: a.payload! } : s);

    const s = configureStore({
      reducer: {
        i18n: i18nReducer,
        vaults: vaultsReducer,
        syncstatus: syncReducer,
        wallet: (st = { blockChainInfo: { chain: 'regtest' } }) => st,
        blockchain: (st = { blockCount: 0 }) => st,
        settings: (st = { appConfig: { unit: 'DFI' } }) => st,
        popover: (st = { updateAvailableBadge: false }) => st,
      } as any,
      preloadedState: {
        vaults: {
          ...vaultsInitialState,
          currentBlockHeight: 102,
          pendingActions: {
            [myVault.vaultId]: [
              {
                vaultId: myVault.vaultId,
                kind: 'takeLoan',
                symbol: 'DUSD',
                amount: '10',
                txId: 'tx-loan-102',
                blockHeight: 102,
                createdAt: Date.now(),
              },
            ],
          },
        },
        syncstatus: { latestSyncedBlock: 102 },
      },
      middleware: (getDefault) =>
        getDefault().concat(() => (next) => (action: any) => {
          dispatchedActions.push(action.type);
          return next(action);
        }),
    });
    syncTranslationWithStore(s);
    s.dispatch(loadTranslations({ en, de }));
    s.dispatch(setLocale('en'));

    render(
      <Provider store={s}>
        <HelmetProvider>
          <MemoryRouter>
            <VaultsPage />
          </MemoryRouter>
        </HelmetProvider>
      </Provider>
    );

    const initialFetchCount = dispatchedActions.filter(
      (t) => t === fetchVaultsRequest.type
    ).length;
    expect(initialFetchCount).toBe(1);

    // Sidebar SyncStatus advances to block 103 while blockchain.blockCount stays 0
    act(() => {
      s.dispatch({ type: 'TEST_SET_SYNC_HEIGHT', payload: 103 });
    });

    const afterSyncFetchCount = dispatchedActions.filter(
      (t) => t === fetchVaultsRequest.type
    ).length;
    expect(afterSyncFetchCount).toBe(2);
  });

  it('B1: pending custom transactions (PoolSwap, TakeLoan, DepositToVault) skip own-address change and display custom tx type', async () => {
    const rpcClient: AccountHistoryRpcClient = {
      getBestBlockHash: vi.fn(async () => 'tip-b1'),
      getLatestSyncedBlock: vi.fn(async () => 200),
      getListAccountHistory: vi.fn(async () => []),
      accountHistoryCount: vi.fn(async () => '0'),
      listWalletTransactions: vi.fn(async () => [
        // Pending PoolSwap with change back to own address (-54.99949600 DFI)
        {
          address: 'bcrt1qown',
          category: 'send',
          amount: -54.999496,
          vout: 1,
          confirmations: 0,
          abandoned: false,
          time: 1700005000,
          txid: 'tx-pending-swap',
        },
        // Old-chain TakeLoan not in mempool, change back to own address (-497.99 DFI)
        {
          address: 'bcrt1qown',
          category: 'send',
          amount: -497.99,
          vout: 1,
          confirmations: 0,
          abandoned: false,
          time: 1700004900,
          txid: 'tx-old-loan',
        },
        // Regular non-custom change/self-send to own address -> skipped
        {
          address: 'bcrt1qown',
          category: 'send',
          amount: -12.5,
          vout: 1,
          confirmations: 0,
          abandoned: false,
          time: 1700004800,
          txid: 'tx-self-utxo',
        },
        // Genuine external UTXO send -> kept as 'sent' with real DFI amount
        {
          address: 'bcrt1qexternal',
          category: 'send',
          amount: -25,
          vout: 0,
          confirmations: 0,
          abandoned: false,
          time: 1700005100,
          txid: 'tx-external-send',
        },
      ]),
      getCustomTx: vi.fn(async (txid: string) => {
        if (txid === 'tx-pending-swap') {
          return { type: 'PoolSwap', valid: true, results: {} };
        }
        if (txid === 'tx-old-loan') {
          return { type: 'TakeLoan', valid: true, results: {} };
        }
        return null;
      }),
      getMempoolEntry: vi.fn(async (txid: string) => {
        if (txid === 'tx-old-loan') {
          return null;
        }
        return { vsize: 250 };
      }),
    };

    const history = await getMergedAccountHistory(
      rpcClient,
      { limit: 10, no_rewards: true, token: '' },
      ['bcrt1qown']
    );
    const count = await getMergedAccountHistoryCount(
      rpcClient,
      true,
      '',
      ['bcrt1qown']
    );

    expect(count).toBe(3);
    expect(history).toHaveLength(3);

    const swapRow = history.find((r) => r.txid === 'tx-pending-swap');
    expect(swapRow).toMatchObject({
      type: 'PoolSwap',
      isPending: true,
      notInMempool: false,
      amounts: [],
    });

    const oldLoanRow = history.find((r) => r.txid === 'tx-old-loan');
    expect(oldLoanRow).toMatchObject({
      type: 'TakeLoan',
      isPending: true,
      notInMempool: true,
      amounts: [],
    });

    const externalRow = history.find((r) => r.txid === 'tx-external-send');
    expect(externalRow).toMatchObject({
      type: 'sent',
      isPending: true,
      notInMempool: false,
      amounts: ['-25.00000000@DFI'],
    });

    // Self-send non-custom output to own address must not appear as outgoing send
    expect(history.find((r) => r.txid === 'tx-self-utxo')).toBeUndefined();
  });

  it('B2: SendPage shows "Saved, but not sent" when getmempoolentry reports tx absent (walletbroadcast=0), and "Transaction submitted" when in mempool', async () => {
    vi.spyOn(utility, 'getCountdownValue').mockReturnValue(false);
    vi.spyOn(utility, 'isValidDFCAddress').mockReturnValue(true);
    vi.spyOn(utility, 'isValidAddress').mockResolvedValue(true);
    vi.spyOn(walletService, 'handleFetchRegularDFI').mockResolvedValue(
      new BigNumber(100)
    );
    vi.spyOn(walletService, 'estimateSendFee').mockResolvedValue(
      new BigNumber(0.0001)
    );
    vi.spyOn(walletService, 'sendToAddress').mockResolvedValue('a'.repeat(64));

    const mempoolSpy = vi
      .spyOn(walletService, 'isTransactionInMempool')
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    const s = makeI18nStore({
      settings: (st = { appConfig: { unit: 'DFI' } }) => st,
      popover: (st = { updateAvailableBadge: false }) => st,
      wallet: (
        st = {
          sendData: {
            walletBalance: 100,
            amountToSend: '',
            amountToSendDisplayed: 0,
            toAddress: '',
            scannerOpen: false,
            flashed: '',
            showBackdrop: '',
            sendStep: 'default',
            waitToSend: 0,
          },
          blockChainInfo: { chain: 'regtest' },
        }
      ) => st,
    });

    // Case 1: walletbroadcast=0 -> not in mempool -> Saved, but not sent
    const { unmount } = render(
      <Provider store={s}>
        <HelmetProvider>
          <MemoryRouter initialEntries={['/wallet/send']}>
            <SendPage location={{ search: '' }} />
          </MemoryRouter>
        </HelmetProvider>
      </Provider>
    );

    fireEvent.change(
      screen.getByLabelText(en.containers.wallet.sendPage.amount),
      {
        target: { value: '5' },
      }
    );
    fireEvent.change(
      screen.getByPlaceholderText(en.containers.wallet.sendPage.dfiAddress),
      { target: { value: 'bcrt1qrecipient' } }
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: en.containers.wallet.sendPage.continue,
        })
      ).not.toBeDisabled();
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: en.containers.wallet.sendPage.continue,
      })
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: new RegExp(en.containers.wallet.sendPage.completeSend, 'i'),
      })
    );

    await waitFor(() => {
      expect(screen.getByTestId('send-saved-not-sent-msg')).toHaveTextContent(
        /Saved, but not sent/i
      );
    });
    expect(screen.getByTestId('send-saved-not-sent-icon')).toBeInTheDocument();
    expect(mempoolSpy).toHaveBeenCalledWith('a'.repeat(64));

    unmount();

    // Case 2: normal send in mempool -> Transaction submitted
    render(
      <Provider store={s}>
        <HelmetProvider>
          <MemoryRouter initialEntries={['/wallet/send']}>
            <SendPage location={{ search: '' }} />
          </MemoryRouter>
        </HelmetProvider>
      </Provider>
    );

    fireEvent.change(
      screen.getByLabelText(en.containers.wallet.sendPage.amount),
      {
        target: { value: '5' },
      }
    );
    fireEvent.change(
      screen.getByPlaceholderText(en.containers.wallet.sendPage.dfiAddress),
      { target: { value: 'bcrt1qrecipient' } }
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: en.containers.wallet.sendPage.continue,
        })
      ).not.toBeDisabled();
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: en.containers.wallet.sendPage.continue,
      })
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: new RegExp(en.containers.wallet.sendPage.completeSend, 'i'),
      })
    );

    await waitFor(() => {
      expect(screen.getByTestId('send-submitted-msg')).toHaveTextContent(
        /Transaction submitted/i
      );
    });
  });

  it('B3 & B1 UI: WalletTxnsNew renders plain-language banner without jargon and renders pending custom tx cleanly without misleading change amount', () => {
    const s = makeI18nStore({
      settings: (st = { appConfig: { unit: 'DFI' } }) => st,
      blockchain: (st = { blockCount: 200 }) => st,
      wallet: (
        st = {
          listAccountHistoryData: {
            isLoading: false,
            isError: '',
            data: [
              {
                owner: 'bcrt1qown',
                blockHeight: 0,
                blockHash: '',
                blockTime: '2026-12-31 12:00:00',
                type: 'PoolSwap',
                txn: 0,
                txid: 'b'.repeat(64),
                isPending: true,
                notInMempool: true,
                amountData: [],
              },
            ],
          },
          combineAccountHistoryData: { isLoading: false, isError: '' },
          walletTxns: [],
          walletTxnCount: 0,
          accountHistoryCount: 1,
          minBlockHeight: 0,
        }
      ) => st,
    });

    render(
      <Provider store={s}>
        <MemoryRouter>
          <WalletTxns tokenSymbol='' />
        </MemoryRouter>
      </Provider>
    );

    const alert = screen.getByTestId('tx-not-in-mempool-alert');
    expect(alert).toHaveTextContent(/Click Abandon to release a payment/i);
    expect(alert).not.toHaveTextContent(/mempool|inputs/i);
    expect(screen.getByText('Swap')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();

    // Verify German translation also avoids technical jargon
    expect(de.containers.wallet.walletPage.notInMempoolNotice).toMatch(
      /Verwerfen/i
    );
    expect(de.containers.wallet.walletPage.notInMempoolNotice).not.toMatch(
      /Mempool|Inputs/i
    );
  });

  it('RpcClient.getCustomTx parses custom tx object and returns null for non-custom string responses', async () => {
    const baseState = store.getState();
    vi.spyOn(store, 'getState').mockReturnValue({
      ...baseState,
      app: {
        ...baseState.app,
        activeNetwork: 'regtest',
        rpcConfig: {
          rpcuser: 'u',
          rpcpassword: 'p',
          rpcconnect: '127.0.0.1',
          regtest: { rpcport: 19554, rpcconnect: '127.0.0.1' },
        },
      },
    } as any);

    const postMock = vi.fn(async (_url: string, body: any) => {
      if (body.method === 'getbestblockhash') {
        return { data: { result: 'tip-custom' } };
      }
      if (body.method === 'getcustomtx') {
        if (body.params?.[0] === 'tx-swap') {
          return { data: { result: { type: 'PoolSwap', valid: true, results: {} } } };
        }
        return { data: { result: 'Not a custom transaction' } };
      }
      return { data: { result: null } };
    });
    vi.spyOn(axios, 'create').mockReturnValue({ post: postMock } as any);

    const { default: RpcClient } = await import('../rpc-client');
    const rpc = new RpcClient();
    expect(await rpc.getCustomTx('tx-swap')).toEqual({
      type: 'PoolSwap',
      valid: true,
      results: {},
    });
    expect(await rpc.getCustomTx('tx-plain')).toBeNull();
  });
});
