import React from 'react';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { TabContent } from 'reactstrap';
import MasternodesList from '../components/MasterNodesList';
import { ALL, MINE } from '../../../constants';
import { MasterNodeObject } from '../masterNodeInterface';
import testData from './testData.json';

function renderMasternodesList({
  isLoadingMasternodes,
  isMasternodesLoaded,
  enabledMasternodes = [],
  activeTab = ALL,
  searchQuery = '',
}: {
  isLoadingMasternodes: boolean;
  isMasternodesLoaded: boolean;
  enabledMasternodes?: MasterNodeObject[];
  activeTab?: string;
  searchQuery?: string;
}) {
  const store = configureStore({
    reducer: (state = {}) => state,
    preloadedState: {
      masterNodes: {
        isLoadingMasternodes,
        isMasternodesLoaded,
      },
    },
  });

  return render(
    <Provider store={store}>
      <MemoryRouter>
        <TabContent activeTab={activeTab}>
          <MasternodesList
            searchQuery={searchQuery}
            enabledMasternodes={enabledMasternodes}
          />
        </TabContent>
      </MemoryRouter>
    </Provider>
  );
}

describe('MasterNodesList loading and empty states', () => {
  it('shows a loading indicator instead of empty state while the fetch is in flight', () => {
    renderMasternodesList({
      isLoadingMasternodes: true,
      isMasternodesLoaded: false,
    });

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(
      screen.getByText('Loading...', { selector: 'span:not(.visually-hidden)' })
    ).toBeInTheDocument();
    expect(
      screen.queryByText('No masternodes available')
    ).not.toBeInTheDocument();
  });

  it('shows a loading indicator before the initial fetch is dispatched', () => {
    renderMasternodesList({
      isLoadingMasternodes: false,
      isMasternodesLoaded: false,
    });

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(
      screen.getByText('Loading...', { selector: 'span:not(.visually-hidden)' })
    ).toBeInTheDocument();
    expect(
      screen.queryByText('No masternodes available')
    ).not.toBeInTheDocument();
  });

  it('shows empty state after fetch completes with no masternodes', () => {
    renderMasternodesList({
      isLoadingMasternodes: false,
      isMasternodesLoaded: true,
    });

    expect(screen.getByText('No masternodes available')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
  });

  it('renders masternode rows synchronously without flashing empty state and shows masternodes pagination', () => {
    const sample = testData.fetchMasternodesSuccess[0] as MasterNodeObject;

    renderMasternodesList({
      isLoadingMasternodes: false,
      isMasternodesLoaded: true,
      enabledMasternodes: [sample],
    });

    expect(screen.getByText(sample.ownerAuthAddress)).toBeInTheDocument();
    expect(screen.getByText(sample.operatorAuthAddress)).toBeInTheDocument();
    expect(screen.getByText(/1 – 1 of 1 masternodes/i)).toBeInTheDocument();
    expect(
      screen.queryByText('No masternodes available')
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('scopes the loading and empty cards inside the ALL tab pane', () => {
    const { container } = renderMasternodesList({
      isLoadingMasternodes: false,
      isMasternodesLoaded: true,
      activeTab: MINE,
    });

    const tabPane = container.querySelector('.tab-pane');
    expect(tabPane).not.toBeNull();
    expect(tabPane).not.toHaveClass('active');
  });
});
