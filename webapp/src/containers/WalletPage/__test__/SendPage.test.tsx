import React from 'react';
import fs from 'fs';
import path from 'path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { vi } from 'vitest';
import {
  I18n,
  i18nReducer,
  loadTranslations,
  setLocale,
  syncTranslationWithStore,
} from '../../../utils/i18n';
import en from '../../../translations/languages/en.json';
import de from '../../../translations/languages/de.json';

vi.mock('uifx', () => ({
  default: class MockUIfx {
    play = vi.fn();
  },
}));

vi.mock('../../../components/QrScanner', () => ({
  default: () => null,
}));

vi.mock('../service', () => ({
  estimateSendFee: vi.fn().mockResolvedValue(null),
  getWalletPathAddress: vi.fn().mockReturnValue('/wallet'),
  handleFallbackSendToken: vi.fn(),
  handleFetchRegularDFI: vi.fn().mockResolvedValue(0),
  sendToAddress: vi.fn(),
  sendTokensToAddress: vi.fn(),
}));

vi.mock('../spvService', () => ({
  getBTCFees: vi.fn(),
  isValidSPVAddress: vi.fn().mockResolvedValue(false),
  sendSPVToAddress: vi.fn(),
}));

vi.mock('../../../utils/utility', async () => {
  const actual = await vi.importActual<any>('../../../utils/utility');
  return {
    ...actual,
    isValidDFCAddress: vi.fn().mockReturnValue(true),
    isValidAddress: vi.fn().mockResolvedValue(true),
    isLessThanDustAmount: vi.fn().mockReturnValue(false),
  };
});

import WalletSendPage from '../components/SendPage';
import { addAddressBookEntry } from '../addressBookService';
import * as utility from '../../../utils/utility';

