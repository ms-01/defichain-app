import React, { useState, useEffect, useMemo } from 'react';
import { NavLink } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  Alert,
  Button,
  ButtonGroup,
  Row,
  Col,
  FormGroup,
  Input,
  Label,
  TabContent,
  Tooltip,
} from 'reactstrap';
import {
  MdSearch,
  MdAdd,
  MdCheckCircle,
  MdErrorOutline,
  MdInfo,
  MdInfoOutline,
} from 'react-icons/md';
import classnames from 'classnames';
import SearchBar from '../../components/SearchBar';
import MasternodesList from './components/MasterNodesList';
import { I18n } from '../../utils/i18n';
import {
  MINIMUM_DFI_AMOUNT_FOR_MASTERNODE,
  CONFIRM_BUTTON_TIMEOUT,
  CONFIRM_BUTTON_COUNTER,
  ALL,
  MINE,
  WALLET_ADDRESS_BOOK_PATH,
} from '../../constants';
import {
  WalletAddressEntry,
  loadOwnWalletAddresses,
} from '../WalletPage/addressBookService';
import { useDispatch, useSelector } from 'react-redux';
import { fetchInstantBalanceRequest } from '../WalletPage/reducer';
import { createMasterNode, startRestartNodeWithMasterNode } from './reducer';
import styles from './masternode.module.scss';
import isEmpty from 'lodash/isEmpty';
import BigNumber from 'bignumber.js';
import { fetchMasternodesRequest } from './reducer';
import { MasterNodeObject } from './masterNodeInterface';
import usePrevious from '../../components/UsePrevious';
import Header from '../HeaderComponent';
import { getCountdownValue, getPageTitle } from '../../utils/utility';
import MasterNodeTabsHeader from './components/MasterNodeTabHeader';
import MineNodeList from './components/MineNodeList';
import MineNodeFooter from './components/MineNodeFooter';
import { RootState } from '../../app/rootTypes';

export enum MasterNodesPageStates {
  default = 'default',
  success = 'success',
  failure = 'failure',
  confirm = 'confirm',
}

