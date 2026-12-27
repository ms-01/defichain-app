import { cloneDeep } from 'lodash';
import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useDispatch, useSelector } from 'react-redux';
import { NavLink } from 'react-router-dom';
import { Button, Card, CardBody } from 'reactstrap';
import { I18n } from '../../../../utils/i18n';
import { RootState } from '../../../../app/rootTypes';
import Pagination from '../../../../components/Pagination';
import {
  BTC,
  BTC_SPV_SYMBOL,
  DFI_SYMBOL,
  TOKEN_LIST_PAGE_SIZE,
  WALLET_ADDRESS_BOOK_PATH,
} from '../../../../constants';
import { IToken } from '../../../../utils/interfaces';
import { filterByValue, getPageTitle } from '../../../../utils/utility';
import Header from '../../../HeaderComponent';
import {
  fetchAccountTokensRequest,
  fetchInstantBalanceRequest,
  fetchTokensRequest,
  getSPVBalance,
} from '../../reducer';
import { getVerifiedTokens, updateWalletToken } from '../../service';
import { loadOwnWalletAddresses } from '../../addressBookService';
import CreateOrRestoreWalletPage from '../CreateOrRestoreWalletPage';
import BalancesTokenCard from './BalancesTokenCard';
import styles from './Balances.module.scss';
import classnames from 'classnames';
import { MdAccountBalanceWallet, MdInfo } from 'react-icons/md';
import dfiBG from '../../../../assets/svg/balance_dfi.svg';
import btcBG from '../../../../assets/svg/balance_btc.svg';
import { openBalanceTooltipModal } from '../../../PopOver/reducer';

export type BalanceToken = Partial<IToken>;

