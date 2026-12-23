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
});
