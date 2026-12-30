import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  filterVaults,
  formatCollateralRatio,
  formatDecimalAmount,
  formatSignedUsd,
  formatTokenAmount,
  formatUsd,
  getRatioBadgeColor,
  handleCreateVault,
  handleExecuteVaultAction,
  handleFetchVaultsData,
  VAULTS_PAGE_SIZE,
  parseAmountSymbol,
  parseCollateralToken,
  parseLoanScheme,
  parseLoanToken,
  parseVaultItem,
} from '../service';

const mockRpc = {
  getNewAddress: vi.fn(),
  createVault: vi.fn(),
  depositToVault: vi.fn(),
  withdrawFromVault: vi.fn(),
  takeLoan: vi.fn(),
  paybackLoan: vi.fn(),
  updateVault: vi.fn(),
  closeVault: vi.fn(),
  listMineAccountsBySymbol: vi.fn(),
  getListreceivedAddress: vi.fn(),
  getBalance: vi.fn(),
  getTokenBalancesBySymbol: vi.fn(),
  listLoanSchemes: vi.fn(),
  listCollateralTokens: vi.fn(),
  listLoanTokens: vi.fn(),
  listVaults: vi.fn(),
  getLoanInfo: vi.fn(),
};

const mockUtxoToAccount = vi.fn();

