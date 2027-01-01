import React, { useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Table,
  CardBody,
  FormGroup,
  Row,
  Col,
} from 'reactstrap';
import { CustomInput } from '../../../../components/BootstrapCompat';
import styles from './TransactionTable.module.scss';
import { I18n } from '../../../../utils/i18n';
import {
  MdArrowDownward,
  MdArrowUpward,
  MdSwapHoriz,
} from 'react-icons/md';
import ValueLi from 'src/components/KeyValueLi/ValueLi';
import axios from 'axios';
import {
  fetchWalletTxnsRequest,
  fetchWalletTokenTransactionsListRequestLoading,
  fetchBlockDataForTrxRequestLoading,
  fetchWalletTokenTransactionsListResetRequest,
  accountHistoryCountRequest,
} from '../../reducer';
import {
  fetchInstantBalanceRequest,
  fetchInstantPendingBalanceRequest,
  fetchAccountTokensRequest,
} from '../../../WalletPage/reducer';
import {
  ACCOUNT_TO_ACCOUNT_LABEL,
  ACCOUNT_TO_UTXOS_LABEL,
  ADD_POOL_LIQUIDITY_LABEL,
  ANY_ACCOUNT_TO_ACCOUNT_LABEL,
  COMMISSION_CATEGORY_LABEL,
  DATE_FORMAT_CSV,
  POOL_SWAP_CATEGORY_LABEL,
  RECIEVEE_CATEGORY_LABEL,
  RECIEVE_CATEGORY_LABEL,
  REMOVE_LIQUIDITY_LABEL,
  REWARDS_CATEGORY_LABEL,
  REWARD_CATEGORY_LABEL,
  SENT_CATEGORY_LABEL,
  UTXOS_TO_ACCOUNT_LABEL,
} from '../../../../constants';
import { getErrorMessage, getFormattedTime } from '../../../../utils/utility';
import BigNumber from 'bignumber.js';
import CustomPaginationComponent from '../../../../components/CustomPagination';
import AbandonTxModal, {
  AbandonTxTarget,
} from '../../../../components/AbandonTxModal';
import { getListAccountHistory } from '../../service';
import { isHistoryCancelledError } from '../../../../utils/accountHistoryQueue';
import Loader from '../../../../components/Loader';
import { fetchBlockCountRequest } from '../../../BlockchainPage/reducer';
import moment from 'moment';
import { useRef } from 'react';
import { connect } from 'react-redux';
import DownloadCsvModal from '../DownloadCsvModal';
import TxnDropdown from 'src/components/TxnDropdown';

interface TransactionProps {
  minBlockHeight: number;
  blockCount: number;
  accountHistoryCount: number;
  unit: string;
  walletTxnCount: number;
  walletTxns: {
    txnId: string;
    category: string;
    time: string;
    amount: number;
    unit: string;
    height: number;
  }[];
  fetchWalletTxns: (
    currentPage: number,
    pageSize: number,
    intialLoad?: boolean
  ) => void;
  tokenSymbol: string;
  fetchWalletTokenTransactionsListRequestLoading: (
    symbol: string,
    limit: number,
    includeRewards: boolean,
    pageNum: number,
    cancelToken?: string,
    minBlockHeight?: number
  ) => void;
  fetchBlockDataForTrxRequestLoading: (trxData: any[]) => void;
  data: any[];
  isLoading: boolean;
  isError: string;
  combineAccountHistoryData: any;
  fetchWalletTokenTransactionsListResetRequest: () => void;
  accountHistoryCountRequest: ({ no_rewards, token }) => void;
  fetchBlockCount: () => void;
  fetchInstantBalanceRequest?: () => void;
  fetchInstantPendingBalanceRequest?: () => void;
  fetchAccountTokensRequest?: () => void;
  CsvModalOpen: boolean;
  setCsvModalOpen: (value: boolean | ((prevVar: boolean) => boolean)) => void;
  isOpen: boolean;
  handleCsvButtonClick: () => void;
  tokens: any[];
  tokenClicked: string;
  setTokenClicked: (value: string | ((prevVar: string) => string)) => void;
}

