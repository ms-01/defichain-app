import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { unstable_HistoryRouter as HistoryRouter } from 'react-router-dom';
import App from './app/App';
import store from './app/rootStore';
import { history } from './utils/history';

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(
    <HistoryRouter history={history as any}>
      <Provider store={store}>
        <App />
      </Provider>
    </HistoryRouter>
  );
}
