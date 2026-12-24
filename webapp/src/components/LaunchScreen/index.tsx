import React, { useEffect, useRef } from 'react';
import style from './LaunchScreen.module.scss';
import Loader from '../Loader';
import LaunchLogo from '../Svg/Launch';
import { PACKAGE_VERSION, APP_TITLE } from '../../constants';
import { I18n } from '../../utils/i18n';
import { ShutdownStatus } from '../../containers/RpcConfiguration/types';

interface LaunchScreenProps {
  message?: string;
  isLoading?: boolean;
  isRestart?: boolean;
  isAppClosing?: boolean;
  shutdownStatus?: ShutdownStatus;
  onRetry?: () => void;
}

const LaunchScreen: React.FunctionComponent<LaunchScreenProps> = (
  props: LaunchScreenProps
) => {
  const {
    message,
    isLoading,
    isRestart,
    isAppClosing,
    shutdownStatus,
    onRetry,
  } = props;
  const retryClickedRef = useRef(false);

  useEffect(() => {
    if (!isLoading) {
      retryClickedRef.current = false;
    }
  }, [isLoading, message]);

  const handleRetry = () => {
    if (isLoading || retryClickedRef.current) {
      return;
    }
    retryClickedRef.current = true;
    onRetry?.();
  };

  const hasError = Boolean(message && !isLoading && !isRestart && !isAppClosing);
  return (
    <div className={style.launchWrapper}>
      <div className={style.launchView}>
        <LaunchLogo />
        {isAppClosing ? (
          <>
            <label className={style.appTitle}>
              <div>{I18n.t('general.quitingApp')}</div>
              <div>{I18n.t('general.doNotCloseWindow')}</div>
            </label>
            <div className='mt-3 text-muted small'>
              {shutdownStatus?.phase === 'waiting_for_rpc'
                ? 'Waiting for the node to finish loading or rewinding so it can be stopped cleanly without corrupting chainstate.'
                : shutdownStatus?.phase === 'stopping'
                ? 'Stop command accepted. Waiting for the node to finish flushing data and exit cleanly.'
                : 'Waiting for the node to stop cleanly to protect chainstate.'}
            </div>
            {shutdownStatus?.detail && (
              <div className='mt-2 text-muted small'>
                {shutdownStatus.detail}
              </div>
            )}
            {shutdownStatus?.blockHeight !== undefined && (
              <div className='mt-1 small'>
                {`Block height: ${shutdownStatus.blockHeight.toLocaleString()}`}
              </div>
            )}
          </>
        ) : (
          <>
            <label className={style.appTitle}>{APP_TITLE}</label>
            <label
              className={style.subAppVersion}
            >{`v${PACKAGE_VERSION}`}</label>
            {hasError ? (
              <div role='alert' className={style.errorCard}>
                <div className={style.errorTitle}>
                  Could not start DeFiChain node
                </div>
                <div className={style.errorMessage}>{message}</div>
                <div className={style.errorHint}>
                  Check Logs → Open debug.log for full technical details.
                </div>
                {onRetry && (
                  <button
                    type='button'
                    className={style.retryButton}
                    disabled={Boolean(isLoading)}
                    onClick={handleRetry}
                  >
                    Retry
                  </button>
                )}
              </div>
            ) : (
              isLoading && (
                <label className='mt-3 text-muted small'>
                  Starting or rewinding node — this can take up to 90 minutes
                  during an upgrade. Please do not close the app.
                </label>
              )
            )}
          </>
        )}
        {(isLoading || isRestart || isAppClosing) && !hasError && (
          <Loader size={28} className='mt-5' />
        )}
      </div>
    </div>
  );
};

export default LaunchScreen;
