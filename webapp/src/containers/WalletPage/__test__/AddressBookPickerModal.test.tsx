import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  i18nReducer,
  loadTranslations,
  setLocale,
  syncTranslationWithStore,
} from '../../../utils/i18n';
import en from '../../../translations/languages/en.json';
import de from '../../../translations/languages/de.json';

vi.mock('../../../utils/utility', async () => {
  const actual = await vi.importActual<any>('../../../utils/utility');
  return {
    ...actual,
    getNetworkType: () => 'regtest',
  };
});

const mockLoadOwnWalletAddresses = vi.fn();

vi.mock('../addressBookService', async () => {
  const actual = await vi.importActual<any>('../addressBookService');
  return {
    ...actual,
    loadOwnWalletAddresses: (...args: any[]) =>
      mockLoadOwnWalletAddresses(...args),
  };
});

import AddressBookPickerModal from '../components/AddressBookPage/AddressBookPickerModal';
import { addAddressBookEntry } from '../addressBookService';

const ADDR_1 = 'bcrt1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh';
const ADDR_2 = 'bcrt1q9vza2e8x573nczrlzms0wvx3gsq29h8v4n0f2u';
const OWN_ADDR_1 = 'bcrt1qm8afjayussf0uryqf66ppng0p47l6ml09uj28g';

const makeStore = (locale = 'en') => {
  const store = configureStore({
    reducer: {
      wallet: (state = { blockChainInfo: { chain: 'regtest' } }) => state,
      i18n: i18nReducer,
    },
  });
  syncTranslationWithStore(store);
  store.dispatch(loadTranslations({ en, de }));
  store.dispatch(setLocale(locale));
  return store;
};

describe('AddressBookPickerModal', () => {
  beforeEach(() => {
    localStorage.clear();
    setLocale('en');
    mockLoadOwnWalletAddresses.mockReset();
    mockLoadOwnWalletAddresses.mockResolvedValue({
      addresses: [
        {
          address: OWN_ADDR_1,
          label: 'My Vault Owner',
          receivedAmount: 10,
          tokenBalances: ['50.00 DUSD'],
          source: 'receiving',
        },
      ],
      error: '',
    });
  });

  it('shows empty state when no address book entries exist', () => {
    const onClose = vi.fn();
    const onSelect = vi.fn();
    render(
      <Provider store={makeStore()}>
        <MemoryRouter>
          <AddressBookPickerModal
            isOpen
            onClose={onClose}
            onSelect={onSelect}
          />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByTestId('address-book-picker-empty')).toBeInTheDocument();
  });

  it('filters contact entries by search query and invokes onSelect when clicked', () => {
    addAddressBookEntry(
      { label: 'Alice Treasury', address: ADDR_1, note: 'cold storage' },
      'regtest'
    );
    addAddressBookEntry(
      { label: 'Bob Operations', address: ADDR_2, note: 'hot wallet' },
      'regtest'
    );

    const onClose = vi.fn();
    const onSelect = vi.fn();
    render(
      <Provider store={makeStore()}>
        <MemoryRouter>
          <AddressBookPickerModal
            isOpen
            onClose={onClose}
            onSelect={onSelect}
          />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('Alice Treasury')).toBeInTheDocument();
    expect(screen.getByText('Bob Operations')).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('address-book-picker-search'), {
      target: { value: 'Bob' },
    });
    expect(screen.queryByText('Alice Treasury')).not.toBeInTheDocument();
    expect(screen.getByText('Bob Operations')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Bob Operations'));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        label: 'Bob Operations',
        address: ADDR_2,
      })
    );
  });

  it('allows switching to My Addresses tab and selecting an own wallet address', async () => {
    const onSelect = vi.fn();
    render(
      <Provider store={makeStore()}>
        <MemoryRouter>
          <AddressBookPickerModal
            isOpen
            onClose={vi.fn()}
            onSelect={onSelect}
          />
        </MemoryRouter>
      </Provider>
    );

    await waitFor(() => {
      expect(
        screen.getByTestId('address-book-picker-tab-mine')
      ).toHaveTextContent('(1)');
    });

    fireEvent.click(screen.getByTestId('address-book-picker-tab-mine'));
    expect(screen.getByText('My Vault Owner')).toBeInTheDocument();
    expect(screen.getByText('50.00 DUSD')).toBeInTheDocument();

    fireEvent.click(screen.getByText('My Vault Owner'));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        label: 'My Vault Owner',
        address: OWN_ADDR_1,
      })
    );
  });

  it('shows no-matches state when search returns empty', () => {
    addAddressBookEntry({ label: 'Alice', address: ADDR_1 }, 'regtest');
    render(
      <Provider store={makeStore()}>
        <MemoryRouter>
          <AddressBookPickerModal
            isOpen
            onClose={vi.fn()}
            onSelect={vi.fn()}
          />
        </MemoryRouter>
      </Provider>
    );
    fireEvent.change(screen.getByTestId('address-book-picker-search'), {
      target: { value: 'zzz-no-match' },
    });
    expect(screen.getByTestId('address-book-picker-empty')).toBeInTheDocument();
  });
});
