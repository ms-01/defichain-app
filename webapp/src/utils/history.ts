import { createBrowserHistory } from 'history';

const baseHistory = createBrowserHistory();

export const history = Object.assign(baseHistory, {
  goBack: () => baseHistory.back(),
});