const TransactionTable: React.FunctionComponent<TransactionProps> = (
  props: TransactionProps
) => {
  const {
    minBlockHeight,
    accountHistoryCount,
    accountHistoryCountRequest,
    fetchWalletTokenTransactionsListRequestLoading,
    tokenSymbol,
    data,
    isLoading,
    isError,
    combineAccountHistoryData,
    blockCount,
    fetchBlockCount,
    fetchInstantBalanceRequest: refreshBalance,
    fetchInstantPendingBalanceRequest: refreshPendingBalance,
    fetchAccountTokensRequest: refreshAccountTokens,
    CsvModalOpen,
    handleCsvButtonClick,
    tokens,
    tokenClicked,
    setTokenClicked,
  } = props;

  const [currentPage, setCurrentPage] = useState(1);
  const [tableRows, setTableRows] = useState<any[]>([]);
  const [abandonTarget, setAbandonTarget] = useState<AbandonTxTarget | null>(
    null
  );
  const [transactionData, setTransationData] = useState<any>([]);
  const [includeRewards, setIncludeRewards] = useState(false);
  const [downloadDisable, setDownloadDisable] = useState(false);
  const pageSize = 10;
  const total = accountHistoryCount;
  const pagesCount = Math.ceil(total / pageSize);
  const textLimit = 26;
  const from = (currentPage - 1) * pageSize + 1;
  const to = Math.min(total, currentPage * pageSize);
  const [modal, setModal] = useState(true);
  const [error, setError] = useState('');
  const [reqData, setData] = useState({
    blockHeight: blockCount,
    limit: 100,
    token: tokenSymbol,
    no_rewards: true,
  });

  useEffect(() => {
    fetchBlockCount();
  }, [CsvModalOpen]);

  useEffect(() => {
    if (!CsvModalOpen) {
      return;
    }
    let cancelled = false;
    const getData = async () => {
      let txns;
      try {
        setDownloadDisable(true);
        txns = await getListAccountHistory({
          ...reqData,
          isCancelled: () => cancelled,
        });
        if (cancelled) {
          return;
        }
        if (txns.length != 0 && blockCount != 0) {
          setDownloadDisable(false);
        }
        txns = txns.map((txn) => {
          return {
            ...txn,
            blockHeight: txn.notInMempool
              ? 'Not in mempool'
              : txn.isPending
              ? 'Pending'
              : txn.blockHeight,
            blockTime: txn.blockTime
              ? moment.unix(txn.blockTime).format(DATE_FORMAT_CSV)
              : '',
          };
        });
        setTransationData(txns);
      } catch (err) {
        if (cancelled || isHistoryCancelledError(err)) {
          return;
        }
        const errorMessage = getErrorMessage(err);
        setError(errorMessage);
      }
    };
    getData();
    return () => {
      cancelled = true;
    };
  }, [
    CsvModalOpen,
    reqData.limit,
    reqData.no_rewards,
    reqData.blockHeight,
    tokenSymbol,
  ]);

  const handleRegularNumInputs = (
    event: { target: { name: string; value: any } },
    field: string
  ) => {
    setData({
      ...reqData,
      [field]: Number(event.target.value),
    });
    setError('');
  };

  const toggle = async () => {
    setModal(!modal);
    setData({
      blockHeight: blockCount,
      limit: 100,
      token: tokenSymbol,
      no_rewards: false,
    });
    handleCsvButtonClick();
  };

  const handleCheckBox = () => {
    setData({
      ...reqData,
      no_rewards: !reqData.no_rewards,
    });
  };

  const handleDownloadWindow = () => {
    if (!error) {
      handleCsvButtonClick();
      return true;
    } else {
      return false;
    }
  };

  useEffect(() => {
    setError('');
    setData({
      ...reqData,
      blockHeight: blockCount,
      token: tokenSymbol,
      no_rewards: true,
      limit: 100,
    });
  }, [CsvModalOpen]);

  const fileName = `${I18n.t(
    'containers.wallet.walletPage.transactions'
  )}_${getFormattedTime()}.csv`;

  const sourceArray: any = useRef([]);
  let source;

  useEffect(() => {
    accountHistoryCountRequest({
      no_rewards: !includeRewards,
      token: tokenSymbol,
    });
  }, [includeRewards, tokenSymbol]);

  const fetchData = (pageNum, cancelToken) => {
    setCurrentPage(pageNum);
    if (pageNum === 1) {
      fetchWalletTokenTransactionsListRequestLoading(
        tokenSymbol,
        pageSize,
        includeRewards,
        pageNum,
        cancelToken
      );
    } else {
      fetchWalletTokenTransactionsListRequestLoading(
        tokenSymbol,
        pageSize,
        includeRewards,
        pageNum,
        cancelToken,
        minBlockHeight
      );
    }
  };

  useEffect(() => {
    return () => {
      sourceArray.current.map((source) => {
        source.cancel('request cancel');
      });
    };
  }, []);

  useEffect(() => {
    setTableRows([...data]);
  }, [data]);

  useEffect(() => {
    source = axios.CancelToken.source();
    sourceArray.current.push(source);
    fetchData(1, source.token);
  }, [includeRewards, tokenSymbol]);

  useEffect(() => {
    setData({
      ...reqData,
      blockHeight: blockCount,
    });
  }, [blockCount]);

  const maxBlock = () => {
    setData({
      ...reqData,
      blockHeight: blockCount,
    });
  };

  const getTxnsTypeIcon = (type: string) => {
    const RECEIVE = 'receive';
    const SEND = 'send';
    const BLOCK_REWARD = 'blockReward';
    if ([SENT_CATEGORY_LABEL, ACCOUNT_TO_UTXOS_LABEL, SEND].includes(type)) {
      return <MdArrowUpward className={styles.typeIcon} />;
    }
    if (
      [
        COMMISSION_CATEGORY_LABEL,
        RECIEVE_CATEGORY_LABEL,
        REWARDS_CATEGORY_LABEL,
        REWARD_CATEGORY_LABEL,
        RECEIVE,
        REMOVE_LIQUIDITY_LABEL,
        BLOCK_REWARD,
      ].includes(type)
    ) {
      return <MdArrowDownward className={styles.typeIconDownward} />;
    }
    if (type === POOL_SWAP_CATEGORY_LABEL) {
      return <MdSwapHoriz className={styles.typeIcon} />;
    }
    return <MdArrowUpward className={styles.typeIcon} />;
  };

  const getTxnsType = (type: string) => {
    const SEND = 'send';
    const RECEIVE = 'receive';
    const BLOCK_REWARD = 'blockReward';
    const walletTxnsLabel = 'containers.wallet.walletTxns';
    const swapLabel = 'containers.swap';
    const walletLabel = 'containers.wallet.walletPage';
    let label = type;
    switch (type) {
      case SENT_CATEGORY_LABEL:
        label = I18n.t(`${walletTxnsLabel}.sent`);
        break;
      case POOL_SWAP_CATEGORY_LABEL:
        label = I18n.t(`${swapLabel}.swapPage.swap`);
        break;
      case REWARDS_CATEGORY_LABEL:
      case REWARD_CATEGORY_LABEL:
        label = I18n.t(`${swapLabel}.addLiquidity.reward`);
        break;
      case ACCOUNT_TO_UTXOS_LABEL:
        label = I18n.t(`${walletTxnsLabel}.accountToUtxos`);
        break;
      case ANY_ACCOUNT_TO_ACCOUNT_LABEL:
      case ACCOUNT_TO_ACCOUNT_LABEL:
        label = I18n.t(`${walletTxnsLabel}.accountToAccount`);
        break;
      case UTXOS_TO_ACCOUNT_LABEL:
        label = I18n.t(`${walletTxnsLabel}.utxosToAccount`);
        break;
      case ADD_POOL_LIQUIDITY_LABEL:
        label = I18n.t(`${walletTxnsLabel}.addPoolLiquidity`);
        break;
      case REMOVE_LIQUIDITY_LABEL:
        label = I18n.t(`${walletTxnsLabel}.removePoolLiquidity`);
        break;
      case SEND:
        label = I18n.t(`${walletLabel}.send`);
        break;
      case RECEIVE:
        label = I18n.t(`${walletLabel}.receive`);
        break;
      case COMMISSION_CATEGORY_LABEL:
        label = I18n.t(`${walletLabel}.commission`);
        break;
      case BLOCK_REWARD:
        label = I18n.t(`${walletLabel}.blockReward`);
        break;
      default:
        break;
    }
    return label;
  };

  const walletTxnList = () => {
    if (isLoading || combineAccountHistoryData.isLoading)
      return (
        <Card className='table-responsive-md'>
          <CardBody className='d-flex align-items-center gap-3'>
            <Loader size={20} />
            <div>
              <div>{I18n.t('containers.wallet.walletPage.loadingHistory')}</div>
              <small className='text-muted'>
                {I18n.t('containers.wallet.walletPage.loadingHistoryHint')}
              </small>
            </div>
          </CardBody>
        </Card>
      );
    if (isError || combineAccountHistoryData.isError)
      return <div>{isError || combineAccountHistoryData.isError}</div>;
    if (!data.length || !tableRows.length)
      return (
        <Card className='table-responsive-md'>
          <CardBody>
            {I18n.t('containers.wallet.walletTxns.noTransactions')}
          </CardBody>
        </Card>
      );

    const hasNotInMempool = tableRows.some((item) => item.notInMempool);

    const handleTxAbandoned = () => {
      refreshBalance?.();
      refreshPendingBalance?.();
      refreshAccountTokens?.();
      accountHistoryCountRequest({
        no_rewards: !includeRewards,
        token: tokenSymbol,
      });
      const refreshSource = axios.CancelToken.source();
      sourceArray.current.push(refreshSource);
      fetchData(currentPage, refreshSource.token);
    };

    return (
      <>
        {hasNotInMempool && (
          <Alert
            color='warning'
            className='small mb-3'
            data-testid='tx-not-in-mempool-alert'
          >
            {I18n.t('containers.wallet.walletPage.notInMempoolNotice')}
          </Alert>
        )}
        <Card className={`${styles.card} table-responsive-md`}>
          <Table className={styles.table}>
            <tbody>
              {tableRows.map((item, id) => (
                <tr key={`${currentPage}-${id}`}>
                  <td>{getTxnsTypeIcon(item.type)}</td>
                  <td>
                    <div className='d-flex flex-wrap align-items-center gap-2'>
                      <span>{getTxnsType(item.type)}</span>
                      {item.notInMempool ? (
                        <>
                          <Badge
                            color='danger'
                            data-testid='tx-not-in-mempool-badge'
                          >
                            {I18n.t(
                              'containers.wallet.walletPage.notInMempool'
                            )}
                          </Badge>
                          {item.txid && (
                            <Button
                              size='sm'
                              color='outline-danger'
                              className='py-0 px-2'
                              data-testid='tx-abandon-btn'
                              onClick={() =>
                                setAbandonTarget({
                                  txid: item.txid,
                                  amountSummary: (item.amountData || [])
                                    .map((a) => `${a.amount} ${a.unit}`)
                                    .join(', '),
                                })
                              }
                            >
                              {I18n.t('containers.wallet.walletPage.abandonTx')}
                            </Button>
                          )}
                        </>
                      ) : (
                        item.isPending && (
                          <Badge color='warning' data-testid='tx-pending-badge'>
                            {I18n.t('containers.wallet.walletPage.pending')}
                          </Badge>
                        )
                      )}
                    </div>
                    <div className={styles.unit}>{item.blockTime}</div>
                  </td>
                  <td>
                    {item.amountData.length > 0 ? (
                      item.amountData.map((amountD, amountId) => (
                        <div
                          key={`${amountD.unit}-${amountId}`}
                          className={
                            item.type === REWARD_CATEGORY_LABEL ||
                            item.type === RECIEVEE_CATEGORY_LABEL ||
                            item.type === REWARDS_CATEGORY_LABEL ||
                            new BigNumber(amountD.amount).gt(0)
                              ? `${styles.colorGreen} ${styles.amount}`
                              : styles.amount
                          }
                        >
                          {amountD.amount}
                          &nbsp;
                          <span className={styles.unit}>{amountD.unit}</span>
                        </div>
                      ))
                    ) : (
                      <div className={styles.unit}>—</div>
                    )}
                  </td>
                  {item.txid ? (
                    <td>
                      <div className={`${styles.txidvalue} ${styles.copyIcon}`}>
                        <ValueLi
                          value={item.txid}
                          copyable={true}
                          textLimit={textLimit}
                        />
                      </div>
                    </td>
                  ) : (
                    <td className={`${styles.txid__na}`}>
                      {I18n.t('containers.wallet.walletPage.txidNotApplicable')}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <CustomPaginationComponent
          label={I18n.t('containers.wallet.walletPage.txPaginationRange', {
            to,
            total,
            from,
          })}
          data={data}
          currentPage={currentPage}
          pagesCount={pagesCount}
          handlePageClick={fetchData}
          cancelToken={source?.token}
        />
        <AbandonTxModal
          target={abandonTarget}
          onClose={() => setAbandonTarget(null)}
          onAbandoned={handleTxAbandoned}
        />
      </>
    );
  };

  return (
    <section className='mb-5'>
      <div className={styles.container}>
        <div className={styles.dropDown}>
          <h2>
            {I18n.t('containers.transaction.transactionPage.filterByAsset')}
          </h2>
          <small className='text-muted '>
            <TxnDropdown
              tokenMap={tokens}
              tokenClicked={tokenClicked}
              setTokenClicked={setTokenClicked}
            />
          </small>
        </div>
        <div className='btn-group'>
          <FormGroup>
            <CustomInput
              type='checkbox'
              id='includeRewards'
              label={I18n.t(
                'containers.transaction.transactionPage.includeRewards'
              )}
              checked={includeRewards}
              onChange={() => {
                setIncludeRewards(!includeRewards);
              }}
            />
          </FormGroup>
        </div>
        <DownloadCsvModal
          downloadDisable={downloadDisable}
          reqData={reqData}
          transactionData={transactionData}
          handleDownloadWindow={handleDownloadWindow}
          filename={fileName}
          error={error}
          handleCheckBox={handleCheckBox}
          handleRegularNumInputs={handleRegularNumInputs}
          toggle={toggle}
          tokenSymbol={tokenSymbol}
          CsvModalOpen={CsvModalOpen}
          handleCsvButtonClick={handleCsvButtonClick}
          maxBlock={maxBlock}
        />
      </div>
      <Row>
        <Col xs='12'>{walletTxnList()}</Col>
      </Row>
    </section>
  );
};

const mapStateToProps = (state) => {
  const {
    settings,
    transaction: {
      listAccountHistoryData: { isLoading, data, isError },
      combineAccountHistoryData,
      walletTxns,
      walletTxnCount,
      accountHistoryCount,
      minBlockHeight,
    },
    blockchain,
  } = state;
  return {
    walletTxns,
    walletTxnCount,
    unit: settings.appConfig.unit,
    combineAccountHistoryData,
    isLoading,
    data,
    isError,
    accountHistoryCount,
    minBlockHeight,
    blockCount: blockchain.blockCount,
  };
};

const mapDispatchToProps = {
  fetchWalletTxns: (currentPage, pageSize, intialLoad) =>
    fetchWalletTxnsRequest({ currentPage, pageSize, intialLoad }),
  fetchWalletTokenTransactionsListRequestLoading: (
    symbol: string,
    limit: number,
    includeRewards: boolean,
    pageNum: number,
    cancelToken?: string,
    minBlockHeight?: number
  ) =>
    fetchWalletTokenTransactionsListRequestLoading({
      symbol,
      limit,
      includeRewards,
      pageNum,
      cancelToken,
      minBlockHeight,
    }),
  fetchBlockDataForTrxRequestLoading: (trxArray) =>
    fetchBlockDataForTrxRequestLoading(trxArray),
  fetchWalletTokenTransactionsListResetRequest,
  accountHistoryCountRequest: ({ no_rewards, token }) =>
    accountHistoryCountRequest({ no_rewards, token }),
  fetchBlockCount: () => fetchBlockCountRequest(),
  fetchInstantBalanceRequest: () => fetchInstantBalanceRequest(),
  fetchInstantPendingBalanceRequest: () => fetchInstantPendingBalanceRequest(),
  fetchAccountTokensRequest: () => fetchAccountTokensRequest(),
};

export default connect(mapStateToProps, mapDispatchToProps)(TransactionTable);