const MasternodesPage: React.FunctionComponent = () => {
  const dispatch = useDispatch();
  const {
    wallet: { walletBalance },
    masterNodes: {
      isMasterNodeCreating,
      masternodes,
      createdMasterNodeData,
      isErrorCreatingMasterNode,
      isLoadingMasternodes,
      myMasternodes,
    },
    popover: { isOpen, isRestart },
  } = useSelector((state: RootState) => state);

  const prevIsOpen = usePrevious(isOpen);
  const prevIsRestart = usePrevious(isRestart);
  const [searching, setSearching] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [
    isConfirmationModalOpen,
    setIsConfirmationModalOpen,
  ] = useState<string>(MasterNodesPageStates.default);
  const [wait, setWait] = useState<number>(CONFIRM_BUTTON_COUNTER);
  const [allowCalls, setAllowCalls] = useState<boolean>(false);
  const [restartNodeConfirm, setRestartNodeConfirm] = useState(false);
  const [isRestartButtonDisable, setIsRestartButtonDisable] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [activeTab, setActiveTab] = useState<string>(MINE);
  const [footerHide, setFooterHide] = useState(false);
  const enabledMasternodes = useMemo<MasterNodeObject[]>(() => {
    const isMyMasternodes = activeTab === MINE;
    return masternodes.filter((masternode) =>
      isMyMasternodes ? masternode.isMyMasternode : !masternode.isMyMasternode
    );
  }, [activeTab, masternodes]);
  const [walletAddresses, setWalletAddresses] = useState<WalletAddressEntry[]>(
    []
  );
  const [ownerAddress, setOwnerAddress] = useState<string>('');
  const [operatorAddress, setOperatorAddress] = useState<string>('');

  const [tooltipOpen, setTooltipOpen] = useState(false);
  const toggle = () => setTooltipOpen(!tooltipOpen);

  const resetConfirmationModal = (event: any) => {
    dispatch(fetchInstantBalanceRequest());
    setIsConfirmationModalOpen(MasterNodesPageStates.default);
    setFooterHide(false);
  };

  const toggleSearch = () => {
    if (searching) {
      setSearchQuery('');
    }
    setSearching(!searching);
  };

  useEffect(() => {
    if (!isOpen && prevIsOpen) {
      resetConfirmationModal({});
    }
  }, [prevIsOpen, prevIsRestart, isOpen, isRestart]);

  useEffect(() => {
    if (isRestart) {
      setIsConfirmationModalOpen(MasterNodesPageStates.default);
      setRestartNodeConfirm(false);
      setIsRestartButtonDisable(false);
    }
  }, [isRestart]);

  useEffect(() => {
    dispatch(fetchMasternodesRequest());
  }, []);

  useEffect(() => {
    if (!isLoadingMasternodes) {
      if (myMasternodes.length > 0) {
        setActiveTab(MINE);
      }
    }
  }, [isLoadingMasternodes]);

  useEffect(() => {
    if (allowCalls && !isMasterNodeCreating) {
      if (!isErrorCreatingMasterNode && !isEmpty(createdMasterNodeData)) {
        setIsConfirmationModalOpen(MasterNodesPageStates.success);
      }
      if (isErrorCreatingMasterNode && isEmpty(createdMasterNodeData)) {
        setErrorMessage(isErrorCreatingMasterNode);
        setIsConfirmationModalOpen(MasterNodesPageStates.failure);
      }
    }
  }, [
    isMasterNodeCreating,
    createdMasterNodeData,
    isErrorCreatingMasterNode,
    allowCalls,
  ]);

  useEffect(() => {
    let waitToSendInterval;
    if (isConfirmationModalOpen === MasterNodesPageStates.confirm) {
      let counter = CONFIRM_BUTTON_COUNTER;
      waitToSendInterval = setInterval(() => {
        counter -= 1;
        setWait(counter);
        if (counter === 0) {
          clearInterval(waitToSendInterval);
        }
      }, CONFIRM_BUTTON_TIMEOUT);
    }
    return () => {
      clearInterval(waitToSendInterval);
    };
  }, [isConfirmationModalOpen]);

  const cancelConfirmation = () => {
    setWait(CONFIRM_BUTTON_COUNTER);
    if (restartNodeConfirm) {
      setIsConfirmationModalOpen(MasterNodesPageStates.success);
      setRestartNodeConfirm(false);
    } else {
      setIsConfirmationModalOpen(MasterNodesPageStates.default);
    }
    setFooterHide(false);
  };

  const confirmation = () => {
    if (restartNodeConfirm) {
      dispatch(startRestartNodeWithMasterNode());
      setIsRestartButtonDisable(true);
      setFooterHide(false);
    } else {
      if (!ownerAddress) {
        return;
      }
      setAllowCalls(true);
      dispatch(
        createMasterNode({
          ownerAddress,
          operatorAddress: operatorAddress || ownerAddress,
        })
      );
    }
  };

  const createMasterNodeFunc = () => {
    const showForm = new BigNumber(walletBalance).gte(
      MINIMUM_DFI_AMOUNT_FOR_MASTERNODE
    );
    if (showForm) {
      loadOwnWalletAddresses()
        .then((res) => {
          const list = res.addresses || [];
          setWalletAddresses(list);
          setOwnerAddress(list[0]?.address || '');
          setOperatorAddress(list[1]?.address || list[0]?.address || '');
        })
        .catch(() => {
          setWalletAddresses([]);
          setOwnerAddress('');
          setOperatorAddress('');
        });
      setIsConfirmationModalOpen(MasterNodesPageStates.confirm);
    } else {
      setErrorMessage(
        I18n.t('containers.masterNodes.createMasterNode.lackOfBalanceMsg')
      );
      setIsConfirmationModalOpen(MasterNodesPageStates.failure);
    }
    setFooterHide(true);
  };

  useEffect(() => {
    if (!getCountdownValue()) {
      setWait(0);
    }
  });

  return (
    <div className='main-wrapper'>
      <Helmet>
        <title>
          {getPageTitle(I18n.t('containers.masterNodes.masterNodesPage.title'))}
        </title>
      </Helmet>
      <Header>
        <h1 className={classnames({ 'd-none': searching })}>
          {I18n.t('containers.masterNodes.masterNodesPage.masterNodes')}

          <MdInfoOutline className='ml-1' id='masternode__item' size={20} />
          <Tooltip
            placement='auto'
            target='masternode__item'
            isOpen={tooltipOpen}
            toggle={toggle}
          >
            {I18n.t('containers.masterNodes.masterNodesPage.tooltipMasternode')}
          </Tooltip>
        </h1>
        <MasterNodeTabsHeader tab={activeTab} setTab={setActiveTab} setFooterHide={setFooterHide} />
        <div></div>
        <ButtonGroup className={classnames({ 'd-none': searching })}>
          <Button color='link' size='sm' onClick={toggleSearch}>
            <MdSearch />
          </Button>
          <Button onClick={createMasterNodeFunc} color='link'>
            <MdAdd />
            <span className='d-lg-inline'>
              {I18n.t(
                'containers.masterNodes.masterNodesPage.createMasterNode'
              )}
            </span>
          </Button>
        </ButtonGroup>
        <SearchBar
          onChange={(e) => setSearchQuery(e.target.value)}
          searching={searching}
          toggleSearch={toggleSearch}
          placeholder={I18n.t(
            'containers.masterNodes.masterNodesPage.searchBar'
          )}
        />
      </Header>
      <div
        className={classnames('content', {
          'content-fill': activeTab === ALL,
        })}
      >
        <TabContent
          activeTab={activeTab}
          className={classnames({
            'd-flex flex-column flex-grow-1 min-h-0': activeTab === ALL,
          })}
          style={activeTab === ALL ? { minHeight: 0 } : undefined}
        >
          <MineNodeList
            enabledMasternodes={enabledMasternodes}
            isLoading={isLoadingMasternodes}
            onShowAll={() => setActiveTab(ALL)}
          />
          <MasternodesList
            searchQuery={searchQuery}
            enabledMasternodes={enabledMasternodes}
          />
        </TabContent>
      </div>
      <footer
        className={classnames({
          'footer-bar': true,
          'd-none': activeTab === ALL,
        })}
      >
        <div
          className={classnames({
            'd-none': isConfirmationModalOpen !== MasterNodesPageStates.confirm,
          })}
        >
          <div className='footer-sheet'>
            <dl className='row'>
              <dd className='col-12'>
                <span className='h2 mb-0'>
                  {restartNodeConfirm
                    ? I18n.t(
                        'containers.masterNodes.createMasterNode.restartNodeConfirmationText'
                      )
                    : I18n.t(
                        'containers.masterNodes.createMasterNode.confirmationText'
                      )}
                </span>
              </dd>
            </dl>
            {!restartNodeConfirm && (
              <div className='mt-3'>
                {walletAddresses.length === 0 ? (
                  <Alert color='warning' className='mb-0'>
                    <div className='small mb-2'>
                      {I18n.t(
                        'containers.wallet.addressBookPage.onlyInAddressBookNotice'
                      )}
                    </div>
                    <Button
                      size='sm'
                      color='primary'
                      tag={NavLink}
                      to={WALLET_ADDRESS_BOOK_PATH}
                    >
                      {I18n.t(
                        'containers.wallet.addressBookPage.manageAddressBook'
                      )}
                    </Button>
                  </Alert>
                ) : (
                  <Row>
                    <Col md={6}>
                      <FormGroup className='mb-2'>
                        <Label for='mn-owner-address' className='small'>
                          {I18n.t(
                            'containers.masterNodes.createMasterNode.masternodeOwner'
                          )}
                        </Label>
                        <Input
                          id='mn-owner-address'
                          type='select'
                          bsSize='sm'
                          value={ownerAddress}
                          onChange={(e) => setOwnerAddress(e.target.value)}
                        >
                          {walletAddresses.map((entry) => (
                            <option key={entry.address} value={entry.address}>
                              {entry.label
                                ? `${entry.label} — ${entry.address}`
                                : entry.address}
                            </option>
                          ))}
                        </Input>
                      </FormGroup>
                    </Col>
                    <Col md={6}>
                      <FormGroup className='mb-2'>
                        <Label for='mn-operator-address' className='small'>
                          {I18n.t(
                            'containers.masterNodes.createMasterNode.masternodeOperator'
                          )}
                        </Label>
                        <Input
                          id='mn-operator-address'
                          type='select'
                          bsSize='sm'
                          value={operatorAddress}
                          onChange={(e) => setOperatorAddress(e.target.value)}
                        >
                          {walletAddresses.map((entry) => (
                            <option key={entry.address} value={entry.address}>
                              {entry.label
                                ? `${entry.label} — ${entry.address}`
                                : entry.address}
                            </option>
                          ))}
                        </Input>
                      </FormGroup>
                    </Col>
                  </Row>
                )}
              </div>
            )}
          </div>
          <Row className='justify-content-between align-items-center'>
            <Col className='d-flex justify-content-end'>
              <Button
                color='link'
                className='mr-3'
                onClick={() => cancelConfirmation()}
              >
                {I18n.t('containers.masterNodes.createMasterNode.noButtonText')}
              </Button>
              <Button
                color='primary'
                onClick={() => confirmation()}
                disabled={
                  isRestartButtonDisable ||
                  (wait > 0 ? true : false) ||
                  (!restartNodeConfirm && !ownerAddress)
                }
              >
                {I18n.t(
                  'containers.masterNodes.createMasterNode.yesButtonText'
                )}
                &nbsp;
                <span className='timer'>{wait > 0 ? wait : ''}</span>
              </Button>
            </Col>
          </Row>
        </div>
        <div
          className={classnames({
            'd-none': isConfirmationModalOpen !== MasterNodesPageStates.success,
          })}
        >
          <div className='footer-sheet'>
            <div className='text-center'>
              <p>
                {I18n.t(
                  'containers.masterNodes.createMasterNode.masterNodeSuccess'
                )}
              </p>
              <MdCheckCircle className='footer-sheet-icon' />
              <p>
                {`${I18n.t(
                  'containers.masterNodes.createMasterNode.masternodeOperator'
                )}: ${createdMasterNodeData.masternodeOperator}`}
              </p>
              <p>
                {`${I18n.t(
                  'containers.masterNodes.createMasterNode.masternodeOwner'
                )}: ${createdMasterNodeData.masternodeOwner}`}
              </p>
            </div>
          </div>
          <Row className='justify-content-between align-items-center'>
            <Col className='d-flex justify-content-end'>
              <Button color='link' onClick={resetConfirmationModal}>
                {I18n.t(
                  'containers.masterNodes.createMasterNode.backToMasternodePage'
                )}
              </Button>
              <Button
                className='ml-4'
                color='primary'
                onClick={() => {
                  setWait(CONFIRM_BUTTON_COUNTER);
                  setRestartNodeConfirm(true);
                  setIsConfirmationModalOpen(MasterNodesPageStates.confirm);
                }}
              >
                {I18n.t(
                  'containers.masterNodes.createMasterNode.restartNodeButton'
                )}
              </Button>
            </Col>
          </Row>
        </div>
        <div
          className={classnames({
            'd-none': isConfirmationModalOpen !== MasterNodesPageStates.failure,
          })}
        >
          <div className='footer-sheet'>
            <div className='text-center'>
              <MdErrorOutline
                className={classnames({
                  'footer-sheet-icon': true,
                  [styles[`error-dialog`]]: true,
                })}
              />
              <p>{errorMessage}</p>
            </div>
          </div>
          <div className='d-flex align-items-center justify-content-center'>
            <Button color='primary' onClick={resetConfirmationModal}>
              {I18n.t(
                'containers.masterNodes.createMasterNode.backToMasternodePage'
              )}
            </Button>
          </div>
        </div>
        <div
          className={classnames({
            'd-none': footerHide,
          })}
        >
          <MineNodeFooter enabledMasternodes={enabledMasternodes} />
        </div>
      </footer>
    </div>
  );
};

export default MasternodesPage;
