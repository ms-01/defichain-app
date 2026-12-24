import React from 'react';
import fs from 'fs';
import path from 'path';
import { fireEvent, render, screen } from '@testing-library/react';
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
});

describe('TransactionsPage SendPage i18n and validation consistency', () => {
  it('uses lowercase sendPage.max and renders insufficientBalance warning', () => {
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
  });
});
