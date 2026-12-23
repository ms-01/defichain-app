import React from 'react';
import style from './LaunchScreen.module.scss';
import Loader from '../Loader';
import LaunchLogo from '../Svg/Launch';
import { PACKAGE_VERSION, APP_TITLE } from '../../constants';
import { I18n } from '../../utils/i18n';

interface LaunchScreenProps {
  message?: string;
  isLoading?: boolean;
  isRestart?: boolean;
  isAppClosing?: boolean;
  onRetry?: () => void;
}

const LaunchScreen: React.FunctionComponent<LaunchScreenProps> = (
  props: LaunchScreenProps
) => {
  const { message, isLoading, isRestart, isAppClosing, onRetry } = props;
  const hasError = Boolean(message && !isRestart && !isAppClosing);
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
          </>
        ) : (
          <>
            <label className={style.appTitle}>{APP_TITLE}</label>
            <label
              className={style.subAppVersion}
            >{`v${PACKAGE_VERSION}`}</label>
            {hasError ? (
              <div
                role='alert'
                className='mt-3 p-3 border border-danger rounded bg-light text-start'
                style={{ maxWidth: '520px' }}
              >
                <div className='fw-semibold text-danger mb-1'>
                  Could not start DeFiChain node
                </div>
                <div className='small text-body mb-2'>{message}</div>
                <div className='small text-muted mb-3'>
                  Check Logs → Open debug.log for full technical details.
                </div>
                {onRetry && (
                  <button
                    type='button'
                    className='btn btn-sm btn-primary'
                    onClick={onRetry}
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
        {(isLoading || isRestart) && !hasError && (
          <Loader size={28} className='mt-5' />
        )}
      </div>
    </div>
  );
};

export default LaunchScreen;
