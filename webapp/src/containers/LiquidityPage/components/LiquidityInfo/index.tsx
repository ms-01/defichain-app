import React, { useEffect } from 'react';
import { NavLink as RRNavLink } from 'react-router-dom';
import { RouteComponentProps } from '../../../../utils/routerCompat';
import { I18n } from '../../../../utils/i18n';
import { connect } from 'react-redux';
import { Helmet } from 'react-helmet-async';
import BigNumber from 'bignumber.js';
import isEmpty from 'lodash/isEmpty';
import { MdArrowBack, MdAdd, MdRemove } from 'react-icons/md';
import { Button, Card, CardBody, Row, Col, ButtonGroup } from 'reactstrap';

import KeyValueLi from '../../../../components/KeyValueLi';
import { fetchPoolpair, fetchPoolsharesRequest } from '../../reducer';
import Header from '../../../HeaderComponent';
import PairIcon from '../../../../components/PairIcon';
import styles from './LiquidityInfo.module.scss';
import {
  calculatePoolShareMetrics,
  calculatePriceRatios,
  formatCommissionRate,
  formatMetricValue,
  splitPoolSymbol,
} from '../../../../utils/detailMetrics';
import { getPageTitle } from '../../../../utils/utility';
import {
  CREATE_POOL_PAIR_PATH,
  LIQUIDITY_PATH,
  REMOVE_LIQUIDITY_BASE_PATH,
} from '../../../../constants';

interface RouteParams {
  poolID: string;
}

interface LiquidityInfoProps extends RouteComponentProps<RouteParams> {
  fetchPoolpair: (id: string) => void;
  fetchPoolsharesRequest: () => void;
  poolpair: any;
  isLoadingPoolpair?: boolean;
  isPoolpairLoaded?: boolean;
  poolshares: any[];
  isLoadingPoolshares?: boolean;
}

