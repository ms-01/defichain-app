import React, { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Input,
  InputGroup,
  InputGroupText,
  ListGroup,
  ListGroupItem,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
} from 'reactstrap';
import { MdSearch } from 'react-icons/md';
import { NavLink } from 'react-router-dom';
import { I18n } from '../../../../utils/i18n';
import { WALLET_ADDRESS_BOOK_PATH } from '../../../../constants';
import {
  AddressBookEntry,
  AddressFormatType,
  WalletAddressEntry,
  detectAddressFormat,
  filterAddressBookEntries,
  filterWalletAddresses,
  getAddressFormatLabel,
  loadAddressBook,
  loadOwnWalletAddresses,
  resolveNetworkScope,
} from '../../addressBookService';
import styles from './AddressBookPage.module.scss';

type PickerTab = 'contacts' | 'mine';

const renderPickerFormatBadge = (address: string) => {
  const format: AddressFormatType = detectAddressFormat(address);
  const label = getAddressFormatLabel(format);
  if (!label) {
    return null;
  }
  const colorClass =
    format === 'bech32'
      ? styles.formatBech32
      : format === 'p2sh'
        ? styles.formatP2sh
        : format === 'legacy'
          ? styles.formatLegacy
          : styles.formatEvm;
  return <span className={`${styles.formatBadge} ${colorClass}`}>{label}</span>;
};

interface AddressBookPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (entry: AddressBookEntry) => void;
}

const AddressBookPickerModal: React.FunctionComponent<
  AddressBookPickerModalProps
