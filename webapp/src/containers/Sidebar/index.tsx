import React, { useEffect, useState } from 'react';
import isEmpty from 'lodash/isEmpty';
import { Nav, NavItem, NavLink } from 'reactstrap';
import { NavLink as RRNavLink } from 'react-router-dom';
import { withRouter, RouteComponentProps } from '../../utils/routerCompat';
import { I18n } from '../../utils/i18n';
import { connect } from 'react-redux';
import {
  MdAccountBalance,
  MdAccountBalanceWallet,
  MdDns,
  MdGavel,
  MdHowToVote,
  MdViewWeek,
  MdToll,
  MdPieChart,
  MdSettings,
  MdHelp,
  MdExitToApp,
  MdLockOutline,
  MdLockOpen,
  MdVisibility,
  MdVisibilityOff,
  MdSwapVert,
  MdSwapHoriz,
  MdSwapCalls,
  MdContacts,
  MdShowChart,
} from 'react-icons/md';
import { HiTerminal } from 'react-icons/hi';
import {
  fetchInstantBalanceRequest,
  lockWalletStart,
} from '../WalletPage/reducer';
import SyncStatus from '../SyncStatus';
import {
  BLOCKCHAIN_BASE_PATH,
  CONSOLE_RPC_CALL_BASE_PATH,
  WALLET_PAGE_PATH,
  WALLET_BASE_PATH,
  MASTER_NODES_PATH,
  GOVERNANCE_PATH,
  VAULTS_PATH,
  AUCTIONS_PATH,
  ICX_PATH,
  NODE_STATS_PATH,
  TOKENS_PATH,
  SWAP_PATH,
  WALLET_TOKENS_PATH,
  WALLET_ADDRESS_BOOK_PATH,
  LIQUIDITY_PATH,
  HELP_PATH,
  SETTING_PATH,
  PACKAGE_VERSION,
  TRASACTIONS_PATH,
} from '../../constants';
import styles from './Sidebar.module.scss';
import { updateBalanceScheduler } from '../../worker/schedular';
import usePrevious from '../../components/UsePrevious';
import {
  openEncryptWalletModal,
  openWalletPassphraseModal,
  openExitWalletModal,
  openMasternodeWarningModal,
} from '../PopOver/reducer';
import { MasterNodeObject } from '../MasternodesPage/masterNodeInterface';
import { hasAnyMasternodeEnabled } from '../MasternodesPage/service';
import { setHideBalances } from '../SettingsPage/reducer';

export interface SidebarProps extends RouteComponentProps {
  fetchInstantBalanceRequest: () => void;
  walletBalance: string;
  unit: string;
  isErrorModalOpen: boolean;
  blockChainInfo: any;
  isWalletUnlocked: boolean;
  isLoadingRemovePoolLiquidity: boolean;
  isLoadingAddPoolLiquidity: boolean;
  isLoadingPoolSwap: boolean;
  openEncryptWalletModal: () => void;
  openWalletPassphraseModal: () => void;
  lockWalletStart: () => void;
  isWalletCreatedFlag: boolean;
  openExitWalletModal: (t: boolean) => void;
  isWalletEncrypted: boolean;
  myMasternodes: MasterNodeObject[];
  openMasternodeWarningModal: (t: boolean) => void;
  nodeVersion?: string;
  hideBalances?: boolean;
  setHideBalances: (hidden: boolean) => void;
}

