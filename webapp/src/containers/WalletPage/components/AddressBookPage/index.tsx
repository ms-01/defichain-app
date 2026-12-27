import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '../../../../app/rootTypes';
import { Helmet } from 'react-helmet-async';
import {
  Alert,
  Button,
  Card,
  CardBody,
  Form,
  FormGroup,
  Input,
  Label,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Spinner,
} from 'reactstrap';
import {
  MdAdd,
  MdArrowBack,
  MdContentCopy,
  MdDelete,
  MdEdit,
  MdRefresh,
  MdVisibility,
  MdVisibilityOff,
} from 'react-icons/md';
import { NavLink } from 'react-router-dom';
import Header from '../../../HeaderComponent';
import DataTable, { DataTableColumn } from '../../../../components/DataTable';
import AddressMask from '../../../../components/AddressMask';
import SummaryCard, { SummaryRow } from '../../../../components/SummaryCard';
import TokenChip, { TokenChipList } from '../../../../components/TokenChip';
import QrCode from '../../../../components/QrCode';
import { I18n } from '../../../../utils/i18n';
import { getPageTitle } from '../../../../utils/utility';
import { WALLET_TOKENS_PATH } from '../../../../constants';
import { fetchPaymentRequest } from '../../reducer';
import {
  ADDRESS_BOOK_LABEL_MAX_LENGTH,
  ADDRESS_BOOK_NOTE_MAX_LENGTH,
  AddressBookEntry,
  AddressBookValidationError,
  AddressFormatType,
  NewWalletAddressType,
  WalletAddressEntry,
  addAddressBookEntry,
  createOwnWalletAddress,
  deleteAddressBookEntry,
  detectAddressFormat,
  getAddressFormatLabel,
  hideWalletAddress,
  loadAddressBook,
  loadOwnWalletAddresses,
  resolveNetworkScope,
  unhideWalletAddress,
  updateAddressBookEntry,
  updateOwnWalletAddressLabel,
  validateAddressBookAddress,
  validateAddressBookLabel,
  validateAddressBookNote,
  validateOptionalAddressLabel,
} from '../../addressBookService';
import styles from './AddressBookPage.module.scss';

type AddressBookTab = 'mine' | 'contacts';

const getValidationMessage = (error: AddressBookValidationError): string =>
  I18n.t(`containers.wallet.addressBookPage.errors.${error}`);

const getFormatBadgeClass = (format: AddressFormatType): string => {
  switch (format) {
    case 'bech32':
      return `${styles.formatBadge} ${styles.formatBech32}`;
    case 'p2sh':
      return `${styles.formatBadge} ${styles.formatP2sh}`;
    case 'legacy':
      return `${styles.formatBadge} ${styles.formatLegacy}`;
    case 'evm':
      return `${styles.formatBadge} ${styles.formatEvm}`;
    default:
      return styles.formatBadge;
  }
};

const renderFormatBadge = (address: string) => {
  const format = detectAddressFormat(address);
  const label = getAddressFormatLabel(format);
  if (!label) {
    return null;
  }
  return (
    <span
      className={getFormatBadgeClass(format)}
      data-testid={`address-format-badge-${format}`}
    >
      {label}
    </span>
  );
};

