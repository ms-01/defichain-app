import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  ButtonGroup,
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
import { CreateIcxOrderPayload, IcxOrderDirection } from '../interfaces';
import { computeEstimatedCounterAmount } from '../service';
import styles from '../icx.module.scss';

interface CreateOrderModalProps {
  isOpen: boolean;
  icxEnabled: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateIcxOrderPayload) => void;
  availableTokens: string[];
  isSubmitting: boolean;
  actionTxId: string;
  actionError: string;
}

const CreateOrderModal: React.FC<CreateOrderModalProps> = ({
  isOpen,
  icxEnabled,
  onClose,
  onSubmit,
  availableTokens,
  isSubmitting,
  actionTxId,
  actionError,
}) => {
  const [direction, setDirection] = useState<IcxOrderDirection>('INTERNAL');
  const [tokenSymbol, setTokenSymbol] = useState<string>(
    availableTokens[0] || 'DFI'
  );
  const [ownerAddress, setOwnerAddress] = useState('');
  const [receivePubkey, setReceivePubkey] = useState('');
  const [amountFrom, setAmountFrom] = useState('');
  const [orderPrice, setOrderPrice] = useState('');
  const [expiry, setExpiry] = useState('');

  useEffect(() => {
    if (isOpen) {
      setDirection('INTERNAL');
      setTokenSymbol(availableTokens[0] || 'DFI');
      setOwnerAddress('');
      setReceivePubkey('');
      setAmountFrom('');
      setOrderPrice('');
      setExpiry('');
    }
  }, [isOpen, availableTokens]);

  const estimatedCounter = useMemo(
    () => computeEstimatedCounterAmount(amountFrom, orderPrice),
    [amountFrom, orderPrice]
  );

  const hasSubmitted = Boolean(actionTxId);
  const canSubmit =
    icxEnabled &&
    !isSubmitting &&
    !hasSubmitted &&
    ownerAddress.trim().length > 0 &&
    Number(amountFrom) > 0 &&
    Number(orderPrice) > 0 &&
    (direction === 'EXTERNAL' || receivePubkey.trim().length > 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!icxEnabled || !canSubmit || hasSubmitted) return;
    onSubmit({
      direction,
      tokenSymbol,
      ownerAddress: ownerAddress.trim(),
      ...(direction === 'INTERNAL'
        ? { receivePubkey: receivePubkey.trim() }
        : {}),
      amountFrom: amountFrom.trim(),
      orderPrice: orderPrice.trim(),
      ...(expiry.trim() ? { expiry: Number(expiry) } : {}),
    });
  };

  return (
    <Modal isOpen={isOpen} toggle={onClose} centered data-testid='icx-create-order-modal'>
      <ModalHeader toggle={onClose}>
        {I18n.t('containers.icx.modals.createOrderTitle')}
      </ModalHeader>
      <Form onSubmit={handleSubmit}>
        <ModalBody>
          {!icxEnabled && (
            <Alert
              color='warning'
              className={styles.disabledBanner}
              data-testid='icx-modal-disabled-banner'
            >
              {I18n.t('containers.icx.modals.previewDisabledBanner')}
            </Alert>
          )}
          {actionError && <Alert color='danger'>{actionError}</Alert>}
          {actionTxId && (
            <Alert color='success'>
              {`${I18n.t('containers.icx.modals.txSubmitted')}: ${actionTxId}`}
            </Alert>
          )}

          <FormGroup>
            <Label>{I18n.t('containers.icx.modals.direction')}</Label>
            <div>
              <ButtonGroup size='sm' className='w-100'>
                <Button
                  type='button'
                  color={direction === 'INTERNAL' ? 'primary' : 'outline-secondary'}
                  onClick={() => setDirection('INTERNAL')}
                  disabled={isSubmitting || hasSubmitted}
                  data-testid='icx-dir-internal'
                >
                  DVM → BTC
                </Button>
                <Button
                  type='button'
                  color={direction === 'EXTERNAL' ? 'primary' : 'outline-secondary'}
                  onClick={() => setDirection('EXTERNAL')}
                  disabled={isSubmitting || hasSubmitted}
                  data-testid='icx-dir-external'
                >
                  BTC → DVM
                </Button>
              </ButtonGroup>
            </div>
          </FormGroup>

          <FormGroup>
            <Label for='icx-token-select'>
              {I18n.t('containers.icx.modals.token')}
            </Label>
            <Input
              id='icx-token-select'
              type='select'
              value={tokenSymbol}
              onChange={(e) => setTokenSymbol(e.target.value)}
              disabled={isSubmitting || hasSubmitted}
              data-testid='icx-token-select'
            >
              {availableTokens.map((sym) => (
                <option key={sym} value={sym}>
                  {sym}
                </option>
              ))}
            </Input>
          </FormGroup>

          <FormGroup>
            <Label for='icx-owner-address'>
              {I18n.t('containers.icx.modals.ownerAddress')}
            </Label>
            <Input
              id='icx-owner-address'
              type='text'
              value={ownerAddress}
              onChange={(e) => setOwnerAddress(e.target.value)}
              placeholder='df1q...'
              disabled={isSubmitting || hasSubmitted}
              data-testid='icx-owner-address-input'
            />
          </FormGroup>

          {direction === 'INTERNAL' && (
            <FormGroup>
              <Label for='icx-receive-pubkey'>
                {I18n.t('containers.icx.modals.receivePubkey')}
              </Label>
              <Input
                id='icx-receive-pubkey'
                type='text'
                value={receivePubkey}
                onChange={(e) => setReceivePubkey(e.target.value)}
                placeholder='02... / 03...'
                disabled={isSubmitting || hasSubmitted}
                data-testid='icx-receive-pubkey-input'
              />
            </FormGroup>
          )}

          <FormGroup>
            <Label for='icx-amount-from'>
              {`${I18n.t('containers.icx.modals.amountFrom')} (${
                direction === 'INTERNAL' ? tokenSymbol : 'BTC'
              })`}
            </Label>
            <Input
              id='icx-amount-from'
              type='number'
              step='any'
              min='0'
              value={amountFrom}
              onChange={(e) => setAmountFrom(e.target.value)}
              disabled={isSubmitting || hasSubmitted}
              data-testid='icx-amount-input'
            />
          </FormGroup>

          <FormGroup>
            <Label for='icx-order-price'>
              {I18n.t('containers.icx.modals.orderPrice')}
            </Label>
            <Input
              id='icx-order-price'
              type='number'
              step='any'
              min='0'
              value={orderPrice}
              onChange={(e) => setOrderPrice(e.target.value)}
              disabled={isSubmitting || hasSubmitted}
              data-testid='icx-price-input'
            />
          </FormGroup>

          {estimatedCounter && (
            <Alert color='info' data-testid='icx-estimated-preview'>
              {`${I18n.t('containers.icx.modals.estimatedReceive')}: ${estimatedCounter} ${
                direction === 'INTERNAL' ? 'BTC' : tokenSymbol
              }`}
            </Alert>
          )}

          <FormGroup>
            <Label for='icx-expiry'>
              {I18n.t('containers.icx.modals.expiryOptional')}
            </Label>
            <Input
              id='icx-expiry'
              type='number'
              min='1'
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
              disabled={isSubmitting || hasSubmitted}
              placeholder='2880'
            />
          </FormGroup>
        </ModalBody>
        <ModalFooter>
          {hasSubmitted ? (
            <Button
              color='primary'
              type='button'
              onClick={onClose}
              data-testid='icx-create-order-close'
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
                data-testid='icx-create-order-submit'
              >
                {I18n.t('containers.icx.createOrder')}
              </Button>
            </>
          )}
        </ModalFooter>
      </Form>
    </Modal>
  );
};

export default CreateOrderModal;
