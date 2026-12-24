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
  filterAddressBookEntries,
  loadAddressBook,
  resolveNetworkScope,
} from '../../addressBookService';

interface AddressBookPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (entry: AddressBookEntry) => void;
}

const AddressBookPickerModal: React.FunctionComponent<
  AddressBookPickerModalProps
> = ({ isOpen, onClose, onSelect }) => {
  const [entries, setEntries] = useState<AddressBookEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (isOpen) {
      setEntries(loadAddressBook(resolveNetworkScope()));
      setSearchQuery('');
    }
  }, [isOpen]);

  const filteredEntries = useMemo(
    () => filterAddressBookEntries(entries, searchQuery),
    [entries, searchQuery]
  );

  return (
    <Modal isOpen={isOpen} toggle={onClose} centered>
      <ModalHeader toggle={onClose}>
        {I18n.t('containers.wallet.addressBookPage.pickerTitle')}
      </ModalHeader>
      <ModalBody>
        {entries.length > 0 && (
          <InputGroup className='mb-3'>
            <InputGroupText>
              <MdSearch />
            </InputGroupText>
            <Input
              type='text'
              placeholder={I18n.t(
                'containers.wallet.addressBookPage.searchPlaceholder'
              )}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              data-testid='address-book-picker-search'
            />
          </InputGroup>
        )}

        {filteredEntries.length === 0 ? (
          <div
            className='text-center text-muted py-4'
            data-testid='address-book-picker-empty'
          >
            <p className='mb-3'>
              {entries.length === 0
                ? I18n.t('containers.wallet.addressBookPage.emptyList')
                : I18n.t('containers.wallet.addressBookPage.noMatches')}
            </p>
            {entries.length === 0 && (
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
        ) : (
          <ListGroup flush>
            {filteredEntries.map((entry) => (
              <ListGroupItem
                key={entry.id}
                action
                tag='button'
                type='button'
                onClick={() => onSelect(entry)}
                data-testid={`address-book-picker-item-${entry.id}`}
                data-address={entry.address}
              >
                <div className='font-weight-bold text-left'>{entry.label}</div>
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
