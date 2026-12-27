import { describe, it, expect } from 'vitest';
import {
  applyTheme,
  resolveThemeDescriptor,
  resolveThemeMode,
} from '../theme';
import {
  DARK_DISPLAY,
  LIGHT_DISPLAY,
  MATRIX_DISPLAY,
  MIDNIGHT_DISPLAY,
  SAME_AS_SYSTEM_DISPLAY,
  SIXTIES_DISPLAY,
  UNIX_DISPLAY,
} from '../../constants';

describe('theme utilities', () => {
  it('resolves explicit light, dark, and custom themes with correct Bootstrap polarity', () => {
    expect(resolveThemeDescriptor(DARK_DISPLAY, false)).toEqual({
      theme: 'dark',
      bsTheme: 'dark',
    });
    expect(resolveThemeDescriptor(LIGHT_DISPLAY, true)).toEqual({
      theme: 'light',
      bsTheme: 'light',
    });
    expect(resolveThemeDescriptor(MIDNIGHT_DISPLAY, false)).toEqual({
      theme: 'midnight',
      bsTheme: 'dark',
    });
    expect(resolveThemeDescriptor(SIXTIES_DISPLAY, true)).toEqual({
      theme: 'sixties',
      bsTheme: 'light',
    });
    expect(resolveThemeDescriptor(MATRIX_DISPLAY, false)).toEqual({
      theme: 'matrix',
      bsTheme: 'dark',
    });
    expect(resolveThemeDescriptor(UNIX_DISPLAY, false)).toEqual({
      theme: 'unix',
      bsTheme: 'dark',
    });
  });

  it('follows system preference when mode is SAME_AS_SYSTEM or empty', () => {
    expect(resolveThemeMode(SAME_AS_SYSTEM_DISPLAY, true)).toBe('dark');
    expect(resolveThemeMode(SAME_AS_SYSTEM_DISPLAY, false)).toBe('light');
    expect(resolveThemeMode(undefined, true)).toBe('dark');
    expect(resolveThemeMode('', false)).toBe('light');
  });

  it('applies data-theme and data-bs-theme attributes on documentElement', () => {
    applyTheme(resolveThemeDescriptor(MATRIX_DISPLAY));
    expect(document.documentElement.getAttribute('data-theme')).toBe('matrix');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('dark');

    applyTheme(resolveThemeDescriptor(SIXTIES_DISPLAY));
    expect(document.documentElement.getAttribute('data-theme')).toBe('sixties');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('light');

    applyTheme('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('light');
  });
});
