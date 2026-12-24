import reducer, {
  initialState,
  getRpcConfigsRequest,
  getRpcConfigsSuccess,
  getRpcConfigsFailure,
  startNodeRequest,
  startNodeSuccess,
  startNodeFailure,
  setShutdownStatus,
  setStartupStatus,
} from '../reducer';

describe('App slice', () => {
  const nextState = initialState;

  it('should return the initial state', () => {
    const result = reducer(undefined, { type: '' });
    expect(result).toEqual(nextState);
  });

  describe('getRpcConfigsRequest reducers and actions', () => {
    it('should have empty result when getRpcConfigsRequest is made', () => {
      const stateWithError = { ...initialState, nodeError: 'previous error' };
      const nextState = reducer(stateWithError, getRpcConfigsRequest());
      const rootState = { app: nextState };
      expect(rootState.app.isFetching).toBeTruthy();
      expect(rootState.app.nodeError).toBe('');
    });

    it('should propely set result when getRpcConfigsSuccess is made', () => {
      const nextState = reducer(initialState, getRpcConfigsSuccess({}));
      const rootState = { app: nextState };
      expect(rootState.app.isFetching).toBeFalsy();
      expect(rootState.app.rpcConfigError).toBe('');
    });

    it('should have empty result when getRpcConfigsFailure is made', () => {
      const nextState = reducer(initialState, getRpcConfigsFailure({}));
      const rootState = { app: nextState };
      expect(rootState.app.rpcConfigError).toEqual({});
      expect(rootState.app.rpcRemotes).toEqual([]);
      expect(rootState.app.rpcConfig).toEqual({
        rpcauth: '',
        rpcconnect: '',
        rpcport: '',
      });
      expect(rootState.app.isFetching).toBeFalsy();
    });
  });

  describe('startNodeRequest reducers and actions', () => {
    it('should have empty result when startNodeRequest is made', () => {
      const stateWithError = { ...initialState, nodeError: 'previous error' };
      const nextState = reducer(stateWithError, startNodeRequest());
      const rootState = { app: nextState };
      expect(rootState.app.isFetching).toBeTruthy();
      expect(rootState.app.nodeError).toBe('');
    });

    it('should propely set result when startNodeSuccess is made', () => {
      const stateWithError = { ...initialState, nodeError: 'previous error' };
      const nextState = reducer(stateWithError, startNodeSuccess());
      const rootState = { app: nextState };
      expect(rootState.app.isRunning).toBeTruthy();
      expect(rootState.app.isFetching).toBeFalsy();
      expect(rootState.app.rpcConfigError).toEqual('');
      expect(rootState.app.nodeError).toBe('');
    });

    it('should have empty result when startNodeFailure is made', () => {
      const nextState = reducer(
        initialState,
        startNodeFailure('error occurred')
      );
      const rootState = { app: nextState };
      expect(rootState.app.isRunning).toBeFalsy();
      expect(rootState.app.isFetching).toBeFalsy();
      expect(rootState.app.nodeError).toEqual('error occurred');
    });
  });

  describe('setShutdownStatus reducer', () => {
    it('stores waiting_for_rpc status with detail and block height', () => {
      const status = {
        phase: 'waiting_for_rpc' as const,
        detail: 'Rewinding blocks...',
        blockHeight: 123456,
      };
      const result = reducer(initialState, setShutdownStatus(status));
      expect(result.shutdownStatus).toEqual(status);
    });
  });

  describe('setStartupStatus reducer', () => {
    const rewindStatus = {
      phase: 'rewinding' as const,
      detail:
        'Rewinding the chain: 35000 blocks undone, now at height 5532133, target height 5432100.',
      blocksUndone: 35000,
      blockHeight: 5532133,
      targetHeight: 5432100,
    };

    it('stores startup/rewind progress status', () => {
      const result = reducer(initialState, setStartupStatus(rewindStatus));
      expect(result.startupStatus).toEqual(rewindStatus);
    });

    it('clears startupStatus on getRpcConfigsRequest, startNodeRequest, startNodeSuccess, and startNodeFailure', () => {
      const withStatus = { ...initialState, startupStatus: rewindStatus };
      expect(
        reducer(withStatus, getRpcConfigsRequest()).startupStatus
      ).toBeUndefined();
      expect(
        reducer(withStatus, startNodeRequest()).startupStatus
      ).toBeUndefined();
      expect(
        reducer(withStatus, startNodeSuccess()).startupStatus
      ).toBeUndefined();
      expect(
        reducer(withStatus, startNodeFailure('failed')).startupStatus
      ).toBeUndefined();
    });
  });
});
