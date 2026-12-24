import React, { useEffect, useRef } from 'react';
import style from './LaunchScreen.module.scss';
import Loader from '../Loader';
import LaunchLogo from '../Svg/Launch';
import { PACKAGE_VERSION, APP_TITLE } from '../../constants';
import { I18n } from '../../utils/i18n';
import {
  ShutdownStatus,
  StartupStatus,
} from '../../containers/RpcConfiguration/types';

interface LaunchScreenProps {
  message?: string;
  isLoading?: boolean;
  isRestart?: boolean;
  isAppClosing?: boolean;
  shutdownStatus?: ShutdownStatus;
  startupStatus?: StartupStatus;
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
    startupStatus,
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
  const hasRewindProgress =
    startupStatus?.phase === 'rewinding' &&
    startupStatus.blocksUndone !== undefined &&
    startupStatus.blockHeight !== undefined &&
    startupStatus.targetHeight !== undefined;
  const rewindTotal = hasRewindProgress
    ? startupStatus!.blocksUndone! +
      Math.max(0, startupStatus!.blockHeight! - startupStatus!.targetHeight!)
    : 0;
  const rewindPercent =
    hasRewindProgress && rewindTotal > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round((startupStatus!.blocksUndone! / rewindTotal) * 100)
          )
        )
      : undefined;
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
                <div className={style.startupStatus}>
                  <label className='mt-3 text-muted small'>
                    {I18n.t('general.startingOrRewindingHint')}
                  </label>
                  {hasRewindProgress ? (
                    <div className='mt-2'>
                      <div className='small'>
                        {I18n.t('general.rewindProgress', {
                          blocksUndone:
                            startupStatus!.blocksUndone!.toLocaleString(),
                          blockHeight:
                            startupStatus!.blockHeight!.toLocaleString(),
                          targetHeight:
                            startupStatus!.targetHeight!.toLocaleString(),
                        })}
                        {rewindPercent !== undefined && ` (${rewindPercent}%)`}
                      </div>
                      {rewindPercent !== undefined && (
                        <div
                          className={style.progressTrack}
                          role='progressbar'
                          aria-valuenow={rewindPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <div
                            className={style.progressFill}
                            style={{ width: `${rewindPercent}%` }}
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      {startupStatus?.detail && (
                        <div className='mt-2 text-muted small'>
                          {startupStatus.detail}
                        </div>
                      )}
                      {startupStatus?.blockHeight !== undefined && (
                        <div className='mt-1 small'>
                          {I18n.t('general.blockHeight', {
                            height: startupStatus.blockHeight.toLocaleString(),
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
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
