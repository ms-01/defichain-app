import log from 'loglevel';
import * as path from 'path';
import * as os from 'os';
import osName from 'os-name';
import * as url from 'url';
import { app, BrowserWindow, dialog, ipcMain, Menu, protocol } from 'electron';
import { autoUpdater } from 'electron-updater';

import DefiProcessManager from './services/defiprocessmanager';
import AppMenu from './menus';
import { Options, parseOptions } from './clioptions';
import { initiateIpcEvents } from './ipc-events/index';
import {
  ICON,
  TITLE_BAR_STYLE,
  BACKGROUND_COLOR,
  READY,
  ACTIVATE,
  CLOSE,
  SECOND_INSTANCE,
  APP_SHUTDOWN_TIMEOUT,
} from './constants';
import initiateElectronUpdateManager from './ipc-events/electronupdatemanager';
import ElectronLogger, { info, error } from './services/electronLogger';
import initiateBackupImportWalletManager from './ipc-events/backupAndImportWallet';
import { createMnemonicAction } from './ipc-events/createMnemonic';
import {
  CLOSE_APP,
  ON_CLOSE_RPC_CLIENT,
  SHUTDOWN_STATUS_UPDATE,
  STOP_NODE_AND_QUEUE,
  APP_INIT,
  APP_LOG,
} from '@defi_types/ipcEvents';
import { LOGGING_SHUT_DOWN } from '@defi_types/loggingMethodSource';
import { checkWalletConfig, initializeWalletMap } from './controllers/wallets';
import Uiconfig from './services/uiconfig';
import { initializeSnapshotEvents } from './controllers/snapshot';
import { getAutoUpdateConfig } from './utils/autoUpdateConfig';

declare var process: {
  argv: any;
  env: {
    NODE_ENV: string;
    npm_package_name: string;
    [key: string]: string | undefined;
  };
  platform: string;
  mas: boolean;
};

export default class App {
  mainWindow: Electron.BrowserWindow;
  allowQuit: boolean;
  isAppInitialized: boolean;
  isShuttingDown: boolean;
  shutdownWarnTimer: NodeJS.Timeout | null;
  parseOptions: Options;
  isDevMode: boolean;

  constructor() {
    this.isDevMode = process.env.NODE_ENV === 'development';
    this.parseOptions = parseOptions();
    log.setDefaultLevel(this.parseOptions.logLevel);
    if (process.mas) app.setName(process.env.npm_package_name);
    this.allowQuit = false;
    this.isAppInitialized = false;
    this.isShuttingDown = false;
    this.shutdownWarnTimer = null;
    autoUpdater.autoDownload = false;
    autoUpdater.logger = ElectronLogger;
    const autoUpdateConfig = getAutoUpdateConfig(app.getVersion());
    autoUpdater.allowPrerelease = autoUpdateConfig.allowPrerelease;
    if (autoUpdateConfig.channel) {
      autoUpdater.channel = autoUpdateConfig.channel;
    }
    // Must be set AFTER channel because electron-updater's channel setter
    // implicitly enables allowDowngrade = true.
    autoUpdater.allowDowngrade = autoUpdateConfig.allowDowngrade;
    /* For future purpose */
  }

  async run() {
    /* Create config file if not existing */
    const uiConfig = new Uiconfig();
    try {
      await uiConfig.get();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      error(message);
      await app.whenReady();
      dialog.showErrorBox('DeFi Wallet — Configuration Error', message);
      app.exit(1);
      return;
    }
    app.on(READY, this.onAppReady);
    app.on(ACTIVATE, this.onAppActivate);
    this.makeSingleInstance();
    this.setNodeEvents();
    checkWalletConfig();
  }

  onAppReady = async () => {
    this.initiateInterceptFileProtocol();
    await this.createWindow();
    this.createMenu();
    // initiate ipcMain events
    initiateIpcEvents(autoUpdater);

    /* For future purpose */
    autoUpdater.checkForUpdatesAndNotify().catch((e) => {
      ElectronLogger.error(e);
    });
    initiateElectronUpdateManager(autoUpdater, this.mainWindow);
    initiateBackupImportWalletManager(
      this.mainWindow,
      this.createMenu.bind(this)
    );
    createMnemonicAction();
    initializeWalletMap();
    await initializeSnapshotEvents(this.mainWindow);
  };

  initiateInterceptFileProtocol() {
    protocol.interceptFileProtocol('file', (request, callback) => {
      /* all urls start with 'file://' */
      const fileUrl = request.url.substr(7);
      const basePath = path.normalize(`${__dirname}/../../../../webapp`);
      if (this.isDevMode) {
        callback(path.normalize(`${basePath}/build/release/${fileUrl}`));
      } else {
        callback(path.normalize(`${basePath}/${fileUrl}`));
      }
    });
  }

