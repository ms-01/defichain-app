import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import BigNumber from 'bignumber.js';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import {
  I18n,
  i18nReducer,
  loadTranslations,
  setLocale,
  syncTranslationWithStore,
} from '../../../utils/i18n';
import en from '../../../translations/languages/en.json';
import de from '../../../translations/languages/de.json';

const mockFetchConvertBalances = vi.fn();
const mockEstimateConvertFee = vi.fn();
const mockConvertUtxosToAccount = vi.fn();
const mockConvertAccountToUtxos = vi.fn();
const mockLoadOwnWalletAddresses = vi.fn();

vi.mock('../service', async () => {
  const actual = await vi.importActual<any>('../service');
  return {
    ...actual,
    DEFAULT_CONVERT_FEE: new BigNumber('0.0001'),
    fetchConvertBalances: () => mockFetchConvertBalances(),
    estimateConvertFee: (utxoDfi?: BigNumber, probeAddress?: string) =>
      mockEstimateConvertFee(utxoDfi, probeAddress),
    convertUtxosToAccount: (amount: BigNumber, targetAddress?: string) =>
      mockConvertUtxosToAccount(amount, targetAddress),
    convertAccountToUtxos: (amount: BigNumber, onConsolidating?: () => void) =>
      mockConvertAccountToUtxos(amount, onConsolidating),
  };
});

vi.mock('../addressBookService', async () => {
  const actual = await vi.importActual<any>('../addressBookService');
  return {
    ...actual,
    loadOwnWalletAddresses: () => mockLoadOwnWalletAddresses(),
  };
});

vi.mock('../../../components/ViewOnChain', () => ({
  default: ({ txid }: { txid: string }) => (
    <div data-testid='view-on-chain'>{txid}</div>
  ),
}));

import ConvertPage from '../components/ConvertPage';

