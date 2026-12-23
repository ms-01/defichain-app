import { configureStore } from '@reduxjs/toolkit';
import logger from 'redux-logger';
import log from 'loglevel';
import reducer from './rootReducer';
import sagaMiddleware, { startSaga } from './rootSaga';
import { setupI18n } from '../translations/i18n';
import { DEFAULT_LOG_LEVEL, DEBUG_LOG_LEVEL } from '../constants';

const isProduction = process.env.NODE_ENV === 'production';

if (!isProduction) {
  log.setDefaultLevel(DEBUG_LOG_LEVEL);
} else {
  log.setDefaultLevel(DEFAULT_LOG_LEVEL);
}

const store = configureStore({
  reducer,
  middleware: (getDefaultMiddleware) => {
    const base = getDefaultMiddleware({
      serializableCheck: false,
    }).concat(sagaMiddleware);
    return isProduction ? base : (base.concat(logger as any) as any);
  },
});

startSaga();
setupI18n(store);

export default store;
