import { Platform } from 'react-native';

type PipNative = {
  isSupported(): boolean;
  isActive(): boolean;
  setAspectRatio(w: number, h: number): void;
  setAutoEnter(enabled: boolean): void;
  enter(): boolean;
};

let native: PipNative | null = null;
if (Platform.OS === 'android') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    native = require('expo-modules-core').requireOptionalNativeModule('LcrPip') as PipNative | null;
  } catch {
    native = null;
  }
}

const safe = <T,>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

/** PiP (imagen en imagen) — solo Android; en iPhone y web no hace nada. */
export const Pip = {
  isSupported: (): boolean => safe(() => !!native?.isSupported(), false),
  isActive: (): boolean => safe(() => !!native?.isActive(), false),
  setAspectRatio: (w: number, h: number) => safe(() => native?.setAspectRatio(Math.round(w), Math.round(h)), undefined),
  setAutoEnter: (enabled: boolean) => safe(() => native?.setAutoEnter(enabled), undefined),
  enter: (): boolean => safe(() => !!native?.enter(), false),
};
