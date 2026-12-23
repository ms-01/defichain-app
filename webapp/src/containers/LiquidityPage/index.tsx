import React, { useEffect } from 'react';
import { connect } from 'react-redux';
import { I18n } from '../../utils/i18n';
import { MdAdd } from 'react-icons/md';
import { Button, ButtonGroup, Pagination } from 'reactstrap';
import { NavLink as RRNavLink } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';

import { CREATE_POOL_PAIR_PATH } from '../../constants';
import styles from './liquidity.module.scss';
import LiquidityList from './components/LiquidityList';
import { fetchPoolPairListRequest, fetchPoolsharesRequest } from './reducer';
import AvailablePoolPairsList from './components/AvailablePoolPairsList';
import Header from '../HeaderComponent';
import { getPageTitle } from '../../utils/utility';

interface LiquidityPageProps {
  history: any;
  poolshares: any;
  poolPairList: any;
  fetchPoolsharesRequest: () => void;
  fetchPoolPairListRequest: () => void;
  isLoadingPoolshares: boolean;
}

const LiquidityPage: React.FunctionComponent<LiquidityPageProps> = (
  props: LiquidityPageProps
) => {
  const {
    poolshares,
    fetchPoolsharesRequest,
    poolPairList,
    fetchPoolPairListRequest,
    isLoadingPoolshares,
  } = props;

  useEffect(() => {
    fetchPoolsharesRequest();
    fetchPoolPairListRequest();
  }, []);

  return (
    <div className='main-wrapper'>
      <Helmet>
        <title>
          {getPageTitle(I18n.t('containers.liquidity.liquidityPage.title'))}
        </title>
      </Helmet>
      <Header>
        <h1>{I18n.t('containers.liquidity.liquidityPage.liquidityPools')}</h1>
        <ButtonGroup>
          <Button to={CREATE_POOL_PAIR_PATH} tag={RRNavLink} color='link'>
            <MdAdd />
            <span className='d-lg-inline'>
              {I18n.t('containers.liquidity.liquidityPage.addLiquidity')}
            </span>
          </Button>
        </ButtonGroup>
      </Header>
      {isLoadingPoolshares ? (
        <div className='content'>
          {I18n.t('containers.liquidity.liquidityPage.loading')}
        </div>
      ) : (
        <div className='content'>
          {poolshares.length > 0 && (
            <LiquidityList poolshares={poolshares} history={props.history} />
          )}
          <section className='mb-5'>
            <h2 className='mb-1'>
              {I18n.t('containers.liquidity.liquidityPage.availablePoolPairs')}
            </h2>
            <AvailablePoolPairsList
              searchQuery={''}
              poolPairList={poolPairList}
              poolshares={poolshares}
            />
          </section>
        </div>
      )}
    </div>
  );
};

const mapStateToProps = (state) => {
  const {
    poolshares,
    isPoolsharesLoaded,
    isLoadingPoolshares,
    poolPairList,
  } = state.liquidity;
  return {
    poolPairList,
    poolshares,
    isPoolsharesLoaded,
    isLoadingPoolshares,
  };
};

const mapDispatchToProps = {
  fetchPoolsharesRequest,
  fetchPoolPairListRequest,
};

export default connect(mapStateToProps, mapDispatchToProps)(LiquidityPage);
