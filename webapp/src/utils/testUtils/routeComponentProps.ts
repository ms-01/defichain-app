import { createMemoryHistory, Location } from 'history';
import type { match } from '../routerCompat';
const baseHistory = createMemoryHistory();
const history = Object.assign(baseHistory, {
  goBack: () => baseHistory.back(),
});
const path = `/route/:id`;
const match: match<{ id: string }> = {
  isExact: false,
  path,
  url: path.replace(':id', '1'),
  params: { id: '1' },
};

const location: Location = {
  pathname: match.url,
  search: '',
  hash: '',
  state: null,
  key: 'default',
};
delete (history.location as any).key;
delete (location as any).key;

export { history, match, location };
