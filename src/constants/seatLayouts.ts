/** Diseños de asientos para salas multi-audio (el anfitrión es siempre el asiento 1 / índice 0). */
export type SeatLayout = 'grid' | 'circle' | 'pyramid' | 'stage' | 'arc';
export type SeatShape = 'circle' | 'heart';

// Máximo 10 (15 en escenario) para que los asientos tengan espacio y los marcos de perfil no se encimen.
export const SEAT_LAYOUTS: { id: SeatLayout; label: string; icon: string; counts: number[] }[] = [
  { id: 'grid', label: 'Clásico', icon: 'grid', counts: [5, 10, 15, 20] },
  { id: 'circle', label: 'Círculo', icon: 'ellipse-outline', counts: [5, 10] },
  { id: 'pyramid', label: 'Pirámide', icon: 'triangle-outline', counts: [10] },
  { id: 'stage', label: 'Escenario', icon: 'easel-outline', counts: [10, 15] },
  { id: 'arc', label: 'Arco', icon: 'radio-outline', counts: [5, 10] },
];

export const SEAT_SHAPES: { id: SeatShape; label: string; icon: string }[] = [
  { id: 'circle', label: 'Redondos', icon: 'ellipse' },
  { id: 'heart', label: 'Corazones', icon: 'heart' },
];

export const layoutFits = (layout: SeatLayout, count: number) => SEAT_LAYOUTS.find((l) => l.id === layout)?.counts.includes(count) ?? false;

export interface LayoutResult {
  /** Centro de cada asiento (en px dentro del contenedor). */
  points: { x: number; y: number }[];
  /** Tamaño del avatar de los asientos normales y del anfitrión. */
  size: number;
  hostSize: number;
  height: number;
  /** Ancho máximo de cada asiento (para que los nombres no se encimen). */
  slot?: number;
}

/**
 * Calcula dónde va cada asiento para un ancho dado. `label` es el alto reservado para el nombre debajo.
 * Todos los diseños dejan el asiento 1 (anfitrión) destacado y más grande.
 */
// Distancia mínima entre centros = tamaño × FRAME (el marco de perfil sobresale del avatar).
const FRAME = 1.6;

export const computeLayout = (layout: SeatLayout, count: number, width: number, label = 16): LayoutResult => {
  const others = Math.max(0, count - 1);
  let size = Math.max(30, Math.min(52, Math.floor(width / 6.6)));
  const cx = width / 2;
  const pts: { x: number; y: number }[] = [];

  if (layout === 'circle') {
    const rx0 = width / 2 - size * 0.9;
    // Separación a lo largo del óvalo: si no alcanza, los asientos se achican.
    size = Math.max(30, Math.min(size, Math.floor((2 * Math.PI * rx0 * 0.95) / Math.max(others, 1) / FRAME)));
    const hostSize = Math.round(size * 1.35);
    const rx = width / 2 - size * 0.9;
    const ry = rx * 0.92;
    const cy = ry + size * 0.75 + 6;
    pts.push({ x: cx, y: cy });
    for (let k = 0; k < others; k += 1) {
      const a = -Math.PI / 2 + (2 * Math.PI * k) / others;
      pts.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
    }
    return { points: pts, size, hostSize, height: cy + ry + size * 0.75 + label + 12, slot: (2 * Math.PI * rx) / Math.max(others, 1) };
  }

  if (layout === 'pyramid' || layout === 'stage') {
    const plan: number[] = [];
    let left = others;
    let n = 2;
    while (left > 0) {
      const take = Math.min(layout === 'pyramid' ? n : 5, layout === 'pyramid' ? 4 : 5, left);
      plan.push(take);
      left -= take;
      n += 1;
    }
    const widest = Math.max(...plan, 1);
    const gap = width / widest;
    size = Math.max(30, Math.min(size, Math.floor(gap / FRAME)));
    const hostSize = Math.round(size * 1.35);
    const cellH = Math.round(size * 1.35) + label + 14;
    pts.push({ x: cx, y: hostSize * 0.6 + 4 });
    let y = hostSize * 1.2 + label + 28;
    let i = 0;
    plan.forEach((cnt) => {
      const startX = cx - (gap * (cnt - 1)) / 2;
      for (let k = 0; k < cnt && i < others; k += 1, i += 1) pts.push({ x: startX + k * gap, y: y + size * 0.6 });
      y += cellH;
    });
    return { points: pts, size, hostSize, height: y + 4, slot: gap };
  }

  if (layout === 'arc') {
    // Media luna por encima del anfitrión.
    const outer = width / 2 - size * 0.8;
    const from = Math.PI * 0.97;
    const to = Math.PI * 0.03;
    const step = others > 1 ? ((from - to) * outer) / (others - 1) : width;
    size = Math.max(30, Math.min(size, Math.floor(step / FRAME)));
    const hostSize = Math.round(size * 1.35);
    const r = width / 2 - size * 0.8;
    const ry = r * 1.05;
    const hostY = ry + size * 0.75 + 6;
    pts.push({ x: cx, y: hostY });
    for (let k = 0; k < others; k += 1) {
      const a = others === 1 ? Math.PI / 2 : from - ((from - to) * k) / (others - 1);
      pts.push({ x: cx + r * Math.cos(a), y: hostY - ry * Math.sin(a) });
    }
    return { points: pts, size, hostSize, height: hostY + hostSize * 0.7 + label + 12, slot: step };
  }

  // Clásico: 5 por fila (lo dibuja SeatGrid con su cuadrícula normal).
  return { points: [], size, hostSize: size, height: 0 };
};

/** Encoge un diseño (posiciones y tamaños) para que no pase de `maxH` y nunca tape el chat. */
export const fitLayout = (lay: LayoutResult, width: number, maxH: number): LayoutResult => {
  if (lay.height <= maxH) return lay;
  const k = maxH / lay.height;
  const cx = width / 2;
  return {
    points: lay.points.map((p) => ({ x: cx + (p.x - cx) * Math.max(k, 0.92), y: p.y * k })),
    size: Math.round(lay.size * k),
    hostSize: Math.round(lay.hostSize * k),
    height: maxH,
    slot: lay.slot,
  };
};
