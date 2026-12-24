import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import {
  Alert,
  Button,
  Card,
  CardBody,
  Col,
  Form,
  FormGroup,
  Input,
  InputGroup,
  InputGroupText,
  Label,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Row,
  Table,
} from 'reactstrap';
import {
  MdAdd,
  MdArrowBack,
  MdContentCopy,
  MdDelete,
  MdEdit,
  MdSearch,
} from 'react-icons/md';
import { NavLink } from 'react-router-dom';
import Header from '../../../HeaderComponent';
import { I18n } from '../../../../utils/i18n';
import { getPageTitle } from '../../../../utils/utility';
import { WALLET_TOKENS_PATH } from '../../../../constants';
import {
  ADDRESS_BOOK_LABEL_MAX_LENGTH,
  ADDRESS_BOOK_NOTE_MAX_LENGTH,
  AddressBookEntry,
  AddressBookValidationError,
  addAddressBookEntry,
  deleteAddressBookEntry,
  filterAddressBookEntries,
  loadAddressBook,
  resolveNetworkScope,
  updateAddressBookEntry,
  validateAddressBookAddress,
  validateAddressBookLabel,
  validateAddressBookNote,
} from '../../addressBookService';

const getValidationMessage = (error: AddressBookValidationError): string =>
  I18n.t(`containers.wallet.addressBookPage.errors.${error}`);

