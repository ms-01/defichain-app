import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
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

const mockIsValidAddress = vi.fn(async (_addr?: string) => true);
const mockIsValidDFCAddress = vi.fn((addr: string) => addr.length >= 26);

vi.mock('../../../utils/utility', async () => {
  const actual = await vi.importActual<any>('../../../utils/utility');
  return {
    ...actual,
    getNetworkType: () => 'regtest',
    isValidDFCAddress: (addr: string) => mockIsValidDFCAddress(addr),
    isValidAddress: (addr: string) => mockIsValidAddress(addr),
  };
});

const mockLoadOwnWalletAddresses = vi.fn();
const mockCreateOwnWalletAddress = vi.fn();
const mockUpdateOwnWalletAddressLabel = vi.fn();

vi.mock('../addressBookService', async () => {
  const actual = await vi.importActual<any>('../addressBookService');
  return {
    ...actual,
    loadOwnWalletAddresses: (...args: any[]) =>
      mockLoadOwnWalletAddresses(...args),
    createOwnWalletAddress: (...args: any[]) =>
      mockCreateOwnWalletAddress(...args),
    updateOwnWalletAddressLabel: (...args: any[]) =>
      mockUpdateOwnWalletAddressLabel(...args),
  };
});

import AddressBookPage from '../components/AddressBookPage';
import { loadAddressBook } from '../addressBookService';

const SAMPLE_ADDR_1 = 'bcrt1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh';
const SAMPLE_ADDR_2 = 'bcrt1q9vza2e8x573nczrlzms0wvx3gsq29h8v4n0f2u';
const OWN_ADDR_1 = 'bcrt1qm8afjayussf0uryqf66ppng0p47l6ml09uj28g';
const OWN_ADDR_2 = 'bcrt1qpneu4759jp5xc7we4xzgrmskxteqeewytnxqm9';