  installDevelopmentTools = async () => {
    require('electron-debug')();
    const installer = require('electron-devtools-installer');
    const forceDownload = !!process.env.UPGRADE_EXTENSIONS;
    const extensions = [
      'REACT_DEVELOPER_TOOLS',
      'REDUX_DEVTOOLS',
      'REACT_PERF',
    ];

    return (
      installer
        .default(
          extensions.map((name) => installer[name]),
          forceDownload
        )
        // tslint:disable-next-line:no-console
        .catch(console.log)
    );
  };

  createWindow = async () => {
    if (this.isDevMode) {
      await this.installDevelopmentTools();
    }
    this.mainWindow = new BrowserWindow({
      width: 1024,
      height: 768,
      minWidth: 640,
      minHeight: 480,
      title: app.name,
      titleBarStyle: TITLE_BAR_STYLE,
      backgroundColor: BACKGROUND_COLOR,
      movable: true,
      icon: ICON,
      webPreferences: {
        nodeIntegration: true,
        webSecurity: false,
        contextIsolation: false,
      },
    });
    const loadUrl =
      process.env.ELECTRON_START_URL ||
      url.format({
        pathname: './index.html',
        protocol: 'file:',
        slashes: true,
      });

    this.mainWindow.loadURL(loadUrl);

    if (this.parseOptions.debug) {
      this.mainWindow.webContents.openDevTools();
    }

    this.mainWindow.on(CLOSE, this.onMainWindowClose);
    ElectronLogger.info(
      `[Starting Electron App] OS ${osName()} - ${os.release()}`
    );
  };

  // Create menu
  createMenu(isWalletLoaded?: boolean) {
    const appMenu = new AppMenu();
    const template = appMenu.getTemplate(isWalletLoaded);
    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);
  }

  onAppActivate = () => {
    if (this.mainWindow === null) {
      this.createWindow();
    }
  };

  makeSingleInstance() {
    if (process.mas) return;
    app.requestSingleInstanceLock();
    app.on(SECOND_INSTANCE, () => {
      if (this.mainWindow) {
        if (this.mainWindow.isMinimized()) this.mainWindow.restore();
        this.mainWindow.focus();
      }
    });
  }

  closeWindowAndQuitApp = () => {
    if (this.shutdownWarnTimer) {
      clearInterval(this.shutdownWarnTimer);
      this.shutdownWarnTimer = null;
    }
    ElectronLogger.info(`[${LOGGING_SHUT_DOWN}] Closing app...`);
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.hide();
    }
    this.allowQuit = true;
    return app.quit();
  };

  setNodeEvents = async (): Promise<any> => {
    ipcMain.on(ON_CLOSE_RPC_CLIENT, async () => {
      try {
        ElectronLogger.info(
          `[${LOGGING_SHUT_DOWN}] Terminating Node Connection`
        );
        await DefiProcessManager.stop((status) => {
          if (this.mainWindow && !this.mainWindow.isDestroyed()) {
            this.mainWindow.webContents.send(SHUTDOWN_STATUS_UPDATE, status);
          }
        });
        ElectronLogger.info(
          `[${LOGGING_SHUT_DOWN}] Node connection has been closed`
        );
        this.closeWindowAndQuitApp();
      } catch (error) {
        ElectronLogger.error(error);
        this.closeWindowAndQuitApp();
      }
    });

    ipcMain.on(CLOSE_APP, this.onMainWindowClose);

    ipcMain.on(APP_INIT, () => {
      this.isAppInitialized = true;
    });

    ipcMain.handle(APP_LOG, (event, message, isInfo) => {
      if (isInfo) {
        info(message, false);
      } else {
        error(message, false);
      }
    });
  };

  onMainWindowClose = async (event: Electron.Event): Promise<any> => {
    if (
      this.allowQuit ||
      !this.isAppInitialized ||
      DefiProcessManager.isExternalNode
    ) {
      if (DefiProcessManager.isExternalNode) {
        ElectronLogger.info(
          `[${LOGGING_SHUT_DOWN}] External local node in use — closing wallet window without stopping node`
        );
      }
      app.quit();
      return (this.mainWindow = null);
    }
    if (this.isShuttingDown) {
      event.preventDefault();
      return;
    }
    this.isShuttingDown = true;
    ElectronLogger.info(`[${LOGGING_SHUT_DOWN}] Starting shut down process`);
    // Do not force-kill a running node during startup/rewind — aborting a rewind corrupts chainstate and forces -reindex.
    this.shutdownWarnTimer = setInterval(() => {
      if (DefiProcessManager.isStartedNode) {
        ElectronLogger.warn(
          `[${LOGGING_SHUT_DOWN}] Node is still shutting down or rewinding; waiting for graceful exit (avoiding force-kill to protect chainstate)`
        );
      } else {
        this.closeWindowAndQuitApp();
      }
    }, APP_SHUTDOWN_TIMEOUT);
    this.shutdownWarnTimer.unref?.();
    // Stop all process before quit
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(STOP_NODE_AND_QUEUE);
    } else {
      this.closeWindowAndQuitApp();
    }
    event.preventDefault();
  };
}
