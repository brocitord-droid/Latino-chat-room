/** Diseños de asientos para salas multi-audio (el anfitrión es siempre el asiento 1 / índice 0). */
export type SeatLayout = 'grid' | 'circle' | 'pyramid' | 'stage' | 'arc';
export type SeatShape = 'circle' | 'heart';

export const SEAT_LAYOUTS: { id: SeatLayout; label: string; icon: string; counts: number[] }[] = [
  { id: 'grid', label: 'Clásico', icon: 'grid', counts: [5, 10, 15, 20] },
  { id: 'circle', label: 'Círculo', icon: 'ellipse-outline', counts: [5, 10, 15] },
  { id: 'pyramid', label: 'Pirámide', icon: 'triangle-outline', counts: [10, 15, 20] },
  { id: 'stage', label: 'Escenario', icon: 'easel-outline', counts: [10, 15, 20] },
  { id: 'arc', label: 'Arco', icon: 'radio-outline', counts: [5, 10, 15, 20] },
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
export const computeLayout = (layout: SeatLayout, count: number, width: number, label = 16): LayoutResult => {
  const others = Math.max(0, count - 1);
  const size = Math.max(30, Math.min(54, Math.floor(width / (count > 15 ? 7.4 : count > 10 ? 6.6 : 6))));
  const hostSize = Math.round(size * 1.35);
  const cellH = size + label + 8;
  const pts: { x: number; y: number }[] = [];
  const cx = width / 2;

  const rows = (counts: number[], top: number) => {
    let i = 0;
    counts.forEach((n, r) => {
      const gap = Math.min(width / Math.max(n, 1), size + 26);
      const startX = cx - (gap * (n - 1)) / 2;
      for (let k = 0; k < n && i < others; k += 1, i += 1) pts.push({ x: startX + k * gap, y: top + r * cellH + size / 2 });
    });
    return top + counts.length * cellH;
  };

  if (layout === 'circle') {
    const rx = width / 2 - size * 0.8;
    const ry = Math.min(rx * 0.9, rx);
    const cy = ry + size / 2 + 6;
    pts.push({ x: cx, y: cy });
    for (let k = 0; k < others; k += 1) {
      const a = -Math.PI / 2 + (2 * Math.PI * k) / others;
      pts.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
    }
    return { points: pts, size, hostSize, height: cy + ry + size / 2 + label + 10 };
  }

  if (layout === 'pyramid' || layout === 'stage') {
    pts.push({ x: cx, y: hostSize / 2 + 4 });
    const top = hostSize + label + 14;
    const plan: number[] = [];
    if (layout === 'pyramid') {
      let n = 2;
      let left = others;
      while (left > 0) {
        const take = Math.min(n, 5, left);
        plan.push(take);
        left -= take;
        n += 1;
      }
    } else {
      let left = others;
      while (left > 0) {
        const take = Math.min(5, left);
        plan.push(take);
        left -= take;
      }
    }
    const end = rows(plan, top);
    return { points: pts, size, hostSize, height: end + 4 };
  }

  if (layout === 'arc' && others > 9) {
    // 15 o 20 asientos: 2 o 3 filas curvas (más altas en el centro) sobre el anfitrión.
    const sz = Math.max(30, Math.min(46, Math.floor(width / 8.2)));
    const hs = Math.round(sz * 1.35);
    const plan = others <= 14 ? [7, others - 7] : [7, 6, others - 13];
    const rowH = sz + label + 28;
    const sag = sz * 0.55;
    let minGap = width;
    plan.forEach((n, r) => {
      const span = width * (0.94 - r * 0.12) - sz;
      const gap = n > 1 ? span / (n - 1) : 0;
      if (n > 1) minGap = Math.min(minGap, gap);
      const rowY = sag + sz / 2 + 4 + r * rowH;
      for (let k = 0; k < n; k += 1) {
        const u = n > 1 ? (2 * k) / (n - 1) - 1 : 0;
        pts.push({ x: cx - span / 2 + k * gap, y: rowY - sag * (1 - u * u) + sag });
      }
    });
    const lastRowY = sag + sz / 2 + 4 + (plan.length - 1) * rowH + sag;
    const hostY = lastRowY + rowH * 0.55 + hs / 2;
    pts.unshift({ x: cx, y: hostY });
    return { points: pts, size: sz, hostSize: hs, height: hostY + hs / 2 + label + 8, slot: minGap };
  }

  if (layout === 'arc') {
    // Media luna por encima del anfitrión. 1 anillo hasta 9 asientos; si no, 2 anillos repartidos según su tamaño.
    const sz = others > 9 ? Math.max(30, Math.min(50, Math.floor(width / 7.4))) : size;
    const hs = Math.round(sz * 1.35);
    const spacing = sz + label + 14;
    const outer = width / 2 - sz * 0.65;
    const radii = others > 9 ? [outer - spacing, outer] : [outer];
    const total = radii.reduce((a, r) => a + r, 0);
    const caps = radii.map((r) => Math.round((others * r) / total));
    caps[caps.length - 1] = others - caps.slice(0, -1).reduce((a, n) => a + n, 0);
    // El arco es un poco más alto que ancho para que el anillo interior no toque al anfitrión.
    const hostY = outer * 1.12 + sz / 2 + 6;
    pts.push({ x: cx, y: hostY });
    radii.forEach((r, ring) => {
      const n = caps[ring];
      const ry = r * 1.12;
      const inner = radii.length > 1 && ring === 0;
      const from = Math.PI * (inner ? 0.88 : 0.97);
      const to = Math.PI * (inner ? 0.12 : 0.03);
      for (let k = 0; k < n; k += 1) {
        const a = n === 1 ? Math.PI / 2 : from - ((from - to) * k) / (n - 1);
        pts.push({ x: cx + r * Math.cos(a), y: hostY - ry * Math.sin(a) });
      }
    });
    return { points: pts, size: sz, hostSize: hs, height: hostY + hs / 2 + label + 10 };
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
    points: lay.points.map((p) => ({ x: cx + (p.x - cx) * Math.max(k, 0.85), y: p.y * k })),
    size: Math.round(lay.size * k),
    hostSize: Math.round(lay.hostSize * k),
    height: maxH,
    slot: lay.slot,
  };
};