const Sidebar: React.FunctionComponent<SidebarProps> = (props) => {
  const prevIsErrorModalOpen = usePrevious(props.isErrorModalOpen);
  const [blur, setBlur] = useState(true);

  useEffect(() => {
    props.fetchInstantBalanceRequest();
    const clearWalletBalanceTimer = updateBalanceScheduler();
    return () => {
      clearWalletBalanceTimer();
    };
  }, []);

  useEffect(() => {
    if (!props.isErrorModalOpen && prevIsErrorModalOpen) {
      props.fetchInstantBalanceRequest();
    }
  }, [prevIsErrorModalOpen, props.isErrorModalOpen]);

  const {
    openEncryptWalletModal,
    openWalletPassphraseModal,
    isWalletUnlocked,
    lockWalletStart,
    isLoadingRemovePoolLiquidity,
    isLoadingAddPoolLiquidity,
    isLoadingPoolSwap,
    isWalletCreatedFlag,
    openExitWalletModal,
    blockChainInfo,
    isWalletEncrypted,
    myMasternodes,
    nodeVersion,
    openMasternodeWarningModal,
    hideBalances,
    setHideBalances,
  } = props;

  useEffect(() => {
    setBlur(!blur);
  }, [
    isLoadingRemovePoolLiquidity,
    isLoadingAddPoolLiquidity,
    isLoadingPoolSwap,
  ]);

  const chainName = !isEmpty(blockChainInfo)
    ? blockChainInfo.chain.charAt(0).toUpperCase() +
      blockChainInfo.chain.slice(1)
    : '';

  const ICON_SIZE = 25;

  const onLockWallet = () => {
    hasAnyMasternodeEnabled(myMasternodes)
      ? openMasternodeWarningModal(true)
      : lockWalletStart();
  };

  const navLinkClassName = (path: string) =>
    props.location.pathname.startsWith(path)
      ? `${styles.navLink} ${styles.active}`
      : styles.navLink;

  const isBalancesActive =
    (props.location.pathname.startsWith(WALLET_BASE_PATH) ||
      props.location.pathname === WALLET_PAGE_PATH) &&
    !props.location.pathname.startsWith(WALLET_ADDRESS_BOOK_PATH);

  return (
    <div className={`${styles.sidebar} ${blur && styles.blur}`} disabled={blur}>
      <div className={styles.currentNetwork}>
        <div className={styles.iconSideBar}>
          {isWalletCreatedFlag && (
            <>
              {hideBalances ? (
                <MdVisibilityOff
                  className={`${styles.iconNavTop}`}
                  size={ICON_SIZE}
                  onClick={() => setHideBalances(false)}
                  title={I18n.t('containers.sideBar.showBalances')}
                  data-testid='sidebar-toggle-balances-btn'
                />
              ) : (
                <MdVisibility
                  className={`${styles.iconNavTop}`}
                  size={ICON_SIZE}
                  onClick={() => setHideBalances(true)}
                  title={I18n.t('containers.sideBar.hideBalances')}
                  data-testid='sidebar-toggle-balances-btn'
                />
              )}
              {!isWalletEncrypted ? (
                <MdLockOpen
                  className={`ml-2 ${styles.iconNavTop}`}
                  size={ICON_SIZE}
                  onClick={openEncryptWalletModal}
                  title={I18n.t('containers.wallet.encryptWalletPage.title')}
                />
              ) : isWalletUnlocked ? (
                <MdLockOpen
                  className={`ml-2 ${styles.iconNavTop}`}
                  size={ICON_SIZE}
                  onClick={onLockWallet}
                  title={I18n.t('alerts.encryptWalletNoticeTitle')}
                />
              ) : (
                <MdLockOutline
                  className={`ml-2 ${styles.iconNavTop} ${styles.navBadgeLocked}`}
                  size={ICON_SIZE}
                  onClick={openWalletPassphraseModal}
                  title={I18n.t('containers.wallet.unlockWalletPage.title')}
                />
              )}
              <MdExitToApp
                onClick={() => openExitWalletModal(true)}
                className={`ml-2 ${styles.flipX} ${styles.iconNavTop}`}
                size={ICON_SIZE}
                title={I18n.t('alerts.exitWallet')}
              />
            </>
          )}
        </div>
        <div className={styles.currentNetworkHeading}>
          {I18n.t('components.syncStatus.network')}
        </div>
        <div className={styles.currentNetworkValue}>
          <div>{chainName}</div>
        </div>
        <SyncStatus />
      </div>
      <div className={styles.navs}>
        {!isWalletCreatedFlag ? (
          <Nav className={`align-items-center flex-grow-1`}>
            <NavItem>
              <NavLink
                className={`d-flex align-items-center justify-content-center flex-column p-0`}
                to={WALLET_TOKENS_PATH}
                end
                tag={RRNavLink}
              >
                <div className={`${styles.navBadgeIcon} rounded-circle`}>
                  <MdAccountBalanceWallet />
                </div>
                <div className={`${styles.navBadgeText}`}>
                  {I18n.t('containers.sideBar.selectCreateRestore')}
                </div>
              </NavLink>
            </NavItem>
          </Nav>
        ) : (
          <Nav className={`${styles.navMain} flex-column nav-pills`}>
            <NavItem className={styles.navItem}>
              <NavLink
                to={WALLET_TOKENS_PATH}
                end
                tag={RRNavLink}
                className={
                  isBalancesActive
                    ? `${styles.navLink} ${styles.active}`
                    : styles.navLink
                }
              >
                <MdAccountBalanceWallet />
                {I18n.t('containers.sideBar.balances')}
              </NavLink>
            </NavItem>
            <NavItem className={styles.navItem}>
              <NavLink
                to={TRASACTIONS_PATH}
                tag={RRNavLink}
                className={navLinkClassName(TRASACTIONS_PATH)}
              >
                <MdSwapVert />
                {I18n.t('containers.sideBar.transactions')}
              </NavLink>
            </NavItem>
            <NavItem className={styles.navItem}>
              <NavLink
                to={WALLET_ADDRESS_BOOK_PATH}
                tag={RRNavLink}
                className={navLinkClassName(WALLET_ADDRESS_BOOK_PATH)}
              >
                <MdContacts />
                {I18n.t('containers.sideBar.addressBook')}
              </NavLink>
            </NavItem>
            <NavItem className={styles.navItem}>
              <NavLink
                to={LIQUIDITY_PATH}
                tag={RRNavLink}
                className={navLinkClassName(LIQUIDITY_PATH)}
              >
                <MdPieChart />
                {I18n.t('containers.sideBar.liquidity')}
              </NavLink>
            </NavItem>

            <NavItem className={styles.navItem}>
              <NavLink
                to={SWAP_PATH}
                tag={RRNavLink}
                className={navLinkClassName(SWAP_PATH)}
              >
                <MdSwapHoriz />
                {I18n.t('containers.sideBar.dex')}
              </NavLink>
            </NavItem>
            <NavItem className={styles.navItem}>
              <NavLink
                to={ICX_PATH}
                tag={RRNavLink}
                className={navLinkClassName(ICX_PATH)}
              >
                <MdSwapCalls />
                {I18n.t('containers.sideBar.icx')}
              </NavLink>
            </NavItem>
            <NavItem className={styles.navItem}>
              <NavLink
                to={VAULTS_PATH}
                tag={RRNavLink}
                className={navLinkClassName(VAULTS_PATH)}
              >
                <MdAccountBalance />
                {I18n.t('containers.sideBar.vaults')}
              </NavLink>
            </NavItem>
            <NavItem className={styles.navItem}>
              <NavLink
                to={AUCTIONS_PATH}
                tag={RRNavLink}
                className={navLinkClassName(AUCTIONS_PATH)}
              >
                <MdGavel />
                {I18n.t('containers.sideBar.auctions')}
              </NavLink>
            </NavItem>
            <NavItem className={styles.navItem}>
              <NavLink
                to={TOKENS_PATH}
                tag={RRNavLink}
                className={navLinkClassName(TOKENS_PATH)}
              >
                <MdToll />
                {I18n.t('containers.sideBar.tokens')}
              </NavLink>
            </NavItem>
            <NavItem className={styles.navItem}>
              <NavLink
                to={BLOCKCHAIN_BASE_PATH}
                tag={RRNavLink}
                className={navLinkClassName(BLOCKCHAIN_BASE_PATH)}
              >
                <MdViewWeek />
                {I18n.t('containers.sideBar.blockchain')}
              </NavLink>
            </NavItem>
            <NavItem className={styles.navItem}>
              <NavLink
                to={NODE_STATS_PATH}
                tag={RRNavLink}
                className={navLinkClassName(NODE_STATS_PATH)}
              >
                <MdShowChart />
                {I18n.t('containers.sideBar.nodeStats')}
              </NavLink>
            </NavItem>
            <NavItem className={styles.navItem}>
              <NavLink
                to={MASTER_NODES_PATH}
                tag={RRNavLink}
                className={navLinkClassName(MASTER_NODES_PATH)}
              >
                <MdDns />
                {I18n.t('containers.sideBar.masterNodes')}
                {hasAnyMasternodeEnabled(myMasternodes) && (
                  <div className={styles.iconPosition}>
                    <span className={`txn-status-enabled mt-1 ml-1`}></span>
                  </div>
                )}
              </NavLink>
            </NavItem>
            <NavItem className={styles.navItem}>
              <NavLink
                to={GOVERNANCE_PATH}
                tag={RRNavLink}
                className={navLinkClassName(GOVERNANCE_PATH)}
              >
                <MdHowToVote />
                {I18n.t('containers.sideBar.governance')}
              </NavLink>
            </NavItem>
          </Nav>
        )}
        <Nav className={`${styles.navSub} ${styles.navSubIcon}`}>
          <NavItem>
            <NavLink
              to={NODE_STATS_PATH}
              tag={RRNavLink}
              className={navLinkClassName(NODE_STATS_PATH)}
              title={I18n.t('containers.sideBar.nodeStats')}
            >
              <MdShowChart />
            </NavLink>
          </NavItem>

          <NavItem>
            <NavLink
              to={CONSOLE_RPC_CALL_BASE_PATH}
              tag={RRNavLink}
              className={navLinkClassName(CONSOLE_RPC_CALL_BASE_PATH)}
              title={I18n.t('containers.sideBar.console')}
            >
              <HiTerminal />
            </NavLink>
          </NavItem>

          <NavItem>
            <NavLink
              to={HELP_PATH}
              tag={RRNavLink}
              className={navLinkClassName(HELP_PATH)}
              title={I18n.t('containers.sideBar.help')}
            >
              <MdHelp />
            </NavLink>
          </NavItem>

          <NavItem>
            <NavLink
              to={SETTING_PATH}
              tag={RRNavLink}
              className={navLinkClassName(SETTING_PATH)}
              title={I18n.t('containers.sideBar.settings')}
            >
              <MdSettings />
            </NavLink>
          </NavItem>
        </Nav>
      </div>
      <div
        className={`${styles.currentNodeVersion} text-center pb-3`}
        title={`App v${PACKAGE_VERSION.replace(/^v/i, '')}${
          nodeVersion ? ` · Node v${nodeVersion.replace(/^v/i, '')}` : ''
        }`}
      >
        {`App v${PACKAGE_VERSION.replace(/^v/i, '')}`}
        {nodeVersion ? ` · Node v${nodeVersion.replace(/^v/i, '')}` : ''}
      </div>
    </div>
  );
};

