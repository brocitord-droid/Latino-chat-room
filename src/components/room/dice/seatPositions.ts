/** Posición en pantalla (coordenadas de ventana) del centro de cada asiento, para que los dados nazcan encima. */
export type SeatRect = { x: number; y: number; w: number; h: number };

const rects = new Map<number, SeatRect>();

export const setSeatRect = (index: number, r: SeatRect) => {
  rects.set(index, r);
};

export const getSeatRect = (index: number): SeatRect | undefined => rects.get(index);

export const clearSeatRects = () => rects.clear();

type Measurable = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;

/** Mide una vista y guarda el centro de su asiento. Llamar desde onLayout. */
export const measureSeat = (index: number, node: Measurable) => {
  if (!node) return;
  // Se espera un cuadro para que el layout ya esté aplicado.
  requestAnimationFrame(() =>
    node.measureInWindow((x, y, w, h) => {
      if (w > 0 && h > 0) setSeatRect(index, { x: x + w / 2, y: y + h / 2, w, h });
    }),
  );
};
