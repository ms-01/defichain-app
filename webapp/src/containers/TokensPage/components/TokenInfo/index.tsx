import React, { useEffect, useState } from 'react';
import { NavLink as RRNavLink } from 'react-router-dom';
import { RouteComponentProps } from '../../../../utils/routerCompat';
import { I18n } from '../../../../utils/i18n';
import { connect } from 'react-redux';
import { Helmet } from 'react-helmet-async';
import classnames from 'classnames';
import isEmpty from 'lodash/isEmpty';
import {
  MdArrowBack,
  MdMoreHoriz,
  MdCheckCircle,
  MdErrorOutline,
} from 'react-icons/md';
import {
  Badge,
  Button,
  Card,
  CardBody,
  Row,
  Col,
  UncontrolledDropdown,
  DropdownToggle,
  DropdownMenu,
  DropdownItem,
} from 'reactstrap';

import styles from '../../token.module.scss';
import KeyValueLi from '../../../../components/KeyValueLi';
import { fetchTokenInfo, destroyToken } from '../../reducer';
import {
  CONFIRM_BUTTON_COUNTER,
  CONFIRM_BUTTON_TIMEOUT,
  DELETE,
  DFI_SYMBOL,
  TOKENS_PATH,
  TOKEN_MINT_PATH,
} from '../../../../constants';
import { ITokenResponse } from '../../../../utils/interfaces';
import TokenAvatar from '../../../../components/TokenAvatar';
import {
  formatMetricValue,
  getTokenStatusTags,
} from '../../../../utils/detailMetrics';
import { getCountdownValue, getPageTitle } from '../../../../utils/utility';
import Header from '../../../HeaderComponent';
import ViewOnChain from '../../../../components/ViewOnChain';
import { history } from '../../../../utils/history';

interface RouteParams {
  id?: string;
  hash?: string;
  address?: string;
}

interface TokenInfoProps extends RouteComponentProps<RouteParams> {
  tokenInfo: any;
  isLoadingTokenInfo?: boolean;
  isTokenInfoLoaded?: boolean;
  fetchToken: (id: string | undefined) => void;
  destroyToken: (id) => void;
  destroyTokenData: ITokenResponse;
  isErrorDestroyingToken: string;
  isTokenDestroying: boolean;
}

