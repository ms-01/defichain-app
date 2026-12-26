import React, { useMemo } from 'react';
import { connect } from 'react-redux';
import { NavLink } from 'react-router-dom';
import { MdCheck } from 'react-icons/md';
import { I18n } from '../../utils/i18n';
import {
  Alert,
  Button,
  DropdownToggle,
  DropdownMenu,
  DropdownItem,
  Row,
  Col,
  UncontrolledDropdown,
} from 'reactstrap';
import { PaymentRequestModel } from '@defi_types/rpcConfig';
import { WALLET_ADDRESS_BOOK_PATH } from '../../constants';
import { getNetworkType } from '../../utils/utility';
import { readHiddenWalletAddresses } from '../../containers/WalletPage/hiddenAddressStore';
import styles from './AddressDropdown.module.scss';
import { AddressModel } from '../../model/address.model';

export interface AddressDropdownProps {
  formState: AddressModel;
  paymentRequests: PaymentRequestModel[];
  isDisabled?: boolean;
  additionalClass?: () => string;
  getTransactionLabel: (formState: any) => string;
  onSelectAddress: (data: PaymentRequestModel, amount?: number) => void;
}

const AddressDropdown: React.FunctionComponent<AddressDropdownProps> = (
  props: AddressDropdownProps
) => {
  const {
    getTransactionLabel,
    onSelectAddress,
    formState,
    paymentRequests,
    additionalClass,
    isDisabled,
  } = props;

  const visibleAddresses = useMemo(() => {
    let scope = 'main';
    try {
      scope = getNetworkType() || 'main';
    } catch {
      scope = 'main';
    }
    const hiddenSet = new Set(readHiddenWalletAddresses(scope));
    return (paymentRequests || []).filter(
      (item) => item?.address && !hiddenSet.has(item.address)
    );
  }, [paymentRequests]);

  return (
    <div className='w-100'>
      <UncontrolledDropdown className='w-100'>
        <DropdownToggle
          caret
          color='outline-secondary'
          className={`${styles.divisibilityDropdown} ${
            additionalClass ? additionalClass() : ''
          }`}
          disabled={isDisabled ?? false}
          data-testid='address-dropdown-toggle'
        >
          <div className={`${styles.ellipsisValue} ${styles.dropdownContent}`}>
            {getTransactionLabel(formState)}
          </div>
        </DropdownToggle>
        <DropdownMenu className={`${styles.scrollAuto} w-100`}>
          {visibleAddresses.length === 0 ? (
            <div
              className='px-3 py-2 text-muted small'
              data-testid='address-dropdown-menu-empty'
            >
              {I18n.t('containers.wallet.addressBookPage.noWalletAddressShort')}
            </div>
          ) : (
            <>
              <DropdownItem header className='w-100'>
                <Row className='w-100'>
                  <Col md='6'>
                    {I18n.t('containers.swap.addLiquidity.address')}
                  </Col>
                  <Col md='3'>
                    {I18n.t('containers.swap.addLiquidity.label')}
                  </Col>
                  <Col md='3'>
                    {I18n.t('containers.swap.addLiquidity.selected')}
                  </Col>
                </Row>
              </DropdownItem>
              {visibleAddresses.map((data) => {
                return (
                  <DropdownItem
                    className='justify-content-between ml-0 w-100'
                    key={data.address}
                    name='receiveAddress'
                    onClick={() => onSelectAddress(data, data.amount)}
                    value={data.address}
                  >
                    <Row className='w-100'>
                      <Col md='6'>
                        <div className={styles.ellipsisValue}>
                          {data.address}
                        </div>
                      </Col>
                      <Col md='3'>
                        <div className={styles.ellipsisValue}>
                          {data.label ? data.label : '---'}
                        </div>
                      </Col>
                      <Col md='3'>
                        {formState.receiveAddress === data.address && (
                          <MdCheck />
                        )}
                      </Col>
                    </Row>
                  </DropdownItem>
                );
              })}
            </>
          )}
        </DropdownMenu>
      </UncontrolledDropdown>

      {visibleAddresses.length === 0 && (
        <Alert
          color='warning'
          className={styles.emptyNotice}
          data-testid='address-dropdown-empty-warning'
        >
          <div className='d-flex flex-wrap align-items-center justify-content-between gap-2'>
            <span className='small'>
              {I18n.t('containers.wallet.addressBookPage.noWalletAddressShort')}
            </span>
            <Button
              size='sm'
              color='primary'
              tag={NavLink}
              to={WALLET_ADDRESS_BOOK_PATH}
              data-testid='address-dropdown-open-address-book-btn'
            >
              {I18n.t('containers.wallet.addressBookPage.manageAddressBook')}
            </Button>
          </div>
        </Alert>
      )}
    </div>
  );
};

const mapStateToProps = (state) => {
  const { paymentRequests } = state.wallet;
  return {
    paymentRequests,
  };
};

export default connect(mapStateToProps)(AddressDropdown);
