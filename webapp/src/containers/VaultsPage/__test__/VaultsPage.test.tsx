import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  i18nReducer,
  loadTranslations,
  setLocale,
  syncTranslationWithStore,
} from '../../../utils/i18n';
import en from '../../../translations/languages/en.json';
import de from '../../../translations/languages/de.json';
import vaultsReducer, {
  fetchVaultsFailure,
  fetchVaultsSuccess,
  initialState as vaultsInitialState,
  vaultActionSuccess,
} from '../reducer';
import { parseVaultItem } from '../service';
import VaultsPage from '../index';

const collectKeys = (obj: Record<string, any>, prefix = ''): string[] =>
  Object.entries(obj).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === 'object' && !Array.isArray(v)
      ? collectKeys(v, key)
      : [key];
  });

const makeStore = (
  overrides: Partial<typeof vaultsInitialState> = {},
  locale = 'en'
) => {
  const store = configureStore({
    reducer: {
      vaults: vaultsReducer,
      wallet: (state = { blockChainInfo: { chain: 'regtest' } }) => state,
      settings: (state = { appConfig: { unit: 'DFI' } }) => state,
      popover: (state = { updateAvailableBadge: false }) => state,
      i18n: i18nReducer,
    },
    preloadedState: {
      vaults: {
        ...vaultsInitialState,
        ...overrides,
      },
    },
  });
  syncTranslationWithStore(store);
  store.dispatch(loadTranslations({ en, de }));
  store.dispatch(setLocale(locale));
  return store;
};

const renderPage = (
  overrides: Partial<typeof vaultsInitialState> = {},
  locale = 'en'
) => {
  const store = makeStore(overrides, locale);
  const view = render(
    <Provider store={store}>
      <HelmetProvider>
        <MemoryRouter>
          <VaultsPage />
        </MemoryRouter>
      </HelmetProvider>
    </Provider>
  );
  act(() => {
    if (overrides.vaultsLoadError) {
      store.dispatch(fetchVaultsFailure(overrides.vaultsLoadError));
    } else if (!overrides.isLoadingVaults) {
      store.dispatch(
        fetchVaultsSuccess({
          vaults: overrides.vaults || [],
          loanSchemes: overrides.loanSchemes || [],
          collateralTokens: overrides.collateralTokens || [],
          loanTokens: overrides.loanTokens || [],
          walletAddresses: overrides.walletAddresses || [],
          tokenBalances: overrides.tokenBalances || {},
        })
      );
    }
  });
  return { ...view, store };
};

