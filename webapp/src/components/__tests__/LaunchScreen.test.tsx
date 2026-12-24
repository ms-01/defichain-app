import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import LaunchScreen from '../LaunchScreen';
import en from '../../translations/languages/en.json';
import de from '../../translations/languages/de.json';

describe('LaunchScreen', () => {
  it('shows startup/rewind guidance while loading without error', () => {
    render(<LaunchScreen isLoading />);
    expect(
      screen.getByText(/Starting or rewinding node/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/2 hours or longer/i)).toBeInTheDocument();
    expect(screen.queryByText(/90 minutes/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows live rewind progress bar and counts while rewinding', () => {
    render(
      <LaunchScreen
        isLoading
        startupStatus={{
          phase: 'rewinding',
          blocksUndone: 35000,
          blockHeight: 5532133,
          targetHeight: 5432100,
        }}
      />
    );
    expect(screen.getByText(/Rewinding blocks:/i)).toBeInTheDocument();
    expect(screen.getByText(/35[,.]?000/)).toBeInTheDocument();
    expect(screen.getByText(/5[,.]?532[,.]?133/)).toBeInTheDocument();
    expect(screen.getByText(/5[,.]?432[,.]?100/)).toBeInTheDocument();
    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '26');
    expect(screen.getByText(/\(26%\)/)).toBeInTheDocument();
  });

  it('clamps rewind progress calculation when blockHeight is below targetHeight', () => {
    render(
      <LaunchScreen
        isLoading
        startupStatus={{
          phase: 'rewinding',
          blocksUndone: 1000,
          blockHeight: 5432000,
          targetHeight: 5432100,
        }}
      />
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '100'
    );
  });

  it('shows phase detail and block height for non-rewind startup phases', () => {
    render(
      <LaunchScreen
        isLoading
        startupStatus={{
          phase: 'loading',
          detail: 'Loading block index...',
          blockHeight: 5432100,
        }}
      />
    );
    expect(screen.getByText('Loading block index...')).toBeInTheDocument();
    expect(
      screen.getByText(/Block height:\s*5[,.]?432[,.]?100/)
    ).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('provides matching EN and DE translation keys for startup/rewind guidance', () => {
    expect(en.general.startingOrRewindingHint).toMatch(/2 hours or longer/i);
    expect(en.general.startingOrRewindingHint).toMatch(/slower disks/i);
    expect(de.general.startingOrRewindingHint).toMatch(/2 Stunden oder länger/i);
    expect(de.general.startingOrRewindingHint).toMatch(/langsameren Datenträgern/i);
    for (const key of ['startingOrRewindingHint', 'rewindProgress', 'blockHeight'] as const) {
      expect(en.general[key]).toBeTruthy();
      expect(de.general[key]).toBeTruthy();
    }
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

  it('replaces error card with loading hint when isLoading is true', () => {
    const onRetry = vi.fn();
    render(
      <LaunchScreen
        message='Previous startup error'
        isLoading
        onRetry={onRetry}
      />
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Starting or rewinding node/i)
    ).toBeInTheDocument();
  });

  it('ignores rapid double-click on Retry and resets latch after a new error', () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <LaunchScreen message='First error' onRetry={onRetry} />
    );
    const button = screen.getByRole('button', { name: 'Retry' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(<LaunchScreen message='Second error' onRetry={onRetry} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(2);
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
