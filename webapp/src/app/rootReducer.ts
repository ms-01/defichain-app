import { combineReducers } from '@reduxjs/toolkit';
import appReducer from '../containers/RpcConfiguration/reducer';
import walletReducer from '../containers/WalletPage/reducer';
import settingsReducer from '../containers/SettingsPage/reducer';
import blockchainReducer from '../containers/BlockchainPage/reducer';
import masterNodesReducer from '../containers/MasternodesPage/reducer';
import governanceReducer from '../containers/GovernancePage/reducer';
import vaultsReducer from '../containers/VaultsPage/reducer';
import auctionsReducer from '../containers/AuctionsPage/reducer';
import icxReducer from '../containers/IcxPage/reducer';
import tokensReducer from '../containers/TokensPage/reducer';
import syncStatusReducer from '../containers/SyncStatus/reducer';
import cliReducer from '../containers/ConsolePage/reducer';
import popoverReducer from '../containers/PopOver/reducer';
import { i18nReducer } from '../utils/i18n';
import swapReducer from '../containers/SwapPage/reducer';
import liquidityReducer from '../containers/LiquidityPage/reducer';
import transactionReducer from '../containers/TransactionsPage/reducer';

export default combineReducers({
  app: appReducer,
  wallet: walletReducer,
  settings: settingsReducer,
  blockchain: blockchainReducer,
  masterNodes: masterNodesReducer,
  governance: governanceReducer,
  vaults: vaultsReducer,
  auctions: auctionsReducer,
  icx: icxReducer,
  tokens: tokensReducer,
  syncstatus: syncStatusReducer,
  i18n: i18nReducer as any,
  cli: cliReducer,
  popover: popoverReducer,
  swap: swapReducer,
  liquidity: liquidityReducer,
  transaction: transactionReducer,
});
