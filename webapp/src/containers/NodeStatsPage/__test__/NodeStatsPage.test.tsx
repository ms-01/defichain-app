import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { HelmetProvider } from 'react-helmet-async';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NodeStatsPage from '../index';
import { NodeStatsRpcClient } from '../types';
import {
  i18nReducer,
  loadTranslations,
  setLocale,
  syncTranslationWithStore,
} from '../../../utils/i18n';
import en from '../../../translations/languages/en.json';
import de from '../../../translations/languages/de.json';

const makeStore = ({
  locale = 'en',
  isRunning = true,
  isAppClosing = false,
  isRestart = false,
} = {}) => {
  const store = configureStore({
    reducer: {
      app: (state = { isRunning, isAppClosing }) => state,
      popover: (state = { isRestart }) => state,
      i18n: i18nReducer,
    },
  });
  syncTranslationWithStore(store);
  store.dispatch(loadTranslations({ en, de }));
  store.dispatch(setLocale(locale));
  return store;
};

const makeMockRpcClient = (): NodeStatsRpcClient => {
  let bytesRecv = 100_000;
  let bytesSent = 50_000;
  let ts = 1_700_000_000_000;
  return {
    getBlockChainInfo: vi.fn(async () => ({
      chain: 'main',
      blocks: 6564034,
      headers: 6564034,
      verificationprogress: 1,
      size_on_disk: 42 * 1024 * 1024 * 1024,
      pruned: false,
      bestblockhash: 'hash-6564034',
    })),
    getNetworkInfo: vi.fn(async () => ({
      version: 4020700,
      subversion: '/DeFiChain:4.2.7/',
      protocolversion: 70030,
      connections: 2,
    })),
    getNetTotals: vi.fn(async () => {
      bytesRecv += 20_480;
      bytesSent += 10_240;
      ts += 5000;
      return {
        totalbytesrecv: bytesRecv,
        totalbytessent: bytesSent,
        timemillis: ts,
      };
    }),
    getMempoolInfo: vi.fn(async () => ({
      size: 12,
      bytes: 4096,
      usage: 65536,
      maxmempool: 300_000_000,
      mempoolminfee: 0.00001,
    })),
    getRawPeerInfo: vi.fn(async () => [
      {
        id: 1,
        addr: '10.0.0.1:8555',
        subver: '/DeFiChain:4.2.7/',
        version: 70030,
        inbound: false,
        synced_blocks: 6564034,
        synced_headers: 6564034,
        pingtime: 0.032,
        bytesrecv: 120_000,
        bytessent: 60_000,
        conntime: Math.floor(Date.now() / 1000) - 3600,
      },
      {
        id: 2,
        addr: '10.0.0.2:8555',
        subver: '/DeFiChain:4.2.5/',
        version: 70029,
        inbound: true,
        synced_blocks: 6564000,
        synced_headers: 6564000,
        pingtime: 0.068,
        bytesrecv: 40_000,
        bytessent: 20_000,
        conntime: Math.floor(Date.now() / 1000) - 600,
      },
    ]),
    getBlockHash: vi.fn(async (h: number) => `hash-${h}`),
    getBlockSummary: vi.fn(async (hash: string) => {
      const h = Number(hash.replace('hash-', ''));
      return {
        height: h,
        hash,
        time: 1700000000 + (h - 6564000) * 30,
        size: 8192,
        nTx: 14,
      };
    }),
  };
};

describe('NodeStatsPage component', () => {
  afterEach(() => {
    setLocale('en');
    vi.restoreAllMocks();
  });

  it('renders KPI cards, peer version distribution, peers table, and recent blocks charts in EN and DE', async () => {
    const client = makeMockRpcClient();
    const store = makeStore({ locale: 'en' });

    const { unmount } = render(
      <Provider store={store}>
        <HelmetProvider>
          <NodeStatsPage rpcClientFactory={() => client} pollIntervalMs={60_000} />
        </HelmetProvider>
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('kpi-chain')).toHaveTextContent('6,564,034');
    });

    expect(screen.getByTestId('kpi-peers')).toHaveTextContent('2');
    expect(screen.getByTestId('kpi-mempool')).toHaveTextContent('12 tx');
    expect(screen.getByTestId('peer-version-distribution')).toHaveTextContent(
      'v4.2.7'
    );
    expect(screen.getByTestId('peer-version-distribution')).toHaveTextContent(
      'v4.2.5'
    );
    expect(screen.getByTestId('active-peers-table')).toHaveTextContent(
      '10.0.0.1:8555'
    );
    expect(screen.getByTestId('active-peers-table')).toHaveTextContent('v4.2.7');
    expect(screen.getByTestId('active-peers-table')).toHaveTextContent('v4.2.5');

    // Switch to Recent Blocks tab and verify SVG charts render
    fireEvent.click(screen.getByTestId('nodestats-tab-blocks'));
    expect(screen.getByTestId('chart-block-time')).toBeInTheDocument();
    expect(screen.getByTestId('chart-block-size')).toBeInTheDocument();
    expect(screen.getByTestId('chart-block-tx')).toBeInTheDocument();

    unmount();

    // Verify German locale
    const deStore = makeStore({ locale: 'de' });
    const deClient = makeMockRpcClient();
    render(
      <Provider store={deStore}>
        <HelmetProvider>
          <NodeStatsPage
            rpcClientFactory={() => deClient}
            pollIntervalMs={60_000}
          />
        </HelmetProvider>
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Node- & Netzwerkstatistiken')).toBeInTheDocument();
    });
    expect(screen.getByText('Peer-Versionen')).toBeInTheDocument();
    expect(screen.getByText('Aktive Peers (2)')).toBeInTheDocument();
  });

  it('does not issue any RPC polls when node is not running or app is closing', async () => {
    const client = makeMockRpcClient();
    const store = makeStore({ isRunning: false });

    render(
      <Provider store={store}>
        <HelmetProvider>
          <NodeStatsPage rpcClientFactory={() => client} pollIntervalMs={100} />
        </HelmetProvider>
      </Provider>
    );

    expect(screen.getByTestId('nodestats-node-inactive')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 150));
    expect(client.getBlockChainInfo).not.toHaveBeenCalled();
  });

  it('stops polling cleanly when paused or unmounted (zero background side effects)', async () => {
    const client = makeMockRpcClient();
    const store = makeStore({ isRunning: true });

    const { unmount } = render(
      <Provider store={store}>
        <HelmetProvider>
          <NodeStatsPage rpcClientFactory={() => client} pollIntervalMs={80} />
        </HelmetProvider>
      </Provider>
    );

    await waitFor(() => {
      expect(client.getBlockChainInfo).toHaveBeenCalledTimes(1);
    });

    // Pause polling
    fireEvent.click(screen.getByTestId('nodestats-toggle-pause'));
    expect(screen.getByTestId('nodestats-status')).toHaveTextContent('Paused');
    const callsAtPause = vi.mocked(client.getBlockChainInfo).mock.calls.length;
    await new Promise((r) => setTimeout(r, 200));
    expect(client.getBlockChainInfo).toHaveBeenCalledTimes(callsAtPause);

    // Resume and then immediately unmount -> no extra polls after unmount
    fireEvent.click(screen.getByTestId('nodestats-toggle-pause'));
    unmount();
    const callsAtUnmount = vi.mocked(client.getBlockChainInfo).mock.calls.length;
    await new Promise((r) => setTimeout(r, 200));
    expect(client.getBlockChainInfo).toHaveBeenCalledTimes(callsAtUnmount);
  });
});
