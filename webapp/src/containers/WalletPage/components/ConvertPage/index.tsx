import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useDispatch } from 'react-redux';
import { NavLink } from 'react-router-dom';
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
  Row,
} from 'reactstrap';
import {
  MdArrowBack,
  MdCheckCircle,
  MdErrorOutline,
  MdSwapVert,
} from 'react-icons/md';
import BigNumber from 'bignumber.js';
import { I18n } from '../../../../utils/i18n';
import {
  DEFAULT_DFI_FOR_ACCOUNT_TO_ACCOUNT,
  WALLET_ADDRESS_BOOK_PATH,
  WALLET_TOKENS_PATH,
} from '../../../../constants';
import {
  getErrorMessage,
  getPageTitle,
  remapNodeError,
} from '../../../../utils/utility';
import Header from '../../../HeaderComponent';
import NumberMask from '../../../../components/NumberMask';
import Spinner from '../../../../components/Svg/Spinner';
import ViewOnChain from '../../../../components/ViewOnChain';
import {
  fetchAccountTokensRequest,
  fetchInstantBalanceRequest,
} from '../../reducer';
import {
  ConvertDirection,
  DEFAULT_CONVERT_FEE,
  convertAccountToUtxos,
  convertUtxosToAccount,
  estimateConvertFee,
  fetchConvertBalances,
} from '../../service';
import {
  WalletAddressEntry,
  loadOwnWalletAddresses,
} from '../../addressBookService';

type ConvertStep = 'form' | 'confirm' | 'submitting' | 'success';

const FEE_RESERVE = new BigNumber(DEFAULT_DFI_FOR_ACCOUNT_TO_ACCOUNT);

