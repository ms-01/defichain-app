import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Alert, Badge, Button, ButtonGroup, Card, CardBody } from 'reactstrap';
import {
  MdAccountBalance,
  MdAdd,
  MdCheck,
  MdContentCopy,
  MdGavel,
  MdRefresh,
} from 'react-icons/md';
import Header from '../HeaderComponent';
import DataTable, { DataTableColumn } from '../../components/DataTable';
import SummaryCard, { SummaryRow } from '../../components/SummaryCard';
import TokenChip, { TokenChipList } from '../../components/TokenChip';
import { I18n } from '../../utils/i18n';
import { getPageTitle } from '../../utils/utility';
import { RootState } from '../../app/rootTypes';
import { AUCTIONS_PATH } from '../../constants';
import {
  clearVaultActionFeedback,
  createVaultRequest,
  executeVaultActionRequest,
  fetchVaultsRequest,
  setVaultScopeFilter,
} from './reducer';
import {
  formatCollateralRatio,
  formatSignedUsd,
  formatTokenAmount,
  formatUsd,
  getRatioBadgeColor,
  resolveLocaleTag,
} from './service';
import {
  CreateVaultPayload,
  PendingVaultAction,
  VaultActionKind,
  VaultActionPayload,
  VaultItem,
} from './interfaces';
import CreateVaultModal from './components/CreateVaultModal';
import VaultActionModal from './components/VaultActionModal';
import styles from './vaults.module.scss';

