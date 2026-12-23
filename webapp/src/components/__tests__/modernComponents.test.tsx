import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import EllipsisText from '../EllipsisText';
import Loader from '../Loader';
import TokenAvatar from '../TokenAvatar';
import {
  I18n,
  i18nReducer,
  loadTranslations,
  setLocale,
  syncTranslationWithStore,
} from '../../utils/i18n';
import { CustomInput, InputGroupAddon } from '../BootstrapCompat';

describe('Modern React 18 / Testing Library components', () => {
  it('renders EllipsisText truncated with title', () => {
    render(<EllipsisText text='0123456789abcdef' length={10} />);
    const el = screen.getByTitle('0123456789abcdef');
    expect(el).toHaveTextContent('0123456...');
  });

  it('renders EllipsisText untruncated when short', () => {
    render(<EllipsisText text='BTC-DFI' length={20} />);
    expect(screen.getByText('BTC-DFI')).toBeInTheDocument();
  });

  it('renders Loader spinner with status role', () => {
    render(<Loader size={32} />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-label', 'Loading');
  });

  it('renders TokenAvatar initials badge when no icon exists', () => {
    render(<TokenAvatar symbol='BTC-DFI' size='24px' />);
    expect(screen.getByRole('img', { name: 'BTC-DFI' })).toHaveTextContent('BD');
  });

  it('renders BootstrapCompat CustomInput switch and InputGroupAddon', () => {
    render(
      <div>
        <InputGroupAddon addonType='append'>
          <span>DFI</span>
        </InputGroupAddon>
        <CustomInput id='test-switch' type='switch' label='Launch at login' />
      </div>
    );
    expect(screen.getByText('DFI')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Launch at login' })).toBeInTheDocument();
  });

  it('translates strings and interpolations with local i18n adapter', () => {
    let state = i18nReducer(
      undefined,
      loadTranslations({ en: { hello: { world: 'Hello %{name}!' } } })
    );
    state = i18nReducer(state, setLocale('en'));
    syncTranslationWithStore({ getState: () => ({ i18n: state }) });
    expect(state.locale).toBe('en');
    expect(I18n.t('hello.world', { name: 'DeFiChain' })).toBe('Hello DeFiChain!');
    expect(I18n.t('missing.key')).toBe('missing.key');
  });
});
