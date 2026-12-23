import React, { useEffect } from 'react';
import { useSelector } from 'react-redux';
import { Helmet } from 'react-helmet-async';
import { I18n } from '../../../../../utils/i18n';
import { MdSync } from 'react-icons/md';
import Header from '../../../../HeaderComponent';
import styles from './walletSyncPage.module.scss';
import { getPageTitle } from '../../../../../utils/utility';
import { history } from '../../../../../utils/history';
import { WALLET_BASE_PATH } from '../../../../../constants';
import { RootState } from '../../../../../app/rootTypes';

const WalletSyncPage: React.FunctionComponent = () => {
  const { latestSyncedBlock, latestBlock } = useSelector(
    (state: RootState) => state.syncstatus
  );

  useEffect(() => {
    if (latestSyncedBlock > 0 && latestSyncedBlock >= latestBlock) {
      history.replace(WALLET_BASE_PATH);
    }
  }, [latestSyncedBlock, latestBlock]);

  return (
    <div>
      <Helmet>
        <title>
          {getPageTitle(
            I18n.t('containers.wallet.createOrRestoreWalletPage.title')
          )}
        </title>
      </Helmet>
      <Header>
        <h1>
          {I18n.t(
            'containers.wallet.createOrRestoreWalletPage.createOrRestoreWallet'
          )}
        </h1>
      </Header>
      <div className='content'>
        <section className={styles.syncSection}>
          <MdSync size={20} className={styles.syncIcon} />
          <span className={styles.syncContent}>
            {I18n.t(
              'containers.wallet.createOrRestoreWalletPage.walletSyncNotice'
            )}
          </span>
        </section>
      </div>
    </div>
  );
};

export default WalletSyncPage;
