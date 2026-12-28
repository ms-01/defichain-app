import {
  IcxHtlcItem,
  IcxOrderItem,
  IcxStatusSource,
  IcxTabType,
  SpvStatusSummary,
} from './interfaces';

export interface IcxState {
  icxEnabled: boolean;
  statusSource: IcxStatusSource;
  statusError: string;
  orders: IcxOrderItem[];
  htlcs: IcxHtlcItem[];
  ordersError: string;
  htlcsError: string;
  currentBlockHeight: number;
  availableTokens: string[];
  spv: SpvStatusSummary;
  selectedPair: string;
  activeTab: IcxTabType;
  isLoadingIcx: boolean;
  isIcxLoaded: boolean;
  icxLoadError: string;
  isSubmittingAction: boolean;
  actionTxId: string;
  actionError: string;
}