const AddressBookPage: React.FunctionComponent = () => {
  const dispatch = useDispatch();
  const hideBalances = useSelector(
    (state: RootState) => Boolean(state?.settings?.hideBalances)
  );
  const networkScope = resolveNetworkScope();
  const [activeTab, setActiveTab] = useState<AddressBookTab>('mine');

  // Saved contacts (localStorage)
  const [entries, setEntries] = useState<AddressBookEntry[]>(() =>
    loadAddressBook(networkScope)
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Own wallet addresses (node RPC)
  const [walletAddresses, setWalletAddresses] = useState<WalletAddressEntry[]>(
    []
  );
  const [isLoadingWallet, setIsLoadingWallet] = useState<boolean>(true);
  const [walletError, setWalletError] = useState<string>('');
  const [createdAddressBanner, setCreatedAddressBanner] = useState<string>('');
  const [showHidden, setShowHidden] = useState<boolean>(false);
  const [hideTarget, setHideTarget] = useState<WalletAddressEntry | null>(null);

  // New wallet address modal
  const [isNewWalletOpen, setIsNewWalletOpen] = useState(false);
  const [newWalletLabel, setNewWalletLabel] = useState('');
  const [newWalletAddressType, setNewWalletAddressType] =
    useState<NewWalletAddressType>('bech32');
  const [newWalletLabelError, setNewWalletLabelError] = useState('');
  const [newWalletFormError, setNewWalletFormError] = useState('');
  const [isCreatingWalletAddr, setIsCreatingWalletAddr] = useState(false);

  // Edit wallet address label modal
  const [editingWalletAddr, setEditingWalletAddr] =
    useState<WalletAddressEntry | null>(null);
  const [editWalletLabel, setEditWalletLabel] = useState('');
  const [editWalletLabelError, setEditWalletLabelError] = useState('');
  const [editWalletFormError, setEditWalletFormError] = useState('');
  const [isSavingWalletLabel, setIsSavingWalletLabel] = useState(false);

  // Add / Edit contact modal state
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

  // Delete contact confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<AddressBookEntry | null>(
    null
  );

  const fetchOwnAddresses = useCallback(async () => {
    setIsLoadingWallet(true);
    try {
      const result = await loadOwnWalletAddresses(undefined, {
        includeHidden: true,
        network: networkScope,
      });
      setWalletAddresses(result.addresses);
      setWalletError(result.error);
    } finally {
      setIsLoadingWallet(false);
    }
  }, [networkScope]);

  useEffect(() => {
    setEntries(loadAddressBook(networkScope));
  }, [networkScope]);

  useEffect(() => {
    fetchOwnAddresses();
  }, [fetchOwnAddresses]);

  const handleCopy = useCallback((key: string, address: string) => {
    try {
      navigator.clipboard?.writeText(address);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  }, []);

  // --- Own wallet address modals ---
  const openNewWalletModal = () => {
    setNewWalletLabel('');
    setNewWalletAddressType('bech32');
    setNewWalletLabelError('');
    setNewWalletFormError('');
    setIsNewWalletOpen(true);
  };

  const closeNewWalletModal = () => {
    if (isCreatingWalletAddr) {
      return;
    }
    setIsNewWalletOpen(false);
  };

  const handleCreateWalletAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewWalletLabelError('');
    setNewWalletFormError('');

    const err = validateOptionalAddressLabel(newWalletLabel);
    if (err) {
      setNewWalletLabelError(getValidationMessage(err));
      return;
    }

    setIsCreatingWalletAddr(true);
    try {
      const created = await createOwnWalletAddress(
        newWalletLabel,
        undefined,
        newWalletAddressType
      );
      setCreatedAddressBanner(created);
      setIsNewWalletOpen(false);
      dispatch(fetchPaymentRequest());
      await fetchOwnAddresses();
    } catch (eObj: any) {
      setNewWalletFormError(
        eObj?.message ||
          I18n.t('containers.wallet.addressBookPage.errors.createWalletFailed')
      );
    } finally {
      setIsCreatingWalletAddr(false);
    }
  };

  const openEditWalletLabelModal = useCallback((entry: WalletAddressEntry) => {
    setEditingWalletAddr(entry);
    setEditWalletLabel(entry.label || '');
    setEditWalletLabelError('');
    setEditWalletFormError('');
  }, []);

  const closeEditWalletLabelModal = () => {
    if (isSavingWalletLabel) {
      return;
    }
    setEditingWalletAddr(null);
  };

  const handleSaveWalletLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWalletAddr) {
      return;
    }
    setEditWalletLabelError('');
    setEditWalletFormError('');

    const err = validateOptionalAddressLabel(editWalletLabel);
    if (err) {
      setEditWalletLabelError(getValidationMessage(err));
      return;
    }

    setIsSavingWalletLabel(true);
    try {
      await updateOwnWalletAddressLabel(
        editingWalletAddr.address,
        editWalletLabel
      );
      setEditingWalletAddr(null);
      dispatch(fetchPaymentRequest());
      await fetchOwnAddresses();
    } catch (eObj: any) {
      setEditWalletFormError(
        eObj?.message ||
          I18n.t('containers.wallet.addressBookPage.errors.updateLabelFailed')
      );
    } finally {
      setIsSavingWalletLabel(false);
    }
  };

  // --- Contact modals ---
  const openAddModal = useCallback(() => {
    setEditingEntry(null);
    setLabelInput('');
    setAddressInput('');
    setNoteInput('');
    setLabelError('');
    setAddressError('');
    setNoteError('');
    setFormError('');
    setIsFormOpen(true);
  }, []);

  const openEditModal = useCallback((entry: AddressBookEntry) => {
    setEditingEntry(entry);
    setLabelInput(entry.label);
    setAddressInput(entry.address);
    setNoteInput(entry.note || '');
    setLabelError('');
    setAddressError('');
    setNoteError('');
    setFormError('');
    setIsFormOpen(true);
  }, []);

  const closeFormModal = () => {
    if (isSaving) {
      return;
    }
    setIsFormOpen(false);
    setEditingEntry(null);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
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

  const confirmHideWalletAddress = useCallback(() => {
    if (!hideTarget) {
      return;
    }
    hideWalletAddress(hideTarget.address, networkScope);
    setWalletAddresses((prev) =>
      prev.map((item) =>
        item.address === hideTarget.address ? { ...item, isHidden: true } : item
      )
    );
    setHideTarget(null);
  }, [hideTarget, networkScope]);

  const handleRestoreWalletAddress = useCallback(
    (address: string) => {
      unhideWalletAddress(address, networkScope);
      setWalletAddresses((prev) =>
        prev.map((item) =>
          item.address === address ? { ...item, isHidden: false } : item
        )
      );
    },
    [networkScope]
  );

  const visibleWalletAddresses = useMemo(
    () => walletAddresses.filter((a) => !a.isHidden),
    [walletAddresses]
  );

  const hiddenWalletCount = walletAddresses.length - visibleWalletAddresses.length;

  const displayedWalletAddresses = useMemo(
    () => (showHidden ? walletAddresses : visibleWalletAddresses),
    [showHidden, walletAddresses, visibleWalletAddresses]
  );

  const walletColumns = useMemo<DataTableColumn<WalletAddressEntry>[]>(
    () => [
      {
        key: 'label',
        header: I18n.t('containers.wallet.addressBookPage.label'),
        sortable: true,
        sortValue: (row) => row.label || '\uffff',
        filterType: 'text',
        filterValue: (row) => row.label,
        render: (row) => (
          <>
            {row.label ? (
              <span className='font-weight-bold'>{row.label}</span>
            ) : (
              <span className={styles.unlabeled}>
                {I18n.t('containers.wallet.addressBookPage.unlabeled')}
              </span>
            )}
            {row.isHidden && (
              <span
                className={styles.hiddenBadge}
                data-testid={`wallet-addr-hidden-badge-${row.address}`}
              >
                {I18n.t('containers.wallet.addressBookPage.hiddenBadge')}
              </span>
            )}
          </>
        ),
      },
      {
        key: 'address',
        header: I18n.t('containers.wallet.addressBookPage.address'),
        sortable: true,
        sortValue: (row) => row.address,
        filterType: 'text',
        filterValue: (row) => row.address,
        render: (row) => (
          <AddressMask value={row.address} className={styles.mono} />
        ),
      },
      {
        key: 'format',
        header: I18n.t('containers.wallet.addressBookPage.format'),
        sortable: true,
        sortValue: (row) =>
          getAddressFormatLabel(detectAddressFormat(row.address)),
        filterType: 'select',
        filterOptions: [
          { value: 'Bech32', label: 'Bech32' },
          { value: 'P2SH', label: 'P2SH' },
          { value: 'Legacy', label: 'Legacy' },
        ],
        filterValue: (row) =>
          getAddressFormatLabel(detectAddressFormat(row.address)),
        render: (row) =>
          renderFormatBadge(row.address) || <span className='text-muted'>—</span>,
      },
      {
        key: 'balances',
        header: I18n.t('containers.wallet.addressBookPage.balances'),
        sortable: true,
        sortValue: (row) =>
          row.tokenBalances.length > 0
            ? row.tokenBalances.length * 1e9 + row.receivedAmount
            : row.receivedAmount,
        filterType: 'text',
        filterValue: (row) =>
          [
            ...row.tokenBalances,
            row.receivedAmount > 0 ? `${row.receivedAmount} DFI` : '',
          ].join(' '),
        render: (row) => {
          if (row.tokenBalances.length === 0 && row.receivedAmount <= 0) {
            return <span className='text-muted'>—</span>;
          }
          return (
            <TokenChipList>
              {row.tokenBalances.map((chip) => (
                <TokenChip key={chip}>
                  {hideBalances ? '••••••' : chip}
                </TokenChip>
              ))}
              {row.receivedAmount > 0 && (
                <TokenChip variant='utxo'>
                  {hideBalances
                    ? `${I18n.t(
                        'containers.wallet.addressBookPage.receivedPrefix'
                      )}: ••••••`
                    : `${I18n.t(
                        'containers.wallet.addressBookPage.receivedPrefix'
                      )}: ${row.receivedAmount.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 8,
                      })} DFI`}
                </TokenChip>
              )}
            </TokenChipList>
          );
        },
      },
      {
        key: 'actions',
        header: I18n.t('containers.wallet.addressBookPage.actions'),
        align: 'right',
        render: (row) => {
          const copyKey = `wallet-${row.address}`;
          const qrUid = `wallet-qr-${row.address.replace(/[^a-zA-Z0-9]/g, '')}`;
          return (
            <div className={styles.actionsCell}>
              <Button
                size='sm'
                color='link'
                title={
                  copiedKey === copyKey
                    ? I18n.t('containers.wallet.addressBookPage.copied')
                    : I18n.t('containers.wallet.addressBookPage.copy')
                }
                onClick={() => handleCopy(copyKey, row.address)}
                data-testid={`wallet-addr-copy-${row.address}`}
              >
                <MdContentCopy />
              </Button>
              <QrCode
                value={row.address}
                uid={qrUid}
                qrClass={styles.qrPopoverCanvas}
              />
              <Button
                size='sm'
                color='link'
                title={I18n.t('containers.wallet.addressBookPage.editLabel')}
                onClick={() => openEditWalletLabelModal(row)}
                data-testid={`wallet-addr-edit-${row.address}`}
              >
                <MdEdit />
              </Button>
              {row.isHidden ? (
                <Button
                  size='sm'
                  color='link'
                  title={I18n.t(
                    'containers.wallet.addressBookPage.restoreAddress'
                  )}
                  onClick={() => handleRestoreWalletAddress(row.address)}
                  data-testid={`wallet-addr-restore-${row.address}`}
                >
                  <MdVisibility />
                </Button>
              ) : (
                <Button
                  size='sm'
                  color='link'
                  className={
                    row.tokenBalances.length > 0 ? 'text-muted' : 'text-danger'
                  }
                  disabled={row.tokenBalances.length > 0}
                  title={
                    row.tokenBalances.length > 0
                      ? I18n.t(
                          'containers.wallet.addressBookPage.cannotHideWithBalance'
                        )
                      : I18n.t('containers.wallet.addressBookPage.hideAddress')
                  }
                  onClick={() => setHideTarget(row)}
                  data-testid={`wallet-addr-hide-${row.address}`}
                >
                  <MdVisibilityOff />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [
      copiedKey,
      handleCopy,
      openEditWalletLabelModal,
      handleRestoreWalletAddress,
    ]
  );

  const contactColumns = useMemo<DataTableColumn<AddressBookEntry>[]>(
    () => [
      {
        key: 'label',
        header: I18n.t('containers.wallet.addressBookPage.label'),
        sortable: true,
        sortValue: (row) => row.label,
        filterType: 'text',
        filterValue: (row) => row.label,
        render: (row) => <span className='font-weight-bold'>{row.label}</span>,
      },
      {
        key: 'address',
        header: I18n.t('containers.wallet.addressBookPage.address'),
        sortable: true,
        sortValue: (row) => row.address,
        filterType: 'text',
        filterValue: (row) => row.address,
        render: (row) => (
          <AddressMask value={row.address} className={styles.mono} />
        ),
      },
      {
        key: 'format',
        header: I18n.t('containers.wallet.addressBookPage.format'),
        sortable: true,
        sortValue: (row) =>
          getAddressFormatLabel(detectAddressFormat(row.address)),
        filterType: 'select',
        filterOptions: [
          { value: 'Bech32', label: 'Bech32' },
          { value: 'P2SH', label: 'P2SH' },
          { value: 'Legacy', label: 'Legacy' },
        ],
        filterValue: (row) =>
          getAddressFormatLabel(detectAddressFormat(row.address)),
        render: (row) =>
          renderFormatBadge(row.address) || <span className='text-muted'>—</span>,
      },
      {
        key: 'note',
        header: I18n.t('containers.wallet.addressBookPage.note'),
        sortable: true,
        sortValue: (row) => row.note || '',
        filterType: 'text',
        filterValue: (row) => row.note || '',
        render: (row) => (
          <span className='text-muted small'>{row.note || '—'}</span>
        ),
      },
      {
        key: 'actions',
        header: I18n.t('containers.wallet.addressBookPage.actions'),
        align: 'right',
        render: (row) => {
          const copyKey = `contact-${row.id}`;
          return (
            <div className={styles.actionsCell}>
              <Button
                size='sm'
                color='link'
                title={
                  copiedKey === copyKey
                    ? I18n.t('containers.wallet.addressBookPage.copied')
                    : I18n.t('containers.wallet.addressBookPage.copy')
                }
                onClick={() => handleCopy(copyKey, row.address)}
                data-testid={`address-book-copy-${row.id}`}
              >
                <MdContentCopy />
              </Button>
              <Button
                size='sm'
                color='link'
                title={I18n.t('containers.wallet.addressBookPage.edit')}
                onClick={() => openEditModal(row)}
                data-testid={`address-book-edit-${row.id}`}
              >
                <MdEdit />
              </Button>
              <Button
                size='sm'
                color='link'
                className='text-danger'
                title={I18n.t('containers.wallet.addressBookPage.delete')}
                onClick={() => setDeleteTarget(row)}
                data-testid={`address-book-delete-${row.id}`}
              >
                <MdDelete />
              </Button>
            </div>
          );
        },
      },
    ],
    [copiedKey, handleCopy, openEditModal]
  );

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
        <div className='d-flex align-items-center gap-2'>
          {activeTab === 'mine' ? (
            <>
              <Button
                color='primary'
                onClick={openNewWalletModal}
                className={`d-inline-flex align-items-center text-nowrap ${styles.primaryBtn}`}
                data-testid='address-book-new-wallet-addr-btn'
              >
                <MdAdd className='mr-1 flex-shrink-0' />
                <span>
                  {I18n.t('containers.wallet.addressBookPage.newWalletAddress')}
                </span>
              </Button>
              <Button
                color='link'
                onClick={fetchOwnAddresses}
                disabled={isLoadingWallet}
                className='d-inline-flex align-items-center text-nowrap'
                data-testid='address-book-refresh-btn'
              >
                <MdRefresh className='mr-1 flex-shrink-0' />
                <span>
                  {I18n.t('containers.wallet.addressBookPage.refresh')}
                </span>
              </Button>
            </>
          ) : (
            <Button
              color='primary'
              onClick={openAddModal}
              className={`d-inline-flex align-items-center text-nowrap ${styles.primaryBtn}`}
              data-testid='address-book-add-btn'
            >
              <MdAdd className='mr-1 flex-shrink-0' />
              <span>
                {I18n.t('containers.wallet.addressBookPage.addAddress')}
              </span>
            </Button>
          )}
        </div>
      </Header>

      <div className='content content-fill'>
        <section>
          {/* Summary / Tab Cards */}
          <SummaryRow>
            <SummaryCard
              label={I18n.t('containers.wallet.addressBookPage.myAddresses')}
              value={
                <>
                  {visibleWalletAddresses.length}
                  {hiddenWalletCount > 0 && (
                    <span className={styles.summarySub}>
                      {`(+${hiddenWalletCount} ${I18n.t(
                        'containers.wallet.addressBookPage.hiddenCountSuffix'
                      )})`}
                    </span>
                  )}
                </>
              }
              active={activeTab === 'mine'}
              onClick={() => setActiveTab('mine')}
              testId='address-book-tab-mine'
            />
            <SummaryCard
              label={I18n.t('containers.wallet.addressBookPage.contacts')}
              value={entries.length}
              active={activeTab === 'contacts'}
              onClick={() => setActiveTab('contacts')}
              testId='address-book-tab-contacts'
            />
            <SummaryCard
              label={I18n.t('containers.wallet.addressBookPage.networkScope')}
              value={
                <span data-testid='address-book-network-scope'>
                  {networkScope}
                </span>
              }
            />
          </SummaryRow>

          {activeTab === 'mine' && createdAddressBanner && (
            <Alert
              color='success'
              toggle={() => setCreatedAddressBanner('')}
              data-testid='address-book-created-banner'
            >
              <div className='font-weight-bold mb-1'>
                {I18n.t('containers.wallet.addressBookPage.walletAddressCreated')}
              </div>
              <div className='d-flex align-items-center flex-wrap gap-2'>
                <span className={styles.mono}>{createdAddressBanner}</span>
                <Button
                  size='sm'
                  color='link'
                  className='p-0'
                  onClick={() =>
                    handleCopy('created-banner', createdAddressBanner)
                  }
                >
                  <MdContentCopy className='mr-1' />
                  {copiedKey === 'created-banner'
                    ? I18n.t('containers.wallet.addressBookPage.copied')
                    : I18n.t('containers.wallet.addressBookPage.copy')}
                </Button>
              </div>
            </Alert>
          )}

          {activeTab === 'mine' && walletError && (
            <Alert color='warning' data-testid='address-book-wallet-error'>
              {I18n.t('containers.wallet.addressBookPage.walletLoadError')}:{' '}
              {walletError}
            </Alert>
          )}

          {activeTab === 'mine' ? (
            <>
              {hiddenWalletCount > 0 && (
                <div className={styles.hiddenToggleBar}>
                  <Button
                    size='sm'
                    color='link'
                    onClick={() => setShowHidden((prev) => !prev)}
                    data-testid='address-book-toggle-hidden-btn'
                  >
                    {showHidden ? (
                      <>
                        <MdVisibilityOff className='mr-1' />
                        {I18n.t('containers.wallet.addressBookPage.hideHidden')}
                      </>
                    ) : (
                      <>
                        <MdVisibility className='mr-1' />
                        {`${I18n.t(
                          'containers.wallet.addressBookPage.showHidden'
                        )} (${hiddenWalletCount})`}
                      </>
                    )}
                  </Button>
                </div>
              )}
              <DataTable<WalletAddressEntry>
                data={displayedWalletAddresses}
                columns={walletColumns}
                rowKey={(row) => row.address}
                isLoading={isLoadingWallet}
                emptyMessage={I18n.t(
                  'containers.wallet.addressBookPage.emptyWalletAddresses'
                )}
                emptyAction={
                  <Button
                    color='primary'
                    size='sm'
                    className={`d-inline-flex align-items-center text-nowrap ${styles.primaryBtn}`}
                    onClick={openNewWalletModal}
                    data-testid='address-book-empty-new-wallet-btn'
                  >
                    <MdAdd className='mr-1' />
                    {I18n.t('containers.wallet.addressBookPage.newWalletAddress')}
                  </Button>
                }
                searchableText={(row) =>
                  [
                    row.label,
                    row.address,
                    getAddressFormatLabel(detectAddressFormat(row.address)),
                    ...row.tokenBalances,
                  ].join(' ')
                }
                searchPlaceholder={I18n.t(
                  'containers.wallet.addressBookPage.searchWalletPlaceholder'
                )}
                testIdPrefix='wallet-addresses'
              />
            </>
          ) : (
            <DataTable<AddressBookEntry>
              data={entries}
              columns={contactColumns}
              rowKey={(row) => row.id}
              emptyMessage={I18n.t(
                'containers.wallet.addressBookPage.emptyList'
              )}
              emptyAction={
                <Button
                  color='primary'
                  size='sm'
                  className={styles.primaryBtn}
                  onClick={openAddModal}
                  data-testid='address-book-empty-add-btn'
                >
                  <MdAdd className='mr-1' />
                  {I18n.t('containers.wallet.addressBookPage.addAddress')}
                </Button>
              }
              searchableText={(row) =>
                [
                  row.label,
                  row.address,
                  getAddressFormatLabel(detectAddressFormat(row.address)),
                  row.note || '',
                ].join(' ')
              }
              searchPlaceholder={I18n.t(
                'containers.wallet.addressBookPage.searchPlaceholder'
              )}
              testIdPrefix='address-book'
            />
          )}
        </section>
      </div>

      {/* New Wallet Address Modal */}
      <Modal isOpen={isNewWalletOpen} toggle={closeNewWalletModal} centered>
        <Form onSubmit={handleCreateWalletAddress}>
          <ModalHeader toggle={closeNewWalletModal}>
            {I18n.t('containers.wallet.addressBookPage.newWalletAddressTitle')}
          </ModalHeader>
          <ModalBody>
            {newWalletFormError && (
              <Alert color='danger'>{newWalletFormError}</Alert>
            )}
            <p className='text-muted small'>
              {I18n.t('containers.wallet.addressBookPage.newWalletAddressHint')}
            </p>
            <FormGroup>
              <Label for='walletNewAddressType'>
                {I18n.t('containers.wallet.addressBookPage.addressType')}
              </Label>
              <Input
                id='walletNewAddressType'
                type='select'
                value={newWalletAddressType}
                onChange={(e) =>
                  setNewWalletAddressType(
                    e.target.value as NewWalletAddressType
                  )
                }
                data-testid='wallet-addr-new-type-select'
              >
                <option value='bech32'>
                  {I18n.t('containers.wallet.addressBookPage.addressTypeBech32')}
                </option>
                <option value='p2sh-segwit'>
                  {I18n.t('containers.wallet.addressBookPage.addressTypeP2sh')}
                </option>
                <option value='legacy'>
                  {I18n.t('containers.wallet.addressBookPage.addressTypeLegacy')}
                </option>
              </Input>
            </FormGroup>
            <FormGroup className='mb-0'>
              <Label for='walletNewAddressLabel'>
                {I18n.t('containers.wallet.addressBookPage.labelOptional')}
              </Label>
              <Input
                id='walletNewAddressLabel'
                type='text'
                value={newWalletLabel}
                maxLength={ADDRESS_BOOK_LABEL_MAX_LENGTH + 10}
                placeholder={I18n.t(
                  'containers.wallet.addressBookPage.labelPlaceholder'
                )}
                onChange={(e) => {
                  setNewWalletLabel(e.target.value);
                  setNewWalletLabelError('');
                }}
                invalid={Boolean(newWalletLabelError)}
                data-testid='wallet-addr-new-label-input'
              />
              {newWalletLabelError && (
                <div
                  className='text-danger small mt-1'
                  role='alert'
                  data-testid='wallet-addr-new-label-error'
                >
                  {newWalletLabelError}
                </div>
              )}
            </FormGroup>
          </ModalBody>
          <ModalFooter>
            <Button
              color='link'
              type='button'
              onClick={closeNewWalletModal}
              disabled={isCreatingWalletAddr}
            >
              {I18n.t('containers.wallet.addressBookPage.cancel')}
            </Button>
            <Button
              color='primary'
              type='submit'
              disabled={isCreatingWalletAddr}
              data-testid='wallet-addr-create-submit'
            >
              {isCreatingWalletAddr ? (
                <Spinner size='sm' />
              ) : (
                I18n.t('containers.wallet.addressBookPage.createAddress')
              )}
            </Button>
          </ModalFooter>
        </Form>
      </Modal>

      {/* Edit Wallet Address Label Modal */}
      <Modal
        isOpen={Boolean(editingWalletAddr)}
        toggle={closeEditWalletLabelModal}
        centered
      >
        <Form onSubmit={handleSaveWalletLabel}>
          <ModalHeader toggle={closeEditWalletLabelModal}>
            {I18n.t('containers.wallet.addressBookPage.editLabelTitle')}
          </ModalHeader>
          <ModalBody>
            {editWalletFormError && (
              <Alert color='danger'>{editWalletFormError}</Alert>
            )}
            {editingWalletAddr && (
              <div className='border rounded p-2 bg-light mb-3'>
                <div className={styles.mono}>{editingWalletAddr.address}</div>
              </div>
            )}
            <FormGroup className='mb-0'>
              <Label for='walletEditAddressLabel'>
                {I18n.t('containers.wallet.addressBookPage.labelOptional')}
              </Label>
              <Input
                id='walletEditAddressLabel'
                type='text'
                value={editWalletLabel}
                maxLength={ADDRESS_BOOK_LABEL_MAX_LENGTH + 10}
                placeholder={I18n.t(
                  'containers.wallet.addressBookPage.labelPlaceholder'
                )}
                onChange={(e) => {
                  setEditWalletLabel(e.target.value);
                  setEditWalletLabelError('');
                }}
                invalid={Boolean(editWalletLabelError)}
                data-testid='wallet-addr-edit-label-input'
              />
              {editWalletLabelError && (
                <div
                  className='text-danger small mt-1'
                  role='alert'
                  data-testid='wallet-addr-edit-label-error'
                >
                  {editWalletLabelError}
                </div>
              )}
            </FormGroup>
          </ModalBody>
          <ModalFooter>
            <Button
              color='link'
              type='button'
              onClick={closeEditWalletLabelModal}
              disabled={isSavingWalletLabel}
            >
              {I18n.t('containers.wallet.addressBookPage.cancel')}
            </Button>
            <Button
              color='primary'
              type='submit'
              disabled={isSavingWalletLabel}
              data-testid='wallet-addr-edit-submit'
            >
              {isSavingWalletLabel ? (
                <Spinner size='sm' />
              ) : (
                I18n.t('containers.wallet.addressBookPage.save')
              )}
            </Button>
          </ModalFooter>
        </Form>
      </Modal>

      {/* Add / Edit Contact Modal */}
      <Modal isOpen={isFormOpen} toggle={closeFormModal} centered>
        <Form onSubmit={handleSaveContact}>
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

      {/* Hide Own Wallet Address Confirmation Modal */}
      <Modal
        isOpen={Boolean(hideTarget)}
        toggle={() => setHideTarget(null)}
        centered
      >
        <ModalHeader toggle={() => setHideTarget(null)}>
          {I18n.t('containers.wallet.addressBookPage.hideConfirmTitle')}
        </ModalHeader>
        <ModalBody>
          <p>
            {I18n.t('containers.wallet.addressBookPage.hideConfirmMessage')}
          </p>
          {hideTarget && (
            <div className='border rounded p-2 bg-light'>
              <div className='font-weight-bold'>
                {hideTarget.label ||
                  I18n.t('containers.wallet.addressBookPage.unlabeled')}
              </div>
              <div className={styles.mono}>{hideTarget.address}</div>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button color='link' onClick={() => setHideTarget(null)}>
            {I18n.t('containers.wallet.addressBookPage.cancel')}
          </Button>
          <Button
            color='danger'
            onClick={confirmHideWalletAddress}
            data-testid='wallet-addr-confirm-hide-btn'
          >
            {I18n.t('containers.wallet.addressBookPage.hideAddress')}
          </Button>
        </ModalFooter>
      </Modal>

      {/* Delete Contact Confirmation Modal */}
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
