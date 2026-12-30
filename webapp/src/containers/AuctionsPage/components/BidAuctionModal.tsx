import React, { useEffect, useState } from 'react';
import BigNumber from 'bignumber.js';
import {
  Alert,
  Button,
  Form,
  FormGroup,
  Input,
  InputGroup,
  Label,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Spinner,
} from 'reactstrap';
import { I18n } from '../../../utils/i18n';
import {
  AuctionBatchItem,
  AuctionItem,
  PlaceAuctionBidPayload,
} from '../interfaces';
import styles from '../auctions.module.scss';

interface BidAuctionModalProps {
  isOpen: boolean;
  auction: AuctionItem | null;
  batch: AuctionBatchItem | null;
  tokenBalances: Record<string, string>;
  isSubmitting: boolean;
  txId: string;
  error: string;
  onClose: () => void;
  onSubmit: (payload: PlaceAuctionBidPayload) => void;
}

const BidAuctionModal: React.FC<BidAuctionModalProps> = ({
  isOpen,
  auction,
  batch,
  tokenBalances,
  isSubmitting,
  txId,
  error,
  onClose,
  onSubmit,
}) => {
  const [amount, setAmount] = useState('');

  const auctionVaultId = auction?.vaultId || '';
  const batchIdx = batch?.index ?? -1;
  const initialMinBid = batch?.minNextBid || '';

  useEffect(() => {
    if (isOpen && auctionVaultId && batchIdx >= 0) {
      setAmount(initialMinBid);
    }
  }, [isOpen, auctionVaultId, batchIdx]);

  if (!auction || !batch) {
    return null;
  }

  const symbol = batch.minNextBidSymbol;
  const walletBalance = tokenBalances[symbol] || '0';
  const amountBn = new BigNumber(amount || '0');
  const minBidBn = new BigNumber(batch.minNextBid || '0');
  const isBelowMin =
    amount.trim().length > 0 && amountBn.isFinite() && amountBn.lt(minBidBn);
  const hasSubmitted = Boolean(txId);
  const canSubmit =
    !isSubmitting &&
    !hasSubmitted &&
    amountBn.isFinite() &&
    amountBn.gte(minBidBn) &&
    Boolean(symbol);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || hasSubmitted) return;
    onSubmit({
      vaultId: auction.vaultId,
      batchIndex: batch.index,
      amount: amount.trim(),
      symbol,
    });
  };

  return (
    <Modal isOpen={isOpen} toggle={onClose} centered>
      <ModalHeader toggle={onClose}>
        {`${I18n.t('containers.auctions.bidModal.title')} #${batch.index}`}
      </ModalHeader>
      <Form onSubmit={handleSubmit}>
        <ModalBody>
          <div className='mb-2'>
            <div className={styles.metaLabel}>
              {I18n.t('containers.auctions.vaultId')}
            </div>
            <div className={styles.mono}>{auction.vaultId}</div>
          </div>

          <div className='mb-3'>
            <div className={styles.metaLabel}>
              {I18n.t('containers.auctions.batchCollaterals')}
            </div>
            <div className={styles.tokenList}>
              {batch.collaterals.map((c) => (
                <span key={c.raw} className={styles.tokenChip}>
                  {c.raw}
                </span>
              ))}
            </div>
          </div>

          {error && (
            <Alert color='danger' data-testid='auction-bid-error'>
              {error}
            </Alert>
          )}
          {txId && (
            <Alert color='success' data-testid='auction-bid-success'>
              <div>{I18n.t('containers.auctions.bidSuccess')}</div>
              <div className={styles.mono}>{txId}</div>
            </Alert>
          )}

          <FormGroup>
            <Label for='auction-bid-amount'>
              {`${I18n.t('containers.auctions.bidModal.amountLabel')} (${symbol})`}
            </Label>
            <InputGroup>
              <Input
                id='auction-bid-amount'
                type='number'
                step='any'
                min={batch.minNextBid}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                disabled={isSubmitting || hasSubmitted}
                data-testid='auction-bid-amount'
              />
              <Button
                color='secondary'
                outline
                type='button'
                onClick={() => setAmount(batch.minNextBid)}
                disabled={isSubmitting || hasSubmitted}
                data-testid='auction-bid-min-btn'
              >
                MIN
              </Button>
            </InputGroup>
            <div className='small text-muted mt-1'>
              {`${I18n.t('containers.auctions.minNextBid')}: ${batch.minNextBid} ${symbol}`}
            </div>
            <div className='small text-muted'>
              {`${I18n.t('containers.auctions.bidModal.walletBalance')}: ${walletBalance} ${symbol}`}
            </div>
            {isBelowMin && (
              <div className='small text-danger mt-1' data-testid='auction-bid-below-min'>
                {I18n.t('containers.auctions.bidModal.belowMinError')}
              </div>
            )}
          </FormGroup>

          <small className='text-muted'>
            {I18n.t('containers.auctions.bidModal.autoSelectNotice')}
          </small>
        </ModalBody>
        <ModalFooter>
          {hasSubmitted ? (
            <Button
              color='primary'
              type='button'
              onClick={onClose}
              data-testid='auction-bid-close'
            >
              {I18n.t('containers.auctions.close')}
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
                {I18n.t('containers.auctions.cancel')}
              </Button>
              <Button
                color='primary'
                type='submit'
                disabled={!canSubmit}
                data-testid='auction-bid-submit'
              >
                {isSubmitting ? (
                  <Spinner size='sm' />
                ) : (
                  I18n.t('containers.auctions.placeBid')
                )}
              </Button>
            </>
          )}
        </ModalFooter>
      </Form>
    </Modal>
  );
};

export default BidAuctionModal;
