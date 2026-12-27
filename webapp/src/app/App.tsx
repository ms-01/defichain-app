import React, { useEffect, useRef } from 'react';
import { Helmet } from 'react-helmet-async';
import { connect } from 'react-redux';
import { withRouter, RouteComponentProps } from '../utils/routerCompat';
import { TransitionGroup, CSSTransition } from 'react-transition-group';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/400-italic.css';
import '@fontsource/ibm-plex-sans/500-italic.css';
import '@fontsource/ibm-plex-sans/600-italic.css';
import './App.scss'; // INFO: do not move down, placed on purpose
import Sidebar from '../containers/Sidebar';
import {
  getRpcConfigsRequest,
  setShutdownStatus,
  setStartupStatus,
} from '../containers/RpcConfiguration/reducer';
import {
  ShutdownStatus,
  StartupStatus,
} from '../containers/RpcConfiguration/types';
import {
  SHUTDOWN_STATUS_UPDATE,
  STARTUP_STATUS_UPDATE,
} from '@defi_types/ipcEvents';
import { ipcRendererFunc, isElectron } from '../utils/isElectron';
import ErrorModal from '../containers/PopOver/ErrorModal';
import routes from '../routes';
import LaunchScreen from '../components/LaunchScreen';
import ReIndexModel from '../containers/PopOver/ReIndexModel';
import BackupWalletWarningModel from '../containers/PopOver/BackupWalletWarningModel';
import RestartWalletModel from '../containers/PopOver/RestartWalletModal';
import Popover from '../containers/PopOver';

import EncryptWalletModal from '../containers/PopOver/EncryptWalletModal';
import WalletPassphraseModal from '../containers/PopOver/WalletPassphraseModal';
import { getPageTitle } from '../utils/utility';
import RefreshUtxosModal from '../containers/PopOver/RefreshUtxosModal';
import * as logger from '../utils/electronLogger';
import {
  MATRIX_DISPLAY,
  PACKAGE_VERSION,
  SAME_AS_SYSTEM_DISPLAY,
} from '../constants';
import { applyTheme, resolveThemeDescriptor } from '../utils/theme';
import MatrixRain from '../components/MatrixRain';
import RestoreWalletModal from '../containers/PopOver/RestoreWalletModal';
import ExitWalletModal from '../containers/PopOver/ExitWalletModal';
import PostEncryptBackupModal from '../containers/PopOver/PostEncryptBackupModal';
import MasternodeWarningModal from '../containers/PopOver/MasternodeWarningModal';
import MasternodeUpdateRestartModal from '../containers/PopOver/MasternodeUpdateRestartModal';
import SnapshotDownloadModal from '../containers/PopOver/SnapshotDownloadModal';
import BalanceInfoModal from '../containers/PopOver/BalanceInfoModal';

interface AppProps extends RouteComponentProps {
  isRunning: boolean;
  getRpcConfigsRequest: () => void;
  setShutdownStatus: (status: ShutdownStatus) => void;
  setStartupStatus: (status: StartupStatus) => void;
  nodeError: string;
  isFetching: boolean;
  isRestart: boolean;
  isAppClosing: boolean;
  shutdownStatus?: ShutdownStatus;
  startupStatus?: StartupStatus;
  displayMode?: string;
}

const getPathDepth = (location: any): number => {
  return (location || {}).pathname.split('/').length;
};

const determineTransition = (location, prevDepth) => {
  const depth = getPathDepth(location) - prevDepth;

  if (depth < 0) {
    return ['transit-pop', 300];
  } else if (depth > 0) {
    return ['transit-push', 300];
  } else {
    return ['transit-fade', 30];
  }
};

