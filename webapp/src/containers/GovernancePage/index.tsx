import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useDispatch, useSelector } from 'react-redux';
import {
  Alert,
  Badge,
  Button,
  ButtonGroup,
  Card,
  CardBody,
  Spinner,
} from 'reactstrap';
import { MdHowToVote, MdRefresh } from 'react-icons/md';
import Header from '../HeaderComponent';
import { I18n } from '../../utils/i18n';
import { getPageTitle } from '../../utils/utility';
import { RootState } from '../../app/rootTypes';
import { fetchMasternodesRequest } from '../MasternodesPage/reducer';
import {
  clearVoteFeedback,
  fetchProposalDetailRequest,
  fetchProposalsRequest,
  setStatusFilter,
  setTypeFilter,
  submitVoteRequest,
} from './reducer';
import {
  filterGovProposals,
  getEligibleVotingMasternodes,
  isSafeHttpUrl,
} from './service';
import {
  GovProposal,
  ProposalFilterStatus,
  ProposalFilterType,
  VoteDecision,
} from './interfaces';
import VoteConfirmModal from './components/VoteConfirmModal';
import styles from './governance.module.scss';

const STATUS_OPTIONS: ProposalFilterStatus[] = [
  'all',
  'Voting',
  'Completed',
  'Rejected',
];
const TYPE_OPTIONS: ProposalFilterType[] = ['all', 'CFP', 'DFIP'];

const getStatusBadgeColor = (status: string): string => {
  switch (status) {
    case 'Voting':
      return 'primary';
    case 'Completed':
      return 'success';
    case 'Rejected':
      return 'danger';
    default:
      return 'secondary';
  }
};

