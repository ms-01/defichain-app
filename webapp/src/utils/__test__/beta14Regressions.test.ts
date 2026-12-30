import { describe, expect, it, vi } from 'vitest';
import { TXN_CSV_HEADERS } from '../../constants/configs';
import rpcConfigReducer, {
  getRpcConfigsSuccess,
  initialState as rpcInitialState,
  storeConfigurationData,
} from '../../containers/RpcConfiguration/reducer';
import { getNetworkConfSection } from '../../containers/WalletPage/saga';
import { fetchWalletTokenTransactionsList as fetchTxPageList } from '../../containers/TransactionsPage/saga';
import { fetchWalletTokenTransactionsList as fetchWalletPageList } from '../../containers/WalletPage/saga';
import * as txService from '../../containers/TransactionsPage/service';
import * as walletService from '../../containers/WalletPage/service';

describe('beta.14 retest regressions', () => {
  it('includes Transaction ID (txid) column in TXN_CSV_HEADERS (Minor #4)', () => {
    const txidHeader = TXN_CSV_HEADERS.find((h) => h.key === 'txid');
    expect(txidHeader).toEqual({
      label: 'Transaction ID',
      key: 'txid',
    });
  });

  it('resolves regtest section via REGTEST_SECTION_ALIAS in wallet conf check and RpcConfiguration reducer (Minor #5)', () => {
    const regtestConf = {
      rpcuser: 'u',
      rpcpassword: 'p',
      rpcconnect: '127.0.0.1',
      testnet: '0',
      regtest: '1',
      main: { rpcport: '8554' },
      test: { rpcport: '18554' },
      __defi_section_regtest__: {
        rpcport: '19554',
        wallet: 'wallet.dat',
        walletdir: 'C:\\Users\\test\\regtest',
      },
    };

    const section = getNetworkConfSection(regtestConf, 'regtest');
    expect(section).toEqual(regtestConf.__defi_section_regtest__);
    expect(section?.wallet).toBe('wallet.dat');
    expect(section?.walletdir).toBe('C:\\Users\\test\\regtest');

    const stateAfterGet = rpcConfigReducer(
      rpcInitialState,
      getRpcConfigsSuccess({ remotes: [regtestConf] })
    );
    expect(stateAfterGet.activeNetwork).toBe('__defi_section_regtest__');
    expect(
      (stateAfterGet.rpcConfig as any)[stateAfterGet.activeNetwork]?.rpcport
    ).toBe('19554');

    const stateAfterStore = rpcConfigReducer(
      rpcInitialState,
      storeConfigurationData(regtestConf)
    );
    expect(stateAfterStore.activeNetwork).toBe('__defi_section_regtest__');
  });

  it('uses exact offset pagination instead of minBlockHeight-1 in TransactionsPage and WalletPage sagas (H2)', () => {
    const txGen = fetchTxPageList({
      payload: {
        symbol: 'DFI',
        limit: 10,
        includeRewards: false,
        pageNum: 2,
        minBlockHeight: 500,
        cancelToken: undefined,
      },
    });
    txGen.next();
    const txCallEffect = (txGen as any).next({ maxBlockData: {} }).value as any;
    expect(txCallEffect.payload.fn).toBe(txService.getListAccountHistory);
    expect(txCallEffect.payload.args[0]).toEqual({
      limit: 10,
      offset: 10,
      token: 'DFI',
      no_rewards: true,
      cancelToken: undefined,
    });

    const walletGen = fetchWalletPageList({
      payload: {
        symbol: 'DFI',
        limit: 10,
        includeRewards: true,
        pageNum: 3,
        minBlockHeight: 400,
        cancelToken: undefined,
      },
    });
    walletGen.next();
    const walletCallEffect = (walletGen as any).next({ maxBlockData: {} }).value as any;
    expect(walletCallEffect.payload.fn).toBe(walletService.getListAccountHistory);
    expect(walletCallEffect.payload.args[0]).toEqual({
      limit: 10,
      offset: 20,
      token: 'DFI',
      no_rewards: false,
      cancelToken: undefined,
    });
  });

  it('preserves pending transaction order and flags in TransactionsPage saga (S1)', () => {
    const gen = fetchTxPageList({
      payload: {
        symbol: '',
        limit: 10,
        includeRewards: false,
        pageNum: 1,
      },
    });
    gen.next();
    (gen as any).next({ maxBlockData: {} });
    const putEffect = (gen as any).next([
      {
        owner: 'ext-addr',
        blockHeight: 0,
        blockHash: '',
        blockTime: 1700000300,
        type: 'sent',
        txn: 0,
        txid: 'tx-pending',
        isPending: true,
        amounts: ['-5.00000000@DFI'],
      },
      {
        owner: 'own-addr',
        blockHeight: 500,
        blockHash: 'h500',
        blockTime: 1700000100,
        type: 'receive',
        txn: 1,
        txid: 'tx-confirmed',
        amounts: ['10.00000000@DFI'],
      },
    ]).value as any;

    const dispatched = putEffect.payload.action.payload;
    expect(dispatched.data).toHaveLength(2);
    expect(dispatched.data[0].txid).toBe('tx-pending');
    expect(dispatched.data[0].isPending).toBe(true);
    expect(dispatched.data[1].txid).toBe('tx-confirmed');
    expect(dispatched.data[1].isPending).toBe(false);
    expect(vi.isMockFunction(txService.getListAccountHistory)).toBe(false);
  });
});
