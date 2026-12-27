import RpcClient from '../../utils/rpc-client';
import isEmpty from 'lodash/isEmpty';
import store from '../../app/rootStore';
import { CONFIG_ENABLED, RPCConfigItem } from '@defi_types/rpcConfig';
import { setMasternodesMiningInConf } from '../RpcConfiguration/reducer';
import { MasterNodeObject } from './masterNodeInterface';

export interface CreateMasterNodePayload {
  ownerAddress: string;
  operatorAddress?: string;
}

export const handleFetchMasterNodes = async (): Promise<MasterNodeObject[]> => {
  const rpcClient = new RpcClient();
  const masternodes = await rpcClient.listMasterNodes();
  if (isEmpty(masternodes)) {
    return [];
  }
  const transformedData: MasterNodeObject[] = Object.keys(masternodes).map(
    (item) => ({
      hash: item,
      ...masternodes[item],
    })
  );

  return transformedData;
};

export const handelCreateMasterNodes = async (
  payload?: CreateMasterNodePayload
) => {
  const rpcClient = new RpcClient();

  const masternodeOwner = (payload?.ownerAddress || '').trim();
  const masternodeOperator = (
    payload?.operatorAddress ||
    payload?.ownerAddress ||
    ''
  ).trim();

  if (!masternodeOwner) {
    throw new Error(
      'Owner address is required. Please create a wallet address in Address Book first.'
    );
  }

  const masterNodeHash = await rpcClient.createMasterNode({
    operatorAuthAddress: masternodeOperator,
    collateralAddress: masternodeOwner,
  });

  return {
    masternodeOperator,
    masternodeOwner,
    masterNodeHash,
  };
};

export const handleResignMasterNode = (masterNodeId) => {
  const rpcClient = new RpcClient();
  return rpcClient.resignMasterNode(masterNodeId);
};

export const getPrivateKey = (address: string) => {
  const rpcClient = new RpcClient();
  return rpcClient.dumpPrivKey(address);
};

export const importPrivateKey = (address: string) => {
  const rpcClient = new RpcClient();
  return rpcClient.importPrivKey(address);
};

export const getAddressInfo = (address) => {
  const rpcClient = new RpcClient();
  return rpcClient.getaddressInfo(address);
};

export const disableMasternodesMining = (
  mn: Partial<MasterNodeObject>
): RPCConfigItem => {
  store.dispatch(setMasternodesMiningInConf(mn));
  const { app } = store.getState();
  return app.rpcConfig;
};

export const isMasternodeEnabled = (mn: MasterNodeObject): boolean => {
  const { app } = store.getState();
  let isMasternodeEnabled = false;
  const activeNetwork = app.rpcConfig[app.activeNetwork];
  isMasternodeEnabled =
    (activeNetwork.masternode_operator?.includes(mn.operatorAuthAddress) &&
      activeNetwork.gen === CONFIG_ENABLED &&
      activeNetwork.spv === CONFIG_ENABLED) ||
    false;
  return isMasternodeEnabled;
};

export const hasAnyMasternodeEnabled = (mn: MasterNodeObject[]): boolean => {
  return mn?.length > 0 && mn.some((v: MasterNodeObject) => v.isEnabled);
};

export const listAllReceivingAddress = () => {
  const rpcClient = new RpcClient();
  return rpcClient.getListreceivedAddress(0, true);
};