const ConvertPage: React.FunctionComponent = () => {
  const dispatch = useDispatch();

  const [direction, setDirection] =
    useState<ConvertDirection>('utxosToAccount');
  const [utxoDfi, setUtxoDfi] = useState<BigNumber>(new BigNumber(0));
  const [accountDfi, setAccountDfi] = useState<BigNumber>(new BigNumber(0));
  const [unsolvableAccountDfi, setUnsolvableAccountDfi] = useState<BigNumber>(
    new BigNumber(0)
  );
  const [estimatedFee, setEstimatedFee] = useState<BigNumber>(
    DEFAULT_CONVERT_FEE
  );
  const [walletAddresses, setWalletAddresses] = useState<WalletAddressEntry[]>(
    []
  );
  const [walletAddressesLoaded, setWalletAddressesLoaded] =
    useState<boolean>(false);
  const [targetAddress, setTargetAddress] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [step, setStep] = useState<ConvertStep>('form');
  const [txHash, setTxHash] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');

  const loadBalances = useCallback(async () => {
    try {
      const [
        {
          utxoDfi: utxo,
          accountDfi: account,
          unsolvableAccountDfi: unsolvableAccount,
        },
        ownRes,
      ] = await Promise.all([
        fetchConvertBalances(),
        loadOwnWalletAddresses().catch(() => ({ addresses: [], error: '' })),
      ]);
      setUtxoDfi(new BigNumber(utxo || 0));
      setAccountDfi(new BigNumber(account || 0));
      setUnsolvableAccountDfi(new BigNumber(unsolvableAccount || 0));
      const ownAddresses = ownRes.addresses || [];
      setWalletAddresses(ownAddresses);
      setWalletAddressesLoaded(true);
      const firstAddress = ownAddresses[0]?.address || '';
      setTargetAddress((prev) =>
        prev && ownAddresses.some((a) => a.address === prev)
          ? prev
          : firstAddress
      );
      const fee = await estimateConvertFee(
        new BigNumber(utxo || 0),
        firstAddress
      );
      setEstimatedFee(new BigNumber(fee || DEFAULT_CONVERT_FEE));
    } catch (err) {
      setWalletAddressesLoaded(true);
      setErrorMessage(remapNodeError(getErrorMessage(err)));
    }
  }, []);

  useEffect(() => {
    loadBalances();
  }, [loadBalances]);

  const isUtxoToToken = direction === 'utxosToAccount';
  const sourceBalance = isUtxoToToken ? utxoDfi : accountDfi;
  const targetBalance = isUtxoToToken ? accountDfi : utxoDfi;

  const sourceLabel = isUtxoToToken
    ? I18n.t('containers.wallet.convertPage.utxoBalance')
    : I18n.t('containers.wallet.convertPage.tokenBalance');
  const targetLabel = isUtxoToToken
    ? I18n.t('containers.wallet.convertPage.tokenBalance')
    : I18n.t('containers.wallet.convertPage.utxoBalance');
  const directionLabel = isUtxoToToken
    ? I18n.t('containers.wallet.convertPage.utxoToToken')
    : I18n.t('containers.wallet.convertPage.tokenToUtxo');

  const parsedAmount = useMemo(() => {
    const trimmed = amount.trim();
    if (trimmed === '') {
      return null;
    }
    return new BigNumber(trimmed);
  }, [amount]);

  const missingWalletAddress =
    isUtxoToToken && walletAddressesLoaded && walletAddresses.length === 0;

  const validation = useMemo(() => {
    if (missingWalletAddress) {
      return { error: '', warning: '', canContinue: false };
    }
    if (parsedAmount === null) {
      return { error: '', warning: '', canContinue: false };
    }
    if (
      !parsedAmount.isFinite() ||
      parsedAmount.isNaN() ||
      parsedAmount.lte(0)
    ) {
      return {
        error: I18n.t('containers.wallet.convertPage.invalidAmount'),
        warning: '',
        canContinue: false,
      };
    }
    if (parsedAmount.gt(sourceBalance)) {
      return {
        error: I18n.t('containers.wallet.convertPage.insufficientBalance'),
        warning: '',
        canContinue: false,
      };
    }
    if (isUtxoToToken) {
      const remaining = sourceBalance.minus(parsedAmount);
      if (remaining.lt(estimatedFee)) {
        return {
          error: I18n.t('containers.wallet.convertPage.insufficientForFee', {
            fee: estimatedFee.toFixed(8),
          }),
          warning: '',
          canContinue: false,
        };
      }
      if (remaining.lt(FEE_RESERVE)) {
        return {
          error: '',
          warning: I18n.t('containers.wallet.convertPage.utxoReserveWarning', {
            reserve: FEE_RESERVE.toFixed(2),
          }),
          canContinue: true,
        };
      }
    } else if (utxoDfi.lt(estimatedFee)) {
      return {
        error: I18n.t('containers.wallet.convertPage.noUtxoForFeeWarning', {
          fee: estimatedFee.toFixed(8),
        }),
        warning: '',
        canContinue: false,
      };
    }
    return { error: '', warning: '', canContinue: true };
  }, [
    missingWalletAddress,
    parsedAmount,
    sourceBalance,
    isUtxoToToken,
    estimatedFee,
    utxoDfi,
  ]);

  const validAmount =
    parsedAmount !== null && parsedAmount.isFinite() && parsedAmount.gt(0)
      ? parsedAmount
      : new BigNumber(0);

  const previewSource = BigNumber.max(0, sourceBalance.minus(validAmount));
  const previewTarget = targetBalance.plus(validAmount);

  const handleToggleDirection = () => {
    setDirection((prev) =>
      prev === 'utxosToAccount' ? 'accountToUtxos' : 'utxosToAccount'
    );
    setAmount('');
    setErrorMessage('');
  };

  const handleMax = () => {
    setAmount(sourceBalance.toFixed(8));
    setErrorMessage('');
  };

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.canContinue) {
      return;
    }
    setErrorMessage('');
    setStep('confirm');
  };

  const handleConfirm = async () => {
    if (!parsedAmount || !validation.canContinue) {
      return;
    }
    setStep('submitting');
    setErrorMessage('');
    setStatusMessage(I18n.t('containers.wallet.convertPage.converting'));
    try {
      let hash: string;
      if (isUtxoToToken) {
        hash = await convertUtxosToAccount(parsedAmount, targetAddress);
      } else {
        hash = await convertAccountToUtxos(parsedAmount, () => {
          setStatusMessage(
            I18n.t('containers.wallet.convertPage.consolidating')
          );
        });
      }
      setTxHash(hash);
      setStep('success');
      dispatch(fetchInstantBalanceRequest());
      dispatch(fetchAccountTokensRequest());
      await loadBalances();
    } catch (err) {
      const msg = remapNodeError(
        getErrorMessage(err) ||
          I18n.t('containers.wallet.convertPage.genericError')
      );
      setErrorMessage(msg);
      setStep('confirm');
    } finally {
      setStatusMessage('');
    }
  };

  const handleReset = () => {
    setAmount('');
    setTxHash('');
    setErrorMessage('');
    setStep('form');
    loadBalances();
  };

  return (
    <div className='main-wrapper'>
      <Helmet>
        <title>
          {getPageTitle(I18n.t('containers.wallet.convertPage.title'))}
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
            {I18n.t('containers.wallet.convertPage.backToBalances')}
          </span>
        </Button>
        <h1>{I18n.t('containers.wallet.convertPage.title')}</h1>
      </Header>

      <div className='content'>
        <Row className='justify-content-center'>
          <Col md='8' lg='6'>
            <Card>
              <CardBody>
                {step === 'form' && (
                  <Form onSubmit={handleContinue}>
                    <div className='d-flex justify-content-between align-items-center mb-3'>
                      <div>
                        <small className='text-muted d-block'>
                          {I18n.t('containers.wallet.convertPage.direction')}
                        </small>
                        <strong data-testid='convert-direction-label'>
                          {directionLabel}
                        </strong>
                      </div>
                      <Button
                        type='button'
                        color='outline-primary'
                        size='sm'
                        onClick={handleToggleDirection}
                        data-testid='convert-toggle-direction'
                      >
                        <MdSwapVert className='mr-1' />
                        {I18n.t('containers.wallet.convertPage.switchDirection')}
                      </Button>
                    </div>

                    {missingWalletAddress && (
                      <Alert
                        color='warning'
                        className='mb-3'
                        data-testid='convert-no-address-warning'
                      >
                        <div className='font-weight-bold mb-1'>
                          {I18n.t(
                            'containers.wallet.convertPage.noWalletAddressTitle'
                          )}
                        </div>
                        <div className='small mb-2'>
                          {I18n.t(
                            'containers.wallet.convertPage.noWalletAddressMessage'
                          )}
                        </div>
                        <Button
                          size='sm'
                          color='primary'
                          tag={NavLink}
                          to={WALLET_ADDRESS_BOOK_PATH}
                          data-testid='convert-open-address-book-btn'
                        >
                          {I18n.t(
                            'containers.wallet.convertPage.openAddressBook'
                          )}
                        </Button>
                      </Alert>
                    )}

                    {isUtxoToToken && walletAddresses.length > 0 && (
                      <FormGroup>
                        <Label for='convertTargetAddress'>
                          {I18n.t(
                            'containers.wallet.convertPage.targetAddress'
                          )}
                        </Label>
                        <Input
                          id='convertTargetAddress'
                          type='select'
                          value={targetAddress}
                          onChange={(e) => setTargetAddress(e.target.value)}
                          data-testid='convert-target-address-select'
                        >
                          {walletAddresses.map((entry) => (
                            <option key={entry.address} value={entry.address}>
                              {entry.label
                                ? `${entry.label} — ${entry.address}`
                                : entry.address}
                            </option>
                          ))}
                        </Input>
                      </FormGroup>
                    )}

                    <div className='d-flex justify-content-between mb-2'>
                      <span>
                        {I18n.t('containers.wallet.convertPage.from')}:{' '}
                        <strong>{sourceLabel}</strong>
                      </span>
                      <span data-testid='convert-source-balance'>
                        {I18n.t('containers.wallet.convertPage.available')}:{' '}
                        <NumberMask value={sourceBalance.toFixed(8)} /> DFI
                      </span>
                    </div>

                    {!isUtxoToToken && unsolvableAccountDfi.gt(0) && (
                      <Alert
                        color='warning'
                        className='small mb-3'
                        data-testid='convert-unsolvable-balance-warning'
                      >
                        {I18n.t(
                          'containers.wallet.convertPage.unsolvableTokenBalanceNotice',
                          {
                            amount: unsolvableAccountDfi.toFixed(8),
                          }
                        )}
                      </Alert>
                    )}

                    <FormGroup>
                      <Label for='convertAmount'>
                        {I18n.t('containers.wallet.convertPage.amount')}
                      </Label>
                      <InputGroup>
                        <Input
                          id='convertAmount'
                          name='convertAmount'
                          type='text'
                          inputMode='decimal'
                          value={amount}
                          onChange={(e) => {
                            setAmount(e.target.value);
                            setErrorMessage('');
                          }}
                          placeholder={I18n.t(
                            'containers.wallet.convertPage.amountPlaceholder'
                          )}
                          invalid={Boolean(validation.error)}
                          data-testid='convert-amount-input'
                        />
                        <InputGroupText>DFI</InputGroupText>
                        <Button
                          type='button'
                          color='outline-secondary'
                          onClick={handleMax}
                          data-testid='convert-max-btn'
                        >
                          {I18n.t('containers.wallet.convertPage.max')}
                        </Button>
                      </InputGroup>
                      {validation.error && (
                        <div
                          className='text-danger small mt-1'
                          data-testid='convert-error'
                        >
                          {validation.error}
                        </div>
                      )}
                      {!validation.error && validation.warning && (
                        <div
                          className='text-warning small mt-1'
                          data-testid='convert-warning'
                        >
                          {validation.warning}
                        </div>
                      )}
                    </FormGroup>

                    <div className='border rounded p-3 mb-3 bg-light'>
                      <div className='font-weight-bold mb-2'>
                        {I18n.t('containers.wallet.convertPage.balancePreview')}
                      </div>
                      <div className='d-flex justify-content-between small mb-1'>
                        <span>{sourceLabel}</span>
                        <span data-testid='convert-preview-source'>
                          {previewSource.toFixed(8)} DFI
                        </span>
                      </div>
                      <div className='d-flex justify-content-between small mb-1'>
                        <span>{targetLabel}</span>
                        <span data-testid='convert-preview-target'>
                          {previewTarget.toFixed(8)} DFI
                        </span>
                      </div>
                      <div className='d-flex justify-content-between small text-muted border-top pt-2 mt-2'>
                        <span>
                          {I18n.t('containers.wallet.convertPage.estimatedFee')}
                        </span>
                        <span data-testid='convert-estimated-fee'>
                          {estimatedFee.toFixed(8)} DFI
                        </span>
                      </div>
                    </div>

                    {errorMessage && (
                      <Alert color='danger' className='mb-3'>
                        <MdErrorOutline className='mr-1' />
                        {errorMessage}
                      </Alert>
                    )}

                    <Button
                      type='submit'
                      color='primary'
                      block
                      disabled={!validation.canContinue}
                      data-testid='convert-continue-btn'
                    >
                      {I18n.t('containers.wallet.convertPage.continue')}
                    </Button>
                  </Form>
                )}

                {step === 'confirm' && (
                  <div>
                    <h4 className='mb-3'>
                      {I18n.t('containers.wallet.convertPage.confirmTitle')}
                    </h4>
                    <div className='border rounded p-3 mb-3 bg-light'>
                      <div className='d-flex justify-content-between mb-2'>
                        <span>
                          {I18n.t('containers.wallet.convertPage.direction')}
                        </span>
                        <strong>{directionLabel}</strong>
                      </div>
                      {isUtxoToToken && targetAddress && (
                        <div className='d-flex justify-content-between mb-2'>
                          <span>
                            {I18n.t(
                              'containers.wallet.convertPage.targetAddress'
                            )}
                          </span>
                          <span className='text-monospace small text-break text-right ml-2'>
                            {targetAddress}
                          </span>
                        </div>
                      )}
                      <div className='d-flex justify-content-between mb-2'>
                        <span>
                          {I18n.t('containers.wallet.convertPage.amount')}
                        </span>
                        <strong>{validAmount.toFixed(8)} DFI</strong>
                      </div>
                      <div className='d-flex justify-content-between mb-2'>
                        <span>{sourceLabel}</span>
                        <span>
                          {sourceBalance.toFixed(8)} →{' '}
                          {previewSource.toFixed(8)} DFI
                        </span>
                      </div>
                      <div className='d-flex justify-content-between mb-2'>
                        <span>{targetLabel}</span>
                        <span>
                          {targetBalance.toFixed(8)} →{' '}
                          {previewTarget.toFixed(8)} DFI
                        </span>
                      </div>
                      <div className='d-flex justify-content-between text-muted border-top pt-2 mt-2'>
                        <span>
                          {I18n.t('containers.wallet.convertPage.estimatedFee')}
                        </span>
                        <span>{estimatedFee.toFixed(8)} DFI</span>
                      </div>
                    </div>

                    {errorMessage && (
                      <Alert
                        color='danger'
                        className='mb-3'
                        data-testid='convert-submit-error'
                      >
                        <MdErrorOutline className='mr-1' />
                        {errorMessage}
                      </Alert>
                    )}

                    <div className='d-flex gap-2'>
                      <Button
                        color='link'
                        onClick={() => {
                          setErrorMessage('');
                          setStep('form');
                        }}
                        data-testid='convert-back-btn'
                      >
                        {I18n.t('containers.wallet.convertPage.back')}
                      </Button>
                      <Button
                        color='primary'
                        className='ml-auto'
                        onClick={handleConfirm}
                        data-testid='convert-confirm-btn'
                      >
                        {I18n.t('containers.wallet.convertPage.confirm')}
                      </Button>
                    </div>
                  </div>
                )}

                {step === 'submitting' && (
                  <div className='text-center py-4'>
                    <Spinner />
                    <p className='mt-3 mb-0'>
                      {statusMessage ||
                        I18n.t('containers.wallet.convertPage.converting')}
                    </p>
                  </div>
                )}

                {step === 'success' && (
                  <div className='text-center py-3' data-testid='convert-success'>
                    <MdCheckCircle size={48} className='text-success mb-2' />
                    <h4>
                      {I18n.t('containers.wallet.convertPage.successTitle')}
                    </h4>
                    <p className='text-muted'>
                      {I18n.t('containers.wallet.convertPage.successMessage')}
                    </p>
                    {txHash && (
                      <div className='mb-3'>
                        <small className='text-muted d-block'>
                          {I18n.t(
                            'containers.wallet.convertPage.transactionId'
                          )}
                        </small>
                        <code
                          className='small'
                          data-testid='convert-txhash'
                        >
                          {txHash}
                        </code>
                        <div className='mt-2'>
                          <ViewOnChain txid={txHash} />
                        </div>
                      </div>
                    )}
                    <div className='d-flex justify-content-center gap-2 mt-3'>
                      <Button
                        color='outline-secondary'
                        onClick={handleReset}
                        data-testid='convert-again-btn'
                      >
                        {I18n.t('containers.wallet.convertPage.convertAnother')}
                      </Button>
                      <Button
                        color='primary'
                        tag={NavLink}
                        to={WALLET_TOKENS_PATH}
                      >
                        {I18n.t('containers.wallet.convertPage.backToBalances')}
                      </Button>
                    </div>
                  </div>
                )}
              </CardBody>
            </Card>
          </Col>
        </Row>
      </div>
    </div>
  );
};

export default ConvertPage;
