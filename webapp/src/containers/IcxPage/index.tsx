import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useDispatch, useSelector } from 'react-redux';
import { Alert, Badge, Button, ButtonGroup, Input } from 'reactstrap';
import { MdBlock, MdRefresh, MdSwapCalls } from 'react-icons/md';
import Header from '../HeaderComponent';
import DataTable, { DataTableColumn } from '../../components/DataTable';
import SummaryCard, { SummaryRow } from '../../components/SummaryCard';
import { I18n } from '../../utils/i18n';
import { getPageTitle } from '../../utils/utility';
import { RootState } from '../../app/rootTypes';
import { resolveLocaleTag } from '../VaultsPage/service';
import {
  clearIcxActionFeedback,
  createIcxOrderRequest,
  fetchIcxHtlcsRequest,
  fetchIcxRequest,
  makeIcxOfferRequest,
  setIcxActiveTab,
  setIcxSelectedPair,
} from './reducer';
import { computePairSummaries } from './service';
import {
  CreateIcxOrderPayload,
  IcxHtlcItem,
  IcxOrderItem,
  MakeIcxOfferPayload,
} from './interfaces';
import CreateOrderModal from './components/CreateOrderModal';
import MakeOfferModal from './components/MakeOfferModal';
import HtlcLifecycleStepper from './components/HtlcLifecycleStepper';
import styles from './icx.module.scss';

