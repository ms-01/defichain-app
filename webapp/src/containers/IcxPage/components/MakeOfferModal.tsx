import React, { useEffect, useState } from 'react';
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
} from 'reactstrap';
import { I18n } from '../../../utils/i18n';
import { IcxOrderItem, MakeIcxOfferPayload } from '../interfaces';

interface MakeOfferModalProps {
  order: IcxOrderItem | null;
  onClose: () => void;
  onSubmit: (payload: MakeIcxOfferPayload) => void;
  isSubmitting: boolean;
  actionTxId: string;
  actionError: string;
}

const MakeOfferModal: React.FC<MakeOfferModalProps> = ({
  order,
  onClose,
  onSubmit,
  isSubmitting,
  actionTxId,
  actionError,
}) => {
  const [ownerAddress, setOwnerAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [receivePubkey, setReceivePubkey] = useState('');

  useEffect(() => {
    if (order) {
      setAmount(order.amountToFill || order.amountFrom || '');
      setOwnerAddress('');
      setReceivePubkey('');
    }
  }, [order]);

  const needsPubkey = order?.type === 'EXTERNAL';
  const hasSubmitted = Boolean(actionTxId);
  const canSubmit =
    Boolean(order) &&
    !isSubmitting &&
    !hasSubmitted &&
    ownerAddress.trim().length > 0 &&
    Number(amount) > 0 &&
    (!needsPubkey || receivePubkey.trim().length > 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !canSubmit || hasSubmitted) return;
    onSubmit({
      orderTx: order.txId,
      amount: amount.trim(),
      ownerAddress: ownerAddress.trim(),
      ...(needsPubkey ? { receivePubkey: receivePubkey.trim() } : {}),
    });
  };

  return (
    <Modal isOpen={Boolean(order)} toggle={onClose} centered data-testid='icx-make-offer-modal'>
      <ModalHeader toggle={onClose}>
        {I18n.t('containers.icx.modals.makeOfferTitle')}
      </ModalHeader>
      <Form onSubmit={handleSubmit}>
        <ModalBody>
          {actionError && <Alert color='danger'>{actionError}</Alert>}
          {actionTxId && (
            <Alert color='success'>
              {`${I18n.t('containers.icx.modals.txSubmitted')}: ${actionTxId}`}
            </Alert>
          )}
          {order && (
            <Alert color='secondary'>
              <div>{`${I18n.t('containers.icx.columns.pair')}: ${order.pairLabel}`}</div>
              <div>{`${I18n.t('containers.icx.columns.price')}: ${order.orderPrice}`}</div>
            </Alert>
          )}
          <FormGroup>
            <Label for='icx-offer-owner'>
              {I18n.t('containers.icx.modals.ownerAddress')}
            </Label>
            <Input
              id='icx-offer-owner'
              type='text'
              value={ownerAddress}
              onChange={(e) => setOwnerAddress(e.target.value)}
              disabled={isSubmitting || hasSubmitted}
              placeholder='df1q...'
            />
          </FormGroup>
          <FormGroup>
            <Label for='icx-offer-amount'>
              {I18n.t('containers.icx.columns.amount')}
            </Label>
            <Input
              id='icx-offer-amount'
              type='number'
              step='any'
              min='0'
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={isSubmitting || hasSubmitted}
            />
          </FormGroup>
          {needsPubkey && (
            <FormGroup>
              <Label for='icx-offer-pubkey'>
                {I18n.t('containers.icx.modals.receivePubkey')}
              </Label>
              <Input
                id='icx-offer-pubkey'
                type='text'
                value={receivePubkey}
                onChange={(e) => setReceivePubkey(e.target.value)}
                disabled={isSubmitting || hasSubmitted}
                placeholder='02... / 03...'
              />
            </FormGroup>
          )}
        </ModalBody>
        <ModalFooter>
          {hasSubmitted ? (
            <Button
              color='primary'
              type='button'
              onClick={onClose}
              data-testid='icx-make-offer-close'
            >
              {I18n.t('containers.icx.modals.close')}
            </Button>
          ) : (
            <>
              <Button
                color='secondary'
                type='button'
                onClick={onClose}
                disabled={isSubmitting}
              >
                {I18n.t('containers.icx.modals.cancel')}
              </Button>
              <Button
                color='primary'
                type='submit'
                disabled={!canSubmit}
                data-testid='icx-make-offer-submit'
              >
                {I18n.t('containers.icx.makeOffer')}
              </Button>
            </>
          )}
        </ModalFooter>
      </Form>
    </Modal>
  );
};

export default MakeOfferModal;
