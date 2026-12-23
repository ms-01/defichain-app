export interface I18nState {
  locale: string;
  translations: Record<string, any>;
}

const LOAD_TRANSLATIONS = '@@i18n/LOAD_TRANSLATIONS';
const SET_LOCALE = '@@i18n/SET_LOCALE';

const initialState: I18nState = {
  locale: 'en',
  translations: {},
};

let boundStore: { getState: () => any } | null = null;
let fallbackTranslations: Record<string, any> = {};
let fallbackLocale = 'en';

export const syncTranslationWithStore = (store: { getState: () => any }) => {
  boundStore = store;
};

export const loadTranslations = (translations: Record<string, any>) => {
  fallbackTranslations = translations;
  return {
    type: LOAD_TRANSLATIONS,
    translations,
  };
};

export const setLocale = (locale: string) => {
  fallbackLocale = locale || 'en';
  return {
    type: SET_LOCALE,
    locale: fallbackLocale,
  };
};

export const i18nReducer = (
  state: I18nState = initialState,
  action: any
): I18nState => {
  switch (action?.type) {
    case LOAD_TRANSLATIONS:
      return { ...state, translations: action.translations || {} };
    case SET_LOCALE:
      return { ...state, locale: action.locale || 'en' };
    default:
      return state;
  }
};

function getByPath(obj: any, path: string): any {
  if (!obj || !path) return undefined;
  return path.split('.').reduce((acc, part) => (acc != null ? acc[part] : undefined), obj);
}

export const I18n = {
  t(key: string, replacements?: Record<string, any>): string {
    const state: I18nState | undefined = boundStore?.getState?.()?.i18n;
    const translations = state?.translations && Object.keys(state.translations).length > 0
      ? state.translations
      : fallbackTranslations;
    const locale = state?.locale || fallbackLocale || 'en';

    const localeMap = translations[locale] || translations.en || {};
    let value = getByPath(localeMap, key);
    if (value === undefined && translations.en) {
      value = getByPath(translations.en, key);
    }
    if (typeof value !== 'string') {
      return key;
    }
    if (!replacements) {
      return value;
    }
    return value.replace(/%\{([^}]+)\}/g, (_match, name) => {
      const replacement = replacements[name.trim()];
      return replacement !== undefined && replacement !== null
        ? String(replacement)
        : '';
    });
  },
};
