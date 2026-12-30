import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useSelector } from 'react-redux';
import {
  Alert,
  Badge,
  Button,
  Nav,
  NavItem,
  NavLink,
  Spinner,
  TabContent,
  TabPane,
  Table,
} from 'reactstrap';
import { MdPause, MdPlayArrow, MdRefresh } from 'react-icons/md';
import classnames from 'classnames';
import Header from '../HeaderComponent';
import { I18n } from '../../utils/i18n';
import { getPageTitle } from '../../utils/utility';
import { RootState } from '../../app/rootTypes';
import RpcClient from '../../utils/rpc-client';
import {
  computeBlockchainSyncPct,
  computeBlockTelemetry,
  computeNetworkRates,
  computePeerSummary,
  computePeerVersionBuckets,
  computeSyncBlocksPerMin,
  fetchNodeStatsTick,
  formatBytes,
  formatDurationShort,
  formatNodeSubversion,
  formatRateKBps,
  MAX_LIVE_SAMPLES,
  RECENT_BLOCKS_WINDOW,
  TARGET_BLOCK_TIME_SEC,
} from './service';
import {
  BlockTelemetryPoint,
  LiveSamplePoint,
  NetTotalsInfo,
  NodeStatsRpcClient,
  NodeStatsTickResult,
} from './types';
import SvgAreaChart from './components/SvgAreaChart';
import PeerVersionBars from './components/PeerVersionBars';
import styles from './nodeStats.module.scss';

const POLL_INTERVAL_MS = 5000;

interface NodeStatsPageProps {
  rpcClientFactory?: () => NodeStatsRpcClient;
  pollIntervalMs?: number;
}