const GovernancePage: React.FC = () => {
  const dispatch = useDispatch();
  const {
    proposals,
    isLoadingProposals,
    proposalsLoadError,
    statusFilter,
    typeFilter,
    isSubmittingVote,
    voteResults,
    voteError,
  } = useSelector((state: RootState) => state.governance);
  const { masternodes } = useSelector((state: RootState) => state.masterNodes);

  const [activeProposal, setActiveProposal] = useState<GovProposal | null>(null);

  useEffect(() => {
    dispatch(fetchProposalsRequest());
    dispatch(fetchMasternodesRequest());
  }, [dispatch]);

  const eligibleMasternodes = useMemo(
    () => getEligibleVotingMasternodes(masternodes),
    [masternodes]
  );

  const filteredProposals = useMemo(
    () => filterGovProposals(proposals, statusFilter, typeFilter),
    [proposals, statusFilter, typeFilter]
  );

  const handleRefresh = () => {
    dispatch(fetchProposalsRequest());
    dispatch(fetchMasternodesRequest());
  };

  const handleOpenVoteModal = (proposal: GovProposal) => {
    dispatch(clearVoteFeedback());
    setActiveProposal(proposal);
  };

  const handleCloseVoteModal = () => {
    setActiveProposal(null);
    dispatch(clearVoteFeedback());
  };

  const handleSubmitVote = (
    proposalId: string,
    masternodeIds: string[],
    decision: VoteDecision
  ) => {
    dispatch(submitVoteRequest({ proposalId, masternodeIds, decision }));
  };

  return (
    <div className='main-wrapper'>
      <Helmet>
        <title>{getPageTitle(I18n.t('containers.governance.title'))}</title>
      </Helmet>
      <Header>
        <h1 className='d-flex align-items-center gap-2'>
          <MdHowToVote />
          {I18n.t('containers.governance.title')}
        </h1>
        <ButtonGroup>
          <Button
            color='link'
            size='sm'
            onClick={handleRefresh}
            disabled={isLoadingProposals}
            className='d-inline-flex align-items-center text-nowrap mr-3 mb-2'
            data-testid='gov-refresh-btn'
          >
            <MdRefresh className='mr-1 flex-shrink-0' />
            <span>{I18n.t('containers.governance.refresh')}</span>
          </Button>
        </ButtonGroup>
      </Header>

      <div className='content'>
        <section>
          {eligibleMasternodes.length === 0 && (
            <Alert color='info' data-testid='gov-readonly-banner'>
              {I18n.t('containers.governance.readOnlyBanner')}
            </Alert>
          )}

          <div className={styles.filterBar}>
            <div className={styles.filterGroup}>
              <ButtonGroup size='sm' data-testid='gov-status-filter'>
                {STATUS_OPTIONS.map((opt) => (
                  <Button
                    key={opt}
                    color={statusFilter === opt ? 'primary' : 'outline-secondary'}
                    active={statusFilter === opt}
                    onClick={() => dispatch(setStatusFilter(opt))}
                    data-testid={`gov-status-${opt.toLowerCase()}`}
                  >
                    {I18n.t(`containers.governance.filters.status.${opt}`)}
                  </Button>
                ))}
              </ButtonGroup>

              <ButtonGroup size='sm' data-testid='gov-type-filter'>
                {TYPE_OPTIONS.map((opt) => (
                  <Button
                    key={opt}
                    color={typeFilter === opt ? 'primary' : 'outline-secondary'}
                    active={typeFilter === opt}
                    onClick={() => dispatch(setTypeFilter(opt))}
                    data-testid={`gov-type-${opt.toLowerCase()}`}
                  >
                    {I18n.t(`containers.governance.filters.type.${opt}`)}
                  </Button>
                ))}
              </ButtonGroup>
            </div>
          </div>

          {proposalsLoadError && (
            <Alert color='danger' data-testid='gov-error-banner'>
              {proposalsLoadError}
            </Alert>
          )}

          {isLoadingProposals && (
            <div className='text-center py-5'>
              <Spinner color='primary' />
            </div>
          )}

          {!isLoadingProposals &&
            !proposalsLoadError &&
            filteredProposals.length === 0 && (
              <Card>
                <CardBody className='text-center py-4' data-testid='gov-empty-state'>
                  {I18n.t('containers.governance.emptyState')}
                </CardBody>
              </Card>
            )}

          {!isLoadingProposals &&
            filteredProposals.map((proposal) => {
              const canVote =
                proposal.status === 'Voting' && eligibleMasternodes.length > 0;
              return (
                <Card
                  key={proposal.proposalId}
                  className={styles.proposalCard}
                  data-testid='gov-proposal-card'
                >
                  <CardBody>
                    <div className='d-flex justify-content-between align-items-start flex-wrap gap-2 mb-2'>
                      <div>
                        <div className='d-flex align-items-center flex-wrap gap-2 mb-1'>
                          <Badge color='dark'>{proposal.displayType}</Badge>
                          {proposal.isEmergency && (
                            <Badge color='warning'>
                              {I18n.t('containers.governance.emergency')}
                            </Badge>
                          )}
                          <Badge color={getStatusBadgeColor(proposal.status)}>
                            {proposal.status}
                          </Badge>
                          {proposal.myVotes.length > 0 && (
                            <Badge color='info'>
                              {I18n.t('containers.governance.myVoteBadge', {
                                vote: proposal.myVotes
                                  .map((v) => v.vote)
                                  .join(', '),
                              })}
                            </Badge>
                          )}
                        </div>
                        <div className={styles.proposalTitle}>
                          {proposal.title}
                        </div>
                        <div className={styles.mono}>{proposal.proposalId}</div>
                      </div>

                      <div className='d-flex align-items-center gap-2'>
                        {!proposal.talliesLoaded && (
                          <Button
                            size='sm'
                            color='outline-secondary'
                            onClick={() =>
                              dispatch(
                                fetchProposalDetailRequest(proposal.proposalId)
                              )
                            }
                          >
                            {I18n.t('containers.governance.loadDetails')}
                          </Button>
                        )}
                        {proposal.status === 'Voting' && (
                          <Button
                            size='sm'
                            color='primary'
                            disabled={!canVote}
                            onClick={() => handleOpenVoteModal(proposal)}
                            data-testid='gov-vote-btn'
                          >
                            {I18n.t('containers.governance.vote')}
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className={`${styles.metaGrid} mb-2`}>
                      <div className={styles.metaItem}>
                        <span className={styles.metaLabel}>
                          {I18n.t('containers.governance.fields.cycle')}
                        </span>
                        <span>
                          {proposal.currentCycle} / {proposal.totalCycles}
                        </span>
                      </div>
                      <div className={styles.metaItem}>
                        <span className={styles.metaLabel}>
                          {I18n.t('containers.governance.fields.cycleEndHeight')}
                        </span>
                        <span>{proposal.cycleEndHeight}</span>
                      </div>
                      {proposal.displayType === 'CFP' &&
                        proposal.amount !== undefined && (
                          <div className={styles.metaItem}>
                            <span className={styles.metaLabel}>
                              {I18n.t('containers.governance.fields.amount')}
                            </span>
                            <span>{proposal.amount} DFI</span>
                          </div>
                        )}
                      {proposal.context && isSafeHttpUrl(proposal.context) && (
                        <div className={styles.metaItem}>
                          <span className={styles.metaLabel}>
                            {I18n.t('containers.governance.fields.context')}
                          </span>
                          <a
                            href={proposal.context}
                            target='_blank'
                            rel='noopener noreferrer'
                          >
                            {I18n.t('containers.governance.fields.openContext')}
                          </a>
                        </div>
                      )}
                    </div>

                    {proposal.talliesLoaded && (
                      <div className={styles.talliesRow}>
                        <span>
                          {I18n.t('containers.governance.tallies.yes')}:{' '}
                          <strong>{proposal.votesYes ?? 0}</strong>
                          {proposal.votesYesPct
                            ? ` (${proposal.votesYesPct})`
                            : ''}
                        </span>
                        <span>
                          {I18n.t('containers.governance.tallies.no')}:{' '}
                          <strong>{proposal.votesNo ?? 0}</strong>
                        </span>
                        <span>
                          {I18n.t('containers.governance.tallies.neutral')}:{' '}
                          <strong>{proposal.votesNeutral ?? 0}</strong>
                        </span>
                        <span>
                          {I18n.t('containers.governance.tallies.turnout')}:{' '}
                          <strong>
                            {proposal.votesPresent ?? 0}
                            {proposal.votesPossible !== undefined
                              ? ` / ${proposal.votesPossible}`
                              : ''}
                          </strong>
                          {proposal.votesPresentPct
                            ? ` (${proposal.votesPresentPct})`
                            : ''}
                        </span>
                        {proposal.talliesError && (
                          <span className='text-warning'>
                            {proposal.talliesError}
                          </span>
                        )}
                      </div>
                    )}
                  </CardBody>
                </Card>
              );
            })}
        </section>
      </div>

      <VoteConfirmModal
        isOpen={Boolean(activeProposal)}
        proposal={activeProposal}
        eligibleMasternodes={eligibleMasternodes}
        isSubmitting={isSubmittingVote}
        voteResults={voteResults}
        voteError={voteError}
        onClose={handleCloseVoteModal}
        onSubmitVote={handleSubmitVote}
      />
    </div>
  );
};

export default GovernancePage;
