import React from 'react';
import MasterNodeDetailPage from '../components/MasterNodeDetailPage';
import type { match } from '../../../utils/routerCompat';
import { Provider } from 'react-redux';
import store from '../../../app/rootStore';
import { shallow } from 'enzyme';
import { history } from '../../../utils/testUtils/routeComponentProps';
import type { Location } from 'history';
const path = `/route/:hash`;
const match: match<{ hash: string }> = {
  isExact: false,
  path,
  url: path.replace(':hash', '1'),
  params: { hash: '1' },
};
const location: Location = {
  pathname: match.url,
  search: '',
  hash: '',
  state: null,
  key: 'default',
};
delete (location as any).key;
const updatedLocation = Object.assign({}, location);
const updatedHistory = Object.assign({}, history, {
  location: updatedLocation,
});

describe('Master Node Detail Page', () => {
  it('should check for snapshot', () => {
    const props = {
      masternodes: [],
      resignMasterNode: () => {},
      isMasterNodeResigning: true,
      resignedMasterNodeData: 'resignedMasterNodeData',
      isErrorResigningMasterNode: 'isErrorResigningMasterNode',
    };
    const wrapper = shallow(
      <Provider store={store}>
        <MasterNodeDetailPage
          match={match}
          {...props}
          history={updatedHistory}
          location={updatedLocation}
        />
      </Provider>
    );
    expect(wrapper).toMatchSnapshot();
  });
});