const mapStateToProps = (state) => {
  const { app, i18n, wallet, settings, popover, swap, masterNodes } = state;
  return {
    nodeVersion: app?.nodeVersion,
    locale: i18n.locale,
    unit: settings.appConfig.unit,
    walletBalance: wallet.walletBalance,
    isErrorModalOpen: popover.isOpen,
    blockChainInfo: wallet.blockChainInfo,
    isWalletUnlocked: wallet.isWalletUnlocked,
    isLoadingRemovePoolLiquidity: swap.isLoadingRemovePoolLiquidity,
    isLoadingAddPoolLiquidity: swap.isLoadingAddPoolLiquidity,
    isLoadingPoolSwap: swap.isLoadingPoolSwap,
    isWalletCreatedFlag: wallet.isWalletCreatedFlag,
    isWalletEncrypted: wallet.isWalletEncrypted,
    myMasternodes: masterNodes.myMasternodes,
    hideBalances: Boolean(settings.hideBalances),
  };
};

const mapDispatchToProps = {
  fetchInstantBalanceRequest,
  openEncryptWalletModal,
  openWalletPassphraseModal,
  lockWalletStart,
  openExitWalletModal,
  openMasternodeWarningModal,
  setHideBalances,
};

export default withRouter(
  connect(mapStateToProps, mapDispatchToProps)(Sidebar)
);
