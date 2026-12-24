import moment from 'moment';
import 'moment/locale/de';
import 'moment/locale/en-gb';
import 'moment/locale/fr';
import 'moment/locale/nl';
import 'moment/locale/ru';
import 'moment/locale/uk';
import 'moment/locale/zh-cn';
import 'moment/locale/zh-tw';
import {
  loadTranslations,
  setLocale,
  syncTranslationWithStore,
} from '../utils/i18n';
import enTranslationMessages from './languages/en.json';
import deTranslationMessages from './languages/de.json';
import frTranslationMessages from './languages/fr.json';
import zhsTranslationMessages from './languages/zhs.json';
import zhtTranslationMessages from './languages/zht.json';
import nlTranslationMessages from './languages/nl.json';
import rsTranslationMessages from './languages/ru.json';
import uaTranslationMessages from './languages/ua.json';
import {
  LANG_VARIABLE,
  ENGLISH,
  ENGLISH_BRITISH,
  GERMAN,
  FRENCH,
  CHINESE_SIMPLIFIED,
  CHINESE_TRADITIONAL,
  DUTCH,
  RUSSIAN,
  UKRAINIAN,
} from '../constants';
import PersistentStore from '../utils/persistentStore';
import _ from 'lodash';

const formatTranslationMessages = (locale, messages) => {
  const flattenFormattedMessages = (formattedMessages, key) => {
    const localMessage = messages[key];
    const baseMessage = enTranslationMessages[key];
    const formattedMessage = _.merge({}, baseMessage, localMessage);
    return Object.assign(formattedMessages, { [key]: formattedMessage });
  };
  return Object.keys(messages).reduce(flattenFormattedMessages, {});
};

const translationsObject = {
  [ENGLISH]: formatTranslationMessages(ENGLISH, enTranslationMessages),
  [GERMAN]: formatTranslationMessages(GERMAN, deTranslationMessages),
  [FRENCH]: formatTranslationMessages(FRENCH, frTranslationMessages),
  [CHINESE_SIMPLIFIED]: formatTranslationMessages(
    CHINESE_SIMPLIFIED,
    zhsTranslationMessages
  ),
  [CHINESE_TRADITIONAL]: formatTranslationMessages(
    CHINESE_TRADITIONAL,
    zhtTranslationMessages
  ),
  [DUTCH]: formatTranslationMessages(DUTCH, nlTranslationMessages),
  [RUSSIAN]: formatTranslationMessages(RUSSIAN, rsTranslationMessages),
  [UKRAINIAN]: formatTranslationMessages(UKRAINIAN, uaTranslationMessages),
};

export const syncMomentLocale = (appLocale: string): string => {
  let momentLocale = 'en';
  switch (appLocale) {
    case ENGLISH_BRITISH:
      momentLocale = 'en-gb';
      break;
    case GERMAN:
      momentLocale = 'de';
      break;
    case FRENCH:
      momentLocale = 'fr';
      break;
    case CHINESE_SIMPLIFIED:
      momentLocale = 'zh-cn';
      break;
    case CHINESE_TRADITIONAL:
      momentLocale = 'zh-tw';
      break;
    case DUTCH:
      momentLocale = 'nl';
      break;
    case RUSSIAN:
      momentLocale = 'ru';
      break;
    case UKRAINIAN:
      momentLocale = 'uk';
      break;
    default:
      momentLocale = 'en';
      break;
  }
  moment.locale(momentLocale);
  return momentLocale;
};

export const setupI18n = (store) => {
  syncTranslationWithStore(store);
  store.dispatch(loadTranslations(translationsObject));
  const storageLang = PersistentStore.get(LANG_VARIABLE);
  let locale = '';
  if (storageLang) {
    locale = storageLang;
  } else if (navigator.language) {
    const lang = navigator.language;
    locale = lang;
  } else if (navigator.languages) {
    const lang = navigator.languages[0];
    locale = lang;
  }
  PersistentStore.set(LANG_VARIABLE, locale);
  const resolvedLocale = getLocales(locale);
  syncMomentLocale(resolvedLocale);
  store.dispatch(setLocale(resolvedLocale));
};

export const getLocales = (lang: string) => {
  if (!lang) {
    return ENGLISH;
  }
  switch (lang) {
    case ENGLISH:
    case ENGLISH_BRITISH:
      return ENGLISH;
    case GERMAN:
      return GERMAN;
    case FRENCH:
      return FRENCH;
    case CHINESE_SIMPLIFIED:
      return CHINESE_SIMPLIFIED;
    case CHINESE_TRADITIONAL:
      return CHINESE_TRADITIONAL;
    case DUTCH:
      return DUTCH;
    case RUSSIAN:
      return RUSSIAN;
    case UKRAINIAN:
      return UKRAINIAN;
    default:
      break;
  }
  const base = lang.toLowerCase().split('-')[0];
  switch (base) {
    case ENGLISH:
      return ENGLISH;
    case GERMAN:
      return GERMAN;
    case FRENCH:
      return FRENCH;
    case DUTCH:
      return DUTCH;
    case RUSSIAN:
      return RUSSIAN;
    case 'uk':
    case UKRAINIAN:
      return UKRAINIAN;
    default:
      return ENGLISH;
  }
};