const LiquidityInfo: React.FunctionComponent<LiquidityInfoProps> = (
  props: LiquidityInfoProps
) => {
  const { poolID } = props.match.params;
  const {
    poolpair,
    isLoadingPoolpair,
    isPoolpairLoaded,
    poolshares,
    isLoadingPoolshares,
  } = props;

  useEffect(() => {
    if (poolID !== undefined) {
      props.fetchPoolpair(poolID);
    }
    props.fetchPoolsharesRequest();
  }, [poolID]);

  const activePoolPair =
    !isEmpty(poolpair) && String(poolpair.hash ?? poolpair.poolID) === String(poolID)
      ? poolpair
      : null;

  const poolshare = Array.isArray(poolshares)
    ? poolshares.find((item) => String(item.poolID) === String(poolID)) || null
    : null;

  const hasPool = Boolean(activePoolPair);
  const symbol = activePoolPair?.symbol || poolshare?.symbol || '';
  const fallbackSymbols = splitPoolSymbol(symbol);
  const tokenASymbol = activePoolPair?.tokenA || fallbackSymbols.tokenA || 'A';
  const tokenBSymbol = activePoolPair?.tokenB || fallbackSymbols.tokenB || 'B';
  const idTokenA = activePoolPair?.idTokenA ?? poolshare?.idTokenA;
  const idTokenB = activePoolPair?.idTokenB ?? poolshare?.idTokenB;
  const reserveA = activePoolPair?.reserveA;
  const reserveB = activePoolPair?.reserveB;
  const totalLiquidity = activePoolPair?.totalLiquidity;
  const commission = activePoolPair?.commission;
  const apr = poolshare?.apr;

  const ratios = calculatePriceRatios(reserveA, reserveB);
  const userLpAmount = poolshare?.amount ?? 0;
  const shareMetrics = calculatePoolShareMetrics(
    userLpAmount,
    totalLiquidity,
    reserveA,
    reserveB
  );
  const sharePctBN = new BigNumber(shareMetrics.sharePercentage);

  const isLoading = !hasPool && (isLoadingPoolpair || isLoadingPoolshares);
  const isNotFound = !hasPool && isPoolpairLoaded && !isLoadingPoolpair;

  return (
    <div className='main-wrapper'>
      <Helmet>
        <title>
          {getPageTitle(I18n.t('containers.liquidity.liquidityPage.title'))}
        </title>
      </Helmet>
      <Header>
        <Button
          to={LIQUIDITY_PATH}
          tag={RRNavLink}
          color='link'
          className='header-bar-back'
        >
          <MdArrowBack />
          <span className='d-lg-inline'>
            {I18n.t('containers.liquidity.liquidityPage.back')}
          </span>
        </Button>
        {hasPool ? (
          <>
            <div className={styles.titleWithIcon}>
              <PairIcon
                poolpair={{
                  tokenA: { symbol: tokenASymbol },
                  tokenB: { symbol: tokenBSymbol },
                }}
              />
              <h1>{`${symbol} ${I18n.t(
                'containers.liquidity.liquidityPage.liquidity'
              )}`}</h1>
            </div>
            <ButtonGroup>
              <Button
                to={`${CREATE_POOL_PAIR_PATH}?idTokenA=${idTokenA}&idTokenB=${idTokenB}&tokenA=${tokenASymbol}&tokenB=${tokenBSymbol}`}
                tag={RRNavLink}
                color='link'
              >
                <MdAdd />
                <span className='d-lg-inline'>
                  {I18n.t('containers.liquidity.liquidityInfo.addMore')}
                </span>
              </Button>
              <Button
                to={`${REMOVE_LIQUIDITY_BASE_PATH}/${poolID}?sharePercentage=${sharePctBN.toFixed(
                  8
                )}`}
                disabled={sharePctBN.lte(0)}
                tag={RRNavLink}
                color='link'
              >
                <MdRemove />
                <span className='d-lg-inline'>
                  {I18n.t('containers.liquidity.liquidityInfo.remove')}
                </span>
              </Button>
            </ButtonGroup>
          </>
        ) : (
          <h1>{I18n.t('containers.liquidity.liquidityInfo.title')}</h1>
        )}
      </Header>
      <div className='content'>
        {isLoading ? (
          <div data-testid='pool-info-loading'>
            {I18n.t('containers.liquidity.liquidityInfo.loading')}
          </div>
        ) : isNotFound ? (
          <Card data-testid='pool-info-not-found'>
            <CardBody>
              <p className='mb-3'>
                {I18n.t('containers.liquidity.liquidityInfo.notFound')}
              </p>
              <Button color='primary' to={LIQUIDITY_PATH} tag={RRNavLink}>
                {I18n.t('containers.liquidity.liquidityPage.back')}
              </Button>
            </CardBody>
          </Card>
        ) : (
          <>
            <section className='mb-4'>
              <h2 className='mb-3'>
                {I18n.t('containers.liquidity.liquidityInfo.poolMetrics')}
              </h2>
              <Row className='mb-2'>
                <Col md='6'>
                  <KeyValueLi
                    label={`${I18n.t(
                      'containers.liquidity.liquidityInfo.reserve'
                    )} ${tokenASymbol}`}
                    value={formatMetricValue(reserveA)}
                  />
                </Col>
                <Col md='6'>
                  <KeyValueLi
                    label={`${I18n.t(
                      'containers.liquidity.liquidityInfo.reserve'
                    )} ${tokenBSymbol}`}
                    value={formatMetricValue(reserveB)}
                  />
                </Col>
                <Col md='6'>
                  <KeyValueLi
                    label={`${I18n.t(
                      'containers.liquidity.liquidityInfo.priceRatio'
                    )} (${tokenASymbol}/${tokenBSymbol})`}
                    value={ratios ? `${ratios.aPerB} ${tokenASymbol}` : '-'}
                  />
                </Col>
                <Col md='6'>
                  <KeyValueLi
                    label={`${I18n.t(
                      'containers.liquidity.liquidityInfo.priceRatio'
                    )} (${tokenBSymbol}/${tokenASymbol})`}
                    value={ratios ? `${ratios.bPerA} ${tokenBSymbol}` : '-'}
                  />
                </Col>
                <Col md='6'>
                  <KeyValueLi
                    label={I18n.t(
                      'containers.liquidity.liquidityInfo.commission'
                    )}
                    value={formatCommissionRate(commission)}
                  />
                </Col>
                <Col md='6'>
                  <KeyValueLi
                    label={I18n.t(
                      'containers.liquidity.liquidityInfo.totalLiquidity'
                    )}
                    value={formatMetricValue(totalLiquidity)}
                  />
                </Col>
                {apr ? (
                  <Col md='6'>
                    <KeyValueLi
                      label={I18n.t('containers.liquidity.liquidityInfo.apr')}
                      value={`${apr} %`}
                    />
                  </Col>
                ) : null}
              </Row>
            </section>
            <section className='mb-5'>
              <h2 className='mb-3'>
                {I18n.t('containers.liquidity.liquidityInfo.yourPosition')}
              </h2>
              <Row className='mb-4'>
                <Col md='6'>
                  <KeyValueLi
                    label={I18n.t(
                      'containers.liquidity.liquidityInfo.yourLpBalance'
                    )}
                    value={formatMetricValue(userLpAmount, 8, '0.00000000')}
                  />
                </Col>
                <Col md='6'>
                  <KeyValueLi
                    label={I18n.t(
                      'containers.liquidity.liquidityInfo.poolShare'
                    )}
                    value={`${shareMetrics.sharePercentage} %`}
                  />
                </Col>
                <Col md='6'>
                  <KeyValueLi
                    label={`${I18n.t(
                      'containers.liquidity.liquidityInfo.estimatedPooled'
                    )} ${tokenASymbol}`}
                    value={shareMetrics.pooledA}
                  />
                </Col>
                <Col md='6'>
                  <KeyValueLi
                    label={`${I18n.t(
                      'containers.liquidity.liquidityInfo.estimatedPooled'
                    )} ${tokenBSymbol}`}
                    value={shareMetrics.pooledB}
                  />
                </Col>
              </Row>
            </section>
          </>
        )}
      </div>
    </div>
  );
};

const mapStateToProps = (state) => {
  const {
    poolpair,
    isLoadingPoolpair,
    isPoolpairLoaded,
    poolshares,
    isLoadingPoolshares,
  } = state.liquidity;
  return {
    poolpair,
    isLoadingPoolpair,
    isPoolpairLoaded,
    poolshares,
    isLoadingPoolshares,
  };
};

const mapDispatchToProps = {
  fetchPoolpair: (id: string) => fetchPoolpair({ id }),
  fetchPoolsharesRequest,
};

export default connect(mapStateToProps, mapDispatchToProps)(LiquidityInfo);
