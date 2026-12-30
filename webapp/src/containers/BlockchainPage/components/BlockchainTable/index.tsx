import React, { useEffect, useMemo, useState } from 'react';
import moment from 'moment';
import { Link } from 'react-router-dom';
import { connect } from 'react-redux';
import DataTable, { DataTableColumn } from '../../../../components/DataTable';
import { I18n } from '../../../../utils/i18n';
import { fetchBlocksRequest } from '../../reducer';
import { BLOCKCHAIN_BLOCK_BASE_PATH } from '../../../../constants';
import { BLOCK_PAGE_SIZE } from '../../../../constants/configs';

interface BlockItem {
  height: number;
  hash?: string;
  time: string;
  timestamp?: number;
  nTxns: string | number;
  size: string | number;
}

interface BlockchainTableProps {
  locale?: string;
  blocks: BlockItem[];
  blockCount: number;
  isLoadingBlocks: boolean;
  isBlocksLoaded: boolean;
  blocksLoadError: string;
  fetchBlocks: (currentPage: number, pageSize: number) => void;
}

const BLOCK_PAGE_SIZE_OPTIONS = [10, 25, 50];

const BlockchainTable: React.FunctionComponent<BlockchainTableProps> = ({
  locale = 'en',
  blocks,
  blockCount,
  isLoadingBlocks,
  isBlocksLoaded,
  fetchBlocks,
}) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(BLOCK_PAGE_SIZE);

  useEffect(() => {
    fetchBlocks(currentPage, pageSize);
  }, []);

  const handlePageChange = (pageNumber: number) => {
    setCurrentPage(pageNumber);
    fetchBlocks(pageNumber, pageSize);
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setCurrentPage(1);
    fetchBlocks(1, nextSize);
  };

  const localeTag = locale === 'de' ? 'de-DE' : 'en-US';
  const to = Math.max(blockCount - (currentPage - 1) * pageSize, 0);
  const from = Math.max(to - pageSize + 1, blockCount > 0 ? 1 : 0);

  const rangeLabel =
    blockCount > 0
      ? I18n.t('containers.blockChainPage.blockChainTable.paginationRange', {
          from: from.toLocaleString(localeTag),
          to: to.toLocaleString(localeTag),
          total: blockCount.toLocaleString(localeTag),
        })
      : undefined;

  const columns = useMemo<DataTableColumn<BlockItem>[]>(
    () => [
      {
        key: 'height',
        header: I18n.t('containers.blockChainPage.blockChainTable.height'),
        sortable: true,
        sortValue: (b) => Number(b.height ?? 0),
        filterType: 'numberRange',
        filterValue: (b) => Number(b.height ?? 0),
        render: (b) => (
          <Link
            to={`${BLOCKCHAIN_BLOCK_BASE_PATH}/${b.height}`}
            className='text-nowrap'
          >
            {Number(b.height ?? 0).toLocaleString(localeTag)}
          </Link>
        ),
      },
      {
        key: 'age',
        header: I18n.t('containers.blockChainPage.blockChainTable.age'),
        sortable: true,
        sortValue: (b) => Number(b.timestamp ?? 0),
        render: (b) => (
          <span title={b.time} className='text-nowrap'>
            {b.timestamp ? moment.unix(b.timestamp).fromNow() : b.time}
          </span>
        ),
      },
      {
        key: 'nTxns',
        header: I18n.t(
          'containers.blockChainPage.blockChainTable.transactions'
        ),
        align: 'right',
        sortable: true,
        sortValue: (b) => Number(b.nTxns ?? 0),
        filterType: 'numberRange',
        filterValue: (b) => Number(b.nTxns ?? 0),
        render: (b) => (
          <span className='text-nowrap'>
            {Number(b.nTxns ?? 0).toLocaleString(localeTag)}
          </span>
        ),
      },
      {
        key: 'size',
        header: I18n.t('containers.blockChainPage.blockChainTable.size'),
        align: 'right',
        sortable: true,
        sortValue: (b) => Number(b.size ?? 0),
        filterType: 'numberRange',
        filterValue: (b) => Number(b.size ?? 0),
        render: (b) => (
          <span className='text-nowrap'>
            {`${Number(b.size ?? 0).toLocaleString(localeTag)} B`}
          </span>
        ),
      },
    ],
    [localeTag]
  );

  return (
    <DataTable<BlockItem>
      data={blocks}
      columns={columns}
      rowKey={(b) => String(b.height)}
      defaultSort={{ key: 'height', direction: 'desc' }}
      defaultPageSize={BLOCK_PAGE_SIZE}
      pageSizeOptions={BLOCK_PAGE_SIZE_OPTIONS}
      isLoading={isLoadingBlocks || (!isBlocksLoaded && blocks.length === 0)}
      locale={locale}
      testIdPrefix='blockchain-table'
      searchableText={(b) =>
        `${b.height} ${b.hash ?? ''} ${b.time ?? ''}`
      }
      emptyMessage={I18n.t(
        'containers.blockChainPage.blockChainTable.noBlocks'
      )}
      renderExpandedRow={(b) => (
        <div className='small d-flex flex-column gap-1'>
          {b.hash && (
            <div>
              <strong>Block hash: </strong>
              <span style={{ fontFamily: 'monospace' }}>{b.hash}</span>
            </div>
          )}
          <div>
            <strong>Timestamp: </strong>
            <span>{b.time}</span>
          </div>
        </div>
      )}
      serverPagination={{
        totalRows: blockCount,
        currentPage,
        pageSize,
        onPageChange: handlePageChange,
        onPageSizeChange: handlePageSizeChange,
        rangeLabel,
      }}
    />
  );
};

const mapStateToProps = (state) => {
  const {
    blocks,
    blockCount,
    isBlocksLoaded,
    isLoadingBlocks,
    blocksLoadError,
  } = state.blockchain;
  const locale = state.i18n?.locale || 'en';
  return {
    locale,
    blocks,
    blockCount,
    isBlocksLoaded,
    isLoadingBlocks,
    blocksLoadError,
  };
};

const mapDispatchToProps = {
  fetchBlocks: (currentPage: number, pageSize: number) =>
    fetchBlocksRequest({ currentPage, pageSize }),
};

export default connect(mapStateToProps, mapDispatchToProps)(BlockchainTable);
