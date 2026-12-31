import React, { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Spinner,
} from 'reactstrap';
import { I18n } from '../../utils/i18n';
import { getErrorMessage, remapNodeError } from '../../utils/utility';
import { abandonWalletTransaction } from '../../containers/WalletPage/service';

export interface AbandonTxTarget {
  txid: string;
  amountSummary?: string;
}

interface AbandonTxModalProps {
  target: AbandonTxTarget | null;
  onClose: () => void;
  onAbandoned: (txid: string) => void;
}

const AbandonTxModal: React.FC<AbandonTxModalProps> = ({
  target,
  onClose,
  onAbandoned,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    setIsSubmitting(false);
  }, [target?.txid]);

  const handleConfirm = async () => {
    if (!target?.txid || isSubmitting) {
      return;
    }
    setIsSubmitting(true);
    setError('');
    try {
      await abandonWalletTransaction(target.txid);
      onAbandoned(target.txid);
      onClose();
    } catch (err) {
      setError(remapNodeError(getErrorMessage(err)));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(target)}
      toggle={isSubmitting ? undefined : onClose}
      centered
      data-testid='abandon-tx-modal'
    >
      <ModalHeader toggle={isSubmitting ? undefined : onClose}>
        {I18n.t('containers.wallet.walletPage.abandonTxModalTitle')}
      </ModalHeader>
      <ModalBody>
        <Alert color='warning' className='small'>
          {I18n.t('containers.wallet.walletPage.abandonTxModalWarning')}
        </Alert>
        {target?.amountSummary && (
          <div className='mb-2 small'>
            <strong>{I18n.t('containers.wallet.walletPage.amount')}: </strong>
            <span>{target.amountSummary}</span>
          </div>
        )}
        {target?.txid && (
          <div className='mb-2 small'>
            <strong>
              {I18n.t('containers.wallet.walletPage.transactionId')}:{' '}
            </strong>
            <code className='text-break' data-testid='abandon-tx-modal-txid'>
              {target.txid}
            </code>
          </div>
        )}
        {error && (
          <Alert
            color='danger'
            className='small mt-2 mb-0'
            data-testid='abandon-tx-modal-error'
          >
            {error}
          </Alert>
        )}
      </ModalBody>
      <ModalFooter>
        <Button
          color='secondary'
          outline
          type='button'
          onClick={onClose}
          disabled={isSubmitting}
          data-testid='abandon-tx-cancel-btn'
        >
          {I18n.t('containers.wallet.walletPage.cancel')}
        </Button>
        <Button
          color='danger'
          type='button'
          onClick={handleConfirm}
          disabled={isSubmitting}
          data-testid='abandon-tx-confirm-btn'
        >
          {isSubmitting ? (
            <Spinner size='sm' />
          ) : (
            I18n.t('containers.wallet.walletPage.abandonTxConfirm')
          )}
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default AbandonTxModal;
