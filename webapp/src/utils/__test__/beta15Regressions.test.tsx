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
import * as walletService from '../../containers/WalletPage/service';
import * as utility from '../utility';
import AbandonTxModal from '../../components/AbandonTxModal';
import CustomPaginationComponent from '../../components/CustomPagination';
import WalletTxns from '../../containers/WalletPage/components/WalletTxnsNew';
import vaultsReducer, {
  fetchVaultsSuccess,
  initialState as vaultsInitialState,
  prunePendingVaultActions,
  recordPendingVaultAction,
} from '../../containers/VaultsPage/reducer';
import { parseVaultItem } from '../../containers/VaultsPage/service';
import VaultsPage from '../../containers/VaultsPage';
import MineNodeList from '../../containers/MasternodesPage/components/MineNodeList';
import MasterNodeDetailPage from '../../containers/MasternodesPage/components/MasterNodeDetailPage';
import { fetchMasterNodes } from '../../containers/MasternodesPage/saga';
import * as mnService from '../../containers/MasternodesPage/service';
import { dispatchedFunc } from '../testUtils/mockUtils';

const makeRpcState = (baseState: any) => ({
  ...baseState,
  wallet: {
    ...baseState.wallet,
    blockChainInfo: {
      ...(baseState.wallet?.blockChainInfo || {}),
      chain: 'regtest',
    },
  },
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
});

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