const shortenId = (value: string, head = 8, tail = 6): string => {
  if (!value || value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
};

const statusBadgeColor = (status: string): string => {
  switch (status.toUpperCase()) {
    case 'OPEN':
      return 'success';
    case 'FILLED':
    case 'CLAIMED':
      return 'info';
    case 'CLOSED':
    case 'REFUNDED':
      return 'secondary';
    case 'EXPIRED':
      return 'warning';
    default:
      return 'secondary';
  }
};

const IcxPage: React.FC = () => {
  const dispatch = useDispatch();
  const {
    icxEnabled,
    statusSource,
    statusError,
    orders,
    htlcs,
    ordersError,
    htlcsError,
    availableTokens,
    spv,
    selectedPair,
    activeTab,
    isLoadingIcx,
    icxLoadError,
    isSubmittingAction,
    actionTxId,
    actionError,
  } = useSelector((state: RootState) => state.icx);
  const appLocale = useSelector(
    (state: RootState) => (state.i18n as any)?.locale || 'en'
  );
  const localeTag = resolveLocaleTag(appLocale);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [offerTarget, setOfferTarget] = useState<IcxOrderItem | null>(null);
  const [offerTxQuery, setOfferTxQuery] = useState('');

  useEffect(() => {
    dispatch(fetchIcxRequest());
  }, [dispatch]);

  const handleRefresh = () => {
    dispatch(fetchIcxRequest());
  };

  const handleLoadHtlcs = () => {
    if (!offerTxQuery.trim()) return;
    dispatch(fetchIcxHtlcsRequest(offerTxQuery.trim()));
  };

  const handleOpenCreateModal = () => {
    dispatch(clearIcxActionFeedback());
    setIsCreateModalOpen(true);
  };

  const handleCloseCreateModal = () => {
    setIsCreateModalOpen(false);
    dispatch(clearIcxActionFeedback());
  };

  const handleCreateOrderSubmit = (payload: CreateIcxOrderPayload) => {
    dispatch(createIcxOrderRequest(payload));
  };

  const handleOpenOfferModal = (order: IcxOrderItem) => {
    if (!icxEnabled) return;
    dispatch(clearIcxActionFeedback());
    setOfferTarget(order);
  };

  const handleCloseOfferModal = () => {
    setOfferTarget(null);
    dispatch(clearIcxActionFeedback());
  };

  const handleMakeOfferSubmit = (payload: MakeIcxOfferPayload) => {
    dispatch(makeIcxOfferRequest(payload));
  };

  const pairSummaries = useMemo(() => computePairSummaries(orders), [orders]);

  const filteredOrders = useMemo(() => {
    if (!selectedPair || selectedPair === 'ALL') return orders;
    return orders.filter((o) => o.pairKey === selectedPair);
  }, [orders, selectedPair]);

  const openOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'OPEN').length,
    [orders]
  );

  const openHtlcsCount = useMemo(
    () => htlcs.filter((h) => h.status === 'OPEN').length,
    [htlcs]
  );

  const orderColumns = useMemo<DataTableColumn<IcxOrderItem>[]>(
    () => [
      {
        key: 'txId',
        header: I18n.t('containers.icx.columns.orderTx'),
        filterType: 'text',
        filterValue: (o) => o.txId,
        render: (o) => (
          <span className={styles.mono} title={o.txId}>
            {shortenId(o.txId)}
          </span>
        ),
      },
      {
        key: 'type',
        header: I18n.t('containers.icx.columns.type'),
        sortable: true,
        sortValue: (o) => o.type,
        filterType: 'text',
        filterValue: (o) => o.type,
        render: (o) => <Badge color='secondary'>{o.type}</Badge>,
      },
      {
        key: 'pair',
        header: I18n.t('containers.icx.columns.pair'),
        filterType: 'text',
        filterValue: (o) => o.pairLabel,
        render: (o) => <span className='text-nowrap'>{o.pairLabel}</span>,
      },
      {
        key: 'amountFrom',
        header: I18n.t('containers.icx.columns.amount'),
        align: 'right',
        sortable: true,
        sortValue: (o) => Number(o.amountFrom || 0),
        render: (o) => <span className='text-nowrap'>{o.amountFrom}</span>,
      },
      {
        key: 'orderPrice',
        header: I18n.t('containers.icx.columns.price'),
        align: 'right',
        sortable: true,
        sortValue: (o) => Number(o.orderPrice || 0),
        render: (o) => <span className='text-nowrap'>{o.orderPrice}</span>,
      },
      {
        key: 'expireHeight',
        header: I18n.t('containers.icx.columns.expireHeight'),
        align: 'right',
        sortable: true,
        sortValue: (o) => o.expireHeight,
        render: (o) =>
          o.expireHeight > 0
            ? `#${o.expireHeight.toLocaleString(localeTag)}`
            : '—',
      },
      {
        key: 'status',
        header: I18n.t('containers.icx.columns.status'),
        align: 'right',
        sortable: true,
        sortValue: (o) => o.status,
        render: (o) => (
          <Badge color={statusBadgeColor(o.status)}>{o.status}</Badge>
        ),
      },
      {
        key: 'action',
        header: I18n.t('containers.icx.columns.action'),
        align: 'right',
        render: (o) => (
          <Button
            color={icxEnabled ? 'primary' : 'secondary'}
            size='sm'
            disabled={!icxEnabled || o.status !== 'OPEN' || o.expired}
            title={
              icxEnabled
                ? I18n.t('containers.icx.makeOffer')
                : I18n.t('containers.icx.actionsDisabledHint')
            }
            onClick={() => handleOpenOfferModal(o)}
            data-testid={`icx-make-offer-btn-${o.txId}`}
          >
            {I18n.t('containers.icx.makeOffer')}
          </Button>
        ),
      },
    ],
    [appLocale, icxEnabled, localeTag]
  );

  const htlcColumns = useMemo<DataTableColumn<IcxHtlcItem>[]>(
    () => [
      {
        key: 'txId',
        header: I18n.t('containers.icx.columns.htlcTx'),
        filterType: 'text',
        filterValue: (h) => h.txId,
        render: (h) => (
          <span className={styles.mono} title={h.txId}>
            {shortenId(h.txId)}
          </span>
        ),
      },
      {
        key: 'type',
        header: I18n.t('containers.icx.columns.type'),
        sortable: true,
        sortValue: (h) => h.type,
        render: (h) => <Badge color='secondary'>{h.type}</Badge>,
      },
      {
        key: 'offerTx',
        header: I18n.t('containers.icx.columns.offerTx'),
        filterType: 'text',
        filterValue: (h) => h.offerTx,
        render: (h) => (
          <span className={styles.mono} title={h.offerTx}>
            {shortenId(h.offerTx)}
          </span>
        ),
      },
      {
        key: 'amount',
        header: I18n.t('containers.icx.columns.amount'),
        align: 'right',
        sortable: true,
        sortValue: (h) => Number(h.amount || 0),
        render: (h) => <span className='text-nowrap'>{h.amount}</span>,
      },
      {
        key: 'height',
        header: I18n.t('containers.icx.columns.height'),
        align: 'right',
        sortable: true,
        sortValue: (h) => h.height,
        render: (h) =>
          h.height > 0 ? `#${h.height.toLocaleString(localeTag)}` : '—',
      },
      {
        key: 'status',
        header: I18n.t('containers.icx.columns.status'),
        align: 'right',
        sortable: true,
        sortValue: (h) => h.status,
        render: (h) => (
          <Badge color={statusBadgeColor(h.status)}>{h.status}</Badge>
        ),
      },
    ],
    [appLocale, localeTag]
  );

  const isStatusUnavailable = statusSource === 'unavailable';
  const showDisabledBanner = !icxEnabled;

  return (
    <div className='main-wrapper'>
      <Helmet>
        <title>{getPageTitle(I18n.t('containers.icx.title'))}</title>
      </Helmet>
      <Header>
        <h1 className='d-flex align-items-center gap-2'>
          <MdSwapCalls />
          <span>{I18n.t('containers.icx.title')}</span>
          {!icxEnabled && (
            <Badge color='warning' data-testid='icx-header-disabled-badge'>
              {I18n.t('containers.icx.disabledBadge')}
            </Badge>
          )}
        </h1>
        <Button
          color='link'
          size='sm'
          onClick={handleRefresh}
          disabled={isLoadingIcx}
          data-testid='icx-refresh-btn'
        >
          <MdRefresh />
          <span className='d-lg-inline'>{I18n.t('containers.icx.refresh')}</span>
        </Button>
      </Header>

      <div className='content content-fill'>
        {showDisabledBanner && (
          <Alert
            color='warning'
            className={styles.disabledBanner}
            data-testid='icx-disabled-banner'
          >
            <div className={styles.bannerHeader}>
              <MdBlock />
              <span>
                {isStatusUnavailable
                  ? I18n.t('containers.icx.unavailableBannerTitle')
                  : I18n.t('containers.icx.disabledBannerTitle')}
              </span>
            </div>
            <p className={styles.bannerDescription}>
              {isStatusUnavailable
                ? I18n.t('containers.icx.unavailableBannerBody')
                : I18n.t('containers.icx.disabledBannerBody')}
              {statusError ? ` (${statusError})` : ''}
            </p>
          </Alert>
        )}

        {icxLoadError && (
          <Alert color='danger' data-testid='icx-load-error'>
            {icxLoadError}
          </Alert>
        )}

        <SummaryRow className='mb-3'>
          <SummaryCard
            label={I18n.t('containers.icx.summary.openOrders')}
            value={openOrdersCount}
            testId='icx-summary-orders'
          />
          <SummaryCard
            label={I18n.t('containers.icx.summary.openHtlcs')}
            value={openHtlcsCount}
            testId='icx-summary-htlcs'
          />
        </SummaryRow>

        {pairSummaries.length > 0 && activeTab === 'orders' && (
          <div className={styles.pairSummaryRow} data-testid='icx-pair-summaries'>
            {pairSummaries.map((pair) => (
              <div
                key={pair.pairKey}
                className={`${styles.pairCard} ${
                  selectedPair === pair.pairKey ? styles.pairCardActive : ''
                }`}
                onClick={() =>
                  dispatch(
                    setIcxSelectedPair(
                      selectedPair === pair.pairKey ? 'ALL' : pair.pairKey
                    )
                  )
                }
                role='button'
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    dispatch(
                      setIcxSelectedPair(
                        selectedPair === pair.pairKey ? 'ALL' : pair.pairKey
                      )
                    );
                  }
                }}
              >
                <div className={styles.pairTitle}>{pair.pairKey}</div>
                <div className={styles.pairPrices}>
                  <span>{`${I18n.t('containers.icx.pricing.bestBid')}: ${pair.bestBid ?? '—'}`}</span>
                  <span>{`${I18n.t('containers.icx.pricing.bestAsk')}: ${pair.bestAsk ?? '—'}`}</span>
                  <span>{`${I18n.t('containers.icx.pricing.lastFilled')}: ${pair.lastFilledPrice ?? '—'}`}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className={styles.actionRow}>
          <ButtonGroup>
            <Button
              color={activeTab === 'orders' ? 'primary' : 'outline-secondary'}
              onClick={() => dispatch(setIcxActiveTab('orders'))}
              data-testid='icx-tab-orders'
            >
              {`${I18n.t('containers.icx.tabs.orders')} (${filteredOrders.length})`}
            </Button>
            <Button
              color={activeTab === 'htlcs' ? 'primary' : 'outline-secondary'}
              onClick={() => dispatch(setIcxActiveTab('htlcs'))}
              data-testid='icx-tab-htlcs'
            >
              {`${I18n.t('containers.icx.tabs.htlcs')} (${htlcs.length})`}
            </Button>
          </ButtonGroup>

          <div className={styles.actionButtons}>
            {activeTab === 'orders' && pairSummaries.length > 0 && (
              <Input
                type='select'
                bsSize='sm'
                className={styles.pairFilterSelect}
                value={selectedPair}
                onChange={(e) => dispatch(setIcxSelectedPair(e.target.value))}
                data-testid='icx-pair-filter'
              >
                <option value='ALL'>
                  {I18n.t('containers.icx.pricing.allPairs')}
                </option>
                {pairSummaries.map((pair) => (
                  <option key={pair.pairKey} value={pair.pairKey}>
                    {pair.pairKey}
                  </option>
                ))}
              </Input>
            )}
            <Button
              color='primary'
              size='sm'
              title={I18n.t('containers.icx.createOrder')}
              onClick={handleOpenCreateModal}
              data-testid='icx-create-order-btn'
            >
              {I18n.t('containers.icx.createOrder')}
            </Button>
          </div>
        </div>

        {activeTab === 'orders' ? (
          <>
            {ordersError && (
              <Alert color='info' data-testid='icx-orders-error'>
                {`${I18n.t('containers.icx.ordersLoadError')}: ${ordersError}`}
              </Alert>
            )}
            <DataTable<IcxOrderItem>
              data={filteredOrders}
              columns={orderColumns}
              rowKey={(o) => o.txId}
              isLoading={isLoadingIcx}
              emptyMessage={I18n.t('containers.icx.emptyOrders')}
              testIdPrefix='icx-orders-table'
            />
          </>
        ) : (
          <>
            <HtlcLifecycleStepper spv={spv} openHtlcsCount={openHtlcsCount} />
            <div className={styles.offerLookupRow}>
              <Input
                type='text'
                bsSize='sm'
                className={styles.offerLookupInput}
                value={offerTxQuery}
                onChange={(e) => setOfferTxQuery(e.target.value)}
                placeholder={I18n.t('containers.icx.modals.offerTxPlaceholder')}
                data-testid='icx-offer-tx-input'
              />
              <Button
                color='primary'
                size='sm'
                disabled={!offerTxQuery.trim() || isLoadingIcx}
                onClick={handleLoadHtlcs}
                data-testid='icx-load-htlcs-btn'
              >
                {I18n.t('containers.icx.modals.loadHtlcs')}
              </Button>
            </div>
            {htlcsError && (
              <Alert color='info' data-testid='icx-htlcs-error'>
                {`${I18n.t('containers.icx.htlcsLoadError')}: ${htlcsError}`}
              </Alert>
            )}
            <DataTable<IcxHtlcItem>
              data={htlcs}
              columns={htlcColumns}
              rowKey={(h) => h.txId}
              isLoading={isLoadingIcx}
              emptyMessage={I18n.t('containers.icx.emptyHtlcs')}
              testIdPrefix='icx-htlcs-table'
            />
          </>
        )}
      </div>

      <CreateOrderModal
        isOpen={isCreateModalOpen}
        icxEnabled={icxEnabled}
        onClose={handleCloseCreateModal}
        onSubmit={handleCreateOrderSubmit}
        availableTokens={availableTokens}
        isSubmitting={isSubmittingAction}
        actionTxId={actionTxId}
        actionError={actionError}
      />

      <MakeOfferModal
        order={offerTarget}
        onClose={handleCloseOfferModal}
        onSubmit={handleMakeOfferSubmit}
        isSubmitting={isSubmittingAction}
        actionTxId={actionTxId}
        actionError={actionError}
      />
    </div>
  );
};

export default IcxPage;
