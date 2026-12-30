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
import auctionsReducer, {
  fetchAuctionsFailure,
  fetchAuctionsSuccess,
  initialState as auctionsInitialState,
  placeAuctionBidSuccess,
} from '../reducer';
import { parseAuctionHistoryItem, parseAuctionItem } from '../service';
import AuctionsPage from '../index';

const collectKeys = (obj: Record<string, any>, prefix = ''): string[] =>
  Object.entries(obj).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === 'object' && !Array.isArray(v)
      ? collectKeys(v, key)
      : [key];
  });

const makeStore = (
  overrides: Partial<typeof auctionsInitialState> = {},
  locale = 'en'
) => {
  const store = configureStore({
    reducer: {
      auctions: auctionsReducer,
      wallet: (state = { blockChainInfo: { chain: 'regtest' } }) => state,
      settings: (state = { appConfig: { unit: 'DFI' } }) => state,
      popover: (state = { updateAvailableBadge: false }) => state,
      i18n: i18nReducer,
    },
    preloadedState: {
      auctions: {
        ...auctionsInitialState,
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
  overrides: Partial<typeof auctionsInitialState> = {},
  locale = 'en'
) => {
  const store = makeStore(overrides, locale);
  const view = render(
    <Provider store={store}>
      <HelmetProvider>
        <MemoryRouter>
          <AuctionsPage />
        </MemoryRouter>
      </HelmetProvider>
    </Provider>
  );
  act(() => {
    if (overrides.auctionsLoadError) {
      store.dispatch(fetchAuctionsFailure(overrides.auctionsLoadError));
    } else if (!overrides.isLoadingAuctions) {
      store.dispatch(
        fetchAuctionsSuccess({
          auctions: overrides.auctions || [],
          history: overrides.history || [],
          historyUnavailableReason: overrides.historyUnavailableReason || '',
          currentBlockHeight: overrides.currentBlockHeight || 0,
          tokenBalances: overrides.tokenBalances || {},
        })
      );
    }
  });
  return { ...view, store };
};

describe('AuctionsPage', () => {
  beforeEach(() => {
    setLocale('en');
  });

  it('has matching EN and DE translation keys for auctions', () => {
    const enKeys = collectKeys((en.containers as any).auctions).sort();
    const deKeys = collectKeys((de.containers as any).auctions).sort();
    expect(enKeys.length).toBeGreaterThan(20);
    expect(deKeys).toEqual(enKeys);
    expect((en.containers as any).sideBar.auctions).toBeTruthy();
    expect((de.containers as any).sideBar.auctions).toBeTruthy();
  });

  it('renders loading spinner and error states', () => {
    renderPage({ isLoadingAuctions: true });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('renders error alert on RPC failure', () => {
    renderPage({ auctionsLoadError: 'Auctions RPC down' });
    expect(screen.getByTestId('auctions-error-alert')).toHaveTextContent(
      'Auctions RPC down'
    );
  });

  it('renders active auction batches, opens bid modal, and validates minimum bid', () => {
    const vaultId = 'a'.repeat(64);
    const auction = parseAuctionItem({
      vaultId,
      loanSchemeId: 'MIN150',
      ownerAddress: 'dOwner',
      state: 'inLiquidation',
      liquidationHeight: 2050,
      batchCount: 1,
      liquidationPenalty: 5,
      batches: [
        {
          index: 0,
          collaterals: ['100.00000000@DFI'],
          loan: '200.00000000@DUSD',
        },
      ],
    });

    renderPage({
      auctions: [auction],
      currentBlockHeight: 2000,
      tokenBalances: { DUSD: '500.00000000' },
      historyUnavailableReason: '-acindex is needed',
    });

    expect(
      screen.getByTestId(`auctions-table-row-${vaultId}-0`)
    ).toHaveTextContent('210.00000000 DUSD');

    fireEvent.click(screen.getByTestId(`auction-bid-btn-${vaultId}-0`));
    const amountInput = screen.getByTestId('auction-bid-amount');
    expect(amountInput).toHaveValue(210);

    // Lowering below min should display validation error and disable submit
    fireEvent.change(amountInput, { target: { value: '150' } });
    expect(screen.getByTestId('auction-bid-below-min')).toBeInTheDocument();
    expect(screen.getByTestId('auction-bid-submit')).toBeDisabled();

    // Clicking MIN restores valid minimum bid
    fireEvent.click(screen.getByTestId('auction-bid-min-btn'));
    expect(screen.getByTestId('auction-bid-submit')).not.toBeDisabled();
  });

  it('switches to history tab and displays -acindex info alert when unavailable', () => {
    renderPage({
      historyUnavailableReason: '-acindex is needed for auction history',
    });
    fireEvent.click(screen.getByTestId('auctions-tab-history'));
    expect(
      screen.getByTestId('auctions-history-unavailable')
    ).toBeInTheDocument();
  });

  it('filters active auctions by loan token and search, renders badges, and submits a valid bid', () => {
    const owned = new Set(['dMine']);
    const vaultDusd = 'b'.repeat(64);
    const vaultTsla = 'c'.repeat(64);
    const a1 = parseAuctionItem(
      {
        vaultId: vaultDusd,
        loanSchemeId: 'MIN150',
        ownerAddress: 'dMine',
        state: 'inLiquidation',
        liquidationHeight: 2040,
        liquidationPenalty: 5,
        batches: [
          {
            index: 0,
            collaterals: ['100.00000000@DFI'],
            loan: '200.00000000@DUSD',
            highestBid: { owner: 'dMine', amount: '210.00000000@DUSD' },
          },
        ],
      },
      owned
    );
    const a2 = parseAuctionItem(
      {
        vaultId: vaultTsla,
        loanSchemeId: 'MIN200',
        ownerAddress: 'dOther',
        state: 'inLiquidation',
        liquidationHeight: 2080,
        liquidationPenalty: 5,
        batches: [
          {
            index: 0,
            collaterals: ['1.00000000@BTC'],
            loan: '10.00000000@TSLA',
          },
        ],
      },
      owned
    );
    const histItem = parseAuctionHistoryItem({
      winner: 'dMine',
      blockHeight: 1995,
      vaultId: 'd'.repeat(64),
      batchIndex: 0,
      auctionBid: '220.00000000@DUSD',
      auctionWon: ['110.00000000@DFI'],
    });

    const { store } = renderPage({
      auctions: [a1, a2],
      history: [histItem],
      currentBlockHeight: 2000,
      tokenBalances: { DUSD: '500.00000000', TSLA: '20.00000000' },
    });

    expect(screen.getByText('Your Vault')).toBeInTheDocument();
    expect(screen.getByText('Your Bid')).toBeInTheDocument();

    // Open column filters and filter by loan token TSLA
    fireEvent.click(screen.getByTestId('auctions-table-toggle-filters'));
    fireEvent.change(screen.getByTestId('auctions-table-filter-loan'), {
      target: { value: 'TSLA' },
    });
    expect(
      screen.queryByTestId(`auctions-table-row-${vaultDusd}-0`)
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId(`auctions-table-row-${vaultTsla}-0`)
    ).toBeInTheDocument();

    // Open bid modal, edit amount, verify background refresh does not overwrite input, then submit
    fireEvent.click(screen.getByTestId(`auction-bid-btn-${vaultTsla}-0`));
    const bidInput = screen.getByTestId('auction-bid-amount');
    fireEvent.change(bidInput, { target: { value: '12.5' } });
    act(() => {
      store.dispatch(
        fetchAuctionsSuccess({
          auctions: [a1, a2],
          history: [histItem],
          historyUnavailableReason: '',
          currentBlockHeight: 2001,
          tokenBalances: { DUSD: '500.00000000', TSLA: '20.00000000' },
        })
      );
    });
    expect(screen.getByTestId('auction-bid-amount')).toHaveValue(12.5);
    fireEvent.click(screen.getByTestId('auction-bid-submit'));
    expect(store.getState().auctions.isSubmittingBid).toBe(true);

    // Switch to History tab and confirm won auction renders in DataTable
    fireEvent.click(screen.getByText('Cancel'));
    fireEvent.click(screen.getByTestId('auctions-tab-history'));
    expect(screen.getByText('220.00 DUSD')).toBeInTheDocument();
    expect(screen.getByText('110.00 DFI')).toBeInTheDocument();
  });

  it('renders German translations when locale is de', () => {
    renderPage({ auctions: [] }, 'de');
    expect(screen.getByText('Auktionen')).toBeInTheDocument();
    expect(
      screen.getByText('Aktuell gibt es keine laufenden Liquidationsauktionen.')
    ).toBeInTheDocument();
  });

  it('prevents double submission in BidAuctionModal once bidTxId is present (V1)', () => {
    const vaultId = 'e'.repeat(64);
    const auction = parseAuctionItem({
      vaultId,
      loanSchemeId: 'MIN150',
      ownerAddress: 'dOwner',
      state: 'inLiquidation',
      liquidationHeight: 2050,
      batchCount: 1,
      liquidationPenalty: 5,
      batches: [
        {
          index: 0,
          collaterals: ['100.00000000@DFI'],
          loan: '200.00000000@DUSD',
        },
      ],
    });

    const { store } = renderPage({
      auctions: [auction],
      currentBlockHeight: 2000,
      tokenBalances: { DUSD: '500.00000000' },
    });

    fireEvent.click(screen.getByTestId(`auction-bid-btn-${vaultId}-0`));
    expect(screen.getByTestId('auction-bid-submit')).not.toBeDisabled();

    act(() => {
      store.dispatch(placeAuctionBidSuccess('tx-bid-1'));
    });

    expect(screen.getByTestId('auction-bid-success')).toHaveTextContent(
      'tx-bid-1'
    );
    expect(screen.queryByTestId('auction-bid-submit')).not.toBeInTheDocument();
    expect(screen.getByTestId('auction-bid-close')).toBeInTheDocument();
    expect(screen.getByTestId('auction-bid-amount')).toBeDisabled();
  });
});
