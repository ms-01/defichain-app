import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  i18nReducer,
  loadTranslations,
  setLocale,
  syncTranslationWithStore,
} from '../../../utils/i18n';
import en from '../../../translations/languages/en.json';
import de from '../../../translations/languages/de.json';

const mockLoadOwnWalletAddresses = vi.fn();

vi.mock('../addressBookService', async () => {
  const actual = await vi.importActual<any>('../addressBookService');
  return {
    ...actual,
    loadOwnWalletAddresses: (...args: any[]) =>
      mockLoadOwnWalletAddresses(...args),
  };
});

vi.mock('../components/Balances/BalancesTokenCard', () => ({
  default: ({ token }: { token: any }) => (
    <div data-testid={`balance-card-${token?.symbol}`}>{token?.symbol}</div>
  ),
}));

import BalancesPage from '../components/Balances';

const makeStore = (walletOverrides: Record<string, any> = {}, locale = 'en') => {
  const store = configureStore({
    reducer: {
      wallet: (
        state = {
          isWalletCreatedFlag: true,
          walletBalance: 0,
          utxoDfi: 0,
          spv: { balance: 0 },
          accountTokens: [],
          isLoadingTokens: false,
          tokens: [],
          ...walletOverrides,
        }
      ) => state,
      settings: (state = { appConfig: { unit: 'DFI' } }) => state,
      popover: (state = { updateAvailableBadge: false }) => state,
      i18n: i18nReducer,
    },
  });
  syncTranslationWithStore(store);
  store.dispatch(loadTranslations({ en, de }));
  store.dispatch(setLocale(locale));
  return store;
};

const renderBalances = (walletOverrides: Record<string, any> = {}) =>
  render(
    <Provider store={makeStore(walletOverrides)}>
      <HelmetProvider>
        <MemoryRouter>
          <BalancesPage />
        </MemoryRouter>
      </HelmetProvider>
    </Provider>
  );

describe('BalancesPage empty-address onboarding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows onboarding card with Address Book link when wallet has 0 addresses and 0 balance', async () => {
    mockLoadOwnWalletAddresses.mockResolvedValue({
      addresses: [],
      error: '',
    });

    renderBalances();

    await waitFor(() => {
      expect(
        screen.getByTestId('balances-no-address-state')
      ).toBeInTheDocument();
    });
    expect(
      screen.getByTestId('balances-open-address-book-btn')
    ).toHaveAttribute('href', '/wallet/addressbook');
  });

  it('shows normal Balances view when at least one wallet address exists', async () => {
    mockLoadOwnWalletAddresses.mockResolvedValue({
      addresses: [
        {
          address: 'bcrt1qown00000000000000000000000000000000',
          label: 'Primary',
          receivedAmount: 0,
          tokenBalances: [],
          source: 'receiving',
          isHidden: false,
        },
      ],
      error: '',
    });

    renderBalances();

    await waitFor(() => {
      expect(mockLoadOwnWalletAddresses).toHaveBeenCalledTimes(1);
    });
    expect(
      screen.queryByTestId('balances-no-address-state')
    ).not.toBeInTheDocument();
    expect(screen.getByText('DFI')).toBeInTheDocument();
  });

  it('keeps normal Balances view visible when wallet holds funds even if address list is empty', async () => {
    mockLoadOwnWalletAddresses.mockResolvedValue({
      addresses: [],
      error: '',
    });

    renderBalances({ walletBalance: 5, utxoDfi: 5 });

    await waitFor(() => {
      expect(mockLoadOwnWalletAddresses).toHaveBeenCalledTimes(1);
    });
    expect(
      screen.queryByTestId('balances-no-address-state')
    ).not.toBeInTheDocument();
    expect(screen.getByText('DFI')).toBeInTheDocument();
  });
});