describe('VaultsPage service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('parses amount@symbol strings accurately', () => {
    expect(parseAmountSymbol('125.50000000@DFI')).toEqual({
      amount: '125.50000000',
      symbol: 'DFI',
      raw: '125.50000000@DFI',
    });
    expect(parseAmountSymbol('10')).toEqual({
      amount: '10',
      symbol: '',
      raw: '10',
    });
  });

  it('parses vault items, loan schemes, collateral tokens, and loan tokens', () => {
    const owned = new Set(['dOwner1']);
    const vault = parseVaultItem(
      {
        vaultId: 'v1'.repeat(32),
        loanSchemeId: 'MIN150',
        ownerAddress: 'dOwner1',
        state: 'active',
        collateralAmounts: ['100.00000000@DFI', '0.50000000@BTC'],
        loanAmounts: ['500.00000000@DUSD'],
        interestAmounts: ['1.25000000@DUSD'],
        collateralValue: 2500,
        loanValue: 500,
        interestValue: 1.25,
        informativeRatio: 500,
        collateralRatio: 500,
        nextCollateralRatio: 495,
      },
      owned
    );

    expect(vault.isMine).toBe(true);
    expect(vault.state).toBe('active');
    expect(vault.collateralAmounts).toHaveLength(2);
    expect(vault.loanAmounts[0].symbol).toBe('DUSD');
    expect(vault.nextCollateralRatio).toBe(495);

    expect(
      parseLoanScheme({
        id: 'MIN150',
        mincolratio: 150,
        interestrate: 5,
        default: true,
      })
    ).toEqual({
      id: 'MIN150',
      mincolratio: 150,
      interestrate: 5,
      isDefault: true,
    });

    expect(
      parseCollateralToken({
        token: 'DFI',
        tokenId: '0',
        factor: 1,
        fixedIntervalPriceId: 'DFI/USD',
      })
    ).toEqual({
      token: 'DFI',
      tokenId: '0',
      factor: 1,
      fixedIntervalPriceId: 'DFI/USD',
    });

    expect(
      parseLoanToken({
        token: { '15': { symbol: 'DUSD', symbolKey: 'DUSD', name: 'Decentralized USD' } },
        fixedIntervalPriceId: 'DUSD/USD',
        interest: 0,
        mintable: true,
      })
    ).toEqual({
      symbol: 'DUSD',
      tokenId: '15',
      name: 'Decentralized USD',
      fixedIntervalPriceId: 'DUSD/USD',
      interest: 0,
      mintable: true,
    });
  });

  it('formats USD, negative interest, token amounts, ratios, decimal amounts, and badge colors', () => {
    expect(formatUsd(-1)).toBe('N/A');
    expect(formatUsd(1234.5, 'en')).toBe('$1,234.50');
    expect(formatUsd(1234.5, 'de')).toBe('$1.234,50');
    expect(formatSignedUsd(-12.34, false, 'en')).toBe('-$12.34');
    expect(formatSignedUsd(-12.34, false, 'de')).toBe('-$12,34');
    expect(formatSignedUsd(-1, true, 'en')).toBe('N/A');
    expect(
      formatTokenAmount(parseAmountSymbol('1402339.45183041@DUSD'), 'en')
    ).toBe('1,402,339.45 DUSD');
    expect(
      formatTokenAmount(parseAmountSymbol('0.00051234@BTC'), 'en')
    ).toBe('0.00051234 BTC');
    expect(formatCollateralRatio(-1)).toBe('N/A');
    expect(formatCollateralRatio(1432, 'en')).toBe('1,432%');
    expect(formatDecimalAmount('12.345678919')).toBe('12.34567891');
    expect(() => formatDecimalAmount('0')).toThrow();

    const activeVault = parseVaultItem({
      vaultId: 'a',
      state: 'active',
      collateralRatio: 160,
    });
    expect(getRatioBadgeColor(activeVault, 150)).toBe('warning');
    expect(getRatioBadgeColor(activeVault, 120)).toBe('success');
  });

  it('filters and sorts vaults by ownership, urgency, and collateral value', () => {
    const owned = new Set(['mine']);
    const v1 = parseVaultItem(
      {
        vaultId: 'aaa',
        ownerAddress: 'other',
        loanSchemeId: 'MIN150',
        state: 'inLiquidation',
        collateralValue: 5000,
      },
      owned
    );
    const v2 = parseVaultItem(
      {
        vaultId: 'bbb',
        ownerAddress: 'mine',
        loanSchemeId: 'MIN200',
        state: 'active',
        collateralAmounts: ['10@DFI'],
        collateralValue: 1000,
      },
      owned
    );
    const v3 = parseVaultItem(
      {
        vaultId: 'ccc',
        ownerAddress: 'mine',
        loanSchemeId: 'MIN150',
        state: 'mayLiquidate',
        collateralValue: 200,
      },
      owned
    );

    const mine = filterVaults([v1, v2, v3], 'mine', 'all', '');
    expect(mine.map((v) => v.vaultId)).toEqual(['ccc', 'bbb']);

    const all = filterVaults([v1, v2, v3], 'all', 'all', '');
    expect(all.map((v) => v.vaultId)).toEqual(['ccc', 'bbb', 'aaa']);

    const liq = filterVaults([v1, v2, v3], 'all', 'inLiquidation', '');
    expect(liq.map((v) => v.vaultId)).toEqual(['aaa']);

    const search = filterVaults([v1, v2, v3], 'all', 'all', 'dfi');
    expect(search.map((v) => v.vaultId)).toEqual(['bbb']);
  });

  it('creates a vault with explicit owner address and rejects missing owner address without generating a new one', async () => {
    mockRpc.createVault.mockResolvedValue('txCreate1');

    const txid = await handleCreateVault(
      { loanSchemeId: 'MIN150', ownerAddress: 'dExistingOwner' },
      mockRpc as any
    );
    expect(txid).toBe('txCreate1');
    expect(mockRpc.getNewAddress).not.toHaveBeenCalled();
    expect(mockRpc.createVault).toHaveBeenCalledWith(
      'dExistingOwner',
      'MIN150'
    );

    await expect(
      handleCreateVault({ loanSchemeId: 'MIN150' }, mockRpc as any)
    ).rejects.toThrow(/Owner address is required/i);
    expect(mockRpc.getNewAddress).not.toHaveBeenCalled();
  });

  it('auto-converts UTXO to account when depositing DFI exceeding account balance', async () => {
    mockRpc.listMineAccountsBySymbol.mockResolvedValue([
      { owner: 'dWallet1', amount: '2.00000000@DFI' },
    ]);
    mockUtxoToAccount.mockResolvedValue('txConvert');
    mockRpc.depositToVault.mockResolvedValue('txDeposit1');

    const txid = await handleExecuteVaultAction(
      {
        kind: 'deposit',
        vaultId: 'v1',
        symbol: 'DFI',
        amount: '10',
      },
      mockRpc as any,
      {
        handleUtxoToAccountConversion: mockUtxoToAccount,
      }
    );

    expect(txid).toBe('txDeposit1');
    expect(mockUtxoToAccount).toHaveBeenCalledTimes(1);
    expect(mockRpc.depositToVault).toHaveBeenCalledWith(
      'v1',
      'dWallet1',
      '10@DFI'
    );
  });

  it('reuses existing receiving address for DFI collateral deposit instead of generating a new address', async () => {
    mockRpc.listMineAccountsBySymbol.mockResolvedValue([]);
    mockRpc.getListreceivedAddress.mockResolvedValue([
      { address: 'dExistingRecv1', label: 'Primary', amount: 5 },
    ]);
    mockUtxoToAccount.mockResolvedValue('txConvert');
    mockRpc.depositToVault.mockResolvedValue('txDepositRecv');

    const txid = await handleExecuteVaultAction(
      {
        kind: 'deposit',
        vaultId: 'v1',
        symbol: 'DFI',
        amount: '10',
      },
      mockRpc as any,
      {
        handleUtxoToAccountConversion: mockUtxoToAccount,
      }
    );

    expect(txid).toBe('txDepositRecv');
    expect(mockRpc.getNewAddress).not.toHaveBeenCalled();
    expect(mockUtxoToAccount).toHaveBeenCalledWith(
      '0',
      'dExistingRecv1',
      expect.anything(),
      expect.anything()
    );
    expect(mockRpc.depositToVault).toHaveBeenCalledWith(
      'v1',
      'dExistingRecv1',
      '10@DFI'
    );
  });

  it('throws clear error for DFI collateral deposit when wallet has no existing address', async () => {
    mockRpc.listMineAccountsBySymbol.mockResolvedValue([]);
    mockRpc.getListreceivedAddress.mockResolvedValue([]);

    await expect(
      handleExecuteVaultAction(
        {
          kind: 'deposit',
          vaultId: 'v1',
          symbol: 'DFI',
          amount: '10',
        },
        mockRpc as any,
        {
          handleUtxoToAccountConversion: mockUtxoToAccount,
        }
      )
    ).rejects.toThrow(/No wallet address found/i);
    expect(mockRpc.getNewAddress).not.toHaveBeenCalled();
    expect(mockUtxoToAccount).not.toHaveBeenCalled();
  });

  it('picks the highest-balance account for non-DFI collateral tokens like BTC', async () => {
    mockRpc.listMineAccountsBySymbol.mockResolvedValue([
      { owner: 'dSmallBtc', amount: '0.10000000@BTC' },
      { owner: 'dBigBtc', amount: '0.75000000@BTC' },
    ]);
    mockRpc.depositToVault.mockResolvedValue('txDepositBtc');

    const txid = await handleExecuteVaultAction(
      {
        kind: 'deposit',
        vaultId: 'v1',
        symbol: 'BTC',
        amount: '0.5',
      },
      mockRpc as any
    );

    expect(txid).toBe('txDepositBtc');
    expect(mockRpc.depositToVault).toHaveBeenCalledWith(
      'v1',
      'dBigBtc',
      '0.5@BTC'
    );
  });

  it('skips UTXO conversion when explicit fromAddress already holds enough account DFI', async () => {
    mockRpc.listMineAccountsBySymbol.mockResolvedValue([
      { owner: 'dExplicit1', amount: '25.00000000@DFI' },
    ]);
    mockRpc.depositToVault.mockResolvedValue('txDepositExplicit');

    const txid = await handleExecuteVaultAction(
      {
        kind: 'deposit',
        vaultId: 'v1',
        symbol: 'DFI',
        amount: '10',
        address: 'dExplicit1',
      },
      mockRpc as any,
      {
        handleUtxoToAccountConversion: mockUtxoToAccount,
      }
    );

    expect(txid).toBe('txDepositExplicit');
    expect(mockUtxoToAccount).not.toHaveBeenCalled();
    expect(mockRpc.depositToVault).toHaveBeenCalledWith(
      'v1',
      'dExplicit1',
      '10@DFI'
    );
  });

  it('dispatches withdraw, takeLoan, paybackLoan, updateScheme, and closeVault RPCs', async () => {
    mockRpc.withdrawFromVault.mockResolvedValue('txW');
    mockRpc.takeLoan.mockResolvedValue('txL');
    mockRpc.paybackLoan.mockResolvedValue('txP');
    mockRpc.updateVault.mockResolvedValue('txU');
    mockRpc.closeVault.mockResolvedValue('txC');

    expect(
      await handleExecuteVaultAction(
        {
          kind: 'withdraw',
          vaultId: 'v1',
          symbol: 'DFI',
          amount: '5',
          address: 'dDest',
        },
        mockRpc as any
      )
    ).toBe('txW');
    expect(mockRpc.withdrawFromVault).toHaveBeenCalledWith(
      'v1',
      'dDest',
      '5@DFI'
    );

    expect(
      await handleExecuteVaultAction(
        {
          kind: 'takeLoan',
          vaultId: 'v1',
          symbol: 'DUSD',
          amount: '100',
          address: 'dDest',
        },
        mockRpc as any
      )
    ).toBe('txL');
    expect(mockRpc.takeLoan).toHaveBeenCalledWith({
      vaultId: 'v1',
      amounts: '100@DUSD',
      to: 'dDest',
    });

    expect(
      await handleExecuteVaultAction(
        {
          kind: 'paybackLoan',
          vaultId: 'v1',
          symbol: 'DUSD',
          amount: '50',
        },
        mockRpc as any
      )
    ).toBe('txP');
    expect(mockRpc.paybackLoan).toHaveBeenCalledWith({
      vaultId: 'v1',
      from: '*',
      amounts: '50@DUSD',
    });

    expect(
      await handleExecuteVaultAction(
        {
          kind: 'updateScheme',
          vaultId: 'v1',
          loanSchemeId: 'MIN200',
        },
        mockRpc as any
      )
    ).toBe('txU');
    expect(mockRpc.updateVault).toHaveBeenCalledWith('v1', {
      loanSchemeId: 'MIN200',
    });

    expect(
      await handleExecuteVaultAction(
        {
          kind: 'closeVault',
          vaultId: 'v1',
          address: 'dDest',
        },
        mockRpc as any
      )
    ).toBe('txC');
    expect(mockRpc.closeVault).toHaveBeenCalledWith('v1', 'dDest');
  });

  it('paginates handleFetchVaultsData and aggregates UTXO + account DFI balances', async () => {
    mockRpc.getListreceivedAddress.mockResolvedValue([{ address: 'dOwned1' }]);
    mockRpc.getBalance.mockResolvedValue(40);
    mockRpc.getTokenBalancesBySymbol.mockResolvedValue([
      '10.50000000@DFI',
      '250.00000000@DUSD',
    ]);
    mockRpc.listMineAccountsBySymbol.mockResolvedValue([
      { owner: 'dOwned2', amount: '10.50000000@DFI' },
    ]);
    mockRpc.listLoanSchemes.mockResolvedValue([
      { id: 'MIN200', mincolratio: 200, interestrate: 2, default: false },
      { id: 'MIN150', mincolratio: 150, interestrate: 5, default: true },
    ]);
    mockRpc.listCollateralTokens.mockResolvedValue([
      { token: 'DFI', tokenId: '0', factor: 1, fixedIntervalPriceId: 'DFI/USD' },
    ]);
    mockRpc.listLoanTokens.mockResolvedValue([
      {
        token: { '15': { symbol: 'DUSD', symbolKey: 'DUSD', name: 'DUSD' } },
        fixedIntervalPriceId: 'DUSD/USD',
        interest: 0,
        mintable: true,
      },
    ]);

    mockRpc.getLoanInfo.mockResolvedValue({
      totals: {
        openVaults: 4520,
        collateralValue: 9876543.21,
        loanValue: 123456.78,
      },
    });
    const page1 = Array.from({ length: VAULTS_PAGE_SIZE }, (_, idx) => ({
      vaultId: `v${String(idx).padStart(3, '0')}`,
      loanSchemeId: 'MIN150',
      ownerAddress: idx === 0 ? 'dOwned1' : 'dOther',
      state: 'active',
    }));
    const page2 = [
      {
        vaultId: 'vLast',
        loanSchemeId: 'MIN200',
        ownerAddress: 'dOwned2',
        state: 'active',
      },
    ];
    mockRpc.listVaults.mockImplementation((options?: any, pagination?: any) => {
      if (options?.ownerAddress === 'dOwned1') {
        return Promise.resolve([
          {
            vaultId: 'vOwnedBeyondCap',
            loanSchemeId: 'MIN150',
            ownerAddress: 'dOwned1',
            state: 'active',
          },
        ]);
      }
      if (options?.ownerAddress) {
        return Promise.resolve([]);
      }
      if (!pagination?.start) {
        return Promise.resolve(page1);
      }
      return Promise.resolve(page2);
    });

    const data = await handleFetchVaultsData(mockRpc as any);

    expect(data.vaults.some((v) => v.vaultId === 'vOwnedBeyondCap' && v.isMine)).toBe(true);
    expect(data.vaults).toHaveLength(VAULTS_PAGE_SIZE + 2);
    expect(data.vaults.filter((v) => v.isMine)).toHaveLength(3);
    expect(data.networkVaultCount).toBe(4520);
    expect(data.networkCollateralValue).toBe(9876543.21);
    expect(data.hasMoreNetworkVaults).toBe(true);
    expect(data.tokenBalances.DFI).toBe('50.50000000');
    expect(data.tokenBalances.DUSD).toBe('250.00000000');
    expect(data.loanSchemes.map((s) => s.id)).toEqual(['MIN150', 'MIN200']);
  });

  it('rejects invalid inputs and missing non-DFI collateral accounts', async () => {
    mockRpc.listMineAccountsBySymbol.mockResolvedValue([
      { owner: 'dWallet1', amount: '10.00000000@DFI' },
    ]);

    await expect(
      handleExecuteVaultAction(
        { kind: 'deposit', vaultId: 'v1', symbol: 'BTC', amount: '1' },
        mockRpc as any
      )
    ).rejects.toThrow(/No wallet account address holds BTC/i);

    await expect(
      handleExecuteVaultAction(
        { kind: 'deposit', vaultId: 'v1', symbol: 'DFI', amount: '0' },
        mockRpc as any
      )
    ).rejects.toThrow(/greater than 0/i);

    await expect(
      handleExecuteVaultAction(
        { kind: 'withdraw', vaultId: 'v1', symbol: 'DFI', amount: '1' },
        mockRpc as any
      )
    ).rejects.toThrow(/Destination address is required/i);

    await expect(
      handleExecuteVaultAction(
        { kind: 'closeVault', vaultId: 'v1' },
        mockRpc as any
      )
    ).rejects.toThrow(/Return address is required/i);

    await expect(
      handleExecuteVaultAction(
        { kind: 'updateScheme', vaultId: 'v1' },
        mockRpc as any
      )
    ).rejects.toThrow(/Loan scheme is required/i);
  });

  it('filters out unsolvable addresses (ismine:true, solvable:false) from vault creation options and blocks utxostoaccount on them', async () => {
    const rpcWithAddrInfo = {
      ...mockRpc,
      getaddressInfo: vi.fn(async (addr: string) => {
        if (addr === 'dUnsolvableP2PKH') {
          return { ismine: true, solvable: false, iswatchonly: false };
        }
        return { ismine: true, solvable: true, iswatchonly: false };
      }),
    };
    rpcWithAddrInfo.getListreceivedAddress.mockResolvedValue([
      { address: 'dUnsolvableP2PKH', label: 'imported', amount: 0 },
      { address: 'dSolvableBech32', label: 'imported', amount: 0 },
    ]);
    rpcWithAddrInfo.listMineAccountsBySymbol.mockResolvedValue([]);
    rpcWithAddrInfo.listVaults.mockResolvedValue([]);
    rpcWithAddrInfo.listLoanSchemes.mockResolvedValue([
      { id: 'MIN150', mincolratio: 150, interestrate: 5, default: true },
    ]);
    rpcWithAddrInfo.listCollateralTokens.mockResolvedValue([]);
    rpcWithAddrInfo.listLoanTokens.mockResolvedValue([]);

    // 1. handleFetchVaultsData only offers solvable addresses for CreateVaultModal
    const data = await handleFetchVaultsData(rpcWithAddrInfo as any);
    expect(data.walletAddresses).toEqual(['dSolvableBech32']);

    // 2. handleCreateVault rejects unsolvable ownerAddress before calling createVault
    await expect(
      handleCreateVault(
        { ownerAddress: 'dUnsolvableP2PKH', loanSchemeId: 'MIN150' },
        rpcWithAddrInfo as any
      )
    ).rejects.toThrow(/solvable=false/i);
    expect(rpcWithAddrInfo.createVault).not.toHaveBeenCalled();

    // 3. Deposit auto-selection skips unsolvable account and picks solvable address
    rpcWithAddrInfo.listMineAccountsBySymbol.mockResolvedValue([
      { owner: 'dUnsolvableP2PKH', amount: '50.00000000@DFI' },
      { owner: 'dSolvableBech32', amount: '5.00000000@DFI' },
    ]);
    mockUtxoToAccount.mockResolvedValue('txConvertSolvable');
    rpcWithAddrInfo.depositToVault.mockResolvedValue('txDepositSolvable');

    const depositTx = await handleExecuteVaultAction(
      {
        kind: 'deposit',
        vaultId: 'v1',
        symbol: 'DFI',
        amount: '20',
      },
      rpcWithAddrInfo as any,
      { handleUtxoToAccountConversion: mockUtxoToAccount }
    );
    expect(depositTx).toBe('txDepositSolvable');
    expect(mockUtxoToAccount).toHaveBeenCalledWith(
      '0',
      'dSolvableBech32',
      expect.anything(),
      expect.anything()
    );
    expect(rpcWithAddrInfo.depositToVault).toHaveBeenCalledWith(
      'v1',
      'dSolvableBech32',
      '20@DFI'
    );

    // 4. Explicit unsolvable address fails BEFORE calling utxostoaccount (DFI never stranded)
    mockUtxoToAccount.mockClear();
    rpcWithAddrInfo.depositToVault.mockClear();
    await expect(
      handleExecuteVaultAction(
        {
          kind: 'deposit',
          vaultId: 'v1',
          symbol: 'DFI',
          amount: '10',
          address: 'dUnsolvableP2PKH',
        },
        rpcWithAddrInfo as any,
        { handleUtxoToAccountConversion: mockUtxoToAccount }
      )
    ).rejects.toThrow(/solvable=false/i);
    expect(mockUtxoToAccount).not.toHaveBeenCalled();
    expect(rpcWithAddrInfo.depositToVault).not.toHaveBeenCalled();
  });
});
