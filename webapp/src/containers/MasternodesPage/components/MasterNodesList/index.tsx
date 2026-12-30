import React, { useMemo } from 'react';
import { Badge, TabPane } from 'reactstrap';
import { Link } from 'react-router-dom';
import { connect } from 'react-redux';
import DataTable, { DataTableColumn } from '../../../../components/DataTable';
import { I18n } from '../../../../utils/i18n';
import { filterByValue } from '../../../../utils/utility';
import { ALL, MASTER_NODES_PATH } from '../../../../constants';
import { MasterNodeObject } from '../../masterNodeInterface';
import styles from './MasternodesList.module.scss';

interface MasternodesListProps {
  searchQuery: string;
  enabledMasternodes: MasterNodeObject[];
  isLoadingMasternodes: boolean;
  isMasternodesLoaded: boolean;
  locale?: string;
}

const getStateBadgeColor = (state: string): string => {
  switch ((state || '').toUpperCase()) {
    case 'ENABLED':
      return 'success';
    case 'PRE_ENABLED':
      return 'info';
    case 'PRE_RESIGNED':
      return 'warning';
    case 'RESIGNED':
      return 'secondary';
    default:
      return 'secondary';
  }
};

const MasternodesList: React.FunctionComponent<MasternodesListProps> = ({
  searchQuery,
  enabledMasternodes,
  isLoadingMasternodes,
  isMasternodesLoaded,
  locale = 'en',
}) => {
  const filteredMasternodes = useMemo(() => {
    if (!searchQuery) {
      return enabledMasternodes;
    }
    return filterByValue(enabledMasternodes, searchQuery);
  }, [enabledMasternodes, searchQuery]);

  const localeTag = locale === 'de' ? 'de-DE' : 'en-US';

  const columns = useMemo<DataTableColumn<MasterNodeObject>[]>(
    () => [
      {
        key: 'state',
        header: I18n.t('containers.masterNodes.masterNodesList.status'),
        sortable: true,
        sortValue: (mn) => mn.state || '',
        filterType: 'select',
        filterValue: (mn) => mn.state || '',
        render: (mn) => (
          <Badge color={getStateBadgeColor(mn.state)} pill>
            {mn.state}
          </Badge>
        ),
      },
      {
        key: 'ownerAuthAddress',
        header: I18n.t('containers.masterNodes.masterNodesList.ownerAddress'),
        sortable: true,
        sortValue: (mn) => mn.ownerAuthAddress || '',
        filterType: 'text',
        filterValue: (mn) => mn.ownerAuthAddress || '',
        render: (mn) => (
          <Link
            className={`${styles.address} ${styles.mono}`}
            to={`${MASTER_NODES_PATH}/${mn.hash}`}
          >
            {mn.ownerAuthAddress}
          </Link>
        ),
      },
      {
        key: 'operatorAuthAddress',
        header: I18n.t(
          'containers.masterNodes.masterNodesList.operatorAddress'
        ),
        sortable: true,
        sortValue: (mn) => mn.operatorAuthAddress || '',
        filterType: 'text',
        filterValue: (mn) => mn.operatorAuthAddress || '',
        render: (mn) => (
          <span className={styles.mono}>{mn.operatorAuthAddress}</span>
        ),
      },
      {
        key: 'creationHeight',
        header: I18n.t('containers.masterNodes.masterNodesList.registered'),
        align: 'right',
        sortable: true,
        sortValue: (mn) => Number(mn.creationHeight ?? 0),
        filterType: 'numberRange',
        filterValue: (mn) => Number(mn.creationHeight ?? 0),
        render: (mn) => (
          <span className='text-nowrap'>
            {Number(mn.creationHeight ?? 0).toLocaleString(localeTag)}
          </span>
        ),
      },
      {
        key: 'mintedBlocks',
        header: I18n.t('containers.masterNodes.masterNodesList.mintedBlocks'),
        align: 'right',
        sortable: true,
        sortValue: (mn) => Number(mn.mintedBlocks ?? 0),
        filterType: 'numberRange',
        filterValue: (mn) => Number(mn.mintedBlocks ?? 0),
        render: (mn) => (
          <span className='text-nowrap'>
            {Number(mn.mintedBlocks ?? 0).toLocaleString(localeTag)}
          </span>
        ),
      },
    ],
    [localeTag]
  );

  return (
    <TabPane tabId={ALL} className={styles.tabPaneFill}>
      <DataTable<MasterNodeObject>
        data={filteredMasternodes}
        columns={columns}
        rowKey={(mn) => mn.hash}
        defaultSort={{ key: 'mintedBlocks', direction: 'desc' }}
        defaultPageSize={25}
        isLoading={isLoadingMasternodes || !isMasternodesLoaded}
        locale={locale}
        testIdPrefix='masternodes-table'
        searchPlaceholder={I18n.t(
          'containers.masterNodes.masterNodesPage.searchBar'
        )}
        searchableText={(mn) =>
          [
            mn.hash,
            mn.ownerAuthAddress,
            mn.operatorAuthAddress,
            mn.state,
            String(mn.creationHeight ?? ''),
          ].join(' ')
        }
        emptyMessage={I18n.t(
          'containers.masterNodes.masterNodesList.noMasterNodes'
        )}
        renderExpandedRow={(mn) => (
          <div className='small d-flex flex-column gap-1'>
            <div>
              <strong>
                {`${I18n.t('containers.masterNodes.masterNodesList.hash')}: `}
              </strong>
              <span className={styles.mono}>{mn.hash}</span>
            </div>
            {mn.resignHeight != null && Number(mn.resignHeight) >= 0 && (
              <div>
                <strong>Resign height: </strong>
                <span className={styles.mono}>
                  {Number(mn.resignHeight).toLocaleString(localeTag)}
                </span>
              </div>
            )}
          </div>
        )}
      />
    </TabPane>
  );
};

const mapStateToProps = (state) => {
  const {
    masterNodes: { isLoadingMasternodes, isMasternodesLoaded },
    i18n,
  } = state;
  return {
    isLoadingMasternodes,
    isMasternodesLoaded,
    locale: i18n?.locale || 'en',
  };
};

export default connect(mapStateToProps)(MasternodesList);
