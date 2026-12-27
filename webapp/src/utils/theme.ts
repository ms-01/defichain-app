import {
  DARK_DISPLAY,
  LIGHT_DISPLAY,
  MATRIX_DISPLAY,
  MIDNIGHT_DISPLAY,
  SAME_AS_SYSTEM_DISPLAY,
  SIXTIES_DISPLAY,
  UNIX_DISPLAY,
} from '../constants';

export type ResolvedTheme =
  | 'light'
  | 'dark'
  | 'midnight'
  | 'sixties'
  | 'matrix'
  | 'unix';

export type BootstrapTheme = 'light' | 'dark';

export interface ThemeDescriptor {
  theme: ResolvedTheme;
  bsTheme: BootstrapTheme;
}

const THEME_MAP: Record<string, ThemeDescriptor> = {
  [LIGHT_DISPLAY]: { theme: 'light', bsTheme: 'light' },
  [DARK_DISPLAY]: { theme: 'dark', bsTheme: 'dark' },
  [MIDNIGHT_DISPLAY]: { theme: 'midnight', bsTheme: 'dark' },
  [SIXTIES_DISPLAY]: { theme: 'sixties', bsTheme: 'light' },
  [MATRIX_DISPLAY]: { theme: 'matrix', bsTheme: 'dark' },
  [UNIX_DISPLAY]: { theme: 'unix', bsTheme: 'dark' },
};

export function resolveThemeDescriptor(
  displayMode?: string,
  prefersDark: boolean = false
): ThemeDescriptor {
  if (displayMode && THEME_MAP[displayMode]) {
    return THEME_MAP[displayMode];
  }
  if (displayMode === SAME_AS_SYSTEM_DISPLAY || !displayMode) {
    return prefersDark
      ? { theme: 'dark', bsTheme: 'dark' }
      : { theme: 'light', bsTheme: 'light' };
  }
  return { theme: 'light', bsTheme: 'light' };
}

export function resolveThemeMode(
  displayMode?: string,
  prefersDark: boolean = false
): ResolvedTheme {
  return resolveThemeDescriptor(displayMode, prefersDark).theme;
}

export function applyTheme(descriptor: ThemeDescriptor | ResolvedTheme): void {
  if (typeof document === 'undefined' || !document.documentElement) {
    return;
  }
  const resolved: ThemeDescriptor =
    typeof descriptor === 'string'
      ? {
          theme: descriptor,
          bsTheme:
            descriptor === 'light' || descriptor === 'sixties'
              ? 'light'
              : 'dark',
        }
      : descriptor;
  document.documentElement.setAttribute('data-theme', resolved.theme);
  document.documentElement.setAttribute('data-bs-theme', resolved.bsTheme);
}
