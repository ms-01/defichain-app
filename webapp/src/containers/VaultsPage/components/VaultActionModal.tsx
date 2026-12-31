import React, { useEffect, useMemo, useState } from 'react';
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
  CollateralTokenItem,
  LoanSchemeItem,
  LoanTokenItem,
  PendingVaultAction,
  VaultActionKind,
  VaultActionPayload,
  VaultItem,
} from '../interfaces';
import styles from '../vaults.module.scss';

const formatPendingActionSummary = (action: PendingVaultAction): string => {
  const label = I18n.t(`containers.vaults.actions.${action.kind}`);
  if (action.amount && action.symbol) {
    return `${label}: ${action.amount} ${action.symbol}`;
  }
  if (action.loanSchemeId) {
    return `${label}: ${action.loanSchemeId}`;
  }
  return label;
};

interface VaultActionModalProps {
  isOpen: boolean;
  kind: VaultActionKind | null;
  vault: VaultItem | null;
  loanSchemes: LoanSchemeItem[];
  collateralTokens: CollateralTokenItem[];
  loanTokens: LoanTokenItem[];
  tokenBalances: Record<string, string>;
  pendingActions?: PendingVaultAction[];
  isSubmitting: boolean;
  txId: string;
  error: string;
  onClose: () => void;
  onSubmit: (payload: VaultActionPayload) => void;
}