describe('beta.15 retest regressions (Option A)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(lruCache, 'get').mockReturnValue(undefined);
  });

  it('V2b: getHighestAmountAddressForSymbol skips solvable=false addresses', async () => {
    const mockState = makeRpcState(store.getState());
    vi.spyOn(store, 'getState').mockImplementation(() => mockState as any);
    const postMock = vi.fn(async (_url: string, body: any) => {
      if (body.method === 'getbestblockhash') {
        return { data: { result: 'tip-v2b' } };
      }
      if (body.method === 'getaddressinfo') {
        const addr = body.params?.[0];
        return {
          data: {
            result: {
              address: addr,
              ismine: true,
              solvable: addr !== 'dUnsolvable700',
              iswatchonly: false,
            },
          },
        };
      }
      return { data: { result: null } };
    });
    vi.spyOn(axios, 'create').mockReturnValue({ post: postMock } as any);

    const best = await utility.getHighestAmountAddressForSymbol('DFI', [
      { address: 'dUnsolvable700', amount: { DFI: '700' } as any },
      { address: 'bcrt1qSolvable651', amount: { DFI: '651' } as any },
    ]);

    expect(best.address).toBe('bcrt1qSolvable651');
    expect(best.amount.toFixed(0)).toBe('651');
  });

  it('V2b: convertAccountToUtxos and fetchConvertBalances ignore DFI on solvable=false addresses', async () => {
    const mockState = makeRpcState(store.getState());
    vi.spyOn(store, 'getState').mockImplementation(() => mockState as any);

    const accountsResponse = [
      {
        key: 'dUnsolvable700@0',
        owner: { addresses: ['dUnsolvable700'] },
        amount: { '0': 700 },
      },
      {
        key: 'bcrt1qSolvable651@0',
        owner: { addresses: ['bcrt1qSolvable651'] },
        amount: { '0': 651 },
      },
    ];

    const postMock = vi.fn(async (_url: string, body: any) => {
      const ok = (result: any) => ({
        data: { result, error: null, id: body.id || '1' },
      });
      switch (body.method) {
        case 'getbestblockhash':
          return ok('tip-convert-v2b');
        case 'getbalance':
          return ok(10);
        case 'listaccounts':
          return ok(body.params?.[0]?.including_start === false ? [] : accountsResponse);
        case 'gettoken':
          return ok({
            '0': { symbol: 'DFI', symbolKey: 'DFI', name: 'DFI', isDAT: true, isLPS: false },
          });
        case 'listtokens':
          return ok(
            body.params?.[0]?.including_start === false
              ? {}
              : {
                  '0': {
                    symbol: 'DFI',
                    symbolKey: 'DFI',
                    name: 'DFI',
                    isDAT: true,
                    isLPS: false,
                  },
                }
          );
        case 'getaddressinfo': {
          const addr = body.params?.[0];
          return ok({
            address: addr,
            ismine: true,
            solvable: addr !== 'dUnsolvable700',
            iswatchonly: false,
          });
        }
        case 'accounttoutxos':
          return ok('c'.repeat(64));
        default:
          return ok(null);
      }
    });
    vi.spyOn(axios, 'create').mockReturnValue({ post: postMock } as any);

    const balances = await walletService.fetchConvertBalances();
    expect(balances.accountDfi.toFixed(0)).toBe('651');
    expect(balances.unsolvableAccountDfi.toFixed(0)).toBe('700');

    const txid = await walletService.convertAccountToUtxos(new BigNumber('50'));
    expect(txid).toBe('c'.repeat(64));
    const a2uCalls = postMock.mock.calls.filter(
      (c) => c[1]?.method === 'accounttoutxos'
    );
    expect(a2uCalls).toHaveLength(1);
    expect(a2uCalls[0][1].params).toEqual([
      'bcrt1qSolvable651',
      { bcrt1qSolvable651: '50.00000000@DFI' },
      [],
    ]);

    await expect(
      walletService.convertAccountToUtxos(new BigNumber('800'))
    ).rejects.toThrow(/cannot sign for/i);
  });

  it('V2b: convertAccountToUtxos consolidates only from solvable addresses via accounttoaccount when unsolvable balance exists', async () => {
    const mockState = makeRpcState(store.getState());
    vi.spyOn(store, 'getState').mockImplementation(() => mockState as any);

    const accountsResponse = [
      {
        key: 'dUnsolvable700@0',
        owner: { addresses: ['dUnsolvable700'] },
        amount: { '0': 700 },
      },
      {
        key: 'bcrt1qSolvableA@0',
        owner: { addresses: ['bcrt1qSolvableA'] },
        amount: { '0': 40 },
      },
      {
        key: 'bcrt1qSolvableB@0',
        owner: { addresses: ['bcrt1qSolvableB'] },
        amount: { '0': 30 },
      },
    ];

    const postMock = vi.fn(async (_url: string, body: any) => {
      const ok = (result: any) => ({
        data: { result, error: null, id: body.id || '1' },
      });
      switch (body.method) {
        case 'getbestblockhash':
          return ok('tip-convert-consolidate');
        case 'listaccounts':
          return ok(body.params?.[0]?.including_start === false ? [] : accountsResponse);
        case 'gettoken':
          return ok({
            '0': { symbol: 'DFI', symbolKey: 'DFI', name: 'DFI', isDAT: true, isLPS: false },
          });
        case 'getaddressinfo': {
          const addr = body.params?.[0];
          return ok({
            address: addr,
            ismine: true,
            solvable: addr !== 'dUnsolvable700',
            iswatchonly: false,
          });
        }
        case 'accounttoaccount':
          return ok('d'.repeat(64));
        case 'gettransaction':
          return ok({ blockhash: '1'.repeat(64), confirmations: 1 });
        case 'accounttoutxos':
          return ok('e'.repeat(64));
        default:
          return ok(null);
      }
    });
    vi.spyOn(axios, 'create').mockReturnValue({ post: postMock } as any);

    const onConsolidating = vi.fn();
    const txid = await walletService.convertAccountToUtxos(
      new BigNumber('50'),
      onConsolidating
    );
    expect(txid).toBe('e'.repeat(64));
    expect(onConsolidating).toHaveBeenCalledTimes(1);

    // Must NOT call sendtokenstoaddress (which could touch dUnsolvable700)
    expect(
      postMock.mock.calls.filter((c) => c[1]?.method === 'sendtokenstoaddress')
    ).toHaveLength(0);
    const a2aCalls = postMock.mock.calls.filter(
      (c) => c[1]?.method === 'accounttoaccount'
    );
    expect(a2aCalls).toHaveLength(1);
    expect(a2aCalls[0][1].params).toEqual([
      'bcrt1qSolvableB',
      { bcrt1qSolvableA: '10.00000000@DFI' },
      [],
    ]);
  });

  it('P1 UI: AbandonTxModal calls abandonWalletTransaction and invokes onAbandoned', async () => {
    const abandonSpy = vi
      .spyOn(walletService, 'abandonWalletTransaction')
      .mockResolvedValue(undefined);
    const onClose = vi.fn();
    const onAbandoned = vi.fn();
    const s = makeI18nStore();

    render(
      <Provider store={s}>
        <AbandonTxModal
          target={{ txid: 'deadbeef'.repeat(8), amountSummary: '-100 DFI' }}
          onClose={onClose}
          onAbandoned={onAbandoned}
        />
      </Provider>
    );

    expect(screen.getByTestId('abandon-tx-modal-txid')).toHaveTextContent(
      'deadbeef'.repeat(8)
    );
    fireEvent.click(screen.getByTestId('abandon-tx-confirm-btn'));

    await waitFor(() => {
      expect(abandonSpy).toHaveBeenCalledWith('deadbeef'.repeat(8));
      expect(onAbandoned).toHaveBeenCalledWith('deadbeef'.repeat(8));
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('P1 UI: WalletTxnsNew renders not-in-mempool alert, badge, and Abandon action for dropped sends', async () => {
    const abandonSpy = vi
      .spyOn(walletService, 'abandonWalletTransaction')
      .mockResolvedValue(undefined);
    const s = makeI18nStore({
      settings: (state = { appConfig: { unit: 'DFI' } }) => state,
      blockchain: (state = { blockCount: 6564040 }) => state,
      wallet: (
        state = {
          listAccountHistoryData: {
            isLoading: false,
            isError: '',
            data: [
              {
                owner: 'dExternal1',
                blockHeight: 0,
                blockHash: '',
                blockTime: '2026-11-04 12:00:00',
                type: 'sent',
                txn: 0,
                txid: '1'.repeat(64),
                isPending: true,
                notInMempool: true,
                amountData: [{ amount: '-100.00000000', unit: 'DFI' }],
              },
              {
                owner: 'dExternal2',
                blockHeight: 0,
                blockHash: '',
                blockTime: '2026-12-31 12:00:00',
                type: 'sent',
                txn: 0,
                txid: '2'.repeat(64),
                isPending: true,
                notInMempool: false,
                amountData: [{ amount: '-5.00000000', unit: 'DFI' }],
              },
            ],
          },
          combineAccountHistoryData: { isLoading: false, isError: '' },
          walletTxns: [],
          walletTxnCount: 0,
          accountHistoryCount: 2,
          minBlockHeight: 0,
        }
      ) => state,
    });

    render(
      <Provider store={s}>
        <MemoryRouter>
          <WalletTxns tokenSymbol='' />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByTestId('tx-not-in-mempool-alert')).toBeInTheDocument();
    expect(screen.getByTestId('tx-not-in-mempool-badge')).toHaveTextContent(
      en.containers.wallet.walletPage.notInMempool
    );
    expect(screen.getByTestId('tx-pending-badge')).toHaveTextContent(
      en.containers.wallet.walletPage.pending
    );
    expect(screen.getAllByTestId('tx-abandon-btn')).toHaveLength(1);

    fireEvent.click(screen.getByTestId('tx-abandon-btn'));
    expect(screen.getByTestId('abandon-tx-modal-txid')).toHaveTextContent(
      '1'.repeat(64)
    );
    fireEvent.click(screen.getByTestId('abandon-tx-confirm-btn'));

    await waitFor(() => {
      expect(abandonSpy).toHaveBeenCalledWith('1'.repeat(64));
    });
  });

  it('V1b: VaultsPage shows pending loan badge, requires confirmation when reopening Take Loan before next block, and clears on next block', () => {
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

    const s = makeI18nStore(
      {
        vaults: vaultsReducer,
        wallet: (state = { blockChainInfo: { chain: 'regtest' } }) => state,
        blockchain: (state = { blockCount: 100 }) => state,
        settings: (state = { appConfig: { unit: 'DFI' } }) => state,
        popover: (state = { updateAvailableBadge: false }) => state,
      },
      {
        vaults: {
          ...vaultsInitialState,
          currentBlockHeight: 100,
          pendingActions: {
            [myVault.vaultId]: [
              {
                vaultId: myVault.vaultId,
                kind: 'takeLoan',
                symbol: 'DUSD',
                amount: '50',
                txId: 'f'.repeat(64),
                blockHeight: 100,
                createdAt: Date.now(),
              },
            ],
          },
        },
      }
    );

    render(
      <Provider store={s}>
        <HelmetProvider>
          <MemoryRouter>
            <VaultsPage />
          </MemoryRouter>
        </HelmetProvider>
      </Provider>
    );

    act(() => {
      s.dispatch(
        fetchVaultsSuccess({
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
          currentBlockHeight: 100,
        })
      );
    });

    // Pending badge and Loan pending indicator visible in table instead of "No Loan"
    expect(
      screen.getByTestId(`vault-pending-action-${myVault.vaultId}`)
    ).toHaveTextContent(/50 DUSD/);
    expect(
      screen.getByTestId(`vault-pending-loan-${myVault.vaultId}`)
    ).toBeInTheDocument();

    // Reopening Take Loan shows pending warning and blocks submit until checkbox confirmed
    fireEvent.click(screen.getByTestId(`vault-takeloan-${myVault.vaultId}`));
    expect(
      screen.getByTestId('vault-action-pending-warning')
    ).toHaveTextContent(/50 DUSD/);

    fireEvent.change(screen.getByTestId('vault-action-amount'), {
      target: { value: '50' },
    });
    expect(screen.getByTestId('vault-action-submit')).toBeDisabled();

    fireEvent.click(screen.getByTestId('vault-action-confirm-duplicate'));
    expect(screen.getByTestId('vault-action-submit')).not.toBeDisabled();

    // Next block arrives -> pending action automatically pruned
    act(() => {
      s.dispatch(prunePendingVaultActions(101));
    });
    expect(s.getState().vaults.pendingActions).toEqual({});
  });

  it('Minor (DEX offline): fetchPoolPairDataWithPagination loads node pool pairs when online stats API fails', async () => {
    const mockState = makeRpcState(store.getState());
    vi.spyOn(store, 'getState').mockImplementation(() => mockState as any);

    const postMock = vi.fn(async (_url: string, body: any) => {
      const ok = (result: any) => ({
        data: { result, error: null, id: body.id || '1' },
      });
      switch (body.method) {
        case 'getgov':
          return ok({ LP_DAILY_DFI_REWARD: 1000 });
        case 'getbestblockhash':
          return ok('tip-offline-dex');
        case 'gettoken': {
          const id = String(body.params?.[0]);
          return ok({
            [id]: {
              symbol: id === '0' ? 'DFI' : 'DUSD',
              symbolKey: id === '0' ? 'DFI' : 'DUSD',
              name: id === '0' ? 'DFI' : 'DUSD',
              isDAT: true,
              isLPS: false,
            },
          });
        }
        case 'listpoolshares':
          return ok({});
        default:
          return ok({});
      }
    });
    vi.spyOn(axios, 'create').mockReturnValue({
      post: postMock,
      get: vi.fn().mockRejectedValue(new Error('Network Error')),
    } as any);
    vi.spyOn(axios, 'get').mockRejectedValue(new Error('Network Error'));
    // Also verify offline rejection handling on mainnet (not just regtest fast-path)
    vi.spyOn(utility, 'getPoolStatsFromAPI').mockRejectedValueOnce(
      new Error('ENOTFOUND ocean.defichain.com')
    );

    const fetchList = vi.fn(async (_start: number, includingStart: boolean) => {
      if (!includingStart) return {};
      return {
        '4': {
          symbol: 'DUSD-DFI',
          idTokenA: '1',
          idTokenB: '0',
          reserveA: '1000',
          reserveB: '500',
          rewardPct: 0.25,
          status: true,
        },
      };
    });

    const pairs = await utility.fetchPoolPairDataWithPagination(0, 100, fetchList);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].tokenA).toBe('DUSD');
    expect(pairs[0].tokenB).toBe('DFI');
    expect(pairs[0].yearlyPoolReward).toBe('0.00000000');
    expect(pairs[0].totalLiquidityInUSDT).toBe('0.00000000');
    expect(pairs[0].apr).toBe('0.00');
  });

  it('Minor (Masternodes Mine): shows operator-only masternodes without Resign button and empty state when none exist', async () => {
    vi.spyOn(mnService, 'handleFetchMasterNodes').mockResolvedValue([
      {
        hash: 'mn-op-only',
        ownerAuthAddress: 'dExternalOwner',
        operatorAuthAddress: 'dMyOperator',
        creationHeight: 100,
        resignHeight: -1,
        resignTx: '0'.repeat(64),
        banHeight: -1,
        state: 'ENABLED',
        mintedBlocks: 10,
        isMyMasternode: false,
        ownerIsMine: false,
        operatorIsMine: true,
      },
    ]);
    vi.spyOn(mnService, 'isMasternodeEnabled').mockReturnValue(true);

    const dispatched: any[] = await dispatchedFunc(fetchMasterNodes);
    expect(dispatched[0].payload.masternodes[0].isMyMasternode).toBe(true);

    const s = makeI18nStore({
      settings: (state = { appConfig: { unit: 'DFI' }, hideBalances: false }) =>
        state,
      popover: (state = { updateAvailableBadge: false }) => state,
    });
    const onShowAll = vi.fn();

    const { rerender } = render(
      <Provider store={s}>
        <MemoryRouter>
          <MineNodeList enabledMasternodes={[]} onShowAll={onShowAll} />
        </MemoryRouter>
      </Provider>
    );
    expect(screen.getByTestId('mine-masternodes-empty')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('mine-masternodes-show-all-btn'));
    expect(onShowAll).toHaveBeenCalledTimes(1);

    rerender(
      <Provider store={s}>
        <MemoryRouter>
          <MineNodeList
            enabledMasternodes={dispatched[0].payload.masternodes}
            onShowAll={onShowAll}
          />
        </MemoryRouter>
      </Provider>
    );
    expect(
      screen.getByTestId('mn-operator-only-badge-mn-op-only')
    ).toHaveTextContent(/Operator only/i);

    // MasterNodeDetailPage must NOT show Resign button for operator-only masternode
    const detailStore = makeI18nStore({
      masterNodes: (
        state = {
          masternodes: dispatched[0].payload.masternodes,
          isMasterNodeResigning: false,
          resignedMasterNodeData: '',
          isErrorResigningMasterNode: '',
        }
      ) => state,
      settings: (state = { appConfig: { unit: 'DFI' } }) => state,
      popover: (state = { updateAvailableBadge: false }) => state,
    });

    render(
      <Provider store={detailStore}>
        <HelmetProvider>
          <MemoryRouter initialEntries={['/masternodes/mn-op-only']}>
            <MasterNodeDetailPage
              match={{ params: { hash: 'mn-op-only' } } as any}
              history={{} as any}
              location={{} as any}
            />
          </MemoryRouter>
        </HelmetProvider>
      </Provider>
    );
    expect(
      screen.queryByText(
        en.containers.masterNodes.masternodeDetailPage.resignMasterNode
      )
    ).not.toBeInTheDocument();
  });

  it('Minor (Pagination): CustomPaginationComponent renders Last button and jumps to pagesCount', () => {
    const s = makeI18nStore();
    const handlePageClick = vi.fn();
    render(
      <Provider store={s}>
        <CustomPaginationComponent
          data={new Array(10).fill({ id: 1 })}
          currentPage={1}
          pagesCount={2005}
          label='1 - 10 of 20045'
          handlePageClick={handlePageClick}
        />
      </Provider>
    );

    const lastBtn = screen.getByLabelText(en.components.pagination.last);
    expect(lastBtn).toBeInTheDocument();
    fireEvent.click(lastBtn);
    expect(handlePageClick).toHaveBeenCalledWith(2005, undefined);
  });
});
