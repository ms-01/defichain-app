import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { Provider } from 'react-redux';
import { unstable_HistoryRouter as HistoryRouter } from 'react-router-dom';
import App from './app/App';
import store from './app/rootStore';
import { history } from './utils/history';

ReactDOM.render(
  <HistoryRouter history={history as any}>
    <Provider store={store}>
      <App />
    </Provider>
  </HistoryRouter>,
  document.getElementById('root')
);
