import { RPCConfigItem } from '@defi_types/rpcConfig';

export interface ShutdownStatus {
  readonly phase: 'waiting_for_rpc' | 'stopping' | 'exiting';
  readonly detail?: string;
  readonly blockHeight?: number;
}

export type StartupPhase =
  | 'starting'
  | 'loading'
  | 'rewinding'
  | 'verifying'
  | 'rescanning'
  | 'ready';

export interface StartupStatus {
  readonly phase?: StartupPhase;
  readonly detail?: string;
  readonly blockHeight?: number;
  readonly targetHeight?: number;
  readonly blocksUndone?: number;
}

export interface AppState {
  readonly isFetching: boolean;
  readonly rpcRemotes: RPCConfigItem[];
  readonly rpcConfig: RPCConfigItem;
  readonly isRunning: boolean;
  readonly rpcConfigError: string;
  readonly nodeError: string;
  readonly isQueueReady: boolean;
  readonly isAppClosing: boolean;
  readonly shutdownStatus?: ShutdownStatus;
  readonly startupStatus?: StartupStatus;
  readonly activeNetwork: string;
  readonly nodeVersion: string;
  readonly stats?: any;
}
