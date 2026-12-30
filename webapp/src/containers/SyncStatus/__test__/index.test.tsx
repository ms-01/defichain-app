import React from 'react';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { vi } from 'vitest';
import SyncStatus from '../index';

vi.mock('../../../utils/i18n', () => ({
  I18n: {
    t: (key: string) => key,
  },
}));

vi.mock('../SnapshotIcon', () => ({
  default: () => null,
}));

vi.mock('../reducer', () => ({
  syncStatusRequest: () => ({ type: 'syncstatus/syncStatusRequest' }),
  syncStatusPeersRequest: () => ({ type: 'syncstatus/syncStatusPeersRequest' }),
}));

vi.mock('../../WalletPage/reducer', () => ({
  fetchInstantBalanceRequest: () => ({
    type: 'wallet/fetchInstantBalanceRequest',
  }),
  fetchPendingBalanceRequest: () => ({
    type: 'wallet/fetchPendingBalanceRequest',
  }),
}));

const renderSyncStatus = (overrides: {
  isRestart?: boolean;
  isLoading?: boolean;
  isPeersLoading?: boolean;
  latestBlock?: number;
  latestSyncedBlock?: number;
  peers?: number;
  chain?: string;
}) => {
  const preloadedState = {
    i18n: { locale: 'en' },
    syncstatus: {
      syncedPercentage: 0,
      latestSyncedBlock: overrides.latestSyncedBlock ?? 0,
      latestBlock: overrides.latestBlock ?? 0,
      isLoading: overrides.isLoading ?? false,
      peers: overrides.peers ?? 8,
      isPeersLoading: overrides.isPeersLoading ?? false,
    },
    wallet: { blockChainInfo: overrides.chain ? { chain: overrides.chain } : {} },
    popover: {
      isUpdateModalOpen: false,
      isUpdateStarted: false,
      updateAppInfo: {},
      isRestart: overrides.isRestart ?? false,
      isMinimized: false,
    },
  };

  const store = configureStore({
    reducer: (state = preloadedState) => state,
  });

  return render(
    <Provider store={store}>
      <SyncStatus />
    </Provider>
  );
};

describe('SyncStatus component', () => {
  it('shows preparing sync hint instead of synchronized when isRestart is true', () => {
    renderSyncStatus({
      isRestart: true,
      latestSyncedBlock: 1000,
      latestBlock: 1000,
    });

    expect(
      screen.getByText('components.syncStatus.preparingSync')
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/components\.syncStatus\.synchronized/)
    ).not.toBeInTheDocument();
  });

  it('shows preparing sync hint instead of synchronized when latestBlock is 0', () => {
    renderSyncStatus({
      isRestart: false,
      isLoading: false,
      isPeersLoading: false,
      latestSyncedBlock: 0,
      latestBlock: 0,
    });

    expect(
      screen.getByText('components.syncStatus.preparingSync')
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/components\.syncStatus\.synchronized/)
    ).not.toBeInTheDocument();
  });

  it('shows synchronized when not restarting and latestSyncedBlock >= latestBlock > 0 with peers', () => {
    renderSyncStatus({
      isRestart: false,
      isLoading: false,
      isPeersLoading: false,
      latestSyncedBlock: 1000,
      latestBlock: 1000,
      peers: 8,
    });

    expect(
      screen.getByText(/components\.syncStatus\.synchronized/)
    ).toBeInTheDocument();
  });

  it('does not show synchronized when connected to 0 peers on mainnet', () => {
    renderSyncStatus({
      isRestart: false,
      isLoading: false,
      isPeersLoading: false,
      latestSyncedBlock: 6564034,
      latestBlock: 6564034,
      peers: 0,
      chain: 'main',
    });

    expect(
      screen.getByText('components.syncStatus.lookingForPeers')
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/components\.syncStatus\.synchronized/)
    ).not.toBeInTheDocument();
  });

  it('allows synchronized with 0 peers on local regtest', () => {
    renderSyncStatus({
      isRestart: false,
      isLoading: false,
      isPeersLoading: false,
      latestSyncedBlock: 200,
      latestBlock: 200,
      peers: 0,
      chain: 'regtest',
    });

    expect(
      screen.getByText(/components\.syncStatus\.synchronized/)
    ).toBeInTheDocument();
  });
});
