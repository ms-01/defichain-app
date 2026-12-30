import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  i18nReducer,
  loadTranslations,
  setLocale,
  syncTranslationWithStore,
} from '../../../utils/i18n';
import en from '../../../translations/languages/en.json';
import de from '../../../translations/languages/de.json';
import governanceReducer, {
  fetchProposalsSuccess,
  fetchProposalsFailure,
  initialState as govInitialState,
} from '../reducer';
import { parseGovProposal } from '../service';
import GovernancePage from '../index';
import VoteConfirmModal from '../components/VoteConfirmModal';

const makeProposal = (overrides: Record<string, any> = {}) =>
  parseGovProposal({
    proposalId: 'a'.repeat(64),
    title: 'Test CFP Proposal',
    status: 'Voting',
    type: 'CommunityFundProposal',
    amount: 5000,
    currentCycle: 1,
    totalCycles: 1,
    cycleEndHeight: 1200,
    ...overrides,
  });

const makeStore = (
  govOverrides: Partial<typeof govInitialState> = {},
  masternodes: any[] = [],
  locale = 'en'
) => {
  const store = configureStore({
    reducer: {
      governance: governanceReducer,
      masterNodes: (state = { masternodes }) => state,
      wallet: (state = { blockChainInfo: { chain: 'regtest' } }) => state,
      settings: (state = { appConfig: { unit: 'DFI' } }) => state,
      popover: (state = { updateAvailableBadge: false }) => state,
      i18n: i18nReducer,
    },
    preloadedState: {
      governance: {
        ...govInitialState,
        ...govOverrides,
      },
    },
  });
  syncTranslationWithStore(store);
  store.dispatch(loadTranslations({ en, de }));
  store.dispatch(setLocale(locale));
  return store;
};

const renderPage = (
  govOverrides: Partial<typeof govInitialState> = {},
  masternodes: any[] = [],
  locale = 'en'
) => {
  const store = makeStore(govOverrides, masternodes, locale);
  const view = render(
    <Provider store={store}>
      <HelmetProvider>
        <MemoryRouter>
          <GovernancePage />
        </MemoryRouter>
      </HelmetProvider>
    </Provider>
  );
  // GovernancePage dispatches fetchProposalsRequest() on mount; apply test state afterwards.
  act(() => {
    if (govOverrides.proposalsLoadError) {
      store.dispatch(fetchProposalsFailure(govOverrides.proposalsLoadError));
    } else if (govOverrides.proposals) {
      store.dispatch(fetchProposalsSuccess(govOverrides.proposals));
    }
  });
  return view;
};

describe('GovernancePage', () => {
  beforeEach(() => {
    setLocale('en');
  });

  it('has matching EN and DE translation keys for governance', () => {
    const enGov = (en.containers as any).governance;
    const deGov = (de.containers as any).governance;
    expect(enGov).toBeTruthy();
    expect(deGov).toBeTruthy();
    expect(Object.keys(deGov).sort()).toEqual(Object.keys(enGov).sort());
  });

  it('renders loading spinner while proposals are fetching', () => {
    renderPage({ isLoadingProposals: true });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('renders error alert when loading proposals fails', () => {
    renderPage({
      isLoadingProposals: false,
      proposalsLoadError: 'RPC connection failed',
    });
    expect(screen.getByText(/RPC connection failed/i)).toBeInTheDocument();
  });

  it('renders proposals and filters by type CFP / DFIP', () => {
    const cfp = makeProposal({
      proposalId: '1'.repeat(64),
      title: 'Community Grant Alpha',
      type: 'CommunityFundProposal',
      status: 'Voting',
    });
    const dfip = makeProposal({
      proposalId: '2'.repeat(64),
      title: 'Protocol Improvement Beta',
      type: 'DevelopmentFundProposal',
      status: 'Completed',
    });

    renderPage({
      isLoadingProposals: false,
      isProposalsLoaded: true,
      proposals: [cfp, dfip],
    });

    expect(screen.getByText('Community Grant Alpha')).toBeInTheDocument();
    expect(screen.getByText('Protocol Improvement Beta')).toBeInTheDocument();

    // Filter to Completed
    fireEvent.click(screen.getByRole('button', { name: /completed/i }));
    expect(screen.queryByText('Community Grant Alpha')).not.toBeInTheDocument();
    expect(screen.getByText('Protocol Improvement Beta')).toBeInTheDocument();
  });

  it('renders read-only state gracefully when wallet has no enabled masternodes', () => {
    const cfp = makeProposal({ title: 'Read Only Proposal' });
    renderPage(
      {
        isLoadingProposals: false,
        isProposalsLoaded: true,
        proposals: [cfp],
      },
      []
    );
    expect(screen.getByText('Read Only Proposal')).toBeInTheDocument();
  });

  it('disables masternodes with 0 minted blocks in VoteConfirmModal and explains node rejection (Minor #1)', () => {
    const cfp = makeProposal({
      proposalId: '3'.repeat(64),
      title: 'Minted Blocks Check',
      status: 'Voting',
    });
    const store = makeStore({}, [], 'en');
    render(
      <Provider store={store}>
        <VoteConfirmModal
          isOpen={true}
          proposal={cfp}
          eligibleMasternodes={[
            {
              hash: 'a'.repeat(64),
              ownerAuthAddress: 'dOwner1',
              operatorAuthAddress: 'dOp1',
              mintedBlocks: 0,
              hasMintedBlocks: false,
              state: 'ENABLED',
            },
            {
              hash: 'b'.repeat(64),
              ownerAuthAddress: 'dOwner2',
              operatorAuthAddress: 'dOp2',
              mintedBlocks: 5,
              hasMintedBlocks: true,
              state: 'ENABLED',
            },
          ]}
          isSubmitting={false}
          voteResults={[]}
          voteError=''
          onClose={() => {}}
          onSubmitVote={() => {}}
        />
      </Provider>
    );

    const unmintedCheckbox = document.getElementById(
      `gov-mn-${'a'.repeat(64)}`
    ) as HTMLInputElement;
    const mintedCheckbox = document.getElementById(
      `gov-mn-${'b'.repeat(64)}`
    ) as HTMLInputElement;

    expect(unmintedCheckbox).not.toBeChecked();
    expect(unmintedCheckbox).toBeDisabled();
    expect(mintedCheckbox).toBeChecked();
    expect(mintedCheckbox).not.toBeDisabled();
    expect(screen.getByTestId('gov-unminted-warning')).toHaveTextContent(
      /rejects votes until at least one block/i
    );
  });
});
