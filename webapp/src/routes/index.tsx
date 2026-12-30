import React from 'react';
import { Route, Routes, Navigate } from 'react-router-dom';
import { withRouter } from '../utils/routerCompat';
import WalletPage from '../containers/WalletPage';
import BalancesPage from '../containers/WalletPage/components/Balances';
import WalletAddToken from '../containers/WalletPage/components/Tokens/AddToken';
import SendPage from '../containers/WalletPage/components/SendPage';
import ReceivePage from '../containers/WalletPage/components/ReceivePage';
import ConvertPage from '../containers/WalletPage/components/ConvertPage';
import AddressBookPage from '../containers/WalletPage/components/AddressBookPage';
import CreateNewAddressPage from '../containers/WalletPage/components/ReceivePage/CreateNewAddressPage';
import PaymentRequestPage from '../containers/WalletPage/components/PaymentRequestPage';
import BlockchainPage from '../containers/BlockchainPage';
import BlockPage from '../containers/BlockchainPage/components/BlockPage';
import MinerPage from '../containers/BlockchainPage/components/MinerPage';
import ConsolePage from '../containers/ConsolePage';
import MasternodesPage from '../containers/MasternodesPage'; //  NOTE: Do not remove, for future purpose
import MasterNodeDetailPageProps from '../containers/MasternodesPage/components/MasterNodeDetailPage';
import GovernancePage from '../containers/GovernancePage';
import VaultsPage from '../containers/VaultsPage';
import AuctionsPage from '../containers/AuctionsPage';
import IcxPage from '../containers/IcxPage';
import NodeStatsPage from '../containers/NodeStatsPage';

// import ExchangePage from '../containers/ExchangePage'; //  NOTE: Do not remove, for future purpose
import HelpPage from '../containers/HelpPage';
import Error404Page from '../containers/Errors';
import SettingsPage from '../containers/SettingsPage';
import TokensPage from '../containers/TokensPage';
import CreateToken from '../containers/TokensPage/components/CreateToken';
import TokenInfo from '../containers/TokensPage/components/TokenInfo';
import {
  BLOCKCHAIN_BASE_PATH,
  HELP_PATH,
  INDEX_PATH,
  // EXCHANGE_PATH, //  NOTE: Do not remove, for future purpose
  MASTER_NODES_PATH, //  NOTE: Do not remove, for future purpose
  GOVERNANCE_PATH,
  VAULTS_PATH,
  AUCTIONS_PATH,
  ICX_PATH,
  NODE_STATS_PATH,
  SETTING_PATH,
  WALLET_PAGE_PATH,
  WALLET_SEND_PATH,
  WALLET_RECEIVE_PATH,
  WALLET_CONVERT_PATH,
  WALLET_ADDRESS_BOOK_PATH,
  BLOCKCHAIN_BLOCK_PARAM_PATH,
  BLOCKCHAIN_MINER_PARAM_PATH,
  WALLET_PAYMENT_REQ_PARAMS_PATH,
  CONSOLE_RPC_CALL_BASE_PATH,
  MASTER_NODES_DETAIL_PATH,
  WALLET_CREATE_RECEIVE_REQUEST,
  TOKENS_PATH,
  CREATE_TOKENS_PATH,
  WALLET_ADD_TOKEN_PATH,
  TOKENS_INFO_PATH,
  EDIT_TOKENS_PATH,
  WALLET_TOKENS_PATH,
  WALLET_BASE_PATH,
  WALLET_RESTORE_PAGE_PATH,
  WALLET_CREATE_PATH,
  SWAP_PATH,
  CREATE_POOL_PAIR_PATH,
  MINT_TOKENS_PATH,
  REMOVE_LIQUIDITY,
  LIQUIDITY_PATH,
  WALLET_SYNC_PAGE_PATH,
  LIQUIDITY_INFO_PATH,
  WALLET_ENCRYPT_PATH,
  WALLET_UNLOCK_PATH,
  SETTINGS_CHANGE_PASSPHRASE,
  TRASACTIONS_PATH,
} from '../constants';
import CreateWallet from '../containers/WalletPage/components/CreateWallet';
import RestoreWallet from '../containers/WalletPage/components/RestoreWallet';
import WalletSyncPage from '../containers/WalletPage/components/CreateOrRestoreWalletPage/WalletSyncPage';
import CreateOrRestoreWalletPage from '../containers/WalletPage/components/CreateOrRestoreWalletPage';
import SwapPage from '../containers/SwapPage';
import AddLiquidityPage from '../containers/LiquidityPage/components/AddLiquidity';
import RemoveLiquidityPage from '../containers/LiquidityPage/components/RemoveLiquidity';
import MintToken from '../containers/TokensPage/components/MintToken';
import LiquidityPage from '../containers/LiquidityPage';
import TransactionsPage from '../containers/TransactionsPage';
import LiquidityInfo from '../containers/LiquidityPage/components/LiquidityInfo';
import EncryptWalletPage from '../containers/WalletPage/components/EncryptWalletPage';
import WalletPassphrasePage from '../containers/WalletPage/components/WalletPassphrasePage';
import SettingsChangePassphrase from '../containers/SettingsPage/components/SettingsChangePassphrase';