describe('VaultsPage', () => {
  beforeEach(() => {
    setLocale('en');
  });

  it('has matching EN and DE translation keys for vaults', () => {
    const enKeys = collectKeys((en.containers as any).vaults).sort();
    const deKeys = collectKeys((de.containers as any).vaults).sort();
    expect(enKeys.length).toBeGreaterThan(20);
    expect(deKeys).toEqual(enKeys);
    expect((en.containers as any).sideBar.vaults).toBeTruthy();
    expect((de.containers as any).sideBar.vaults).toBeTruthy();
  });

  it('renders loading spinner while fetching vaults', () => {
    renderPage({ isLoadingVaults: true });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('renders error alert when loading vaults fails', () => {
    renderPage({ vaultsLoadError: 'Vault RPC failed' });
    expect(screen.getByTestId('vaults-error-alert')).toHaveTextContent(
      'Vault RPC failed'
    );
  });

  it('offers switch to all vaults when user has no own vaults', () => {
    const otherVault = parseVaultItem({
      vaultId: '1'.repeat(64),
      loanSchemeId: 'MIN150',
      ownerAddress: 'dOther',
      state: 'active',
      collateralValue: 500,
      loanValue: 100,
      collateralRatio: 500,
    });
    renderPage({ vaults: [otherVault] });

    expect(screen.getByTestId('vaults-table-empty')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('vaults-summary-all'));
    expect(
      screen.getByTestId(`vaults-table-row-${'1'.repeat(64)}`)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('vaults-summary-mine'));
    expect(screen.getByTestId('vaults-table-empty')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('vaults-switch-all-btn'));
    expect(
      screen.getByTestId(`vaults-table-row-${'1'.repeat(64)}`)
    ).toBeInTheDocument();
  });

  it('renders owned vault actions and opens deposit modal', () => {
    const owned = new Set(['dMine']);
    const myVault = parseVaultItem(
      {
        vaultId: '2'.repeat(64),
        loanSchemeId: 'MIN150',
        ownerAddress: 'dMine',
        state: 'active',
        collateralAmounts: ['100.00000000@DFI'],
        loanAmounts: ['100.00000000@DUSD'],
        collateralValue: 300,
        loanValue: 100,
        collateralRatio: 300,
      },
      owned
    );
    const liqVault = parseVaultItem(
      {
        vaultId: '3'.repeat(64),
        loanSchemeId: 'MIN150',
        ownerAddress: 'dMine',
        state: 'inLiquidation',
      },
      owned
    );

    renderPage({
      vaults: [myVault, liqVault],
      loanSchemes: [
        { id: 'MIN150', mincolratio: 150, interestrate: 5, isDefault: true },
      ],
      collateralTokens: [
        { token: 'DFI', tokenId: '0', factor: 1, fixedIntervalPriceId: 'DFI/USD' },
      ],
      loanTokens: [
        {
          symbol: 'DUSD',
          tokenId: '15',
          name: 'DUSD',
          fixedIntervalPriceId: 'DUSD/USD',
          interest: 0,
          mintable: true,
        },
      ],
      tokenBalances: { DFI: '50.00000000' },
    });

    expect(screen.getByTestId('vaults-my-count')).toHaveTextContent('2');
    expect(
      screen.getByTestId(`vault-view-auction-${'3'.repeat(64)}`)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId(`vault-deposit-${'2'.repeat(64)}`));
    expect(screen.getByTestId('vault-action-amount')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('vault-action-max'));
    expect(screen.getByTestId('vault-action-amount')).toHaveValue(50);
  });

  it('opens CreateVaultModal, defaults to default scheme, and submits create request', () => {
    const { store } = renderPage({
      loanSchemes: [
        { id: 'MIN150', mincolratio: 150, interestrate: 5, isDefault: true },
        { id: 'MIN200', mincolratio: 200, interestrate: 2, isDefault: false },
      ],
      walletAddresses: ['dAddr1', 'dAddr2'],
    });

    fireEvent.click(screen.getByTestId('vaults-create-btn'));
    expect(screen.getByTestId('vault-scheme-select')).toHaveValue('MIN150');

    fireEvent.change(screen.getByTestId('vault-scheme-select'), {
      target: { value: 'MIN200' },
    });
    fireEvent.change(screen.getByTestId('vault-owner-select'), {
      target: { value: 'dAddr2' },
    });
    fireEvent.click(screen.getByTestId('vault-create-submit'));

    expect(store.getState().vaults.isSubmittingAction).toBe(true);
  });

  it('shows warning and blocks Create Vault when no own wallet address exists', () => {
    renderPage({
      walletAddresses: [],
      loanSchemes: [{ id: 'MIN150', mincolratio: 150, interestrate: 5, isDefault: true }],
    });

    fireEvent.click(screen.getByTestId('vaults-create-btn'));
    expect(screen.getByTestId('vault-no-address-warning')).toBeInTheDocument();
    expect(screen.getByTestId('vault-open-address-book-btn')).toBeInTheDocument();
    expect(screen.getByTestId('vault-create-submit')).toBeDisabled();
  });

  it('guards closeVault when loans exist, guards updateScheme when unchanged, and preserves typed amount on background refresh', () => {
    const owned = new Set(['dMine']);
    const vaultWithLoan = parseVaultItem(
      {
        vaultId: '4'.repeat(64),
        loanSchemeId: 'MIN150',
        ownerAddress: 'dMine',
        state: 'active',
        collateralAmounts: ['100.00000000@DFI'],
        loanAmounts: ['50.00000000@DUSD'],
        collateralValue: 300,
        loanValue: 50,
        collateralRatio: 600,
      },
      owned
    );
    const emptyLoanVault = parseVaultItem(
      {
        vaultId: '5'.repeat(64),
        loanSchemeId: 'MIN150',
        ownerAddress: 'dMine',
        state: 'active',
        collateralAmounts: ['100.00000000@DFI'],
        loanAmounts: [],
        collateralValue: 300,
        loanValue: 0,
        collateralRatio: -1,
      },
      owned
    );

    const schemes = [
      { id: 'MIN150', mincolratio: 150, interestrate: 5, isDefault: true },
      { id: 'MIN200', mincolratio: 200, interestrate: 2, isDefault: false },
    ];
    const collaterals = [
      { token: 'DFI', tokenId: '0', factor: 1, fixedIntervalPriceId: 'DFI/USD' },
    ];

    const { store } = renderPage({
      vaults: [vaultWithLoan, emptyLoanVault],
      loanSchemes: schemes,
      collateralTokens: collaterals,
      tokenBalances: { DFI: '50.00000000' },
    });

    // Close button disabled on vault with open loans, enabled on vault without loans
    expect(
      screen.getByTestId(`vault-close-${'4'.repeat(64)}`)
    ).toBeDisabled();
    expect(
      screen.getByTestId(`vault-close-${'5'.repeat(64)}`)
    ).not.toBeDisabled();

    // Edit Scheme submit stays disabled until a different scheme is selected
    fireEvent.click(screen.getByTestId(`vault-scheme-${'4'.repeat(64)}`));
    expect(screen.getByTestId('vault-action-submit')).toBeDisabled();
    fireEvent.change(screen.getByTestId('vault-update-scheme'), {
      target: { value: 'MIN200' },
    });
    expect(screen.getByTestId('vault-action-submit')).not.toBeDisabled();

    // Open deposit modal, type an amount, trigger background refresh -> typed input must remain intact
    fireEvent.click(screen.getByText('Cancel'));
    fireEvent.click(screen.getByTestId(`vault-deposit-${'4'.repeat(64)}`));
    const amountInput = screen.getByTestId('vault-action-amount');
    fireEvent.change(amountInput, { target: { value: '12.5' } });
    expect(amountInput).toHaveValue(12.5);

    act(() => {
      store.dispatch(
        fetchVaultsSuccess({
          vaults: [vaultWithLoan, emptyLoanVault],
          loanSchemes: schemes,
          collateralTokens: collaterals,
          loanTokens: [],
          walletAddresses: ['dMine'],
          tokenBalances: { DFI: '49.00000000' },
        })
      );
    });
    expect(screen.getByTestId('vault-action-amount')).toHaveValue(12.5);
  });

  it('renders German translations when locale is de', () => {
    renderPage({ vaults: [] }, 'de');
    expect(screen.getByText('Vault erstellen')).toBeInTheDocument();
    expect(screen.getByTestId('vaults-summary-mine')).toHaveTextContent(
      'Meine Vaults'
    );
    expect(screen.getByText('Sicherheitenwert')).toBeInTheDocument();
  });

  it('displays negative interest as signed USD, shows No Loan badge, supports column filters and pagination', () => {
    const owned = new Set(['dMine']);
    const negInterestVault = parseVaultItem(
      {
        vaultId: '6'.repeat(64),
        loanSchemeId: 'MIN150',
        ownerAddress: 'dMine',
        state: 'active',
        collateralAmounts: ['450000.00000000@DFI'],
        loanAmounts: ['2462.97265603@DUSD'],
        collateralValue: 35262.17,
        loanValue: 2462.97,
        interestValue: -12.5,
        collateralRatio: 1432,
      },
      owned
    );
    const noLoanVault = parseVaultItem(
      {
        vaultId: '7'.repeat(64),
        loanSchemeId: 'MIN150',
        ownerAddress: 'dMine',
        state: 'active',
        collateralAmounts: ['1402339.45183041@DUSD'],
        loanAmounts: [],
        collateralValue: 1402339.45,
        loanValue: 0,
        interestValue: 0,
        collateralRatio: -1,
      },
      owned
    );
    const extraVaults = Array.from({ length: 28 }, (_, idx) =>
      parseVaultItem(
        {
          vaultId: `${String(idx).padStart(64, 'a')}`,
          loanSchemeId: 'MIN150',
          ownerAddress: 'dMine',
          state: 'active',
          collateralValue: 100 - idx,
          loanValue: 0,
          collateralRatio: -1,
        },
        owned
      )
    );

    renderPage({
      vaults: [negInterestVault, noLoanVault, ...extraVaults],
      loanSchemes: [
        { id: 'MIN150', mincolratio: 150, interestrate: 5, isDefault: true },
      ],
    });

    expect(
      screen.getByTestId(`vault-interest-${'6'.repeat(64)}`)
    ).toHaveTextContent('-$12.50');
    expect(
      screen.getByTestId(`vault-noloan-${'7'.repeat(64)}`)
    ).toHaveTextContent('No Loan');
    expect(screen.getByText('1,402,339.45 DUSD')).toBeInTheDocument();

    // Footer shows 30 entries paginated at 25 per page
    expect(screen.getByTestId('vaults-table-footer')).toHaveTextContent(
      'Showing 1–25 of 30'
    );

    // Open column filters and filter by Collateral token "DFI"
    fireEvent.click(screen.getByTestId('vaults-table-toggle-filters'));
    fireEvent.change(screen.getByTestId('vaults-table-filter-collateral'), {
      target: { value: 'DFI' },
    });
    expect(
      screen.getByTestId(`vaults-table-row-${'6'.repeat(64)}`)
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId(`vaults-table-row-${'7'.repeat(64)}`)
    ).not.toBeInTheDocument();
  });

  it('prevents double submission in CreateVaultModal and VaultActionModal once txId is present (V1)', () => {
    const owned = new Set(['dMine']);
    const myVault = parseVaultItem(
      {
        vaultId: '8'.repeat(64),
        loanSchemeId: 'MIN150',
        ownerAddress: 'dMine',
        state: 'active',
        collateralAmounts: ['100.00000000@DFI'],
        loanAmounts: [],
        collateralValue: 300,
        loanValue: 0,
        collateralRatio: -1,
      },
      owned
    );

    const { store } = renderPage({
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
          tokenId: '15',
          name: 'DUSD',
          fixedIntervalPriceId: 'DUSD/USD',
          interest: 0,
          mintable: true,
        },
      ],
      walletAddresses: ['dMine'],
      tokenBalances: { DFI: '50.00000000' },
    });

    // 1. CreateVaultModal hides Submit and shows only Close after txId
    fireEvent.click(screen.getByTestId('vaults-create-btn'));
    expect(screen.getByTestId('vault-create-submit')).toBeInTheDocument();
    act(() => {
      store.dispatch(vaultActionSuccess('tx-create-vault-1'));
    });
    expect(screen.getByTestId('vault-create-success')).toHaveTextContent(
      'tx-create-vault-1'
    );
    expect(screen.queryByTestId('vault-create-submit')).not.toBeInTheDocument();
    expect(screen.getByTestId('vault-create-close')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('vault-create-close'));

    // 2. VaultActionModal (Take Loan) hides Submit and shows only Close after txId
    fireEvent.click(screen.getByTestId(`vault-takeloan-${'8'.repeat(64)}`));
    fireEvent.change(screen.getByTestId('vault-action-amount'), {
      target: { value: '50' },
    });
    expect(screen.getByTestId('vault-action-submit')).not.toBeDisabled();
    act(() => {
      store.dispatch(vaultActionSuccess('tx-take-loan-1'));
    });
    expect(screen.getByTestId('vault-action-success')).toHaveTextContent(
      'tx-take-loan-1'
    );
    expect(screen.queryByTestId('vault-action-submit')).not.toBeInTheDocument();
    expect(screen.getByTestId('vault-action-close')).toBeInTheDocument();
    expect(screen.getByTestId('vault-action-amount')).toBeDisabled();
  });
});