const BalancesPage: React.FunctionComponent = () => {
  const dispatch = useDispatch();
  const defaultPage = 1;

  const {
    wallet: {
      isWalletCreatedFlag,
      walletBalance,
      spv,
      accountTokens,
      isLoadingTokens,
      tokens: allAppTokens,
      utxoDfi,
    },
    settings: {
      appConfig: { unit },
    },
  } = useSelector((state: RootState) => state);

  const [dfiToken, setDfiToken] = useState<BalanceToken>({
    symbol: unit,
    symbolKey: unit,
    amount: walletBalance ?? 0,
    hash: DFI_SYMBOL,
    displayName: unit,
    isDAT: true,
  });

  const [btcNative, setBtcNative] = useState<BalanceToken>({
    symbol: BTC,
    symbolKey: BTC,
    amount: spv?.balance ?? 0,
    hash: BTC_SPV_SYMBOL,
    isSPV: true,
    displayName: BTC,
  });

  const [tokens, setTokens] = useState<BalanceToken[]>([]);
  const [walletTableData] = useState<any>([]);
  const [verifiedTokens, setVerifiedTokens] = useState<BalanceToken[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(defaultPage);
  const [addressesChecked, setAddressesChecked] = useState<boolean>(false);
  const [ownAddressCount, setOwnAddressCount] = useState<number>(0);
  const [addressCheckFailed, setAddressCheckFailed] = useState<boolean>(false);

  const paginate = (
    pageNumber,
    tokensList?: IToken[],
    appTokens: IToken[] = []
  ) => {
    let clone = cloneDeep(tokensList || totalTokenData);
    const keys = {};
    clone.forEach((t) => {
      keys[t.hash] = t.symbol;
    });
    appTokens = (appTokens || []).filter((t) => !keys[t.hash]);
    clone = [...clone, ...appTokens]
      .sort(
        (a: IToken, b: IToken) =>
          (a.amount ? -1 : 0) - (b.amount ? -1 : 0) ||
          +a.isLPS - +b.isLPS ||
          +a.hash - +b.hash
      )
      .filter((t: IToken) => t.hash != DFI_SYMBOL);

    updateWalletToken(clone);

    const tableData = clone.slice(
      (pageNumber - 1) * pageSize,
      pageNumber * pageSize
    );
    setCurrentPage(pageNumber);
    setTokens(tableData);
  };

  const largeIcon = '32px';
  const pageSize = TOKEN_LIST_PAGE_SIZE;
  const totalTokenData = [
    ...accountTokens,
    ...walletTableData,
    ...verifiedTokens,
  ];
  const total = [...new Set(totalTokenData)].length;
  const pagesCount = Math.ceil(total / pageSize);
  const from = (currentPage - 1) * pageSize;
  const to = Math.min(total, currentPage * pageSize);

  useEffect(() => {
    dispatch(fetchTokensRequest());
    dispatch(fetchInstantBalanceRequest());
    dispatch(fetchAccountTokensRequest());
    dispatch(getSPVBalance());
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!isWalletCreatedFlag) {
      return;
    }
    loadOwnWalletAddresses(undefined, { includeHidden: true })
      .then((res) => {
        if (cancelled) return;
        setOwnAddressCount((res.addresses || []).length);
        setAddressCheckFailed(Boolean(res.error));
        setAddressesChecked(true);
      })
      .catch(() => {
        if (cancelled) return;
        setAddressCheckFailed(true);
        setAddressesChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isWalletCreatedFlag]);

  useEffect(() => {
    const verifiedTokens = getVerifiedTokens(allAppTokens, accountTokens);
    setVerifiedTokens(verifiedTokens);
    const tokensList: IToken[] = filterByValue(accountTokens, '');
    if (currentPage === defaultPage) {
      paginate(
        defaultPage,
        [...tokensList, ...walletTableData],
        verifiedTokens
      );
    }
  }, [
    accountTokens?.length,
    isLoadingTokens,
    walletBalance,
    tokens?.length,
    walletTableData,
  ]);

  useEffect(() => {
    if (dfiToken) {
      setDfiToken({
        ...dfiToken,
        amount: walletBalance,
      });
    }
    if (btcNative) {
      setBtcNative({
        ...btcNative,
        amount: spv?.balance,
      });
    }
  }, [walletBalance, spv?.balance]);

  const openInfoPopup = () => {
    dispatch(openBalanceTooltipModal(true));
  };

  const hasAnyFunds =
    Number(walletBalance || 0) > 0 ||
    Number(utxoDfi || 0) > 0 ||
    Number(spv?.balance || 0) > 0 ||
    (accountTokens || []).some((t: any) => Number(t?.amount || 0) > 0);

  const showNoAddressOnboarding =
    addressesChecked &&
    !addressCheckFailed &&
    ownAddressCount === 0 &&
    !hasAnyFunds;

  return (
    <div className='main-wrapper'>
      {!isWalletCreatedFlag ? (
        <CreateOrRestoreWalletPage />
      ) : (
        <>
          <Helmet>
            <title>
              {getPageTitle(I18n.t('containers.wallet.walletPage.balances'))}
            </title>
          </Helmet>
          <Header>
            <h1>{I18n.t('containers.wallet.walletPage.balances')}</h1>
          </Header>
          <div className='content'>
            {showNoAddressOnboarding ? (
              <Card data-testid='balances-no-address-state'>
                <CardBody className='text-center py-5 px-4'>
                  <MdAccountBalanceWallet
                    size={48}
                    className='text-muted mb-3'
                  />
                  <h4 className='mb-2'>
                    {I18n.t('containers.wallet.walletPage.noAddressTitle')}
                  </h4>
                  <p
                    className='text-muted mx-auto mb-4'
                    style={{ maxWidth: '520px' }}
                  >
                    {I18n.t('containers.wallet.walletPage.noAddressMessage')}
                  </p>
                  <Button
                    color='primary'
                    tag={NavLink}
                    to={WALLET_ADDRESS_BOOK_PATH}
                    data-testid='balances-open-address-book-btn'
                  >
                    {I18n.t(
                      'containers.wallet.addressBookPage.manageAddressBook'
                    )}
                  </Button>
                </CardBody>
              </Card>
            ) : (
              <>
                <div className='dfiCard mb-3'>
                  <BalancesTokenCard
                    token={dfiToken as IToken}
                    size={largeIcon}
                    bgImage={dfiBG}
                    hideMore={true}
                    hideBadge={true}
                    utxoDfi={utxoDfi}
                  />
                </div>
                <div className='btcCard mb-3'>
                  <BalancesTokenCard
                    token={btcNative as IToken}
                    size={largeIcon}
                    bgImage={btcBG}
                    hideSwap={true}
                    hideMore={true}
                    hideBadge={true}
                  />
                </div>
                <h2 className='d-flex align-items-center'>
                  <span>{I18n.t('containers.wallet.walletPage.tokens')}</span>
                  <MdInfo
                    className={`ml-1 ${styles.icons} cursorPointer`}
                    id='token_item'
                    size={23}
                    onClick={() => openInfoPopup()}
                  />
                </h2>
                <div className={classnames({ cardTable: true })}>
                  {tokens.map((token, index) => (
                    <BalancesTokenCard
                      key={index}
                      token={token as IToken}
                      hideSwap={token.isLPS}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
          {!showNoAddressOnboarding && (
            <footer className='footer-bar py-2'>
              <Pagination
                label={I18n.t(
                  'containers.wallet.walletPage.walletPaginationRange',
                  {
                    to,
                    total,
                    from: from + 1,
                  }
                )}
                currentPage={currentPage}
                pagesCount={pagesCount}
                handlePageClick={paginate}
              />
            </footer>
          )}
        </>
      )}
    </div>
  );
};

export default BalancesPage;