const makeStore = (walletBalance = 10, locale = 'en') => {
  const store = configureStore({
    reducer: {
      wallet: (
        state = {
          sendData: {
            walletBalance,
            amountToSend: '',
            amountToSendDisplayed: 0,
            toAddress: '',
            scannerOpen: false,
            flashed: '',
            showBackdrop: '',
            sendStep: 'default',
            waitToSend: 5,
          },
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

const renderSendPage = (walletBalance = 10, locale = 'en', search = '') =>
  render(
    <Provider store={makeStore(walletBalance, locale)}>
      <HelmetProvider>
        <MemoryRouter>
          <WalletSendPage location={{ search }} />
        </MemoryRouter>
      </HelmetProvider>
    </Provider>
  );

describe('WalletPage SendPage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    setLocale('en');
  });

  it.each([
    [
      'en',
      en.containers.wallet.sendPage.max,
      en.containers.wallet.sendPage.insufficientBalance,
    ],
    [
      'de',
      de.containers.wallet.sendPage.max,
      de.containers.wallet.sendPage.insufficientBalance,
    ],
  ])(
    'renders localized Max button and inline balance warning in %s locale',
    (locale, expectedMax, expectedWarning) => {
      renderSendPage(10, locale);

      expect(
        screen.getByRole('button', { name: expectedMax })
      ).toBeInTheDocument();
      expect(
        screen.queryByText('CONTAINERS.WALLET.SENDPAGE.MAX')
      ).not.toBeInTheDocument();

      const amountInput = screen.getByLabelText(
        I18n.t('containers.wallet.sendPage.amount')
      );
      const continueBtn = screen.getByRole('button', {
        name: I18n.t('containers.wallet.sendPage.continue'),
      });

      // Exceeding balance shows inline warning and disables Continue
      fireEvent.change(amountInput, { target: { value: '15' } });
      expect(screen.getByRole('alert')).toHaveTextContent(expectedWarning);
      expect(amountInput).toHaveAttribute('aria-invalid', 'true');
      expect(continueBtn).toBeDisabled();

      // Equal to balance hides warning
      fireEvent.change(amountInput, { target: { value: '10' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(amountInput).not.toHaveAttribute('aria-invalid', 'true');

      // Clearing field hides warning
      fireEvent.change(amountInput, { target: { value: '20' } });
      expect(screen.getByRole('alert')).toBeInTheDocument();
      fireEvent.change(amountInput, { target: { value: '' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    }
  );

  it('opens Address Book picker and populates recipient address', async () => {
    const entry = addAddressBookEntry(
      {
        label: 'Saved Recipient',
        address: 'bcrt1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
        note: 'Test note',
      },
      'main'
    );

    renderSendPage(10, 'en');

    const pickerBtn = screen.getByTestId('open-address-book-picker');
    fireEvent.click(pickerBtn);

    const item = await screen.findByTestId(
      `address-book-picker-item-${entry.id}`
    );
    fireEvent.click(item);

    await waitFor(() => {
      const toAddressInput = screen.getByLabelText(
        I18n.t('containers.wallet.sendPage.toAddress')
      ) as HTMLInputElement;
      expect(toAddressInput.value).toBe(entry.address);
    });
  });

  it('shows empty state link in Address Book picker when no entries exist', async () => {
    renderSendPage(10, 'en');
    fireEvent.click(screen.getByTestId('open-address-book-picker'));

    const manageLink = await screen.findByTestId(
      'address-book-picker-manage-link'
    );
    expect(manageLink).toHaveAttribute('href', '/wallet/addressbook');
  });

  it('hides Address Book picker in SPV (BTC) mode', () => {
    renderSendPage(10, 'en', '?isSPV=true&symbol=BTC');
    expect(
      screen.queryByTestId('open-address-book-picker')
    ).not.toBeInTheDocument();
  });

  it.each([
    ['en', en.containers.wallet.sendPage.invalidAddress],
    ['de', de.containers.wallet.sendPage.invalidAddress],
  ])(
    'shows localized inline invalid address error in %s locale and clears it when valid or empty',
    async (locale, expectedError) => {
      const dfcSpy = vi
        .mocked(utility.isValidDFCAddress)
        .mockReturnValue(false);
      const validSpy = vi
        .mocked(utility.isValidAddress)
        .mockResolvedValue(false);

      try {
        renderSendPage(10, locale);
        const toAddressInput = screen.getByLabelText(
          I18n.t('containers.wallet.sendPage.toAddress')
        );

        fireEvent.change(toAddressInput, { target: { value: 'not-a-valid-addr' } });

        await waitFor(() => {
          expect(screen.getByRole('alert')).toHaveTextContent(expectedError);
        });

        // Clearing input hides the error
        fireEvent.change(toAddressInput, { target: { value: '' } });
        await waitFor(() => {
          expect(screen.queryByText(expectedError)).not.toBeInTheDocument();
        });

        // Entering a valid address keeps the error hidden
        dfcSpy.mockReturnValue(true);
        validSpy.mockResolvedValue(true);
        fireEvent.change(toAddressInput, {
          target: { value: 'df1qvalidaddress00000000000000000000000' },
        });
        await waitFor(() => {
          expect(screen.queryByText(expectedError)).not.toBeInTheDocument();
        });
      } finally {
        dfcSpy.mockReturnValue(true);
        validSpy.mockResolvedValue(true);
      }
    }
  );
});

describe('TransactionsPage SendPage i18n and validation consistency', () => {
  it('uses lowercase sendPage.max and renders insufficientBalance and invalidAddress warnings', () => {
    const filePath = path.resolve(
      __dirname,
      '../../TransactionsPage/components/SendPage/index.tsx'
    );
    const source = fs.readFileSync(filePath, 'utf8');
    expect(source).not.toContain('containers.wallet.sendPage.MAX');
    expect(source).toContain("I18n.t('containers.wallet.sendPage.max')");
    expect(source).toContain(
      "I18n.t('containers.wallet.sendPage.insufficientBalance')"
    );
    expect(source).toContain(
      "I18n.t('containers.wallet.sendPage.invalidAddress')"
    );
  });
});
