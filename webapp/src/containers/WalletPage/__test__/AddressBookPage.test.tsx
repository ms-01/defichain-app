import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

const mockIsValidAddress = vi.fn(async () => true);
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

import AddressBookPage from '../components/AddressBookPage';
import { loadAddressBook } from '../addressBookService';

const SAMPLE_ADDR_1 = 'bcrt1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh';
const SAMPLE_ADDR_2 = 'bcrt1q9vza2e8x573nczrlzms0wvx3gsq29h8v4n0f2u';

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

  it('renders empty state, adds, searches, edits, and deletes an entry', async () => {
    renderPage('en');

    expect(screen.getByTestId('address-book-empty-state')).toBeInTheDocument();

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

    // Search filter
    fireEvent.change(screen.getByTestId('address-book-search-input'), {
      target: { value: 'no-match' },
    });
    expect(screen.getByTestId('address-book-empty-state')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('address-book-search-input'), {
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
      expect(screen.getByTestId('address-book-empty-state')).toBeInTheDocument();
    });
    expect(loadAddressBook('regtest')).toHaveLength(0);
  });

  it('shows inline validation errors for empty label, invalid address, and duplicate', async () => {
    renderPage('en');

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
