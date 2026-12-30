import { createSlice } from '@reduxjs/toolkit';
import { CONFIG_DISABLED, CONFIG_ENABLED } from '@defi_types/rpcConfig';
import { MAIN, TEST } from '../../constants';
import { AppState } from './types';
import { MasterNodeObject } from '../MasternodesPage/masterNodeInterface';

export const initialState: AppState = {
  isFetching: false,
  rpcRemotes: [],
  rpcConfig: { rpcauth: '', rpcconnect: '' },
  isRunning: false,
  rpcConfigError: '',
  nodeError: '',
  isQueueReady: false,
  isAppClosing: false,
  shutdownStatus: undefined,
  startupStatus: undefined,
  activeNetwork: 'main',
  nodeVersion: '',
  stats: {}
};

const REGTEST_SECTION_ALIAS = '__defi_section_regtest__';

const updateConfiguration = (state, config) => {
  state.rpcConfig = {
    ...config,
  };
  const { testnet, regtest } = state.rpcConfig;
  const isRegtest =
    regtest === CONFIG_ENABLED || regtest === true || regtest === 1;
  if (
    isRegtest &&
    state.rpcConfig[REGTEST_SECTION_ALIAS] &&
    typeof state.rpcConfig[REGTEST_SECTION_ALIAS] === 'object'
  ) {
    state.activeNetwork = REGTEST_SECTION_ALIAS;
  } else {
    state.activeNetwork = testnet === CONFIG_ENABLED ? TEST : MAIN;
  }
};

const configSlice = createSlice({
  name: 'app',
  initialState,
  reducers: {
    getRpcConfigsRequest(state) {
      state.isFetching = true;
      state.nodeError = '';
      state.startupStatus = undefined;
    },
    getRpcConfigsSuccess(state, action) {
      state.rpcRemotes = action.payload.remotes;
      if (state.rpcRemotes && state.rpcRemotes.length) {
        const { rpcuser, rpcpassword } = state.rpcRemotes[0];
        const config = {
          ...state.rpcRemotes[0],
          rpcauth: `${rpcuser}:${rpcpassword}`,
        };
        updateConfiguration(state, config);
      }
      state.isFetching = false;
      state.rpcConfigError = '';
    },
    getRpcConfigsFailure(state, action) {
      state.isFetching = false;
      state.rpcRemotes = [];
      state.rpcConfig = { rpcauth: '', rpcconnect: '', rpcport: '' };
      state.rpcConfigError = action.payload;
    },
    startNodeRequest(state) {
      state.isFetching = true;
      state.nodeError = '';
      state.startupStatus = undefined;
    },
    startNodeSuccess(state) {
      state.isRunning = true;
      state.isFetching = false;
      state.rpcConfigError = '';
      state.nodeError = '';
      state.startupStatus = undefined;
    },
    startNodeFailure(state, action) {
      state.isFetching = false;
      state.isRunning = false;
      state.nodeError = action.payload;
      state.startupStatus = undefined;
    },
    storeConfigurationData(state, action) {
      updateConfiguration(state, action.payload);
    },
    setQueueReady(state) {
      state.isQueueReady = true;
    },
    killQueue(state) {
      state.isQueueReady = false;
    },
    isAppClosing(state, action) {
      state.isAppClosing = action.payload.isAppClosing;
      state.isFetching = action.payload.isAppClosing;
    },
    setShutdownStatus(state, action) {
      state.shutdownStatus = action.payload;
    },
    setStartupStatus(state, action) {
      state.startupStatus = action.payload;
    },
    startSetNodeVersion(state) {},
    setMasternodesMiningInConf(state, action) {
      const activeNetwork = state.rpcConfig[state.activeNetwork];
      const mnList: string[] = activeNetwork.masternode_operator || [];
      const mn: MasterNodeObject = action.payload;
      const operatorAddress = mn.operatorAuthAddress;
      activeNetwork.masternode_operator = mnList.filter(
        (s: string) => s !== operatorAddress
      );
      if (mn.isEnabled) {
        activeNetwork.masternode_operator.push(operatorAddress);
      }

      if (activeNetwork.masternode_operator?.length === 0 && !mn.isEnabled) {
        activeNetwork.spv = CONFIG_DISABLED;
        activeNetwork.gen = CONFIG_DISABLED;
      } else {
        activeNetwork.spv = CONFIG_ENABLED;
        activeNetwork.gen = CONFIG_ENABLED;
      }
    },
    updateActiveNetwork(state, action) {
      state.activeNetwork = action.payload;
    },
    setAppNodeVersionRequest(state) {
    },
    setAppNodeVersion(state, action?) {
      state.nodeVersion = action?.payload;
    },
    setStats(state, action?) {
      state.stats = action?.payload;
    }
  },
});

const { actions, reducer } = configSlice;

export const {
  getRpcConfigsRequest,
  getRpcConfigsSuccess,
  getRpcConfigsFailure,
  startNodeRequest,
  startNodeSuccess,
  startNodeFailure,
  storeConfigurationData,
  setQueueReady,
  killQueue,
  isAppClosing,
  setShutdownStatus,
  setStartupStatus,
  startSetNodeVersion,
  setMasternodesMiningInConf,
  updateActiveNetwork,
  setAppNodeVersionRequest,
  setAppNodeVersion,
  setStats
} = actions;

export default reducer;
