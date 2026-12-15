/** Emisor de eventos tipado y sin dependencias. */
export class TypedEmitter<Events extends object> {
  private listeners: { [K in keyof Events]?: Set<(payload: Events[K]) => void> } = {};

  on<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): () => void {
    const set = (this.listeners[event] ??= new Set());
    set.add(listener);
    return () => {
      set.delete(listener);
    };
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    this.listeners[event]?.forEach((listener) => {
      try {
        listener(payload);
      } catch (error) {
        console.warn(`[emitter] error en listener de "${String(event)}"`, error);
      }
    });
  }

  removeAll(): void {
    this.listeners = {};
  }
}
