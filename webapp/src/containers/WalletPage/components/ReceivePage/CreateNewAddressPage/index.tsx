import React from 'react';
import { NavLink } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Button, Card, CardBody } from 'reactstrap';
import { MdArrowBack } from 'react-icons/md';
import { I18n } from '../../../../../utils/i18n';
import {
  WALLET_ADDRESS_BOOK_PATH,
  WALLET_RECEIVE_PATH,
} from '../../../../../constants';
import Header from '../../../../HeaderComponent';
import { getPageTitle } from '../../../../../utils/utility';

const CreateNewAddressPage: React.FunctionComponent = () => {
  return (
    <div className='main-wrapper'>
      <Helmet>
        <title>
          {getPageTitle(
            I18n.t('containers.wallet.receivePage.createNewReceiveAddressLabel')
          )}
        </title>
      </Helmet>
      <Header>
        <Button
          to={WALLET_RECEIVE_PATH}
          tag={NavLink}
          color='link'
          className='header-bar-back'
        >
          <MdArrowBack />
          <span className='d-lg-inline text-uppercase'>
            {I18n.t('containers.wallet.receivePage.backButton')}
          </span>
        </Button>
        <h1>
          {I18n.t('containers.wallet.receivePage.createNewReceiveAddressLabel')}
        </h1>
      </Header>
      <div className='content'>
        <section>
          <Card>
            <CardBody className='text-center p-5'>
              <p className='mb-3'>
                {I18n.t(
                  'containers.wallet.addressBookPage.onlyInAddressBookNotice'
                )}
              </p>
              <Button
                color='primary'
                tag={NavLink}
                to={WALLET_ADDRESS_BOOK_PATH}
                data-testid='create-address-open-address-book-btn'
              >
                {I18n.t('containers.wallet.addressBookPage.manageAddressBook')}
              </Button>
            </CardBody>
          </Card>
        </section>
      </div>
    </div>
  );
};

export default CreateNewAddressPage;