const TokenInfo: React.FunctionComponent<TokenInfoProps> = (
  props: TokenInfoProps
) => {
  const { id, hash } = props.match.params;

  const tokenInfoMenu = [
    // {
    //   label: I18n.t('containers.tokens.tokenInfo.deleteToken'),
    //   value: 'delete',
    // },
    // {
    //   label: I18n.t('containers.tokens.tokenInfo.editToken'),
    //   value: 'edit',
    // },
    {
      label: I18n.t('containers.tokens.tokenInfo.mint'),
      value: 'mint',
    },
  ];

  const [
    isConfirmationModalOpen,
    setIsConfirmationModalOpen,
  ] = useState<string>('default');
  const [allowCalls, setAllowCalls] = useState(false);
  const [wait, setWait] = useState<number>(5);

  const {
    tokenInfo,
    isLoadingTokenInfo,
    isTokenInfoLoaded,
    destroyToken,
    destroyTokenData,
    isErrorDestroyingToken,
    isTokenDestroying,
  } = props;

  useEffect(() => {
    if (allowCalls) {
      if (destroyTokenData && !isTokenDestroying && !isErrorDestroyingToken) {
        setIsConfirmationModalOpen('success');
      }
      if (!destroyTokenData && !isTokenDestroying && isErrorDestroyingToken) {
        setIsConfirmationModalOpen('failure');
      }
    }
  }, [isTokenDestroying, destroyTokenData, isErrorDestroyingToken, allowCalls]);

  useEffect(() => {
    let waitToSendInterval;
    if (isConfirmationModalOpen === 'confirm') {
      let counter = CONFIRM_BUTTON_COUNTER;
      waitToSendInterval = setInterval(() => {
        counter -= 1;
        setWait(counter);
        if (counter === 0) {
          clearInterval(waitToSendInterval);
        }
      }, CONFIRM_BUTTON_TIMEOUT);
    }
    return () => {
      clearInterval(waitToSendInterval);
    };
  }, [isConfirmationModalOpen]);

  useEffect(() => {
    if (hash !== undefined) {
      props.fetchToken(`${hash}`);
    }
  }, [hash]);

  const handleDropDowns = (data: string) => {
    if (data === DELETE) {
      setIsConfirmationModalOpen('confirm');
    } else {
      history.push(
        `${TOKEN_MINT_PATH}/${id}/${hash}/${tokenInfo.collateralAddress}`
      );
    }
  };

  useEffect(() => {
    if (!getCountdownValue()) {
      setWait(0);
    }
  });

  const hasToken = !isEmpty(tokenInfo);
  const statusTags = getTokenStatusTags(tokenInfo);
  const displaySymbol = tokenInfo?.symbolKey || tokenInfo?.symbol || id || '';
  const decimalPlaces =
    typeof tokenInfo?.decimal === 'number' ? tokenInfo.decimal : 8;
  const formatBool = (value: any) => {
    if (value === undefined || value === null || value === '') {
      return '-';
    }
    return value
      ? I18n.t('containers.tokens.tokenInfo.yes')
      : I18n.t('containers.tokens.tokenInfo.no');
  };
  const limitDisplay =
    tokenInfo?.limit === undefined || tokenInfo?.limit === null
      ? '-'
      : Number(tokenInfo.limit) === 0
      ? I18n.t('containers.tokens.tokenInfo.unlimited')
      : formatMetricValue(tokenInfo.limit, decimalPlaces);

  return (
    <div className='main-wrapper'>
      <Helmet>
        <title>
          {getPageTitle(I18n.t('containers.tokens.tokensPage.title'))}
        </title>
      </Helmet>
      <Header>
        <Button
          to={TOKENS_PATH}
          tag={RRNavLink}
          color='link'
          className='header-bar-back'
        >
          <MdArrowBack />
          <span className='d-lg-inline'>
            {I18n.t('containers.tokens.tokenInfo.back')}
          </span>
        </Button>
        <h1>{displaySymbol}</h1>
        {hasToken && tokenInfo.hash !== DFI_SYMBOL && tokenInfo.ismine && (
          <UncontrolledDropdown>
            <DropdownToggle color='link' size='md'>
              <MdMoreHoriz />
            </DropdownToggle>
            <DropdownMenu right>
              {tokenInfoMenu.map((data) => {
                return (
                  <DropdownItem
                    className='justify-content-between'
                    key={data.value}
                    name='collateralAddress'
                    value={data.value}
                    onClick={() => handleDropDowns(data.value)}
                  >
                    <span>{I18n.t(data.label)}</span>
                  </DropdownItem>
                );
              })}
            </DropdownMenu>
          </UncontrolledDropdown>
        )}
      </Header>
      {hasToken &&
        tokenInfo.minted === 0 &&
        tokenInfo.hash !== DFI_SYMBOL &&
        tokenInfo.ismine && (
          <div className={`${styles.mintAlert} m-5`}>
            <span>{I18n.t('containers.tokens.tokenInfo.notMintedAlert')}</span>
            <Button
              to={`${TOKEN_MINT_PATH}/${id}/${hash}/${tokenInfo.collateralAddress}`}
              tag={RRNavLink}
              color='link'
              className='text-right'
            >
              <span className='d-lg-inline'>
                {I18n.t('containers.tokens.tokenInfo.mint')}
              </span>
            </Button>
          </div>
        )}
      <div className='content'>
        {isLoadingTokenInfo && !hasToken ? (
          <div data-testid='token-info-loading'>
            {I18n.t('containers.tokens.tokenInfo.loading')}
          </div>
        ) : isTokenInfoLoaded && !hasToken ? (
          <Card data-testid='token-info-not-found'>
            <CardBody>
              <p className='mb-3'>
                {I18n.t('containers.tokens.tokenInfo.notFound')}
              </p>
              <Button color='primary' to={TOKENS_PATH} tag={RRNavLink}>
                {I18n.t('containers.tokens.tokenInfo.backToTokenPage')}
              </Button>
            </CardBody>
          </Card>
        ) : (
          <section className='mb-5'>
            <Row className='mb-4 align-items-center'>
              <Col md='6' className='d-flex align-items-center mb-3 mb-md-0'>
                <TokenAvatar
                  symbol={displaySymbol}
                  size='64px'
                  textSizeRatio={2}
                />
                <div className='ml-3'>
                  <div className='mb-1' data-testid='token-info-status'>
                    <Badge
                      color={
                        statusTags.isLPS
                          ? 'info'
                          : statusTags.isDAT
                          ? 'primary'
                          : 'secondary'
                      }
                    >
                      {I18n.t(
                        `containers.tokens.tokenInfo.${statusTags.labelKey}`
                      )}
                    </Badge>
                  </div>
                  <div className='text-muted'>
                    {I18n.t('containers.tokens.tokenInfo.id')}:{' '}
                    {tokenInfo.hash || hash || '-'}
                  </div>
                </div>
              </Col>
              <Col md='6'>
                <KeyValueLi
                  label={I18n.t('containers.tokens.tokenInfo.name')}
                  value={(tokenInfo.name || '-').toString()}
                />
                <KeyValueLi
                  label={I18n.t('containers.tokens.tokenInfo.symbol')}
                  value={displaySymbol || '-'}
                />
              </Col>
            </Row>
            <Row className='mb-4'>
              <Col md='6'>
                <KeyValueLi
                  label={I18n.t('containers.tokens.tokenInfo.status')}
                  value={I18n.t(
                    `containers.tokens.tokenInfo.${statusTags.labelKey}`
                  )}
                />
              </Col>
              <Col md='6'>
                <KeyValueLi
                  label={I18n.t('containers.tokens.tokenInfo.userBalance')}
                  value={`${formatMetricValue(
                    tokenInfo.userBalance,
                    decimalPlaces,
                    '0.00000000'
                  )} ${displaySymbol}`.trim()}
                />
              </Col>
              <Col md='6'>
                <KeyValueLi
                  label={I18n.t('containers.tokens.tokenInfo.minted')}
                  value={formatMetricValue(tokenInfo.minted, decimalPlaces)}
                />
              </Col>
              <Col md='6'>
                <KeyValueLi
                  label={I18n.t('containers.tokens.tokenInfo.limit')}
                  value={limitDisplay}
                />
              </Col>
              <Col md='6'>
                <KeyValueLi
                  label={I18n.t('containers.tokens.tokenInfo.decimals')}
                  value={
                    tokenInfo.decimal !== undefined
                      ? tokenInfo.decimal.toString()
                      : '-'
                  }
                />
              </Col>
              <Col md='6'>
                <KeyValueLi
                  label={I18n.t('containers.tokens.tokenInfo.minitingSupport')}
                  value={formatBool(tokenInfo.mintable)}
                />
              </Col>
              <Col md='6'>
                <KeyValueLi
                  label={I18n.t('containers.tokens.tokenInfo.tradeable')}
                  value={formatBool(tokenInfo.tradeable)}
                />
              </Col>
            </Row>
          </section>
        )}
      </div>
      <footer className='footer-bar'>
        <div
          className={classnames({
            'd-none': isConfirmationModalOpen !== 'confirm',
          })}
        >
          <div className='footer-sheet'>
            <dl className='row'>
              <dd className='col-12'>
                <span className='h2 mb-0'>
                  {I18n.t('containers.tokens.tokenInfo.confirmation')}
                </span>
              </dd>
            </dl>
          </div>
          <Row className='justify-content-between align-items-center'>
            <Col className='d-flex justify-content-end'>
              <Button
                color='link'
                className='mr-3'
                onClick={() => setIsConfirmationModalOpen('default')}
              >
                {I18n.t('containers.tokens.tokenInfo.noButtonText')}
              </Button>
              <Button
                color='primary'
                onClick={() => {
                  setAllowCalls(true);
                  destroyToken(`${id}#${hash}`);
                }}
                disabled={wait > 0 ? true : false}
              >
                {I18n.t('containers.tokens.tokenInfo.yesButtonText')}
                &nbsp;
                <span className='timer'>{wait > 0 ? wait : ''}</span>
              </Button>
            </Col>
          </Row>
        </div>
        <div
          className={classnames({
            'd-none': isConfirmationModalOpen !== 'success',
          })}
        >
          <div className='footer-sheet'>
            <div className='text-center'>
              <MdCheckCircle className='footer-sheet-icon' />
              <p>{`${I18n.t('containers.tokens.tokenInfo.successText')}`}</p>
              <p>{destroyTokenData?.hash}</p>
            </div>
          </div>
          <div className='d-flex align-items-center justify-content-center'>
            {destroyTokenData?.hash && (
              <ViewOnChain txid={destroyTokenData.hash} />
            )}
            <Button color='primary' to={TOKENS_PATH} tag={RRNavLink}>
              {I18n.t('containers.tokens.tokenInfo.backToTokenPage')}
            </Button>
          </div>
        </div>
        <div
          className={classnames({
            'd-none': isConfirmationModalOpen !== 'failure',
          })}
        >
          <div className='footer-sheet'>
            <div className='text-center'>
              <MdErrorOutline
                className={classnames({
                  'footer-sheet-icon': true,
                  [styles[`error-dialog`]]: true,
                })}
              />
              <p>{isErrorDestroyingToken}</p>
            </div>
          </div>
          <div className='d-flex align-items-center justify-content-center'>
            <Button color='primary' to={TOKENS_PATH} tag={RRNavLink}>
              {I18n.t('containers.tokens.tokenInfo.backToTokenPage')}
            </Button>
          </div>
        </div>
      </footer>
    </div>
  );
};

const mapStateToProps = (state) => {
  const { tokens } = state;
  const {
    tokenInfo,
    isLoadingTokenInfo,
    isTokenInfoLoaded,
    isTokenDestroying,
    destroyTokenData,
    isErrorDestroyingToken,
  } = tokens;
  return {
    tokenInfo,
    isLoadingTokenInfo,
    isTokenInfoLoaded,
    isTokenDestroying,
    destroyTokenData,
    isErrorDestroyingToken,
  };
};

const mapDispatchToProps = {
  fetchToken: (id) => fetchTokenInfo({ id }),
  destroyToken: (id: string) => destroyToken({ id }),
};

export default connect(mapStateToProps, mapDispatchToProps)(TokenInfo);