> = ({ isOpen, onClose, onSelect }) => {
  const [activeTab, setActiveTab] = useState<PickerTab>('contacts');
  const [entries, setEntries] = useState<AddressBookEntry[]>([]);
  const [walletAddresses, setWalletAddresses] = useState<WalletAddressEntry[]>(
    []
  );
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (isOpen) {
      setActiveTab('contacts');
      setEntries(loadAddressBook(resolveNetworkScope()));
      setSearchQuery('');
      loadOwnWalletAddresses()
        .then((res) => {
          if (!cancelled) {
            setWalletAddresses(res.addresses);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setWalletAddresses([]);
          }
        });
    }
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const filteredContacts = useMemo(
    () => filterAddressBookEntries(entries, searchQuery),
    [entries, searchQuery]
  );

  const filteredWalletAddresses = useMemo(
    () => filterWalletAddresses(walletAddresses, searchQuery),
    [walletAddresses, searchQuery]
  );

  const activeTotalCount =
    activeTab === 'contacts' ? entries.length : walletAddresses.length;
  const activeFilteredCount =
    activeTab === 'contacts'
      ? filteredContacts.length
      : filteredWalletAddresses.length;

  const handleSelectWalletAddress = (item: WalletAddressEntry) => {
    onSelect({
      id: `wallet-${item.address}`,
      label: item.label || item.address,
      address: item.address,
      network: resolveNetworkScope(),
      createdAt: 0,
      updatedAt: 0,
    });
  };

  return (
    <Modal isOpen={isOpen} toggle={onClose} centered>
      <ModalHeader toggle={onClose}>
        {I18n.t('containers.wallet.addressBookPage.pickerTitle')}
      </ModalHeader>
      <ModalBody>
        <div className={styles.pickerTabs}>
          <Button
            type='button'
            size='sm'
            color={activeTab === 'contacts' ? 'primary' : 'secondary'}
            outline={activeTab !== 'contacts'}
            className={styles.pickerTabBtn}
            onClick={() => {
              setActiveTab('contacts');
              setSearchQuery('');
            }}
            data-testid='address-book-picker-tab-contacts'
          >
            {`${I18n.t('containers.wallet.addressBookPage.contacts')} (${
              entries.length
            })`}
          </Button>
          <Button
            type='button'
            size='sm'
            color={activeTab === 'mine' ? 'primary' : 'secondary'}
            outline={activeTab !== 'mine'}
            className={styles.pickerTabBtn}
            onClick={() => {
              setActiveTab('mine');
              setSearchQuery('');
            }}
            data-testid='address-book-picker-tab-mine'
          >
            {`${I18n.t('containers.wallet.addressBookPage.myAddresses')} (${
              walletAddresses.length
            })`}
          </Button>
        </div>

        {activeTotalCount > 0 && (
          <InputGroup className='mb-3'>
            <InputGroupText>
              <MdSearch />
            </InputGroupText>
            <Input
              type='text'
              placeholder={
                activeTab === 'contacts'
                  ? I18n.t(
                      'containers.wallet.addressBookPage.searchPlaceholder'
                    )
                  : I18n.t(
                      'containers.wallet.addressBookPage.searchWalletPlaceholder'
                    )
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              data-testid='address-book-picker-search'
            />
          </InputGroup>
        )}

        {activeFilteredCount === 0 ? (
          <div
            className='text-center text-muted py-4'
            data-testid='address-book-picker-empty'
          >
            <p className='mb-3'>
              {activeTotalCount === 0
                ? activeTab === 'contacts'
                  ? I18n.t('containers.wallet.addressBookPage.emptyList')
                  : I18n.t(
                      'containers.wallet.addressBookPage.emptyWalletAddresses'
                    )
                : I18n.t('containers.wallet.addressBookPage.noMatches')}
            </p>
            {activeTotalCount === 0 && (
              <Button
                color='primary'
                outline
                tag={NavLink}
                to={WALLET_ADDRESS_BOOK_PATH}
                onClick={onClose}
                data-testid='address-book-picker-manage-link'
              >
                {I18n.t('containers.wallet.addressBookPage.manageAddressBook')}
              </Button>
            )}
          </div>
        ) : activeTab === 'contacts' ? (
          <ListGroup flush>
            {filteredContacts.map((entry) => (
              <ListGroupItem
                key={entry.id}
                action
                tag='button'
                type='button'
                onClick={() => onSelect(entry)}
                data-testid={`address-book-picker-item-${entry.id}`}
                data-address={entry.address}
              >
                <div className='d-flex align-items-center justify-content-between gap-2'>
                  <div className='font-weight-bold text-left'>{entry.label}</div>
                  {renderPickerFormatBadge(entry.address)}
                </div>
                <div className='text-monospace small text-muted text-break text-left'>
                  {entry.address}
                </div>
                {entry.note && (
                  <div className='small text-muted text-left mt-1'>
                    {entry.note}
                  </div>
                )}
              </ListGroupItem>
            ))}
          </ListGroup>
        ) : (
          <ListGroup flush>
            {filteredWalletAddresses.map((entry) => (
              <ListGroupItem
                key={entry.address}
                action
                tag='button'
                type='button'
                onClick={() => handleSelectWalletAddress(entry)}
                data-testid={`address-book-picker-wallet-${entry.address}`}
                data-address={entry.address}
              >
                <div className='d-flex align-items-center justify-content-between gap-2'>
                  <div className='font-weight-bold text-left'>
                    {entry.label || (
                      <span className={styles.unlabeled}>
                        {I18n.t('containers.wallet.addressBookPage.unlabeled')}
                      </span>
                    )}
                  </div>
                  {renderPickerFormatBadge(entry.address)}
                </div>
                <div className='text-monospace small text-muted text-break text-left'>
                  {entry.address}
                </div>
                {entry.tokenBalances.length > 0 && (
                  <div className={`${styles.tokenList} mt-1`}>
                    {entry.tokenBalances.map((chip) => (
                      <span key={chip} className={styles.tokenChip}>
                        {chip}
                      </span>
                    ))}
                  </div>
                )}
              </ListGroupItem>
            ))}
          </ListGroup>
        )}
      </ModalBody>
      <ModalFooter className='justify-content-between'>
        <Button
          color='link'
          tag={NavLink}
          to={WALLET_ADDRESS_BOOK_PATH}
          onClick={onClose}
        >
          {I18n.t('containers.wallet.addressBookPage.manageAddressBook')}
        </Button>
        <Button color='secondary' outline onClick={onClose}>
          {I18n.t('containers.wallet.addressBookPage.cancel')}
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default AddressBookPickerModal;