const r = (Comp: React.ComponentType<any>) => {
  const Wrapped = withRouter(Comp);
  return <Wrapped />;
};

const routes = (location) => (
  <Routes location={location}>
    <Route
      path={INDEX_PATH}
      element={<Navigate to={WALLET_TOKENS_PATH} replace />}
    />
    <Route path={WALLET_PAGE_PATH} element={r(WalletPage)} />
    <Route path={WALLET_SEND_PATH} element={r(SendPage)} />
    <Route path={WALLET_RECEIVE_PATH} element={r(ReceivePage)} />
    <Route path={WALLET_CONVERT_PATH} element={r(ConvertPage)} />
    <Route path={WALLET_ADDRESS_BOOK_PATH} element={r(AddressBookPage)} />
    <Route path={WALLET_CREATE_PATH} element={r(CreateWallet)} />
    <Route path={WALLET_BASE_PATH} element={r(CreateOrRestoreWalletPage)} />
    <Route path={WALLET_RESTORE_PAGE_PATH} element={r(RestoreWallet)} />
    <Route
      path={WALLET_CREATE_RECEIVE_REQUEST}
      element={r(CreateNewAddressPage)}
    />
    <Route
      path={WALLET_PAYMENT_REQ_PARAMS_PATH}
      element={r(PaymentRequestPage)}
    />
    {/* NOTE: Do not remove, for future purpose */}
    <Route path={MASTER_NODES_PATH} element={r(MasternodesPage)} />
    <Route
      path={MASTER_NODES_DETAIL_PATH}
      element={r(MasterNodeDetailPageProps)}
    />
    <Route path={GOVERNANCE_PATH} element={r(GovernancePage)} />
    <Route path={VAULTS_PATH} element={r(VaultsPage)} />
    <Route path={AUCTIONS_PATH} element={r(AuctionsPage)} />
    <Route path={ICX_PATH} element={r(IcxPage)} />
    <Route path={NODE_STATS_PATH} element={r(NodeStatsPage)} />
    {/* <Route path={EXCHANGE_PATH} element={r(ExchangePage)} /> */}
    <Route path={BLOCKCHAIN_BASE_PATH} element={r(BlockchainPage)} />
    <Route path={TOKENS_PATH} element={r(TokensPage)} />
    <Route path={SWAP_PATH} element={r(SwapPage)} />
    <Route path={LIQUIDITY_PATH} element={r(LiquidityPage)} />
    <Route path={TRASACTIONS_PATH} element={r(TransactionsPage)} />
    <Route path={CREATE_TOKENS_PATH} element={r(CreateToken)} />
    <Route path={MINT_TOKENS_PATH} element={r(MintToken)} />
    <Route path={WALLET_TOKENS_PATH} element={r(BalancesPage)} />
    <Route path={WALLET_SYNC_PAGE_PATH} element={r(WalletSyncPage)} />
    <Route path={WALLET_ENCRYPT_PATH} element={r(EncryptWalletPage)} />
    <Route path={WALLET_UNLOCK_PATH} element={r(WalletPassphrasePage)} />
    <Route path={WALLET_ADD_TOKEN_PATH} element={r(WalletAddToken)} />
    <Route path={EDIT_TOKENS_PATH} element={r(CreateToken)} />
    <Route path={TOKENS_INFO_PATH} element={r(TokenInfo)} />
    <Route path={BLOCKCHAIN_BLOCK_PARAM_PATH} element={r(BlockPage)} />
    <Route path={BLOCKCHAIN_MINER_PARAM_PATH} element={r(MinerPage)} />
    <Route path={HELP_PATH} element={r(HelpPage)} />
    <Route path={SETTING_PATH} element={r(SettingsPage)} />
    <Route
      path={SETTINGS_CHANGE_PASSPHRASE}
      element={r(SettingsChangePassphrase)}
    />
    <Route path={CONSOLE_RPC_CALL_BASE_PATH} element={r(ConsolePage)} />
    <Route path={CREATE_POOL_PAIR_PATH} element={r(AddLiquidityPage)} />
    <Route path={REMOVE_LIQUIDITY} element={r(RemoveLiquidityPage)} />
    <Route path={LIQUIDITY_INFO_PATH} element={r(LiquidityInfo)} />
    <Route path='*' element={r(Error404Page)} />
  </Routes>
);

export default routes;
