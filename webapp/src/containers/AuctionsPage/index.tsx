import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useDispatch, useSelector } from 'react-redux';
import { Alert, Badge, Button, ButtonGroup } from 'reactstrap';
import { MdCheck, MdContentCopy, MdGavel, MdRefresh } from 'react-icons/md';
import Header from '../HeaderComponent';
import DataTable, { DataTableColumn } from '../../components/DataTable';
import TokenChip, { TokenChipList } from '../../components/TokenChip';
import { I18n } from '../../utils/i18n';
import { getPageTitle } from '../../utils/utility';
import { RootState } from '../../app/rootTypes';
import { formatTokenAmount, resolveLocaleTag } from '../VaultsPage/service';
import {
  clearAuctionBidFeedback,
  fetchAuctionsRequest,
  placeAuctionBidRequest,
  setAuctionsActiveTab,
} from './reducer';
import { formatRemainingBlocks } from './service';
import {
  AuctionBatchItem,
  AuctionHistoryItem,
  AuctionItem,
  PlaceAuctionBidPayload,
} from './interfaces';
import BidAuctionModal from './components/BidAuctionModal';
import styles from './auctions.module.scss';

interface AuctionBatchRow {
  rowId: string;
  auction: AuctionItem;
  batch: AuctionBatchItem;
}

