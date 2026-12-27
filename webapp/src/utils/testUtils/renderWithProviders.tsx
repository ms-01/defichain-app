import React from 'react';
import { render, RenderOptions, RenderResult } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import defaultStore from '../../app/rootStore';

interface ExtendedRenderOptions extends Omit<RenderOptions, 'wrapper'> {
  route?: string;
  store?: typeof defaultStore;
}

/**
 * Shared React Testing Library helper for incremental migration away from Enzyme.
 */
export function renderWithProviders(
  ui: React.ReactElement,
  { route = '/', store = defaultStore, ...options }: ExtendedRenderOptions = {}
): RenderResult & { store: typeof defaultStore } {
  const Wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <HelmetProvider>
      <Provider store={store}>
        <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
      </Provider>
    </HelmetProvider>
  );
  return { store, ...render(ui, { wrapper: Wrapper, ...options }) };
}

export * from '@testing-library/react';
