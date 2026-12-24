import React from 'react';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import EchoConsole from '../ConsoleComponent';

function renderConsole(appNodeVersion: string, walletMapNodeVersion = '') {
  const store = configureStore({
    reducer: (state = {}) => state,
    preloadedState: {
      app: { nodeVersion: appNodeVersion },
      cli: { isLoading: false, result: '', isError: '', cliLog: {} },
      wallet: { walletMap: { nodeVersion: walletMapNodeVersion } },
    },
  });

  return render(
    <Provider store={store}>
      <EchoConsole />
    </Provider>
  );
}

describe('EchoConsole node version display', () => {
  it('displays the full prerelease node version string when reported', () => {
    renderConsole('4.2.7-beta9');
    expect(screen.getByText(/Node v4\.2\.7-beta9\b/)).toBeInTheDocument();
  });

  it('displays standard release node versions without a prerelease suffix', () => {
    renderConsole('4.2.7');
    const welcome = document.querySelector('.react-console-welcome');
    expect(welcome?.textContent).toContain('Node v4.2.7');
    expect(welcome?.textContent).not.toContain('Node v4.2.7-');
  });

  it('falls back to walletMap.nodeVersion when state.app.nodeVersion is empty', () => {
    renderConsole('', '4.2.7-beta9');
    expect(screen.getByText(/Node v4\.2\.7-beta9\b/)).toBeInTheDocument();
  });

  it('does not double the leading v prefix', () => {
    renderConsole('v4.2.7-beta9');
    const welcome = document.querySelector('.react-console-welcome');
    expect(welcome?.textContent).toContain('Node v4.2.7-beta9');
    expect(welcome?.textContent).not.toContain('Node vv');
  });
});
