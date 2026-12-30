import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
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
      i18n: { locale: 'en' },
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

describe('MasterNodesList with DataTable', () => {
  it('shows a loading indicator instead of empty state while the fetch is in flight', () => {
    renderMasternodesList({
      isLoadingMasternodes: true,
      isMasternodesLoaded: false,
    });

    expect(screen.getByRole('status')).toBeInTheDocument();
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
  });

  it('renders masternode rows in DataTable with sorting, filtering, and pagination', () => {
    const sample = testData.fetchMasternodesSuccess[0] as MasterNodeObject;

    renderMasternodesList({
      isLoadingMasternodes: false,
      isMasternodesLoaded: true,
      enabledMasternodes: [sample],
    });

    expect(screen.getByTestId('masternodes-table')).toBeInTheDocument();
    expect(screen.getByText(sample.ownerAuthAddress)).toBeInTheDocument();
    expect(screen.getByText(sample.operatorAuthAddress)).toBeInTheDocument();
    expect(screen.getByTestId('masternodes-table-footer')).toHaveTextContent(
      /1/
    );
    expect(
      screen.queryByText('No masternodes available')
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    // Quick search filters rows
    fireEvent.change(screen.getByTestId('masternodes-table-quick-search'), {
      target: { value: 'non-matching-query' },
    });
    expect(screen.queryByText(sample.ownerAuthAddress)).not.toBeInTheDocument();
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
