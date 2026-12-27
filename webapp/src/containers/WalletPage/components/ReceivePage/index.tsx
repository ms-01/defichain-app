import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Button, ButtonGroup } from 'reactstrap';
import { MdArrowBack, MdBook } from 'react-icons/md';
import PaymentRequestList from './PaymentRequestList';
import { I18n } from '../../../../utils/i18n';
import { NavLink as RRNavLink } from 'react-router-dom';
import { RouteComponentProps } from '../../../../utils/routerCompat';
import {
  WALLET_PAGE_PATH,
  WALLET_ADDRESS_BOOK_PATH,
} from '../../../../constants';
import Header from '../../../HeaderComponent';
import { getPageTitle } from '../../../../utils/utility';
import { WalletPathEnum } from '../../types';
import { getWalletPathAddress } from '../../service';

const ReceivePage: React.FunctionComponent<RouteComponentProps> = (
  props: RouteComponentProps
) => {
  const urlParams = new URLSearchParams(props.location.search);
  const tokenSymbol = urlParams.get(WalletPathEnum.symbol);
  const tokenHash = urlParams.get(WalletPathEnum.hash);
  const tokenAmount = urlParams.get('amount');
  const tokenAddress = urlParams.get(WalletPathEnum.address);
  const isLPS = urlParams.get(WalletPathEnum.isLPS) == 'true';
  const isSPV = urlParams.get(WalletPathEnum.isSPV) == 'true';
  const displayName = urlParams.get(WalletPathEnum.displayName);
  const isDAT = urlParams.get(WalletPathEnum.isDAT) == 'true';

  return (
    <div className='main-wrapper'>
      <Helmet>
        <title>
          {getPageTitle(I18n.t('containers.wallet.receivePage.receive'))}
        </title>
      </Helmet>
      <Header>
        <Button
          to={
            tokenSymbol
              ? getWalletPathAddress(
                  WALLET_PAGE_PATH,
                  tokenSymbol,
                  tokenHash || '',
                  tokenAmount || '',
                  tokenAddress || '',
                  isLPS,
                  isSPV,
                  displayName || '',
                  isDAT
                )
              : WALLET_PAGE_PATH
          }
          tag={RRNavLink}
          color='link'
          className='header-bar-back'
        >
          <MdArrowBack />
          <span className='d-lg-inline text-uppercase'>
            {I18n.t('containers.wallet.receivePage.backButton')}
          </span>
        </Button>
        <h1>{I18n.t('containers.wallet.receivePage.receive')}</h1>
        <ButtonGroup>
          <Button
            to={WALLET_ADDRESS_BOOK_PATH}
            tag={RRNavLink}
            color='link'
            data-testid='receive-manage-addresses-btn'
          >
            <MdBook />
            <span className='d-lg-inline'>
              {I18n.t('containers.wallet.addressBookPage.manageAddressBook')}
            </span>
          </Button>
        </ButtonGroup>
      </Header>
      <div className='content'>
        <section>
          <PaymentRequestList isSPV={isSPV} />
        </section>
      </div>
    </div>
  );
};

export default ReceivePage;
