import { afterEach, describe, expect, it } from 'vitest';
import moment from 'moment';
import { getLocales, syncMomentLocale } from '../i18n';
import deMessages from '../languages/de.json';
import { getDateFormat, DATE_FORMAT, DATE_FORMAT_DE } from '../../constants';
import { I18n, loadTranslations, setLocale, i18nReducer, syncTranslationWithStore } from '../../utils/i18n';

describe('i18n locale resolution and moment synchronization', () => {
  afterEach(() => {
    moment.locale('en');
  });

  it('resolves exact supported language codes', () => {
    expect(getLocales('en')).toBe('en');
    expect(getLocales('en-GB')).toBe('en');
    expect(getLocales('de')).toBe('de');
    expect(getLocales('fr')).toBe('fr');
    expect(getLocales('nl')).toBe('nl');
    expect(getLocales('ru')).toBe('ru');
    expect(getLocales('ua')).toBe('ua');
    expect(getLocales('zhs')).toBe('zhs');
    expect(getLocales('zht')).toBe('zht');
  });

  it('resolves BCP-47 regional language tags to supported base locales', () => {
    expect(getLocales('de-DE')).toBe('de');
    expect(getLocales('de-AT')).toBe('de');
    expect(getLocales('de-CH')).toBe('de');
    expect(getLocales('fr-FR')).toBe('fr');
    expect(getLocales('nl-NL')).toBe('nl');
    expect(getLocales('ru-RU')).toBe('ru');
    expect(getLocales('uk-UA')).toBe('ua');
    expect(getLocales('en-US')).toBe('en');
  });

  it('falls back to English for empty or unsupported locales without breaking zhs/zht', () => {
    expect(getLocales('')).toBe('en');
    expect(getLocales(undefined as unknown as string)).toBe('en');
    expect(getLocales('zh-HK')).toBe('en');
    expect(getLocales('es-ES')).toBe('en');
  });

  it('synchronizes moment locale and German relative time formatting', () => {
    expect(syncMomentLocale('de')).toBe('de');
    expect(moment.locale()).toBe('de');
    expect(moment().subtract(5, 'minutes').fromNow()).toBe('vor 5 Minuten');
    expect(moment().subtract(2, 'months').fromNow()).toBe('vor 2 Monaten');
    expect(getDateFormat()).toBe(DATE_FORMAT_DE);

    expect(syncMomentLocale('ua')).toBe('uk');
    expect(moment.locale()).toBe('uk');

    expect(syncMomentLocale('zhs')).toBe('zh-cn');
    expect(syncMomentLocale('zht')).toBe('zh-tw');

    expect(syncMomentLocale('en')).toBe('en');
    expect(getDateFormat()).toBe(DATE_FORMAT);
  });

  it('resolves pagination, history loading, and masternodes keys in German', () => {
    let state = i18nReducer(undefined, loadTranslations({ de: deMessages }));
    state = i18nReducer(state, setLocale('de'));
    syncTranslationWithStore({ getState: () => ({ i18n: state }) });

    const keys = [
      'containers.blockChainPage.blockChainTable.paginationRange',
      'containers.blockChainPage.blockTxn.paginationRange',
      'containers.tokens.tokensPage.paginationRange',
      'containers.liquidity.liquidityPage.paginationRange',
      'containers.masterNodes.masterNodesList.paginationRange',
      'containers.wallet.walletPage.paginationRange',
      'containers.wallet.walletPage.walletPaginationRange',
      'containers.wallet.walletPage.txPaginationRange',
      'containers.wallet.walletTxns.paginationRange',
    ];

    for (const key of keys) {
      const rendered = I18n.t(key, { from: 1, to: 10, total: 42 });
      expect(rendered).toContain('von');
      expect(rendered).not.toContain(' of ');
      expect(rendered).not.toBe(key);
    }

    expect(I18n.t('components.pagination.first')).toBe('Erste');
    expect(I18n.t('components.pagination.previous')).toBe('Zurück');
    expect(I18n.t('components.pagination.next')).toBe('Weiter');
    expect(I18n.t('components.pagination.last')).toBe('Letzte');
    expect(I18n.t('containers.wallet.walletPage.loadingHistory')).toBe(
      'Transaktionsverlauf wird geladen...'
    );
    expect(I18n.t('containers.wallet.walletPage.loadingHistoryHint')).toContain(
      'Wallet-Adressen'
    );
  });
});