const AddressBookPage: React.FunctionComponent = () => {
  const networkScope = resolveNetworkScope();
  const [entries, setEntries] = useState<AddressBookEntry[]>(() =>
    loadAddressBook(networkScope)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Add / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<AddressBookEntry | null>(
    null
  );
  const [labelInput, setLabelInput] = useState('');
  const [addressInput, setAddressInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [labelError, setLabelError] = useState('');
  const [addressError, setAddressError] = useState('');
  const [noteError, setNoteError] = useState('');
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<AddressBookEntry | null>(
    null
  );

  useEffect(() => {
    setEntries(loadAddressBook(networkScope));
  }, [networkScope]);

  const filteredEntries = useMemo(
    () => filterAddressBookEntries(entries, searchQuery),
    [entries, searchQuery]
  );

  const openAddModal = () => {
    setEditingEntry(null);
    setLabelInput('');
    setAddressInput('');
    setNoteInput('');
    setLabelError('');
    setAddressError('');
    setNoteError('');
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditModal = (entry: AddressBookEntry) => {
    setEditingEntry(entry);
    setLabelInput(entry.label);
    setAddressInput(entry.address);
    setNoteInput(entry.note || '');
    setLabelError('');
    setAddressError('');
    setNoteError('');
    setFormError('');
    setIsFormOpen(true);
  };

  const closeFormModal = () => {
    if (isSaving) {
      return;
    }
    setIsFormOpen(false);
    setEditingEntry(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLabelError('');
    setAddressError('');
    setNoteError('');
    setFormError('');

    const nextLabelError = validateAddressBookLabel(labelInput);
    const nextNoteError = validateAddressBookNote(noteInput);
    if (nextLabelError) {
      setLabelError(getValidationMessage(nextLabelError));
    }
    if (nextNoteError) {
      setNoteError(getValidationMessage(nextNoteError));
    }

    setIsSaving(true);
    try {
      const nextAddressError = await validateAddressBookAddress(
        addressInput,
        entries,
        editingEntry?.id
      );
      if (nextAddressError) {
        setAddressError(getValidationMessage(nextAddressError));
      }

      if (nextLabelError || nextNoteError || nextAddressError) {
        return;
      }

      if (editingEntry) {
        updateAddressBookEntry(
          editingEntry.id,
          { label: labelInput, address: addressInput, note: noteInput },
          networkScope
        );
      } else {
        addAddressBookEntry(
          { label: labelInput, address: addressInput, note: noteInput },
          networkScope
        );
      }
      setEntries(loadAddressBook(networkScope));
      setIsFormOpen(false);
      setEditingEntry(null);
    } catch (err: any) {
      const key = err?.message as AddressBookValidationError;
      if (key === 'addressDuplicate') {
        setAddressError(getValidationMessage('addressDuplicate'));
      } else {
        setFormError(
          I18n.t('containers.wallet.addressBookPage.errors.saveFailed')
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDelete = () => {
    if (!deleteTarget) {
      return;
    }
    const next = deleteAddressBookEntry(deleteTarget.id, networkScope);
    setEntries(next);
    setDeleteTarget(null);
  };

  const handleCopy = (entry: AddressBookEntry) => {
    try {
      navigator.clipboard?.writeText(entry.address);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
    setCopiedId(entry.id);
    setTimeout(() => {
      setCopiedId((prev) => (prev === entry.id ? null : prev));
    }, 1500);
  };

  return (
    <div className='main-wrapper'>
      <Helmet>
        <title>
          {getPageTitle(I18n.t('containers.wallet.addressBookPage.title'))}
        </title>
      </Helmet>
      <Header>
        <Button
          to={WALLET_TOKENS_PATH}
          tag={NavLink}
          color='link'
          className='header-bar-back'
        >
          <MdArrowBack />
          <span className='d-lg-inline'>
            {I18n.t('containers.sideBar.balances')}
          </span>
        </Button>
        <h1>{I18n.t('containers.wallet.addressBookPage.title')}</h1>
        <Button
          color='primary'
          onClick={openAddModal}
          data-testid='address-book-add-btn'
        >
          <MdAdd className='mr-1' />
          {I18n.t('containers.wallet.addressBookPage.addAddress')}
        </Button>
      </Header>

      <div className='content'>
        <section>
          <Row className='mb-3 align-items-center'>
            <Col md={6}>
              <InputGroup>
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
                  data-testid='address-book-search-input'
                />
              </InputGroup>
            </Col>
            <Col md={6} className='text-md-right text-muted small mt-2 mt-md-0'>
              {I18n.t('containers.wallet.addressBookPage.networkScope')}:{' '}
              <strong data-testid='address-book-network-scope'>
                {networkScope}
              </strong>
            </Col>
          </Row>

          <Card>
            <CardBody className='p-0'>
              {filteredEntries.length === 0 ? (
                <div
                  className='text-center text-muted p-5'
                  data-testid='address-book-empty-state'
                >
                  <p className='mb-3'>
                    {entries.length === 0
                      ? I18n.t('containers.wallet.addressBookPage.emptyList')
                      : I18n.t('containers.wallet.addressBookPage.noMatches')}
                  </p>
                  {entries.length === 0 && (
                    <Button color='primary' outline onClick={openAddModal}>
                      <MdAdd className='mr-1' />
                      {I18n.t('containers.wallet.addressBookPage.addAddress')}
                    </Button>
                  )}
                </div>
              ) : (
                <Table responsive hover className='mb-0'>
                  <thead>
                    <tr>
                      <th>{I18n.t('containers.wallet.addressBookPage.label')}</th>
                      <th>
                        {I18n.t('containers.wallet.addressBookPage.address')}
                      </th>
                      <th>{I18n.t('containers.wallet.addressBookPage.note')}</th>
                      <th className='text-right'>
                        {I18n.t('containers.wallet.addressBookPage.actions')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEntries.map((entry) => (
                      <tr
                        key={entry.id}
                        data-testid={`address-book-row-${entry.id}`}
                        data-address={entry.address}
                      >
                        <td className='align-middle font-weight-bold'>
                          {entry.label}
                        </td>
                        <td className='align-middle text-monospace small'>
                          {entry.address}
                        </td>
                        <td className='align-middle text-muted small'>
                          {entry.note || '—'}
                        </td>
                        <td className='align-middle text-right text-nowrap'>
                          <Button
                            size='sm'
                            color='link'
                            title={
                              copiedId === entry.id
                                ? I18n.t(
                                    'containers.wallet.addressBookPage.copied'
                                  )
                                : I18n.t(
                                    'containers.wallet.addressBookPage.copy'
                                  )
                            }
                            onClick={() => handleCopy(entry)}
                            data-testid={`address-book-copy-${entry.id}`}
                          >
                            <MdContentCopy />
                          </Button>
                          <Button
                            size='sm'
                            color='link'
                            title={I18n.t(
                              'containers.wallet.addressBookPage.edit'
                            )}
                            onClick={() => openEditModal(entry)}
                            data-testid={`address-book-edit-${entry.id}`}
                          >
                            <MdEdit />
                          </Button>
                          <Button
                            size='sm'
                            color='link'
                            className='text-danger'
                            title={I18n.t(
                              'containers.wallet.addressBookPage.delete'
                            )}
                            onClick={() => setDeleteTarget(entry)}
                            data-testid={`address-book-delete-${entry.id}`}
                          >
                            <MdDelete />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </CardBody>
          </Card>
        </section>
      </div>

      {/* Add / Edit Modal */}
      <Modal isOpen={isFormOpen} toggle={closeFormModal} centered>
        <Form onSubmit={handleSave}>
          <ModalHeader toggle={closeFormModal}>
            {editingEntry
              ? I18n.t('containers.wallet.addressBookPage.editAddress')
              : I18n.t('containers.wallet.addressBookPage.addAddress')}
          </ModalHeader>
          <ModalBody>
            {formError && <Alert color='danger'>{formError}</Alert>}
            <FormGroup>
              <Label for='addressBookLabel'>
                {I18n.t('containers.wallet.addressBookPage.label')}
              </Label>
              <Input
                id='addressBookLabel'
                name='addressBookLabel'
                type='text'
                value={labelInput}
                maxLength={ADDRESS_BOOK_LABEL_MAX_LENGTH + 10}
                onChange={(e) => {
                  setLabelInput(e.target.value);
                  setLabelError('');
                }}
                invalid={Boolean(labelError)}
                data-testid='address-book-label-input'
              />
              {labelError && (
                <div
                  className='text-danger small mt-1'
                  role='alert'
                  data-testid='address-book-label-error'
                >
                  {labelError}
                </div>
              )}
            </FormGroup>

            <FormGroup>
              <Label for='addressBookAddress'>
                {I18n.t('containers.wallet.addressBookPage.address')}
              </Label>
              <Input
                id='addressBookAddress'
                name='addressBookAddress'
                type='text'
                value={addressInput}
                onChange={(e) => {
                  setAddressInput(e.target.value);
                  setAddressError('');
                }}
                invalid={Boolean(addressError)}
                data-testid='address-book-address-input'
              />
              {addressError && (
                <div
                  className='text-danger small mt-1'
                  role='alert'
                  data-testid='address-book-address-error'
                >
                  {addressError}
                </div>
              )}
            </FormGroup>

            <FormGroup className='mb-0'>
              <Label for='addressBookNote'>
                {I18n.t('containers.wallet.addressBookPage.noteOptional')}
              </Label>
              <Input
                id='addressBookNote'
                name='addressBookNote'
                type='textarea'
                rows={2}
                value={noteInput}
                maxLength={ADDRESS_BOOK_NOTE_MAX_LENGTH + 20}
                onChange={(e) => {
                  setNoteInput(e.target.value);
                  setNoteError('');
                }}
                invalid={Boolean(noteError)}
                data-testid='address-book-note-input'
              />
              {noteError && (
                <div
                  className='text-danger small mt-1'
                  role='alert'
                  data-testid='address-book-note-error'
                >
                  {noteError}
                </div>
              )}
            </FormGroup>
          </ModalBody>
          <ModalFooter>
            <Button
              color='link'
              type='button'
              onClick={closeFormModal}
              disabled={isSaving}
            >
              {I18n.t('containers.wallet.addressBookPage.cancel')}
            </Button>
            <Button
              color='primary'
              type='submit'
              disabled={isSaving}
              data-testid='address-book-save-btn'
            >
              {isSaving
                ? I18n.t('containers.wallet.addressBookPage.validating')
                : I18n.t('containers.wallet.addressBookPage.save')}
            </Button>
          </ModalFooter>
        </Form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        toggle={() => setDeleteTarget(null)}
        centered
      >
        <ModalHeader toggle={() => setDeleteTarget(null)}>
          {I18n.t('containers.wallet.addressBookPage.deleteConfirmTitle')}
        </ModalHeader>
        <ModalBody>
          <p>
            {I18n.t('containers.wallet.addressBookPage.deleteConfirmMessage')}
          </p>
          {deleteTarget && (
            <div className='border rounded p-2 bg-light'>
              <div className='font-weight-bold'>{deleteTarget.label}</div>
              <div className='text-monospace small text-break'>
                {deleteTarget.address}
              </div>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button color='link' onClick={() => setDeleteTarget(null)}>
            {I18n.t('containers.wallet.addressBookPage.cancel')}
          </Button>
          <Button
            color='danger'
            onClick={confirmDelete}
            data-testid='address-book-confirm-delete-btn'
          >
            {I18n.t('containers.wallet.addressBookPage.delete')}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
};

export default AddressBookPage;
