import React from 'react';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import { PACKAGE_VERSION } from '../../../constants';
import Sidebar from '../index';

vi.mock('../../../worker/schedular', () => ({
  updateBalanceScheduler: () => () => {},
}));

vi.mock('../../SyncStatus', () => ({
  default: () => <div data-testid='sync-status' />,
}));

function renderSidebar(nodeVersion: string) {
  const store = configureStore({
    reducer: (state = {}) => state,
    preloadedState: {
      app: { nodeVersion },
      i18n: { locale: 'en' },
      wallet: {
        walletBalance: '0',
        blockChainInfo: { chain: 'main' },
        isWalletUnlocked: false,
        isWalletCreatedFlag: false,
        isWalletEncrypted: false,
      },
      settings: { appConfig: { unit: 'DFI' } },
      popover: { isOpen: false },
      swap: {
        isLoadingRemovePoolLiquidity: false,
        isLoadingAddPoolLiquidity: false,
        isLoadingPoolSwap: false,
      },
      masterNodes: { myMasternodes: [] },
    },
  });

  return render(
    <Provider store={store}>
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    </Provider>
  );
}

describe('Sidebar version display', () => {
  it('displays both the app version and connected node version when available', () => {
    renderSidebar('4.2.5');
    expect(screen.getByText(PACKAGE_VERSION)).toBeInTheDocument();
    expect(screen.getByText('Node 4.2.5')).toBeInTheDocument();
  });

  it('displays only the app version when nodeVersion is empty', () => {
    renderSidebar('');
    expect(screen.getByText(PACKAGE_VERSION)).toBeInTheDocument();
    expect(screen.queryByText(/^Node /)).not.toBeInTheDocument();
  });
});
