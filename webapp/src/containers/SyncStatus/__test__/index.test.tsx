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
}) => {
  const preloadedState = {
    i18n: { locale: 'en' },
    syncstatus: {
      syncedPercentage: 0,
      latestSyncedBlock: overrides.latestSyncedBlock ?? 0,
      latestBlock: overrides.latestBlock ?? 0,
      isLoading: overrides.isLoading ?? false,
      peers: 8,
      isPeersLoading: overrides.isPeersLoading ?? false,
    },
    wallet: { blockChainInfo: {} },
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

  it('shows synchronized when not restarting and latestSyncedBlock >= latestBlock > 0', () => {
    renderSyncStatus({
      isRestart: false,
      isLoading: false,
      isPeersLoading: false,
      latestSyncedBlock: 1000,
      latestBlock: 1000,
    });

    expect(
      screen.getByText(/components\.syncStatus\.synchronized/)
    ).toBeInTheDocument();
  });
});
