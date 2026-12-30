import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Alert,
  Button,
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
import { WALLET_ADDRESS_BOOK_PATH } from '../../../constants';
import { I18n } from '../../../utils/i18n';
import { CreateVaultPayload, LoanSchemeItem } from '../interfaces';
import styles from '../vaults.module.scss';

interface CreateVaultModalProps {
  isOpen: boolean;
  loanSchemes: LoanSchemeItem[];
  walletAddresses: string[];
  isSubmitting: boolean;
  txId: string;
  error: string;
  onClose: () => void;
  onSubmit: (payload: CreateVaultPayload) => void;
}

const CreateVaultModal: React.FC<CreateVaultModalProps> = ({
  isOpen,
  loanSchemes,
  walletAddresses,
  isSubmitting,
  txId,
  error,
  onClose,
  onSubmit,
}) => {
  const defaultScheme =
    loanSchemes.find((s) => s.isDefault)?.id || loanSchemes[0]?.id || '';
  const defaultOwnerAddress = walletAddresses[0] || '';
  const [loanSchemeId, setLoanSchemeId] = useState<string>(defaultScheme);
  const [ownerAddress, setOwnerAddress] = useState<string>(defaultOwnerAddress);

  useEffect(() => {
    if (isOpen) {
      setLoanSchemeId(defaultScheme);
      setOwnerAddress(defaultOwnerAddress);
    }
  }, [isOpen, defaultScheme, defaultOwnerAddress]);

  const hasWalletAddresses = walletAddresses.length > 0;
  const hasSubmitted = Boolean(txId);
  const canSubmit =
    !isSubmitting &&
    !hasSubmitted &&
    Boolean(loanSchemeId) &&
    hasWalletAddresses &&
    Boolean(ownerAddress.trim());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || hasSubmitted) return;
    onSubmit({
      loanSchemeId,
      ownerAddress: ownerAddress.trim(),
    });
  };

  return (
    <Modal isOpen={isOpen} toggle={onClose} centered>
      <ModalHeader toggle={onClose}>
        {I18n.t('containers.vaults.createModal.title')}
      </ModalHeader>
      <Form onSubmit={handleSubmit}>
        <ModalBody>
          {error && (
            <Alert color='danger' data-testid='vault-create-error'>
              {error}
            </Alert>
          )}
          {txId && (
            <Alert color='success' data-testid='vault-create-success'>
              <div>{I18n.t('containers.vaults.actionSuccess')}</div>
              <div className={styles.mono}>{txId}</div>
            </Alert>
          )}

          {!hasWalletAddresses && (
            <Alert color='warning' data-testid='vault-no-address-warning'>
              <div className='font-weight-bold mb-1'>
                {I18n.t('containers.vaults.createModal.noAddressTitle')}
              </div>
              <div className='small mb-2'>
                {I18n.t('containers.vaults.createModal.noAddressMessage')}
              </div>
              <Button
                size='sm'
                color='primary'
                tag={NavLink}
                to={WALLET_ADDRESS_BOOK_PATH}
                onClick={onClose}
                data-testid='vault-open-address-book-btn'
              >
                {I18n.t('containers.vaults.createModal.openAddressBook')}
              </Button>
            </Alert>
          )}

          <FormGroup>
            <Label for='vault-scheme-select'>
              {I18n.t('containers.vaults.createModal.schemeLabel')}
            </Label>
            <Input
              id='vault-scheme-select'
              type='select'
              value={loanSchemeId}
              onChange={(e) => setLoanSchemeId(e.target.value)}
              disabled={isSubmitting || hasSubmitted || loanSchemes.length === 0}
              data-testid='vault-scheme-select'
            >
              {loanSchemes.map((scheme) => (
                <option key={scheme.id} value={scheme.id}>
                  {`${scheme.id} — ${scheme.mincolratio}% min · ${scheme.interestrate}% APR${
                    scheme.isDefault ? ' (default)' : ''
                  }`}
                </option>
              ))}
            </Input>
          </FormGroup>

          {hasWalletAddresses && (
            <FormGroup>
              <Label for='vault-owner-select'>
                {I18n.t('containers.vaults.createModal.ownerLabel')}
              </Label>
              <Input
                id='vault-owner-select'
                type='select'
                value={ownerAddress}
                onChange={(e) => setOwnerAddress(e.target.value)}
                disabled={isSubmitting || hasSubmitted}
                data-testid='vault-owner-select'
              >
                {walletAddresses.map((addr) => (
                  <option key={addr} value={addr}>
                    {addr}
                  </option>
                ))}
              </Input>
            </FormGroup>
          )}

          <small className='text-muted'>
            {I18n.t('containers.vaults.createModal.feeNotice')}
          </small>
        </ModalBody>
        <ModalFooter>
          {hasSubmitted ? (
            <Button
              color='primary'
              type='button'
              onClick={onClose}
              data-testid='vault-create-close'
            >
              {I18n.t('containers.vaults.close')}
            </Button>
          ) : (
            <>
              <Button
                color='secondary'
                outline
                type='button'
                onClick={onClose}
                disabled={isSubmitting}
              >
                {I18n.t('containers.vaults.cancel')}
              </Button>
              <Button
                color='primary'
                type='submit'
                disabled={!canSubmit}
                data-testid='vault-create-submit'
              >
                {isSubmitting ? <Spinner size='sm' /> : I18n.t('containers.vaults.createVault')}
              </Button>
            </>
          )}
        </ModalFooter>
      </Form>
    </Modal>
  );
};

export default CreateVaultModal;