const makeStore = (locale = 'en') => {
  const store = configureStore({
    reducer: {
      wallet: (state = { blockChainInfo: { chain: 'regtest' } }) => state,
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

const renderPage = (locale = 'en') =>
  render(
    <Provider store={makeStore(locale)}>
      <HelmetProvider>
        <MemoryRouter>
          <AddressBookPage />
        </MemoryRouter>
      </HelmetProvider>
    </Provider>
  );

describe('AddressBookPage', () => {
  beforeEach(() => {
    localStorage.clear();
    setLocale('en');
    mockIsValidAddress.mockReset();
    mockIsValidAddress.mockResolvedValue(true);
    mockIsValidDFCAddress.mockReset();
    mockIsValidDFCAddress.mockImplementation((addr: string) => addr.length >= 26);
    mockLoadOwnWalletAddresses.mockReset();
    mockLoadOwnWalletAddresses.mockResolvedValue({
      addresses: [
        {
          address: OWN_ADDR_1,
          label: 'Vault Owner',
          receivedAmount: 25,
          tokenBalances: ['100.00 DFI', '50.00 DUSD'],
          source: 'receiving',
        },
        {
          address: OWN_ADDR_2,
          label: '',
          receivedAmount: 0,
          tokenBalances: [],
          source: 'receiving',
        },
      ],
      error: '',
    });
    mockCreateOwnWalletAddress.mockReset();
    mockCreateOwnWalletAddress.mockResolvedValue(SAMPLE_ADDR_2);
    mockUpdateOwnWalletAddressLabel.mockReset();
    mockUpdateOwnWalletAddressLabel.mockResolvedValue(undefined);
  });

  it('has matching EN and DE translation keys for addressBookPage', () => {
    const enKeys = Object.keys(en.containers.wallet.addressBookPage).sort();
    const deKeys = Object.keys(de.containers.wallet.addressBookPage).sort();
    expect(deKeys).toEqual(enKeys);

    const enErrKeys = Object.keys(
      en.containers.wallet.addressBookPage.errors
    ).sort();
    const deErrKeys = Object.keys(
      de.containers.wallet.addressBookPage.errors
    ).sort();
    expect(deErrKeys).toEqual(enErrKeys);
    expect(de.containers.sideBar.addressBook).toBeTruthy();
    expect(de.containers.wallet.sendPage.selectFromAddressBook).toBeTruthy();
  });

  it('displays own wallet addresses by default, creates a new address, and edits a label', async () => {
    renderPage('en');

    await waitFor(() => {
      expect(screen.getByText('Vault Owner')).toBeInTheDocument();
    });
    expect(screen.getByText(OWN_ADDR_1)).toBeInTheDocument();
    expect(screen.getAllByTestId('address-format-badge-bech32').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('100.00 DFI')).toBeInTheDocument();
    expect(screen.getByText('50.00 DUSD')).toBeInTheDocument();
    expect(screen.getByText(OWN_ADDR_2)).toBeInTheDocument();
    expect(
      screen.getByText(en.containers.wallet.addressBookPage.unlabeled)
    ).toBeInTheDocument();

    // Create new wallet address
    fireEvent.click(screen.getByTestId('address-book-new-wallet-addr-btn'));
    fireEvent.change(screen.getByTestId('wallet-addr-new-label-input'), {
      target: { value: 'Savings' },
    });
    fireEvent.click(screen.getByTestId('wallet-addr-create-submit'));

    await waitFor(() => {
      expect(mockCreateOwnWalletAddress).toHaveBeenCalledWith(
        'Savings',
        undefined,
        'bech32'
      );
    });
    await waitFor(() => {
      expect(
        screen.getByTestId('address-book-created-banner')
      ).toHaveTextContent(SAMPLE_ADDR_2);
    });

    // Edit label of existing wallet address
    fireEvent.click(screen.getByTestId(`wallet-addr-edit-${OWN_ADDR_2}`));
    fireEvent.change(screen.getByTestId('wallet-addr-edit-label-input'), {
      target: { value: 'Cold Reserve' },
    });
    fireEvent.click(screen.getByTestId('wallet-addr-edit-submit'));

    await waitFor(() => {
      expect(mockUpdateOwnWalletAddressLabel).toHaveBeenCalledWith(
        OWN_ADDR_2,
        'Cold Reserve'
      );
    });
  });

  it('hides an empty wallet address, blocks hiding one with token balances, and restores hidden addresses', async () => {
    renderPage('en');

    await waitFor(() => {
      expect(screen.getByText(OWN_ADDR_1)).toBeInTheDocument();
    });

    // OWN_ADDR_1 holds token balances -> hide button is disabled
    expect(
      screen.getByTestId(`wallet-addr-hide-${OWN_ADDR_1}`)
    ).toBeDisabled();

    // OWN_ADDR_2 is empty -> hide via confirmation modal
    fireEvent.click(screen.getByTestId(`wallet-addr-hide-${OWN_ADDR_2}`));
    fireEvent.click(screen.getByTestId('wallet-addr-confirm-hide-btn'));

    await waitFor(() => {
      expect(screen.queryByText(OWN_ADDR_2)).not.toBeInTheDocument();
    });
    expect(
      screen.getByTestId('address-book-toggle-hidden-btn')
    ).toHaveTextContent('(1)');

    // Reveal hidden addresses and restore OWN_ADDR_2
    fireEvent.click(screen.getByTestId('address-book-toggle-hidden-btn'));
    expect(screen.getByText(OWN_ADDR_2)).toBeInTheDocument();
    expect(
      screen.getByTestId(`wallet-addr-hidden-badge-${OWN_ADDR_2}`)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId(`wallet-addr-restore-${OWN_ADDR_2}`));
    expect(
      screen.queryByTestId(`wallet-addr-hidden-badge-${OWN_ADDR_2}`)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('address-book-toggle-hidden-btn')
    ).not.toBeInTheDocument();
  });

  it('shows warning banner gracefully when node RPC fails to load own addresses', async () => {
    mockLoadOwnWalletAddresses.mockResolvedValueOnce({
      addresses: [],
      error: 'Connection refused',
    });

    renderPage('en');

    await waitFor(() => {
      expect(
        screen.getByTestId('address-book-wallet-error')
      ).toHaveTextContent('Connection refused');
    });
    expect(screen.getByTestId('wallet-addresses-empty')).toBeInTheDocument();
  });

  it('switches to Contacts tab and adds, searches, edits, and deletes a contact', async () => {
    renderPage('en');

    // Switch to Contacts tab
    fireEvent.click(screen.getByTestId('address-book-tab-contacts'));
    expect(screen.getByTestId('address-book-empty')).toBeInTheDocument();

    // Add entry
    fireEvent.click(screen.getByTestId('address-book-add-btn'));
    fireEvent.change(screen.getByTestId('address-book-label-input'), {
      target: { value: 'Alice' },
    });
    fireEvent.change(screen.getByTestId('address-book-address-input'), {
      target: { value: SAMPLE_ADDR_1 },
    });
    fireEvent.change(screen.getByTestId('address-book-note-input'), {
      target: { value: 'Cold wallet' },
    });
    fireEvent.click(screen.getByTestId('address-book-save-btn'));

    await waitFor(() => {
      expect(screen.getByRole('table')).toBeInTheDocument();
    });
    const table = screen.getByRole('table');
    expect(within(table).getByText('Alice')).toBeInTheDocument();
    expect(within(table).getByText(SAMPLE_ADDR_1)).toBeInTheDocument();
    expect(within(table).getByText('Cold wallet')).toBeInTheDocument();

    const saved = loadAddressBook('regtest');
    expect(saved).toHaveLength(1);
    const id = saved[0].id;

    // Search filter via DataTable quick search
    fireEvent.change(screen.getByTestId('address-book-quick-search'), {
      target: { value: 'no-match' },
    });
    expect(screen.getByTestId('address-book-empty')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('address-book-quick-search'), {
      target: { value: 'cold' },
    });
    expect(screen.getByText('Alice')).toBeInTheDocument();

    // Edit entry
    fireEvent.click(screen.getByTestId(`address-book-edit-${id}`));
    fireEvent.change(screen.getByTestId('address-book-label-input'), {
      target: { value: 'Alice Updated' },
    });
    fireEvent.change(screen.getByTestId('address-book-address-input'), {
      target: { value: SAMPLE_ADDR_2 },
    });
    fireEvent.click(screen.getByTestId('address-book-save-btn'));

    await waitFor(() => {
      expect(
        within(screen.getByRole('table')).getByText('Alice Updated')
      ).toBeInTheDocument();
    });
    expect(
      within(screen.getByRole('table')).getByText(SAMPLE_ADDR_2)
    ).toBeInTheDocument();

    // Delete entry via confirmation modal
    fireEvent.click(screen.getByTestId(`address-book-delete-${id}`));
    fireEvent.click(screen.getByTestId('address-book-confirm-delete-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('address-book-empty')).toBeInTheDocument();
    });
    expect(loadAddressBook('regtest')).toHaveLength(0);
  });

  it('shows inline validation errors for empty label, invalid address, and duplicate contact', async () => {
    renderPage('en');

    fireEvent.click(screen.getByTestId('address-book-tab-contacts'));
    fireEvent.click(screen.getByTestId('address-book-add-btn'));
    fireEvent.click(screen.getByTestId('address-book-save-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('address-book-label-error')).toBeInTheDocument();
      expect(
        screen.getByTestId('address-book-address-error')
      ).toBeInTheDocument();
    });

    // RPC rejection yields clean validation error
    mockIsValidAddress.mockRejectedValueOnce(new Error('network error'));
    fireEvent.change(screen.getByTestId('address-book-label-input'), {
      target: { value: 'Test' },
    });
    fireEvent.change(screen.getByTestId('address-book-address-input'), {
      target: { value: SAMPLE_ADDR_1 },
    });
    fireEvent.click(screen.getByTestId('address-book-save-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('address-book-address-error')).toHaveTextContent(
        en.containers.wallet.addressBookPage.errors.addressInvalid
      );
    });

    // Valid save
    fireEvent.click(screen.getByTestId('address-book-save-btn'));
    await waitFor(() => {
      expect(screen.getByText('Test')).toBeInTheDocument();
    });

    // Duplicate check
    fireEvent.click(screen.getByTestId('address-book-add-btn'));
    fireEvent.change(screen.getByTestId('address-book-label-input'), {
      target: { value: 'Duplicate' },
    });
    fireEvent.change(screen.getByTestId('address-book-address-input'), {
      target: { value: SAMPLE_ADDR_1 },
    });
    fireEvent.click(screen.getByTestId('address-book-save-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('address-book-address-error')).toHaveTextContent(
        en.containers.wallet.addressBookPage.errors.addressDuplicate
      );
    });
  });
});