const NodeStatsPage: React.FC<NodeStatsPageProps> = ({
  rpcClientFactory,
  pollIntervalMs = POLL_INTERVAL_MS,
}) => {
  const { isRunning, isAppClosing } = useSelector(
    (state: RootState) => state.app
  );
  const { isRestart } = useSelector((state: RootState) => state.popover);
  // Subscribe to locale changes so translations update live
  useSelector((state: RootState) => (state.i18n as any)?.locale);

  const [activeTab, setActiveTab] = useState<'overview' | 'blocks'>('overview');
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [latest, setLatest] = useState<NodeStatsTickResult | null>(null);
  const [samples, setSamples] = useState<LiveSamplePoint[]>([]);

  const cachedBlocksRef = useRef<Map<number, BlockTelemetryPoint>>(new Map());
  const prevNetTotalsRef = useRef<NetTotalsInfo | null>(null);
  const prevHeightRef = useRef<{ height: number; tsMs: number } | null>(null);
  const inFlightRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  const canPoll = Boolean(isRunning && !isAppClosing && !isRestart);

  const runPoll = useCallback(async () => {
    if (!mountedRef.current || inFlightRef.current || !canPoll) {
      return;
    }
    inFlightRef.current = true;
    try {
      const client = rpcClientFactory ? rpcClientFactory() : new RpcClient();
      const result = await fetchNodeStatsTick(
        client,
        cachedBlocksRef.current,
        () => !mountedRef.current
      );
      if (!mountedRef.current) {
        return;
      }
      setLatest(result);
      setIsLoading(false);

      if (!result.error) {
        const rates = computeNetworkRates(
          prevNetTotalsRef.current,
          result.netTotals
        );
        if (result.netTotals) {
          prevNetTotalsRef.current = result.netTotals;
        }
        const currHeight =
          typeof result.blockchain?.blocks === 'number'
            ? result.blockchain.blocks
            : null;
        const blocksPerMin = computeSyncBlocksPerMin(
          prevHeightRef.current?.height ?? null,
          prevHeightRef.current?.tsMs ?? null,
          currHeight,
          result.capturedAtMs
        );
        if (currHeight !== null) {
          prevHeightRef.current = {
            height: currHeight,
            tsMs: result.capturedAtMs,
          };
        }

        const sample: LiveSamplePoint = {
          timestampMs: result.capturedAtMs,
          rxKBps: rates.rxKBps,
          txKBps: rates.txKBps,
          mempoolTxs: Number(result.mempool?.size ?? 0),
          mempoolUsageMb: (Number(result.mempool?.usage ?? 0)) / (1024 * 1024),
          blocksPerMin,
        };
        setSamples((prev) => [...prev.slice(-(MAX_LIVE_SAMPLES - 1)), sample]);
      }
    } finally {
      inFlightRef.current = false;
    }
  }, [canPoll, rpcClientFactory]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!canPoll || isPaused) {
      return;
    }
    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = () => {
      if (cancelled || !mountedRef.current) return;
      timerId = setTimeout(async () => {
        if (cancelled || !mountedRef.current) return;
        if (typeof document === 'undefined' || !document.hidden) {
          await runPoll();
        }
        scheduleNext();
      }, pollIntervalMs);
    };

    const handleVisibility = () => {
      if (!document.hidden && !cancelled && mountedRef.current) {
        runPoll();
      }
    };

    runPoll().then(scheduleNext);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      cancelled = true;
      if (timerId !== null) {
        clearTimeout(timerId);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [canPoll, isPaused, pollIntervalMs, runPoll]);

  const peerSummary = useMemo(
    () => computePeerSummary(latest?.peers ?? []),
    [latest?.peers]
  );

  const peerVersionBuckets = useMemo(
    () => computePeerVersionBuckets(latest?.peers ?? []),
    [latest?.peers]
  );

  const blockTelemetry = useMemo(
    () => computeBlockTelemetry(latest?.recentBlocks ?? []),
    [latest?.recentBlocks]
  );

  const latestSample = samples.length > 0 ? samples[samples.length - 1] : null;
  const syncPct = computeBlockchainSyncPct(latest?.blockchain);

  const nowSec = Math.floor((latest?.capturedAtMs ?? Date.now()) / 1000);

  return (
    <div className='main-wrapper'>
      <Helmet>
        <title>{getPageTitle(I18n.t('containers.nodeStats.title'))}</title>
      </Helmet>
      <Header>
        <h1>{I18n.t('containers.nodeStats.title')}</h1>
        <div className={styles.headerMeta}>
          <span className={styles.statusBadge} data-testid='nodestats-status'>
            <span
              className={
                isPaused || !canPoll ? styles.dotPaused : styles.dotLive
              }
            />
            {isPaused || !canPoll
              ? I18n.t('containers.nodeStats.paused')
              : I18n.t('containers.nodeStats.live')}
          </span>
          <Button
            size='sm'
            color='outline-secondary'
            onClick={() => setIsPaused((p) => !p)}
            data-testid='nodestats-toggle-pause'
          >
            {isPaused ? <MdPlayArrow /> : <MdPause />}{' '}
            {isPaused
              ? I18n.t('containers.nodeStats.resume')
              : I18n.t('containers.nodeStats.pause')}
          </Button>
          <Button
            size='sm'
            color='outline-primary'
            onClick={() => runPoll()}
            disabled={!canPoll}
            data-testid='nodestats-refresh'
          >
            <MdRefresh /> {I18n.t('containers.nodeStats.refresh')}
          </Button>
        </div>
      </Header>

      <div className='content'>
        {!canPoll && (
          <Alert color='info' data-testid='nodestats-node-inactive'>
            {I18n.t('containers.nodeStats.nodeNotReady')}
          </Alert>
        )}

        {latest?.error && (
          <Alert color='warning' data-testid='nodestats-error'>
            {latest.error}
          </Alert>
        )}

        <Nav tabs className={styles.tabsBar}>
          <NavItem>
            <NavLink
              className={classnames({ active: activeTab === 'overview' })}
              onClick={() => setActiveTab('overview')}
              role='button'
              data-testid='nodestats-tab-overview'
            >
              {I18n.t('containers.nodeStats.tabOverview')}
            </NavLink>
          </NavItem>
          <NavItem>
            <NavLink
              className={classnames({ active: activeTab === 'blocks' })}
              onClick={() => setActiveTab('blocks')}
              role='button'
              data-testid='nodestats-tab-blocks'
            >
              {I18n.t('containers.nodeStats.tabBlocks', {
                count: RECENT_BLOCKS_WINDOW,
              })}
            </NavLink>
          </NavItem>
        </Nav>

        {isLoading && !latest && canPoll ? (
          <div className='d-flex align-items-center gap-2 py-4'>
            <Spinner size='sm' />
            <span>{I18n.t('containers.nodeStats.loading')}</span>
          </div>
        ) : (
          <TabContent activeTab={activeTab}>
            <TabPane tabId='overview'>
              <div className={styles.kpiGrid}>
                <div className={styles.kpiCard} data-testid='kpi-chain'>
                  <div className={styles.kpiLabel}>
                    {I18n.t('containers.nodeStats.kpiChain')}
                  </div>
                  <div className={styles.kpiValue}>
                    {latest?.blockchain
                      ? `${latest.blockchain.blocks.toLocaleString()} / ${latest.blockchain.headers.toLocaleString()}`
                      : '–'}
                  </div>
                  <div className={styles.kpiSub}>
                    {latest?.blockchain
                      ? `${latest.blockchain.chain} · ${syncPct.toFixed(2)}% · ${formatBytes(
                          latest.blockchain.size_on_disk
                        )}${latest.blockchain.pruned ? ' (pruned)' : ''}`
                      : '–'}
                  </div>
                </div>

                <div className={styles.kpiCard} data-testid='kpi-peers'>
                  <div className={styles.kpiLabel}>
                    {I18n.t('containers.nodeStats.kpiPeers')}
                  </div>
                  <div className={styles.kpiValue}>{peerSummary.total}</div>
                  <div className={styles.kpiSub}>
                    {I18n.t('containers.nodeStats.peersSub', {
                      outbound: peerSummary.outbound,
                      inbound: peerSummary.inbound,
                      ping:
                        peerSummary.medianPingMs !== null
                          ? `${peerSummary.medianPingMs.toFixed(0)} ms`
                          : '–',
                    })}
                  </div>
                </div>

                <div className={styles.kpiCard} data-testid='kpi-mempool'>
                  <div className={styles.kpiLabel}>
                    {I18n.t('containers.nodeStats.kpiMempool')}
                  </div>
                  <div className={styles.kpiValue}>
                    {latest?.mempool
                      ? `${latest.mempool.size.toLocaleString()} tx`
                      : '–'}
                  </div>
                  <div className={styles.kpiSub}>
                    {latest?.mempool
                      ? `${formatBytes(latest.mempool.usage)} / ${formatBytes(
                          latest.mempool.maxmempool
                        )}`
                      : '–'}
                  </div>
                </div>

                <div className={styles.kpiCard} data-testid='kpi-traffic'>
                  <div className={styles.kpiLabel}>
                    {I18n.t('containers.nodeStats.kpiNetwork')}
                  </div>
                  <div className={styles.kpiValue}>
                    {latestSample
                      ? `↓ ${formatRateKBps(latestSample.rxKBps)}`
                      : '–'}
                  </div>
                  <div className={styles.kpiSub}>
                    {latest?.netTotals
                      ? `↑ ${formatRateKBps(
                          latestSample?.txKBps ?? 0
                        )} · Σ ↓${formatBytes(
                          latest.netTotals.totalbytesrecv
                        )} / ↑${formatBytes(latest.netTotals.totalbytessent)}`
                      : '–'}
                  </div>
                </div>
              </div>

              <div className={styles.chartsGrid}>
                <SvgAreaChart
                  title={I18n.t('containers.nodeStats.chartNetworkTitle')}
                  unit='KB/s'
                  testId='chart-network-throughput'
                  emptyText={I18n.t('containers.nodeStats.collectingSamples')}
                  xStartLabel={I18n.t('containers.nodeStats.sessionStart')}
                  xEndLabel={I18n.t('containers.nodeStats.now')}
                  series={[
                    {
                      id: 'rx',
                      label: I18n.t('containers.nodeStats.rxLabel'),
                      color: '#06b6d4',
                      values: samples.map((s) => s.rxKBps),
                      latestFormatted: latestSample
                        ? formatRateKBps(latestSample.rxKBps)
                        : '–',
                    },
                    {
                      id: 'tx',
                      label: I18n.t('containers.nodeStats.txLabel'),
                      color: '#f43f5e',
                      values: samples.map((s) => s.txKBps),
                      latestFormatted: latestSample
                        ? formatRateKBps(latestSample.txKBps)
                        : '–',
                    },
                  ]}
                />

                <SvgAreaChart
                  title={I18n.t('containers.nodeStats.chartMempoolTitle')}
                  unit='tx'
                  testId='chart-mempool'
                  emptyText={I18n.t('containers.nodeStats.collectingSamples')}
                  xStartLabel={I18n.t('containers.nodeStats.sessionStart')}
                  xEndLabel={I18n.t('containers.nodeStats.now')}
                  series={[
                    {
                      id: 'mempool-tx',
                      label: I18n.t('containers.nodeStats.mempoolTxLabel'),
                      color: '#a855f7',
                      values: samples.map((s) => s.mempoolTxs),
                      latestFormatted: latestSample
                        ? `${latestSample.mempoolTxs}`
                        : '–',
                    },
                  ]}
                />
              </div>

              <div className={styles.chartsGrid}>
                <PeerVersionBars buckets={peerVersionBuckets} />

                <div className={styles.chartCard}>
                  <div className={styles.chartHeader}>
                    <h3 className={styles.chartTitle}>
                      {I18n.t('containers.nodeStats.nodeInfoTitle')}
                    </h3>
                  </div>
                  <Table size='sm' borderless className={styles.peersTable}>
                    <tbody>
                      <tr>
                        <td>{I18n.t('containers.nodeStats.subversion')}</td>
                        <td
                          className={styles.mono}
                          title={latest?.network?.subversion || undefined}
                        >
                          {latest?.network?.subversion
                            ? formatNodeSubversion(latest.network.subversion)
                            : '–'}
                        </td>
                      </tr>
                      <tr>
                        <td>{I18n.t('containers.nodeStats.protocolVersion')}</td>
                        <td className={styles.mono}>
                          {latest?.network?.protocolversion ?? '–'}
                        </td>
                      </tr>
                      <tr>
                        <td>{I18n.t('containers.nodeStats.syncRate')}</td>
                        <td>
                          {latestSample
                            ? `${latestSample.blocksPerMin.toFixed(1)} ${I18n.t(
                                'containers.nodeStats.blocksPerMin'
                              )}`
                            : '–'}
                        </td>
                      </tr>
                      <tr>
                        <td>{I18n.t('containers.nodeStats.minMempoolFee')}</td>
                        <td className={styles.mono}>
                          {latest?.mempool
                            ? `${latest.mempool.mempoolminfee} DFI/kB`
                            : '–'}
                        </td>
                      </tr>
                    </tbody>
                  </Table>
                  <div className={styles.notice}>
                    {I18n.t('containers.nodeStats.zeroSideEffectNotice')}
                  </div>
                </div>
              </div>

              <div className={styles.peersCard} data-testid='active-peers-table'>
                <div className={styles.peersHeader}>
                  <h3 className={styles.chartTitle}>
                    {I18n.t('containers.nodeStats.activePeersTitle')} (
                    {peerSummary.total})
                  </h3>
                </div>
                {latest?.peers && latest.peers.length > 0 ? (
                  <div className='table-responsive'>
                    <Table size='sm' hover className={styles.peersTable}>
                      <thead>
                        <tr>
                          <th>{I18n.t('containers.nodeStats.colAddress')}</th>
                          <th>{I18n.t('containers.nodeStats.colVersion')}</th>
                          <th>{I18n.t('containers.nodeStats.colDirection')}</th>
                          <th>{I18n.t('containers.nodeStats.colHeight')}</th>
                          <th>{I18n.t('containers.nodeStats.colPing')}</th>
                          <th>{I18n.t('containers.nodeStats.colTraffic')}</th>
                          <th>{I18n.t('containers.nodeStats.colUptime')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {latest.peers.map((peer) => (
                          <tr key={`${peer.id}-${peer.addr}`}>
                            <td className={styles.mono}>{peer.addr}</td>
                            <td
                              className={styles.mono}
                              title={peer.subver || undefined}
                            >
                              {peer.subver
                                ? formatNodeSubversion(peer.subver)
                                : '–'}
                            </td>
                            <td>
                              <Badge
                                color={peer.inbound ? 'secondary' : 'info'}
                                pill
                              >
                                {peer.inbound
                                  ? I18n.t('containers.nodeStats.inbound')
                                  : I18n.t('containers.nodeStats.outbound')}
                              </Badge>
                            </td>
                            <td>
                              {peer.synced_blocks >= 0
                                ? peer.synced_blocks.toLocaleString()
                                : '–'}
                            </td>
                            <td>
                              {typeof peer.pingtime === 'number'
                                ? `${(peer.pingtime * 1000).toFixed(0)} ms`
                                : '–'}
                            </td>
                            <td className={styles.mono}>
                              ↓{formatBytes(peer.bytesrecv)} / ↑
                              {formatBytes(peer.bytessent)}
                            </td>
                            <td>
                              {peer.conntime > 0
                                ? formatDurationShort(
                                    Math.max(0, nowSec - peer.conntime)
                                  )
                                : '–'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  </div>
                ) : (
                  <div className='p-3 text-muted'>
                    {I18n.t('containers.nodeStats.noPeers')}
                  </div>
                )}
              </div>
            </TabPane>

            <TabPane tabId='blocks'>
              <div className={styles.kpiGrid}>
                <div className={styles.kpiCard}>
                  <div className={styles.kpiLabel}>
                    {I18n.t('containers.nodeStats.avgBlockTime')}
                  </div>
                  <div className={styles.kpiValue}>
                    {blockTelemetry.avgBlockTimeSec !== null
                      ? `${blockTelemetry.avgBlockTimeSec.toFixed(1)} s`
                      : '–'}
                  </div>
                  <div className={styles.kpiSub}>
                    {I18n.t('containers.nodeStats.targetBlockTime', {
                      sec: TARGET_BLOCK_TIME_SEC,
                    })}
                  </div>
                </div>

                <div className={styles.kpiCard}>
                  <div className={styles.kpiLabel}>
                    {I18n.t('containers.nodeStats.avgBlockSize')}
                  </div>
                  <div className={styles.kpiValue}>
                    {blockTelemetry.avgSizeKb !== null
                      ? `${blockTelemetry.avgSizeKb.toFixed(1)} KB`
                      : '–'}
                  </div>
                  <div className={styles.kpiSub}>
                    {I18n.t('containers.nodeStats.sampledBlocks', {
                      count: blockTelemetry.points.length,
                    })}
                  </div>
                </div>

                <div className={styles.kpiCard}>
                  <div className={styles.kpiLabel}>
                    {I18n.t('containers.nodeStats.avgTxPerBlock')}
                  </div>
                  <div className={styles.kpiValue}>
                    {blockTelemetry.avgTxPerBlock !== null
                      ? blockTelemetry.avgTxPerBlock.toFixed(1)
                      : '–'}
                  </div>
                  <div className={styles.kpiSub}>
                    {blockTelemetry.points.length > 0
                      ? `#${blockTelemetry.points[0].height.toLocaleString()} – #${blockTelemetry.points[
                          blockTelemetry.points.length - 1
                        ].height.toLocaleString()}`
                      : '–'}
                  </div>
                </div>
              </div>

              <div className={styles.chartsGrid}>
                <SvgAreaChart
                  title={I18n.t('containers.nodeStats.chartBlockTimeTitle')}
                  unit='s'
                  testId='chart-block-time'
                  emptyText={I18n.t('containers.nodeStats.noBlockData')}
                  targetLine={{
                    value: TARGET_BLOCK_TIME_SEC,
                    label: `${TARGET_BLOCK_TIME_SEC}s`,
                  }}
                  xStartLabel={
                    blockTelemetry.points.length > 0
                      ? `#${blockTelemetry.points[0].height}`
                      : ''
                  }
                  xEndLabel={
                    blockTelemetry.points.length > 0
                      ? `#${blockTelemetry.points[blockTelemetry.points.length - 1].height}`
                      : ''
                  }
                  series={[
                    {
                      id: 'block-time',
                      label: I18n.t('containers.nodeStats.blockTimeLabel'),
                      color: '#3b82f6',
                      values: blockTelemetry.points.map((p) => p.intervalSec),
                    },
                  ]}
                />

                <SvgAreaChart
                  title={I18n.t('containers.nodeStats.chartBlockSizeTitle')}
                  unit='KB'
                  testId='chart-block-size'
                  emptyText={I18n.t('containers.nodeStats.noBlockData')}
                  xStartLabel={
                    blockTelemetry.points.length > 0
                      ? `#${blockTelemetry.points[0].height}`
                      : ''
                  }
                  xEndLabel={
                    blockTelemetry.points.length > 0
                      ? `#${blockTelemetry.points[blockTelemetry.points.length - 1].height}`
                      : ''
                  }
                  series={[
                    {
                      id: 'block-size',
                      label: I18n.t('containers.nodeStats.blockSizeLabel'),
                      color: '#10b981',
                      values: blockTelemetry.points.map((p) => p.sizeKb),
                    },
                  ]}
                />

                <SvgAreaChart
                  title={I18n.t('containers.nodeStats.chartTxPerBlockTitle')}
                  unit='tx'
                  testId='chart-block-tx'
                  emptyText={I18n.t('containers.nodeStats.noBlockData')}
                  xStartLabel={
                    blockTelemetry.points.length > 0
                      ? `#${blockTelemetry.points[0].height}`
                      : ''
                  }
                  xEndLabel={
                    blockTelemetry.points.length > 0
                      ? `#${blockTelemetry.points[blockTelemetry.points.length - 1].height}`
                      : ''
                  }
                  series={[
                    {
                      id: 'block-tx',
                      label: I18n.t('containers.nodeStats.txPerBlockLabel'),
                      color: '#f59e0b',
                      values: blockTelemetry.points.map((p) => p.nTx),
                    },
                  ]}
                />
              </div>
            </TabPane>
          </TabContent>
        )}
      </div>
    </div>
  );
};

export default NodeStatsPage;