const VaultActionModal: React.FC<VaultActionModalProps> = ({
  isOpen,
  kind,
  vault,
  loanSchemes,
  collateralTokens,
  loanTokens,
  tokenBalances,
  pendingActions = [],
  isSubmitting,
  txId,
  error,
  onClose,
  onSubmit,
}) => {
  const [symbol, setSymbol] = useState('');
  const [amount, setAmount] = useState('');
  const [address, setAddress] = useState('');
  const [loanSchemeId, setLoanSchemeId] = useState('');
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);

  const tokenOptions = useMemo(() => {
    if (!vault || !kind) return [];
    if (kind === 'deposit') {
      return collateralTokens.map((c) => ({
        symbol: c.token,
        label: `${c.token} (factor ${c.factor})`,
        max: tokenBalances[c.token] || '',
      }));
    }
    if (kind === 'withdraw') {
      return vault.collateralAmounts.map((c) => ({
        symbol: c.symbol,
        label: `${c.symbol} (${c.amount} in vault)`,
        max: c.amount,
      }));
    }
    if (kind === 'takeLoan') {
      return loanTokens
        .filter((t) => t.mintable)
        .map((t) => ({
          symbol: t.symbol,
          label: `${t.symbol} (${t.interest}% interest)`,
          max: '',
        }));
    }
    if (kind === 'paybackLoan') {
      return vault.loanAmounts.map((l) => ({
        symbol: l.symbol,
        label: `${l.symbol} (${l.amount} owed)`,
        max: l.amount,
      }));
    }
    return [];
  }, [vault, kind, collateralTokens, loanTokens, tokenBalances]);

  const vaultIdKey = vault?.vaultId || '';
  const vaultOwner = vault?.ownerAddress || '';
  const vaultScheme = vault?.loanSchemeId || '';
  const firstTokenSymbol = tokenOptions[0]?.symbol || '';
  const firstSchemeId = loanSchemes[0]?.id || '';

  useEffect(() => {
    if (!isOpen || !vaultIdKey || !kind) return;
    setAmount('');
    setSymbol(firstTokenSymbol);
    setLoanSchemeId(vaultScheme || firstSchemeId);
    setConfirmDuplicate(false);
    if (kind === 'withdraw' || kind === 'closeVault' || kind === 'takeLoan') {
      setAddress(vaultOwner);
    } else {
      setAddress('');
    }
  }, [isOpen, vaultIdKey, kind, vaultOwner, vaultScheme, firstTokenSymbol, firstSchemeId]);

  if (!vault || !kind) {
    return null;
  }

  const selectedOption = tokenOptions.find((opt) => opt.symbol === symbol);
  const needsTokenAndAmount =
    kind === 'deposit' ||
    kind === 'withdraw' ||
    kind === 'takeLoan' ||
    kind === 'paybackLoan';

  const hasSubmitted = Boolean(txId);
  const matchingPendingActions = pendingActions.filter(
    (entry) => entry.kind === kind || entry.kind === 'closeVault'
  );
  const requiresDuplicateConfirmation =
    !hasSubmitted && matchingPendingActions.length > 0;

  const canSubmit = (() => {
    if (isSubmitting || hasSubmitted) return false;
    if (requiresDuplicateConfirmation && !confirmDuplicate) return false;
    if (needsTokenAndAmount) {
      return Boolean(symbol && amount && Number(amount) > 0);
    }
    if (kind === 'updateScheme') {
      return Boolean(loanSchemeId && loanSchemeId !== vault.loanSchemeId);
    }
    if (kind === 'closeVault') {
      return Boolean(address.trim() && vault.loanAmounts.length === 0);
    }
    return false;
  })();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || hasSubmitted) return;
    onSubmit({
      kind,
      vaultId: vault.vaultId,
      symbol: needsTokenAndAmount ? symbol : undefined,
      amount: needsTokenAndAmount ? amount.trim() : undefined,
      address: address.trim() || undefined,
      loanSchemeId: kind === 'updateScheme' ? loanSchemeId : undefined,
    });
  };

  return (
    <Modal isOpen={isOpen} toggle={onClose} centered>
      <ModalHeader toggle={onClose}>
        {I18n.t(`containers.vaults.actions.${kind}`)}
      </ModalHeader>
      <Form onSubmit={handleSubmit}>
        <ModalBody>
          <div className='mb-3'>
            <div className={styles.metaLabel}>
              {I18n.t('containers.vaults.vaultId')}
            </div>
            <div className={styles.mono}>{vault.vaultId}</div>
          </div>

          {error && (
            <Alert color='danger' data-testid='vault-action-error'>
              {error}
            </Alert>
          )}
          {txId && (
            <Alert color='success' data-testid='vault-action-success'>
              <div>{I18n.t('containers.vaults.actionSuccess')}</div>
              <div className={styles.mono}>{txId}</div>
            </Alert>
          )}

          {!hasSubmitted && pendingActions.length > 0 && (
            <Alert color='warning' data-testid='vault-action-pending-warning'>
              <div className='font-weight-bold mb-1'>
                {I18n.t('containers.vaults.actionModal.pendingActionTitle')}
              </div>
              <ul className='mb-1 pl-3 small'>
                {pendingActions.map((entry) => (
                  <li key={entry.txId}>
                    <span>{formatPendingActionSummary(entry)}</span>
                    {entry.txId && (
                      <span className={`ml-1 text-muted ${styles.mono}`}>
                        ({entry.txId.slice(0, 10)}…)
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <div className='small'>
                {I18n.t('containers.vaults.actionModal.pendingActionHint')}
              </div>
              {requiresDuplicateConfirmation && (
                <FormGroup check className='mt-2 mb-0'>
                  <Label check className='small font-weight-bold'>
                    <Input
                      type='checkbox'
                      checked={confirmDuplicate}
                      onChange={(e) => setConfirmDuplicate(e.target.checked)}
                      disabled={isSubmitting}
                      data-testid='vault-action-confirm-duplicate'
                    />{' '}
                    {I18n.t(
                      'containers.vaults.actionModal.confirmDuplicateAction'
                    )}
                  </Label>
                </FormGroup>
              )}
            </Alert>
          )}

          {needsTokenAndAmount && (
            <>
              <FormGroup>
                <Label for='vault-action-token'>
                  {I18n.t('containers.vaults.actionModal.tokenLabel')}
                </Label>
                <Input
                  id='vault-action-token'
                  type='select'
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  disabled={isSubmitting || hasSubmitted || tokenOptions.length === 0}
                  data-testid='vault-action-token'
                >
                  {tokenOptions.map((opt) => (
                    <option key={opt.symbol} value={opt.symbol}>
                      {opt.label}
                    </option>
                  ))}
                </Input>
              </FormGroup>

              <FormGroup>
                <Label for='vault-action-amount'>
                  {I18n.t('containers.vaults.actionModal.amountLabel')}
                </Label>
                <InputGroup>
                  <Input
                    id='vault-action-amount'
                    type='number'
                    step='any'
                    min='0'
                    placeholder='0.00000000'
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    disabled={isSubmitting || hasSubmitted}
                    data-testid='vault-action-amount'
                  />
                  {selectedOption?.max && (
                    <Button
                      color='secondary'
                      outline
                      type='button'
                      onClick={() => setAmount(selectedOption.max)}
                      disabled={isSubmitting || hasSubmitted}
                      data-testid='vault-action-max'
                    >
                      MAX
                    </Button>
                  )}
                </InputGroup>
                {kind === 'deposit' && symbol && tokenBalances[symbol] && (
                  <small className='text-muted'>
                    {`${I18n.t('containers.vaults.actionModal.walletBalance')}: ${
                      tokenBalances[symbol]
                    } ${symbol}`}
                  </small>
                )}
                {kind === 'paybackLoan' && symbol && tokenBalances[symbol] && (
                  <small className='text-muted'>
                    {`${I18n.t('containers.vaults.actionModal.walletBalance')}: ${
                      tokenBalances[symbol]
                    } ${symbol}`}
                  </small>
                )}
              </FormGroup>
            </>
          )}

          {(kind === 'withdraw' ||
            kind === 'takeLoan' ||
            kind === 'closeVault') && (
            <FormGroup>
              <Label for='vault-action-address'>
                {I18n.t('containers.vaults.actionModal.destinationLabel')}
              </Label>
              <Input
                id='vault-action-address'
                type='text'
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                disabled={isSubmitting || hasSubmitted}
                data-testid='vault-action-address'
              />
            </FormGroup>
          )}

          {kind === 'updateScheme' && (
            <FormGroup>
              <Label for='vault-update-scheme'>
                {I18n.t('containers.vaults.createModal.schemeLabel')}
              </Label>
              <Input
                id='vault-update-scheme'
                type='select'
                value={loanSchemeId}
                onChange={(e) => setLoanSchemeId(e.target.value)}
                disabled={isSubmitting || hasSubmitted}
                data-testid='vault-update-scheme'
              >
                {loanSchemes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {`${s.id} — ${s.mincolratio}% min · ${s.interestrate}% APR`}
                  </option>
                ))}
              </Input>
            </FormGroup>
          )}

          {kind === 'closeVault' && (
            <Alert color='warning'>
              {I18n.t('containers.vaults.actionModal.closeWarning')}
            </Alert>
          )}
        </ModalBody>
        <ModalFooter>
          {hasSubmitted ? (
            <Button
              color='primary'
              type='button'
              onClick={onClose}
              data-testid='vault-action-close'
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
                color={kind === 'closeVault' ? 'danger' : 'primary'}
                type='submit'
                disabled={!canSubmit}
                data-testid='vault-action-submit'
              >
                {isSubmitting ? (
                  <Spinner size='sm' />
                ) : (
                  I18n.t(`containers.vaults.actions.${kind}`)
                )}
              </Button>
            </>
          )}
        </ModalFooter>
      </Form>
    </Modal>
  );
};

export default VaultActionModal;
