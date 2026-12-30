import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { describe, expect, it } from 'vitest';
import {
  i18nReducer,
  loadTranslations,
  setLocale,
  syncTranslationWithStore,
} from '../../../utils/i18n';
import en from '../../../translations/languages/en.json';
import de from '../../../translations/languages/de.json';
import icxReducer, {
  fetchIcxSuccess,
  icxActionSuccess,
  initialState as icxInitialState,
} from '../reducer';
import { buildEmptySpvStatus, DEFAULT_ICX_TOKENS } from '../service';
import IcxPage from '../index';

const collectKeys = (obj: Record<string, any>, prefix = ''): string[] =>
  Object.entries(obj).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === 'object' && !Array.isArray(v)
      ? collectKeys(v, key)
      : [key];
  });

const makeStore = (
  overrides: Partial<typeof icxInitialState> = {},
  locale = 'en'
) => {
  const store = configureStore({
    reducer: {
      icx: icxReducer,
      wallet: (state = { blockChainInfo: { chain: 'regtest' } }) => state,
      settings: (state = { appConfig: { unit: 'DFI' } }) => state,
      popover: (state = { updateAvailableBadge: false }) => state,
      i18n: i18nReducer,
    },
    preloadedState: {
      icx: {
        ...icxInitialState,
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
  overrides: Partial<typeof icxInitialState> = {},
  locale = 'en'
) => {
  const store = makeStore(overrides, locale);
  const view = render(
    <Provider store={store}>
      <HelmetProvider>
        <MemoryRouter>
          <IcxPage />
        </MemoryRouter>
      </HelmetProvider>
    </Provider>
  );
  act(() => {
    store.dispatch(
      fetchIcxSuccess({
        icxEnabled: overrides.icxEnabled ?? false,
        statusSource: overrides.statusSource ?? 'governance',
        statusError: overrides.statusError ?? '',
        orders: overrides.orders ?? [],
        htlcs: overrides.htlcs ?? [],
        ordersError: overrides.ordersError ?? '',
        htlcsError: overrides.htlcsError ?? '',
        currentBlockHeight: overrides.currentBlockHeight ?? 0,
        availableTokens: overrides.availableTokens ?? DEFAULT_ICX_TOKENS,
        spv: overrides.spv ?? buildEmptySpvStatus(),
      })
    );
  });
  return { ...view, store };
};

describe('IcxPage', () => {
  it('renders clear disabled banner and disables action buttons when ICX is off', () => {
    renderPage({
      icxEnabled: false,
      statusSource: 'governance',
      orders: [
        {
          txId: 'abcdef1234567890abcdef1234567890',
          status: 'OPEN',
          type: 'INTERNAL',
          tokenSymbol: 'DFI',
          pairKey: 'DFI/BTC',
          pairLabel: 'DFI -> BTC',
          ownerAddress: 'df1qtest',
          amountFrom: '10',
          amountToFill: '10',
          orderPrice: '0.0001',
          amountToFillInToAsset: '0.001',
          height: 100,
          expireHeight: 200,
          expired: false,
        },
      ],
    });

    expect(screen.getByTestId('icx-disabled-banner')).toHaveTextContent(
      en.containers.icx.disabledBannerTitle
    );
    expect(screen.getByTestId('icx-header-disabled-badge')).toHaveTextContent(
      en.containers.icx.disabledBadge
    );
    expect(screen.getByTestId('icx-create-order-btn')).toBeEnabled();
    expect(
      screen.getByTestId('icx-make-offer-btn-abcdef1234567890abcdef1234567890')
    ).toBeDisabled();
    expect(screen.getByTestId('icx-pair-summaries')).toHaveTextContent('DFI/BTC');

    fireEvent.click(screen.getByTestId('icx-create-order-btn'));
    expect(screen.getByTestId('icx-create-order-modal')).toBeInTheDocument();
    expect(screen.getByTestId('icx-modal-disabled-banner')).toHaveTextContent(
      en.containers.icx.modals.previewDisabledBanner
    );
    expect(screen.getByTestId('icx-create-order-submit')).toBeDisabled();
  });

  it('enables create order modal with live preview when ICX is enabled', () => {
    renderPage({
      icxEnabled: true,
      statusSource: 'governance',
    });

    expect(screen.queryByTestId('icx-disabled-banner')).toBeNull();
    const createBtn = screen.getByTestId('icx-create-order-btn');
    expect(createBtn).toBeEnabled();

    fireEvent.click(createBtn);
    expect(screen.getByTestId('icx-create-order-modal')).toBeInTheDocument();
    expect(screen.getByTestId('icx-dir-internal')).toHaveTextContent(
      'DVM → BTC'
    );
    expect(screen.getByTestId('icx-dir-external')).toHaveTextContent(
      'BTC → DVM'
    );
    const tokenOptions = Array.from(
      screen.getByTestId('icx-token-select').querySelectorAll('option')
    ).map((opt) => opt.textContent);
    expect(tokenOptions).toEqual(['DFI', 'DUSD']);
    fireEvent.change(screen.getByTestId('icx-amount-input'), {
      target: { value: '1000' },
    });
    fireEvent.change(screen.getByTestId('icx-price-input'), {
      target: { value: '0.00005' },
    });
    expect(screen.getByTestId('icx-estimated-preview')).toHaveTextContent(
      '0.05 BTC'
    );
  });

  it('shows unavailable banner when governance status cannot be fetched', () => {
    renderPage({
      icxEnabled: false,
      statusSource: 'unavailable',
      statusError: 'connection refused',
    });

    expect(screen.getByTestId('icx-disabled-banner')).toHaveTextContent(
      en.containers.icx.unavailableBannerTitle
    );
    expect(screen.getByTestId('icx-disabled-banner')).toHaveTextContent(
      'connection refused'
    );
  });

  it('switches between Orderbook and HTLCs tabs and displays SPV stepper', () => {
    renderPage({
      icxEnabled: false,
      statusSource: 'governance',
      spv: {
        available: true,
        connected: true,
        currentHeight: 850000,
        estimatedHeight: 850000,
        balance: 0.125,
        error: '',
      },
      htlcs: [
        {
          txId: 'htlc1234567890abcdef',
          type: 'DFC',
          status: 'OPEN',
          offerTx: 'offer1234567890abcdef',
          amount: '5',
          counterAmount: '0.0005',
          hash: 'hash1',
          timeout: 50,
          height: 120,
          refundHeight: 170,
        },
      ],
    });

    expect(screen.getByText(en.containers.icx.emptyOrders)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('icx-tab-htlcs'));
    expect(screen.getByTestId('icx-htlc-stepper')).toBeInTheDocument();
    expect(screen.getByTestId('icx-spv-badge')).toHaveTextContent(
      en.containers.icx.spv.connected
    );
    expect(screen.getByText('htlc1234…abcdef')).toBeInTheDocument();
    expect(screen.getByTestId('icx-summary-htlcs')).toHaveTextContent('1');
  });

  it('keeps English and German translation keys in sync for ICX', () => {
    const enKeys = collectKeys((en as any).containers.icx).sort();
    const deKeys = collectKeys((de as any).containers.icx).sort();
    expect(deKeys).toEqual(enKeys);
    expect((en as any).containers.sideBar.icx).toBeTruthy();
    expect((de as any).containers.sideBar.icx).toBeTruthy();
  });

  it('prevents double submission in ICX CreateOrderModal and MakeOfferModal once actionTxId is present (V1)', () => {
    const openOrder = {
      txId: 'order1234567890abcdef',
      status: 'OPEN',
      type: 'INTERNAL' as const,
      tokenSymbol: 'DFI',
      tokenFrom: 'DFI',
      chainTo: 'BTC',
      pairKey: 'DFI/BTC',
      pairLabel: 'DFI → BTC',
      ownerAddress: 'df1qowner',
      amountFrom: '100',
      amountToFill: '100',
      orderPrice: '0.0001',
      amountToFillInToAsset: '0.01',
      height: 100,
      expireHeight: 2980,
      expired: false,
    };

    const { store } = renderPage({
      icxEnabled: true,
      statusSource: 'governance',
      availableTokens: ['DFI', 'DUSD'],
      orders: [openOrder],
    });

    // 1. CreateOrderModal
    fireEvent.click(screen.getByTestId('icx-create-order-btn'));
    expect(screen.getByTestId('icx-create-order-submit')).toBeInTheDocument();
    act(() => {
      store.dispatch(icxActionSuccess('tx-icx-order-1'));
    });
    expect(
      screen.queryByTestId('icx-create-order-submit')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('icx-create-order-close')).toBeInTheDocument();
    expect(screen.getByTestId('icx-amount-input')).toBeDisabled();
    fireEvent.click(screen.getByTestId('icx-create-order-close'));

    // 2. MakeOfferModal
    fireEvent.click(screen.getByTestId(`icx-make-offer-btn-${openOrder.txId}`));
    expect(screen.getByTestId('icx-make-offer-submit')).toBeInTheDocument();
    act(() => {
      store.dispatch(icxActionSuccess('tx-icx-offer-1'));
    });
    expect(
      screen.queryByTestId('icx-make-offer-submit')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('icx-make-offer-close')).toBeInTheDocument();
  });
});
