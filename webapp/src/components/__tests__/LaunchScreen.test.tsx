import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import LaunchScreen from '../LaunchScreen';

describe('LaunchScreen', () => {
  it('shows startup/rewind guidance while loading without error', () => {
    render(<LaunchScreen isLoading />);
    expect(
      screen.getByText(/Starting or rewinding node/i)
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renders error alert card with Retry button when nodeError is provided', () => {
    const onRetry = vi.fn();
    render(
      <LaunchScreen
        message='Another DeFiChain node is already running (port 8555).'
        onRetry={onRetry}
      />
    );
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Could not start DeFiChain node');
    expect(alert).toHaveTextContent('port 8555');
    expect(alert).toHaveTextContent(/Open debug\.log/i);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('shows waiting explanation, detail, and block height while closing during rewind', () => {
    render(
      <LaunchScreen
        isAppClosing
        shutdownStatus={{
          phase: 'waiting_for_rpc',
          detail: 'Rewinding blocks...',
          blockHeight: 5432100,
        }}
      />
    );
    expect(
      screen.getByText(/Waiting for the node to finish loading or rewinding/i)
    ).toBeInTheDocument();
    expect(screen.getByText('Rewinding blocks...')).toBeInTheDocument();
    expect(screen.getByText(/Block height:\s*5[,.]?432[,.]?100/)).toBeInTheDocument();
  });

  it('shows stopping message once RPC stop is accepted', () => {
    render(
      <LaunchScreen
        isAppClosing
        shutdownStatus={{
          phase: 'stopping',
          detail: 'Shutting down node cleanly...',
        }}
      />
    );
    expect(
      screen.getByText(/Stop command accepted/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText('Shutting down node cleanly...')
    ).toBeInTheDocument();
  });
});