const App: React.FunctionComponent<AppProps> = (props: AppProps) => {
  const {
    location,
    getRpcConfigsRequest,
    setShutdownStatus,
    setStartupStatus,
    isRunning,
    nodeError,
    isFetching,
    isRestart,
    isAppClosing,
    shutdownStatus,
    startupStatus,
    displayMode,
  } = props;

  useEffect(() => {
    const mediaQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const syncTheme = () => {
      applyTheme(
        resolveThemeDescriptor(displayMode, Boolean(mediaQuery?.matches))
      );
    };
    syncTheme();
    if (
      mediaQuery &&
      (!displayMode || displayMode === SAME_AS_SYSTEM_DISPLAY)
    ) {
      mediaQuery.addEventListener?.('change', syncTheme);
      return () => mediaQuery.removeEventListener?.('change', syncTheme);
    }
    return undefined;
  }, [displayMode]);

  const prevDepth = useRef(getPathDepth(location));

  useEffect(() => {
    logger.info(
      `[Starting App] App is running with version ${PACKAGE_VERSION}`
    );
    getRpcConfigsRequest();
  }, []);

  useEffect(() => {
    if (!isElectron()) return;
    const ipcRenderer = ipcRendererFunc();
    const shutdownHandler = (_event: any, status: ShutdownStatus) => {
      setShutdownStatus(status);
    };
    const startupHandler = (_event: any, status: StartupStatus) => {
      setStartupStatus(status);
    };
    ipcRenderer.on(SHUTDOWN_STATUS_UPDATE, shutdownHandler);
    ipcRenderer.on(STARTUP_STATUS_UPDATE, startupHandler);
    return () => {
      ipcRenderer.removeListener(SHUTDOWN_STATUS_UPDATE, shutdownHandler);
      ipcRenderer.removeListener(STARTUP_STATUS_UPDATE, startupHandler);
    };
  }, [setShutdownStatus, setStartupStatus]);

  useEffect(() => {
    prevDepth.current = getPathDepth(location);
  });

  const transition = determineTransition(location, prevDepth.current);

  return (
    <>
      {displayMode === MATRIX_DISPLAY && <MatrixRain />}
      {isRunning && !isAppClosing ? (
        <div id='app'>
          <Helmet>
            <title>{getPageTitle()}</title>
          </Helmet>
          <Sidebar />
          <main>
            <TransitionGroup
              className='transition-group'
              childFactory={(child) =>
                React.cloneElement(child, {
                  classNames: transition[0],
                  timeout: transition[1],
                })
              }
            >
              <CSSTransition timeout={300} key={location.key}>
                {routes(location)}
              </CSSTransition>
            </TransitionGroup>
          </main>
          <ErrorModal />
        </div>
      ) : (
        <LaunchScreen
          message={nodeError}
          isLoading={isFetching}
          isRestart={isRestart}
          isAppClosing={isAppClosing}
          shutdownStatus={shutdownStatus}
          startupStatus={startupStatus}
          onRetry={getRpcConfigsRequest}
        />
      )}
      <ReIndexModel />
      <BackupWalletWarningModel />
      <Popover />
      <EncryptWalletModal />
      <WalletPassphraseModal />
      <RestartWalletModel />
      <RefreshUtxosModal />
      <RestoreWalletModal />
      <ExitWalletModal />
      <PostEncryptBackupModal />
      <MasternodeWarningModal />
      <MasternodeUpdateRestartModal />
      <SnapshotDownloadModal />
      <BalanceInfoModal />
    </>
  );
};

const mapStateToProps = ({ app, popover, settings }) => ({
  isRunning: app.isRunning,
  nodeError: app.nodeError,
  isFetching: app.isFetching,
  isRestart: popover.isReIndexRestart,
  isAppClosing: app.isAppClosing,
  shutdownStatus: app.shutdownStatus,
  startupStatus: app.startupStatus,
  displayMode: settings?.appConfig?.displayMode,
});

const mapDispatchToProps = {
  getRpcConfigsRequest,
  setShutdownStatus,
  setStartupStatus,
};

export default connect(mapStateToProps, mapDispatchToProps)(withRouter(App));
