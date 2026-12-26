import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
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
import { writeHiddenWalletAddresses } from '../../../containers/WalletPage/hiddenAddressStore';

vi.mock('../../../utils/utility', async () => {
  const actual = await vi.importActual<any>('../../../utils/utility');
  return {
    ...actual,
    getNetworkType: () => 'regtest',
  };
});

import AddressDropdown from '../index';

const makeStore = (paymentRequests: any[] = [], locale = 'en') => {
  const store = configureStore({
    reducer: {
      wallet: (state = { paymentRequests }) => state,
      i18n: i18nReducer,
    },
  });
  syncTranslationWithStore(store);
  store.dispatch(loadTranslations({ en, de }));
  store.dispatch(setLocale(locale));
  return store;
};

describe('AddressDropdown', () => {
  beforeEach(() => {
    localStorage.clear();
    setLocale('en');
  });

  it('shows a clear warning and Address Book button when no wallet addresses exist', () => {
    render(
      <Provider store={makeStore([])}>
        <MemoryRouter>
          <AddressDropdown
            formState={{ receiveAddress: '', receiveLabel: '' }}
            getTransactionLabel={() => 'Receive Address'}
            onSelectAddress={vi.fn()}
          />
        </MemoryRouter>
      </Provider>
    );

    expect(
      screen.getByTestId('address-dropdown-empty-warning')
    ).toHaveTextContent(
      en.containers.wallet.addressBookPage.noWalletAddressShort
    );
    expect(
      screen.getByTestId('address-dropdown-open-address-book-btn')
    ).toHaveAttribute('href', '/wallet/addressbook');
  });

  it('renders visible addresses, hides archived addresses, and calls onSelectAddress', () => {
    writeHiddenWalletAddresses(['bcrt1qhidden0000000000000000000000000000'], 'regtest');
    const onSelect = vi.fn();
    render(
      <Provider
        store={makeStore([
          {
            id: '1',
            address: 'bcrt1qvisible000000000000000000000000000',
            label: 'Primary',
            amount: 0,
          },
          {
            id: '2',
            address: 'bcrt1qhidden0000000000000000000000000000',
            label: 'Archived',
            amount: 0,
          },
        ])}
      >
        <MemoryRouter>
          <AddressDropdown
            formState={{ receiveAddress: '', receiveLabel: '' }}
            getTransactionLabel={() => 'Receive Address'}
            onSelectAddress={onSelect}
          />
        </MemoryRouter>
      </Provider>
    );

    expect(
      screen.queryByTestId('address-dropdown-empty-warning')
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('bcrt1qvisible000000000000000000000000000')
    ).toBeInTheDocument();
    expect(
      screen.queryByText('bcrt1qhidden0000000000000000000000000000')
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByText('bcrt1qvisible000000000000000000000000000')
    );
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});
