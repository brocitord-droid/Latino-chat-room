import { useSyncExternalStore } from 'react';

export interface Store<S> {
  getState: () => S;
  setState: (updater: Partial<S> | ((state: S) => Partial<S>)) => void;
  subscribe: (listener: () => void) => () => void;
}

/** Store global mínimo basado en useSyncExternalStore (sin dependencias externas). */
export const createStore = <S extends object>(initial: S): Store<S> => {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    setState: (updater) => {
      const patch = typeof updater === 'function' ? updater(state) : updater;
      state = { ...state, ...patch };
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

export const useStore = <S extends object, T>(store: Store<S>, selector: (state: S) => T): T =>
  useSyncExternalStore(store.subscribe, () => selector(store.getState()), () => selector(store.getState()));