const makeStore = (locale: 'en' | 'de' = 'en') => {
  const store = configureStore({
    reducer: {
      wallet: (state = { utxoDfi: 0, accountTokens: [] }) => state,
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

const renderConvertPage = (locale: 'en' | 'de' = 'en') => {
  const store = makeStore(locale);
  const dispatchSpy = vi.spyOn(store, 'dispatch');
  const utils = render(
    <Provider store={store}>
      <HelmetProvider>
        <MemoryRouter initialEntries={['/wallet/convert']}>
          <ConvertPage />
        </MemoryRouter>
      </HelmetProvider>
    </Provider>
  );
  return { ...utils, store, dispatchSpy };
};

describe('ConvertPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchConvertBalances.mockResolvedValue({
      utxoDfi: new BigNumber('10'),
      accountDfi: new BigNumber('5'),
    });
    mockEstimateConvertFee.mockResolvedValue(new BigNumber('0.0001'));
    mockConvertUtxosToAccount.mockResolvedValue('a'.repeat(64));
    mockConvertAccountToUtxos.mockResolvedValue('b'.repeat(64));
    mockLoadOwnWalletAddresses.mockResolvedValue({
      addresses: [
        {
          address: 'bcrt1qownwalletaddress000000000000000000000',
          label: 'Primary',
          receivedAmount: 10,
          tokenBalances: [],
          source: 'receiving',
        },
      ],
      error: '',
    });
  });

  it('renders UTXO -> Token by default and toggles to Token -> UTXO', async () => {
    renderConvertPage('en');

    await waitFor(() => {
      expect(screen.getByTestId('convert-source-balance').textContent).toContain(
        '10.00000000'
      );
    });
    expect(screen.getByTestId('convert-direction-label').textContent).toBe(
      en.containers.wallet.convertPage.utxoToToken
    );

    fireEvent.change(screen.getByTestId('convert-amount-input'), {
      target: { value: '2' },
    });
    expect(screen.getByTestId('convert-preview-source').textContent).toBe(
      '8.00000000 DFI'
    );
    expect(screen.getByTestId('convert-preview-target').textContent).toBe(
      '7.00000000 DFI'
    );

    fireEvent.click(screen.getByTestId('convert-toggle-direction'));
    expect(screen.getByTestId('convert-direction-label').textContent).toBe(
      en.containers.wallet.convertPage.tokenToUtxo
    );
    expect(screen.getByTestId('convert-source-balance').textContent).toContain(
      '5.00000000'
    );
    expect(
      (screen.getByTestId('convert-amount-input') as HTMLInputElement).value
    ).toBe('');
  });

  it('validates zero, negative, non-numeric, and exceeding balance', async () => {
    renderConvertPage('en');
    await waitFor(() => {
      expect(screen.getByTestId('convert-source-balance').textContent).toContain(
        '10.00000000'
      );
    });

    const input = screen.getByTestId('convert-amount-input');
    const continueBtn = screen.getByTestId(
      'convert-continue-btn'
    ) as HTMLButtonElement;

    for (const invalid of ['0', '-1', 'abc']) {
      fireEvent.change(input, { target: { value: invalid } });
      expect(screen.getByTestId('convert-error').textContent).toBe(
        en.containers.wallet.convertPage.invalidAmount
      );
      expect(continueBtn.disabled).toBe(true);
    }

    fireEvent.change(input, { target: { value: '15' } });
    expect(screen.getByTestId('convert-error').textContent).toBe(
      en.containers.wallet.convertPage.insufficientBalance
    );
    expect(continueBtn.disabled).toBe(true);
  });

  it('handles MAX button, fee blocking error, and UTXO reserve warning', async () => {
    renderConvertPage('en');
    await waitFor(() => {
      expect(screen.getByTestId('convert-source-balance').textContent).toContain(
        '10.00000000'
      );
    });

    // MAX fills full source balance; leaving 0 < fee (0.0001) blocks confirm
    fireEvent.click(screen.getByTestId('convert-max-btn'));
    expect(
      (screen.getByTestId('convert-amount-input') as HTMLInputElement).value
    ).toBe('10.00000000');
    expect(screen.getByTestId('convert-error').textContent).toContain(
      '0.00010000'
    );
    expect(
      (screen.getByTestId('convert-continue-btn') as HTMLButtonElement).disabled
    ).toBe(true);

    // Leaving 0.005 (< 0.01 reserve, >= 0.0001 fee) shows warning but allows continue
    fireEvent.change(screen.getByTestId('convert-amount-input'), {
      target: { value: '9.995' },
    });
    expect(screen.queryByTestId('convert-error')).toBeNull();
    expect(screen.getByTestId('convert-warning').textContent).toContain('0.01');
    expect(
      (screen.getByTestId('convert-continue-btn') as HTMLButtonElement).disabled
    ).toBe(false);
  });

  it('submits utxosToAccount and refreshes balances on confirm', async () => {
    const { dispatchSpy } = renderConvertPage('en');
    await waitFor(() => {
      expect(screen.getByTestId('convert-source-balance').textContent).toContain(
        '10.00000000'
      );
    });

    fireEvent.change(screen.getByTestId('convert-amount-input'), {
      target: { value: '3' },
    });
    fireEvent.click(screen.getByTestId('convert-continue-btn'));
    fireEvent.click(screen.getByTestId('convert-confirm-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('convert-success')).toBeTruthy();
    });
    expect(mockConvertUtxosToAccount).toHaveBeenCalledTimes(1);
    expect(mockConvertUtxosToAccount.mock.calls[0][0].toFixed(8)).toBe(
      '3.00000000'
    );
    expect(mockConvertUtxosToAccount.mock.calls[0][1]).toBe(
      'bcrt1qownwalletaddress000000000000000000000'
    );
    expect(screen.getByTestId('convert-txhash').textContent).toBe(
      'a'.repeat(64)
    );
    expect(
      dispatchSpy.mock.calls.some(
        (call) => call[0]?.type === 'wallet/fetchInstantBalanceRequest'
      )
    ).toBe(true);
    expect(
      dispatchSpy.mock.calls.some(
        (call) => call[0]?.type === 'wallet/fetchAccountTokensRequest'
      )
    ).toBe(true);
  });

  it('submits accountToUtxos when toggled to Token -> UTXO', async () => {
    renderConvertPage('en');
    await waitFor(() => {
      expect(screen.getByTestId('convert-source-balance').textContent).toContain(
        '10.00000000'
      );
    });

    fireEvent.click(screen.getByTestId('convert-toggle-direction'));
    fireEvent.change(screen.getByTestId('convert-amount-input'), {
      target: { value: '2.5' },
    });
    fireEvent.click(screen.getByTestId('convert-continue-btn'));
    fireEvent.click(screen.getByTestId('convert-confirm-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('convert-success')).toBeTruthy();
    });
    expect(mockConvertAccountToUtxos).toHaveBeenCalledTimes(1);
    expect(mockConvertAccountToUtxos.mock.calls[0][0].toFixed(8)).toBe(
      '2.50000000'
    );
  });

  it('blocks Token -> UTXO when UTXO balance cannot pay estimated fee', async () => {
    mockFetchConvertBalances.mockResolvedValue({
      utxoDfi: new BigNumber('0'),
      accountDfi: new BigNumber('5'),
    });
    renderConvertPage('en');
    await waitFor(() => {
      expect(screen.getByTestId('convert-source-balance')).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId('convert-toggle-direction'));
    fireEvent.change(screen.getByTestId('convert-amount-input'), {
      target: { value: '1' },
    });
    expect(screen.getByTestId('convert-error').textContent).toContain(
      '0.00010000'
    );
    expect(
      (screen.getByTestId('convert-continue-btn') as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it('shows warning and blocks UTXO -> Token conversion when no own wallet address exists', async () => {
    mockLoadOwnWalletAddresses.mockResolvedValue({
      addresses: [],
      error: '',
    });
    renderConvertPage('en');

    await waitFor(() => {
      expect(
        screen.getByTestId('convert-no-address-warning')
      ).toBeInTheDocument();
    });
    expect(
      screen.getByTestId('convert-open-address-book-btn')
    ).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('convert-amount-input'), {
      target: { value: '2' },
    });
    expect(
      (screen.getByTestId('convert-continue-btn') as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it('shows separate warning when unsolvable Token DFI exists in Token -> UTXO mode', async () => {
    mockFetchConvertBalances.mockResolvedValue({
      utxoDfi: new BigNumber('10'),
      accountDfi: new BigNumber('651'),
      unsolvableAccountDfi: new BigNumber('700'),
    });
    renderConvertPage('en');

    await waitFor(() => {
      expect(screen.getByTestId('convert-source-balance').textContent).toContain(
        '10.00000000'
      );
    });
    expect(
      screen.queryByTestId('convert-unsolvable-balance-warning')
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('convert-toggle-direction'));
    expect(screen.getByTestId('convert-source-balance').textContent).toContain(
      '651.00000000'
    );
    expect(
      screen.getByTestId('convert-unsolvable-balance-warning')
    ).toHaveTextContent('700.00000000');
  });

  it('resolves all convertPage translation keys in EN and DE', () => {
    const enKeys = Object.keys(en.containers.wallet.convertPage);
    const deKeys = Object.keys(de.containers.wallet.convertPage);
    expect(deKeys.sort()).toEqual(enKeys.sort());

    makeStore('de');
    for (const key of enKeys) {
      const fullKey = `containers.wallet.convertPage.${key}`;
      const rendered = I18n.t(fullKey, {
        fee: '0.0001',
        reserve: '0.01',
        amount: '700.00000000',
      });
      expect(rendered).not.toBe(fullKey);
    }
  });
});