const shortenId = (value: string, head = 8, tail = 6): string => {
  if (!value || value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
};

const getStateBadgeColor = (state: string): string => {
  switch (state) {
    case 'active':
      return 'success';
    case 'mayLiquidate':
      return 'warning';
    case 'inLiquidation':
      return 'danger';
    case 'frozen':
      return 'info';
    default:
      return 'secondary';
  }
};

const VaultsPage: React.FC = () => {
  const dispatch = useDispatch();
  const {
    vaults,
    loanSchemes,
    collateralTokens,
    loanTokens,
    walletAddresses,
    tokenBalances,
    currentBlockHeight,
    pendingActions,
    networkVaultCount,
    networkCollateralValue,
    networkLoanValue,
    hasMoreNetworkVaults,
    isLoadingVaults,
    vaultsLoadError,
    scopeFilter,
    isSubmittingAction,
    actionTxId,
    actionError,
  } = useSelector((state: RootState) => state.vaults);
  const appLocale = useSelector(
    (state: RootState) => (state.i18n as any)?.locale || 'en'
  );
  const hideBalances = useSelector((state: RootState) =>
    Boolean(state?.settings?.hideBalances)
  );
  const blockchainBlockCount = useSelector((state: RootState) =>
    Number((state as any)?.blockchain?.blockCount || 0)
  );
  const latestSyncedBlock = useSelector((state: RootState) =>
    Number((state as any)?.syncstatus?.latestSyncedBlock || 0)
  );
  const effectiveBlockHeight = Math.max(
    blockchainBlockCount,
    latestSyncedBlock
  );

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [actionModalState, setActionModalState] = useState<{
    kind: VaultActionKind | null;
    vault: VaultItem | null;
  }>({ kind: null, vault: null });

  useEffect(() => {
    dispatch(fetchVaultsRequest());
  }, [dispatch]);

  const hasAnyPendingActions = useMemo(
    () => Object.keys(pendingActions || {}).length > 0,
    [pendingActions]
  );

  useEffect(() => {
    if (
      hasAnyPendingActions &&
      effectiveBlockHeight > 0 &&
      effectiveBlockHeight > currentBlockHeight
    ) {
      dispatch(fetchVaultsRequest());
    }
  }, [
    dispatch,
    hasAnyPendingActions,
    effectiveBlockHeight,
    currentBlockHeight,
  ]);

  const schemeById = useMemo(() => {
    const map = new Map<string, { mincolratio: number; interestrate: number }>();
    for (const s of loanSchemes) {
      map.set(s.id, { mincolratio: s.mincolratio, interestrate: s.interestrate });
    }
    return map;
  }, [loanSchemes]);

  const myVaultsCount = useMemo(
    () => vaults.filter((v) => v.isMine).length,
    [vaults]
  );

  const scopedVaults = useMemo(
    () => (scopeFilter === 'mine' ? vaults.filter((v) => v.isMine) : vaults),
    [vaults, scopeFilter]
  );

  const totals = useMemo(() => {
    if (scopeFilter === 'all' && networkCollateralValue > 0) {
      return {
        collateralUsd: networkCollateralValue,
        loanUsd: networkLoanValue,
      };
    }
    let collateralUsd = 0;
    let loanUsd = 0;
    for (const v of scopedVaults) {
      if (v.collateralValue > 0) collateralUsd += v.collateralValue;
      if (v.loanValue > 0) loanUsd += v.loanValue;
    }
    return { collateralUsd, loanUsd };
  }, [scopeFilter, networkCollateralValue, networkLoanValue, scopedVaults]);

  const handleCopy = (key: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => undefined);
    }
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? '' : prev));
    }, 1500);
  };

  const handleRefresh = () => {
    dispatch(fetchVaultsRequest());
  };

  const handleOpenCreate = () => {
    dispatch(clearVaultActionFeedback());
    setIsCreateOpen(true);
  };

  const handleCloseCreate = () => {
    setIsCreateOpen(false);
    dispatch(clearVaultActionFeedback());
  };

  const handleCreateSubmit = (payload: CreateVaultPayload) => {
    dispatch(createVaultRequest(payload));
  };

  const handleOpenAction = (kind: VaultActionKind, vault: VaultItem) => {
    dispatch(clearVaultActionFeedback());
    setActionModalState({ kind, vault });
  };

  const handleCloseAction = () => {
    setActionModalState({ kind: null, vault: null });
    dispatch(clearVaultActionFeedback());
  };

  const handleActionSubmit = (payload: VaultActionPayload) => {
    dispatch(executeVaultActionRequest(payload));
  };

  const localeTag = resolveLocaleTag(appLocale);
  const displayNetworkCount = Math.max(networkVaultCount, vaults.length);

  const hasAnyActionableVault = useMemo(
    () =>
      scopedVaults.some(
        (v) => v.isMine || v.state === 'inLiquidation'
      ),
    [scopedVaults]
  );

  const columns = useMemo<DataTableColumn<VaultItem>[]>(() => {
    const baseCols: DataTableColumn<VaultItem>[] = [
      {
        key: 'state',
        header: I18n.t('containers.vaults.columns.state'),
        sortable: true,
        sortValue: (v) => v.state,
        filterType: 'select',
        filterValue: (v) => v.state,
        filterOptions: [
          { value: 'active', label: I18n.t('containers.vaults.states.active') },
          {
            value: 'mayLiquidate',
            label: I18n.t('containers.vaults.states.mayLiquidate'),
          },
          {
            value: 'inLiquidation',
            label: I18n.t('containers.vaults.states.inLiquidation'),
          },
          { value: 'frozen', label: I18n.t('containers.vaults.states.frozen') },
        ],
        render: (v) => {
          const vaultPending: PendingVaultAction[] =
            (pendingActions && pendingActions[v.vaultId]) || [];
          return (
            <div className='d-flex flex-wrap align-items-center gap-1'>
              <Badge color={getStateBadgeColor(v.state)}>
                {I18n.t(`containers.vaults.states.${v.state}`)}
              </Badge>
              {v.isMine && (
                <Badge color='primary' pill>
                  {I18n.t('containers.vaults.mineBadge')}
                </Badge>
              )}
              {vaultPending.map((p) => {
                const actionLabel = I18n.t(`containers.vaults.actions.${p.kind}`);
                const detail =
                  p.amount && p.symbol
                    ? `${p.amount} ${p.symbol}`
                    : p.loanSchemeId || '';
                const text = detail
                  ? I18n.t('containers.vaults.pendingActionBadge', {
                      action: actionLabel,
                      detail,
                    })
                  : I18n.t('containers.vaults.pendingActionBadgeShort', {
                      action: actionLabel,
                    });
                return (
                  <Badge
                    key={p.txId}
                    color='warning'
                    className='text-dark'
                    title={`${text} (${p.txId})`}
                    data-testid={`vault-pending-action-${v.vaultId}`}
                  >
                    {text}
                  </Badge>
                );
              })}
            </div>
          );
        },
      },
      {
        key: 'vaultId',
        header: I18n.t('containers.vaults.columns.vaultId'),
        filterType: 'text',
        filterValue: (v) => `${v.vaultId} ${v.ownerAddress} ${v.loanSchemeId}`,
        render: (v) => {
          const copyKey = `vault-${v.vaultId}`;
          const scheme = schemeById.get(v.loanSchemeId);
          return (
            <div className='d-flex flex-column gap-1'>
              <span className='d-inline-flex align-items-center gap-1 text-nowrap'>
                <span
                  className={styles.mono}
                  title={hideBalances && v.isMine ? undefined : v.vaultId}
                >
                  {hideBalances && v.isMine ? '••••••••' : shortenId(v.vaultId)}
                </span>
                <button
                  type='button'
                  className={styles.copyBtn}
                  title={
                    copiedKey === copyKey
                      ? I18n.t('containers.vaults.copied')
                      : I18n.t('containers.vaults.copy')
                  }
                  onClick={() => handleCopy(copyKey, v.vaultId)}
                >
                  {copiedKey === copyKey ? (
                    <MdCheck size={14} />
                  ) : (
                    <MdContentCopy size={14} />
                  )}
                </button>
              </span>
              <div className='d-flex flex-wrap align-items-center gap-1'>
                <Badge
                  pill
                  className={styles.schemeBadge}
                  title={
                    scheme
                      ? `${scheme.mincolratio}% min · ${scheme.interestrate}% APR`
                      : v.loanSchemeId
                  }
                >
                  {v.loanSchemeId}
                </Badge>
                {v.ownerAddress && (
                  <span
                    className={`${styles.mono} text-muted small`}
                    title={hideBalances && v.isMine ? undefined : v.ownerAddress}
                  >
                    {hideBalances && v.isMine
                      ? '••••••'
                      : shortenId(v.ownerAddress, 6, 4)}
                  </span>
                )}
              </div>
            </div>
          );
        },
      },
      {
        key: 'collateral',
        header: I18n.t('containers.vaults.columns.collateral'),
        sortable: true,
        sortValue: (v) => v.collateralValue,
        filterType: 'text',
        filterValue: (v) =>
          v.collateralAmounts.map((c) => c.raw).join(' '),
        render: (v) => (
          <div className='d-flex flex-column gap-1'>
            <TokenChipList>
              {v.collateralAmounts.length > 0 ? (
                v.collateralAmounts.map((c) => (
                  <TokenChip
                    key={c.raw}
                    title={hideBalances && v.isMine ? undefined : c.raw}
                  >
                    {hideBalances && v.isMine
                      ? '••••••'
                      : formatTokenAmount(c, appLocale)}
                  </TokenChip>
                ))
              ) : (
                <span className='text-muted'>—</span>
              )}
            </TokenChipList>
            <div className='small text-muted text-nowrap'>
              {hideBalances && v.isMine
                ? '••••••'
                : formatUsd(v.collateralValue, appLocale)}
            </div>
          </div>
        ),
      },
      {
        key: 'loans',
        header: I18n.t('containers.vaults.columns.loans'),
        sortable: true,
        sortValue: (v) => v.loanValue,
        filterType: 'text',
        filterValue: (v) => v.loanAmounts.map((l) => l.raw).join(' '),
        render: (v) => {
          const isTokenLocked = v.collateralValue === -1 && v.loanValue === -1;
          return (
            <div className='d-flex flex-column gap-1'>
              <TokenChipList>
                {v.loanAmounts.length > 0 ? (
                  v.loanAmounts.map((l) => (
                    <TokenChip
                      key={l.raw}
                      title={hideBalances && v.isMine ? undefined : l.raw}
                    >
                      {hideBalances && v.isMine
                        ? '••••••'
                        : formatTokenAmount(l, appLocale)}
                    </TokenChip>
                  ))
                ) : (
                  <span className='text-muted'>—</span>
                )}
              </TokenChipList>
              <div className='small text-muted d-flex flex-wrap align-items-center gap-1 text-nowrap'>
                <span>
                  {hideBalances && v.isMine
                    ? '••••••'
                    : formatUsd(v.loanValue, appLocale)}
                </span>
                <span>·</span>
                <span
                  className={
                    !isTokenLocked &&
                    v.interestValue < 0 &&
                    !(hideBalances && v.isMine)
                      ? 'text-success fw-semibold'
                      : ''
                  }
                  data-testid={`vault-interest-${v.vaultId}`}
                >
                  {hideBalances && v.isMine
                    ? '••••••'
                    : formatSignedUsd(v.interestValue, isTokenLocked, appLocale)}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        key: 'ratio',
        header: I18n.t('containers.vaults.columns.ratio'),
        align: 'right',
        sortable: true,
        sortValue: (v) => (v.collateralRatio < 0 ? Number.MAX_SAFE_INTEGER : v.collateralRatio),
        filterType: 'numberRange',
        filterValue: (v) => (v.collateralRatio < 0 ? NaN : v.collateralRatio),
        render: (v) => {
          const scheme = schemeById.get(v.loanSchemeId);
          const isTokenLocked = v.collateralValue === -1 && v.loanValue === -1;
          const hasNoLoan =
            v.loanAmounts.length === 0 && v.collateralRatio < 0 && !isTokenLocked;
          const pendingTakeLoan = (
            (pendingActions && pendingActions[v.vaultId]) ||
            []
          ).find((p) => p.kind === 'takeLoan');
          return (
            <div className='text-nowrap'>
              {hasNoLoan && pendingTakeLoan ? (
                <Badge
                  color='warning'
                  className='text-dark'
                  data-testid={`vault-pending-loan-${v.vaultId}`}
                >
                  {I18n.t('containers.vaults.loanPendingBadge')}
                </Badge>
              ) : hasNoLoan ? (
                <Badge
                  className={styles.noLoanBadge}
                  data-testid={`vault-noloan-${v.vaultId}`}
                >
                  {I18n.t('containers.vaults.noLoan')}
                </Badge>
              ) : (
                <Badge color={getRatioBadgeColor(v, scheme?.mincolratio)}>
                  {formatCollateralRatio(v.collateralRatio, appLocale)}
                </Badge>
              )}
              {!hasNoLoan && scheme && (
                <div className='small text-muted'>
                  {`${I18n.t('containers.vaults.minRatio')} ${scheme.mincolratio}%`}
                </div>
              )}
            </div>
          );
        },
      },
    ];

    if (hasAnyActionableVault) {
      baseCols.push({
        key: 'actions',
        header: I18n.t('containers.vaults.columns.actions'),
        align: 'right',
        render: (v) => {
          const isActionable =
            v.isMine && (v.state === 'active' || v.state === 'mayLiquidate');
          const canClose = isActionable && v.loanAmounts.length === 0;
          if (v.state === 'inLiquidation') {
            return (
              <Link
                to={AUCTIONS_PATH}
                className='btn btn-sm btn-danger d-inline-flex align-items-center gap-1 text-nowrap'
                data-testid={`vault-view-auction-${v.vaultId}`}
              >
                <MdGavel />
                <span>{I18n.t('containers.vaults.viewAuctions')}</span>
              </Link>
            );
          }
          if (!isActionable) {
            return <span className='text-muted'>—</span>;
          }
          return (
            <div className={styles.actionsGrid}>
              <Button
                size='sm'
                color='primary'
                outline
                className={styles.actionBtn}
                onClick={() => handleOpenAction('deposit', v)}
                data-testid={`vault-deposit-${v.vaultId}`}
              >
                {I18n.t('containers.vaults.actions.deposit')}
              </Button>
              <Button
                size='sm'
                color='secondary'
                outline
                className={styles.actionBtn}
                disabled={v.collateralAmounts.length === 0}
                onClick={() => handleOpenAction('withdraw', v)}
                data-testid={`vault-withdraw-${v.vaultId}`}
              >
                {I18n.t('containers.vaults.actions.withdraw')}
              </Button>
              <Button
                size='sm'
                color='success'
                outline
                className={styles.actionBtn}
                disabled={v.collateralAmounts.length === 0}
                onClick={() => handleOpenAction('takeLoan', v)}
                data-testid={`vault-takeloan-${v.vaultId}`}
              >
                {I18n.t('containers.vaults.actions.takeLoan')}
              </Button>
              <Button
                size='sm'
                color='info'
                outline
                className={styles.actionBtn}
                disabled={v.loanAmounts.length === 0}
                onClick={() => handleOpenAction('paybackLoan', v)}
                data-testid={`vault-payback-${v.vaultId}`}
              >
                {I18n.t('containers.vaults.actions.paybackLoan')}
              </Button>
              <Button
                size='sm'
                color='secondary'
                outline
                className={styles.actionBtn}
                onClick={() => handleOpenAction('updateScheme', v)}
                data-testid={`vault-scheme-${v.vaultId}`}
              >
                {I18n.t('containers.vaults.actions.updateScheme')}
              </Button>
              <Button
                size='sm'
                color='danger'
                outline
                className={styles.actionBtn}
                disabled={!canClose}
                onClick={() => handleOpenAction('closeVault', v)}
                data-testid={`vault-close-${v.vaultId}`}
              >
                {I18n.t('containers.vaults.actions.closeVault')}
              </Button>
            </div>
          );
        },
      });
    }

    return baseCols;
  }, [
    appLocale,
    copiedKey,
    schemeById,
    hasAnyActionableVault,
    hideBalances,
    pendingActions,
  ]);

  return (
    <div className='main-wrapper'>
      <Helmet>
        <title>{getPageTitle(I18n.t('containers.vaults.title'))}</title>
      </Helmet>
      <Header>
        <h1 className='d-flex align-items-center gap-2'>
          <MdAccountBalance />
          {I18n.t('containers.vaults.title')}
        </h1>
        <ButtonGroup>
          <Button
            color='primary'
            size='sm'
            onClick={handleOpenCreate}
            disabled={loanSchemes.length === 0}
            className={`${styles.createBtn} d-inline-flex align-items-center text-nowrap mr-2 mb-2`}
            data-testid='vaults-create-btn'
          >
            <MdAdd className='mr-1 flex-shrink-0' />
            <span>{I18n.t('containers.vaults.createVault')}</span>
          </Button>
          <Button
            color='link'
            size='sm'
            onClick={handleRefresh}
            disabled={isLoadingVaults}
            className='d-inline-flex align-items-center text-nowrap mr-3 mb-2'
            data-testid='vaults-refresh-btn'
          >
            <MdRefresh className='mr-1 flex-shrink-0' />
            <span>{I18n.t('containers.vaults.refresh')}</span>
          </Button>
        </ButtonGroup>
      </Header>

      <div className='content content-fill'>
        <section>
          <SummaryRow>
            <SummaryCard
              label={I18n.t('containers.vaults.summary.myVaults')}
              value={
                <span data-testid='vaults-my-count'>
                  {hideBalances
                    ? '••••'
                    : myVaultsCount.toLocaleString(localeTag)}
                </span>
              }
              active={scopeFilter === 'mine'}
              onClick={() => dispatch(setVaultScopeFilter('mine'))}
              testId='vaults-summary-mine'
            />
            <SummaryCard
              label={I18n.t('containers.vaults.summary.totalVaults')}
              value={
                <span data-testid='vaults-total-count'>
                  {displayNetworkCount.toLocaleString(localeTag)}
                </span>
              }
              active={scopeFilter === 'all'}
              onClick={() => dispatch(setVaultScopeFilter('all'))}
              testId='vaults-summary-all'
            />
            <SummaryCard
              label={I18n.t('containers.vaults.summary.collateralValue')}
              value={
                hideBalances
                  ? '••••••'
                  : formatUsd(totals.collateralUsd, appLocale)
              }
            />
            <SummaryCard
              label={I18n.t('containers.vaults.summary.loanValue')}
              value={
                hideBalances ? '••••••' : formatUsd(totals.loanUsd, appLocale)
              }
            />
          </SummaryRow>

          {vaultsLoadError && (
            <Alert color='danger' data-testid='vaults-error-alert'>
              {vaultsLoadError}
            </Alert>
          )}

          <DataTable<VaultItem>
            data={scopedVaults}
            columns={columns}
            rowKey={(v) => v.vaultId}
            defaultSort={{ key: 'collateral', direction: 'desc' }}
            defaultPageSize={25}
            isLoading={isLoadingVaults}
            locale={appLocale}
            testIdPrefix='vaults-table'
            searchPlaceholder={I18n.t('containers.vaults.searchPlaceholder')}
            searchableText={(v) =>
              [
                v.vaultId,
                v.ownerAddress,
                v.loanSchemeId,
                v.state,
                ...v.collateralAmounts.map((c) => c.symbol),
                ...v.loanAmounts.map((l) => l.symbol),
              ].join(' ')
            }
            emptyMessage={
              scopeFilter === 'mine' && vaults.length > 0
                ? I18n.t('containers.vaults.emptyMine')
                : I18n.t('containers.vaults.emptyAll')
            }
            emptyAction={
              scopeFilter === 'mine' && vaults.length > 0 ? (
                <Button
                  color='outline-primary'
                  size='sm'
                  onClick={() => dispatch(setVaultScopeFilter('all'))}
                  data-testid='vaults-switch-all-btn'
                >
                  {I18n.t('containers.vaults.showAllVaults')}
                </Button>
              ) : undefined
            }
            footerNote={
              scopeFilter === 'all' && hasMoreNetworkVaults
                ? I18n.t('containers.vaults.pagination.networkCapNote', {
                    loaded: vaults.length.toLocaleString(localeTag),
                    networkTotal: displayNetworkCount.toLocaleString(localeTag),
                  })
                : undefined
            }
            renderExpandedRow={(v) => (
              <div className='small d-flex flex-column gap-1'>
                <div>
                  <strong>{`${I18n.t('containers.vaults.vaultId')}: `}</strong>
                  <span className={styles.mono}>{v.vaultId}</span>
                </div>
                <div>
                  <strong>{`${I18n.t('containers.vaults.ownerAddress')}: `}</strong>
                  <span className={styles.mono}>{v.ownerAddress}</span>
                </div>
                {v.interestAmounts.length > 0 && (
                  <div>
                    <strong>{`${I18n.t('containers.vaults.interestValue')}: `}</strong>
                    <span className={styles.mono}>
                      {v.interestAmounts.map((i) => i.raw).join(', ')}
                    </span>
                  </div>
                )}
              </div>
            )}
          />
        </section>
      </div>

      <CreateVaultModal
        isOpen={isCreateOpen}
        loanSchemes={loanSchemes}
        walletAddresses={walletAddresses}
        isSubmitting={isSubmittingAction}
        txId={actionTxId}
        error={actionError}
        onClose={handleCloseCreate}
        onSubmit={handleCreateSubmit}
      />

      <VaultActionModal
        isOpen={Boolean(actionModalState.kind && actionModalState.vault)}
        kind={actionModalState.kind}
        vault={actionModalState.vault}
        loanSchemes={loanSchemes}
        collateralTokens={collateralTokens}
        loanTokens={loanTokens}
        tokenBalances={tokenBalances}
        pendingActions={
          actionModalState.vault
            ? (pendingActions && pendingActions[actionModalState.vault.vaultId]) ||
              []
            : []
        }
        isSubmitting={isSubmittingAction}
        txId={actionTxId}
        error={actionError}
        onClose={handleCloseAction}
        onSubmit={handleActionSubmit}
      />
    </div>
  );
};

export default VaultsPage;