const shortenId = (value: string, head = 8, tail = 6): string => {
  if (!value || value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
};

const AuctionsPage: React.FC = () => {
  const dispatch = useDispatch();
  const {
    auctions,
    history,
    historyUnavailableReason,
    currentBlockHeight,
    tokenBalances,
    activeTab,
    isLoadingAuctions,
    auctionsLoadError,
    isSubmittingBid,
    bidTxId,
    bidError,
  } = useSelector((state: RootState) => state.auctions);
  const appLocale = useSelector(
    (state: RootState) => (state.i18n as any)?.locale || 'en'
  );
  const localeTag = resolveLocaleTag(appLocale);
  const [copiedId, setCopiedId] = useState('');

  const [bidTarget, setBidTarget] = useState<{
    auction: AuctionItem | null;
    batch: AuctionBatchItem | null;
  }>({ auction: null, batch: null });

  useEffect(() => {
    dispatch(fetchAuctionsRequest());
  }, [dispatch]);

  const batchRows = useMemo<AuctionBatchRow[]>(() => {
    const rows: AuctionBatchRow[] = [];
    for (const auction of auctions) {
      for (const batch of auction.batches) {
        rows.push({
          rowId: `${auction.vaultId}-${batch.index}`,
          auction,
          batch,
        });
      }
    }
    return rows;
  }, [auctions]);

  const handleCopy = (vaultId: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(vaultId).catch(() => undefined);
    }
    setCopiedId(vaultId);
    setTimeout(() => {
      setCopiedId((prev) => (prev === vaultId ? '' : prev));
    }, 1500);
  };

  const handleRefresh = () => {
    dispatch(fetchAuctionsRequest());
  };

  const handleOpenBid = (auction: AuctionItem, batch: AuctionBatchItem) => {
    dispatch(clearAuctionBidFeedback());
    setBidTarget({ auction, batch });
  };

  const handleCloseBid = () => {
    setBidTarget({ auction: null, batch: null });
    dispatch(clearAuctionBidFeedback());
  };

  const handleBidSubmit = (payload: PlaceAuctionBidPayload) => {
    dispatch(placeAuctionBidRequest(payload));
  };

  const activeColumns = useMemo<DataTableColumn<AuctionBatchRow>[]>(
    () => [
      {
        key: 'vaultId',
        header: I18n.t('containers.auctions.columns.vaultId'),
        filterType: 'text',
        filterValue: (r) => r.auction.vaultId,
        render: (r) => (
          <div className='d-flex flex-column gap-1'>
            <span className='d-inline-flex align-items-center gap-1 text-nowrap'>
              <span className={styles.mono} title={r.auction.vaultId}>
                {shortenId(r.auction.vaultId)}
              </span>
              <button
                type='button'
                className={styles.copyBtn}
                onClick={() => handleCopy(r.auction.vaultId)}
              >
                {copiedId === r.auction.vaultId ? (
                  <MdCheck size={14} />
                ) : (
                  <MdContentCopy size={14} />
                )}
              </button>
            </span>
            {r.auction.isOwnVault && (
              <Badge color='primary' pill style={{ width: 'fit-content' }}>
                {I18n.t('containers.auctions.ownVaultBadge')}
              </Badge>
            )}
          </div>
        ),
      },
      {
        key: 'batch',
        header: I18n.t('containers.auctions.columns.batch'),
        sortable: true,
        sortValue: (r) => r.batch.index,
        render: (r) => (
          <div className='d-flex align-items-center gap-1 text-nowrap'>
            <strong>{`#${r.batch.index}`}</strong>
            <Badge color='warning' pill>
              {`${r.auction.liquidationPenalty}%`}
            </Badge>
          </div>
        ),
      },
      {
        key: 'scheme',
        header: I18n.t('containers.auctions.columns.scheme'),
        sortable: true,
        sortValue: (r) => r.auction.loanSchemeId,
        filterType: 'select',
        filterValue: (r) => r.auction.loanSchemeId,
        render: (r) => (
          <Badge pill className={styles.schemeBadge}>
            {r.auction.loanSchemeId}
          </Badge>
        ),
      },
      {
        key: 'collaterals',
        header: I18n.t('containers.auctions.columns.collaterals'),
        filterType: 'text',
        filterValue: (r) =>
          r.batch.collaterals.map((c) => c.raw).join(' '),
        render: (r) => (
          <TokenChipList>
            {r.batch.collaterals.map((c) => (
              <TokenChip key={c.raw} title={c.raw}>
                {formatTokenAmount(c, appLocale)}
              </TokenChip>
            ))}
          </TokenChipList>
        ),
      },
      {
        key: 'loan',
        header: I18n.t('containers.auctions.columns.loan'),
        sortable: true,
        sortValue: (r) => Number(r.batch.loan.amount || 0),
        filterType: 'select',
        filterValue: (r) => r.batch.loan.symbol,
        render: (r) => (
          <span className={`${styles.mono} text-nowrap`} title={r.batch.loan.raw}>
            {formatTokenAmount(r.batch.loan, appLocale)}
          </span>
        ),
      },
      {
        key: 'highestBid',
        header: I18n.t('containers.auctions.columns.highestBid'),
        render: (r) =>
          r.batch.highestBid ? (
            <div className='d-flex flex-column gap-1'>
              <span
                className={`${styles.mono} text-nowrap`}
                title={r.batch.highestBid.amount.raw}
              >
                {formatTokenAmount(r.batch.highestBid.amount, appLocale)}
              </span>
              {r.batch.highestBid.isMine && (
                <Badge color='success' pill style={{ width: 'fit-content' }}>
                  {I18n.t('containers.auctions.yourBidBadge')}
                </Badge>
              )}
            </div>
          ) : (
            <span className='text-muted small'>
              {I18n.t('containers.auctions.noBidsYet')}
            </span>
          ),
      },
      {
        key: 'minNextBid',
        header: I18n.t('containers.auctions.columns.minNextBid'),
        align: 'right',
        sortable: true,
        sortValue: (r) => Number(r.batch.minNextBid || 0),
        filterType: 'numberRange',
        filterValue: (r) => Number(r.batch.minNextBid || 0),
        render: (r) => (
          <strong className='text-nowrap'>
            {`${r.batch.minNextBid} ${r.batch.minNextBidSymbol}`}
          </strong>
        ),
      },
      {
        key: 'endsAt',
        header: I18n.t('containers.auctions.columns.endsAt'),
        align: 'right',
        sortable: true,
        sortValue: (r) => r.auction.liquidationHeight,
        render: (r) => {
          const { blocksLeft, approxLabel } = formatRemainingBlocks(
            r.auction.liquidationHeight,
            currentBlockHeight
          );
          return (
            <div className='text-nowrap'>
              <div className='fw-semibold'>
                {`#${r.auction.liquidationHeight.toLocaleString(localeTag)}`}
              </div>
              {currentBlockHeight > 0 && (
                <Badge color={blocksLeft <= 20 ? 'danger' : 'info'}>
                  {`${blocksLeft} ${I18n.t(
                    'containers.auctions.blocksLeft'
                  )} (${approxLabel})`}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        key: 'action',
        header: I18n.t('containers.auctions.columns.action'),
        align: 'right',
        render: (r) => (
          <Button
            color='primary'
            size='sm'
            className='text-nowrap'
            onClick={() => handleOpenBid(r.auction, r.batch)}
            data-testid={`auction-bid-btn-${r.auction.vaultId}-${r.batch.index}`}
          >
            {I18n.t('containers.auctions.placeBid')}
          </Button>
        ),
      },
    ],
    [appLocale, copiedId, currentBlockHeight, localeTag]
  );

  const historyColumns = useMemo<DataTableColumn<AuctionHistoryItem>[]>(
    () => [
      {
        key: 'blockHeight',
        header: I18n.t('containers.auctions.columns.blockHeight'),
        sortable: true,
        sortValue: (h) => h.blockHeight,
        render: (h) => (
          <Badge color='secondary'>
            {`#${h.blockHeight.toLocaleString(localeTag)}`}
          </Badge>
        ),
      },
      {
        key: 'vaultId',
        header: I18n.t('containers.auctions.columns.vaultId'),
        filterType: 'text',
        filterValue: (h) => h.vaultId,
        render: (h) => (
          <span className={styles.mono} title={h.vaultId}>
            {shortenId(h.vaultId)}
          </span>
        ),
      },
      {
        key: 'batchIndex',
        header: I18n.t('containers.auctions.columns.batch'),
        render: (h) => (
          <Badge color='success'>{`#${h.batchIndex}`}</Badge>
        ),
      },
      {
        key: 'winningBid',
        header: I18n.t('containers.auctions.columns.winningBid'),
        filterType: 'text',
        filterValue: (h) => h.auctionBid.raw,
        render: (h) => (
          <span className={styles.mono} title={h.auctionBid.raw}>
            {formatTokenAmount(h.auctionBid, appLocale)}
          </span>
        ),
      },
      {
        key: 'collateralWon',
        header: I18n.t('containers.auctions.columns.collateralWon'),
        filterType: 'text',
        filterValue: (h) => h.auctionWon.map((c) => c.raw).join(' '),
        render: (h) => (
          <TokenChipList>
            {h.auctionWon.map((c) => (
              <TokenChip key={c.raw} title={c.raw}>
                {formatTokenAmount(c, appLocale)}
              </TokenChip>
            ))}
          </TokenChipList>
        ),
      },
    ],
    [appLocale, localeTag]
  );

  return (
    <div className='main-wrapper'>
      <Helmet>
        <title>{getPageTitle(I18n.t('containers.auctions.title'))}</title>
      </Helmet>
      <Header>
        <h1 className='d-flex align-items-center gap-2'>
          <MdGavel />
          {I18n.t('containers.auctions.title')}
        </h1>
        <ButtonGroup>
          <Button
            color='link'
            size='sm'
            onClick={handleRefresh}
            disabled={isLoadingAuctions}
            className='d-inline-flex align-items-center text-nowrap mr-3 mb-2'
            data-testid='auctions-refresh-btn'
          >
            <MdRefresh className='mr-1 flex-shrink-0' />
            <span>{I18n.t('containers.auctions.refresh')}</span>
          </Button>
        </ButtonGroup>
      </Header>

      <div className='content content-fill'>
        <section>
          <div className={styles.filterBar}>
            <ButtonGroup size='sm' data-testid='auctions-tab-switch'>
              <Button
                color={activeTab === 'active' ? 'primary' : 'outline-secondary'}
                active={activeTab === 'active'}
                onClick={() => dispatch(setAuctionsActiveTab('active'))}
                data-testid='auctions-tab-active'
              >
                {`${I18n.t('containers.auctions.tabs.active')} (${batchRows.length})`}
              </Button>
              <Button
                color={activeTab === 'history' ? 'primary' : 'outline-secondary'}
                active={activeTab === 'history'}
                onClick={() => dispatch(setAuctionsActiveTab('history'))}
                data-testid='auctions-tab-history'
              >
                {`${I18n.t('containers.auctions.tabs.history')} (${history.length})`}
              </Button>
            </ButtonGroup>
          </div>

          {auctionsLoadError && (
            <Alert color='danger' data-testid='auctions-error-alert'>
              {auctionsLoadError}
            </Alert>
          )}

          {activeTab === 'active' ? (
            <DataTable<AuctionBatchRow>
              data={batchRows}
              columns={activeColumns}
              rowKey={(r) => r.rowId}
              defaultSort={{ key: 'endsAt', direction: 'asc' }}
              defaultPageSize={25}
              isLoading={isLoadingAuctions}
              locale={appLocale}
              testIdPrefix='auctions-table'
              searchPlaceholder={I18n.t('containers.auctions.searchPlaceholder')}
              searchableText={(r) =>
                [
                  r.auction.vaultId,
                  r.auction.loanSchemeId,
                  r.batch.loan.symbol,
                  ...r.batch.collaterals.map((c) => c.symbol),
                ].join(' ')
              }
              emptyMessage={I18n.t('containers.auctions.emptyActive')}
            />
          ) : historyUnavailableReason ? (
            <Alert color='info' data-testid='auctions-history-unavailable'>
              {I18n.t('containers.auctions.historyNeedsAcindex')}
            </Alert>
          ) : (
            <DataTable<AuctionHistoryItem>
              data={history}
              columns={historyColumns}
              rowKey={(h) => `${h.vaultId}-${h.batchIndex}-${h.blockHeight}`}
              defaultSort={{ key: 'blockHeight', direction: 'desc' }}
              defaultPageSize={25}
              isLoading={isLoadingAuctions}
              locale={appLocale}
              testIdPrefix='auctions-history-table'
              emptyMessage={I18n.t('containers.auctions.emptyHistory')}
            />
          )}
        </section>
      </div>

      <BidAuctionModal
        isOpen={Boolean(bidTarget.auction && bidTarget.batch)}
        auction={bidTarget.auction}
        batch={bidTarget.batch}
        tokenBalances={tokenBalances}
        isSubmitting={isSubmittingBid}
        txId={bidTxId}
        error={bidError}
        onClose={handleCloseBid}
        onSubmit={handleBidSubmit}
      />
    </div>
  );
};

export default AuctionsPage;
