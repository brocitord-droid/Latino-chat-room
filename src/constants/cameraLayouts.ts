import type { CameraSlotCount } from '@/types';

/** Diseños multi-cámara: filas × columnas. */
export const CAMERA_LAYOUTS: { count: CameraSlotCount; rows: number; cols: number; label: string }[] = [
  { count: 4, rows: 1, cols: 4, label: '1×4' },
  { count: 8, rows: 2, cols: 4, label: '2×4' },
  { count: 12, rows: 3, cols: 4, label: '3×4' },
  { count: 15, rows: 3, cols: 5, label: '3×5' },
];

export const CAMERA_COUNTS: CameraSlotCount[] = CAMERA_LAYOUTS.map((l) => l.count);

export const cameraLayout = (count: number) => CAMERA_LAYOUTS.find((l) => l.count === count) ?? CAMERA_LAYOUTS[1];

/** Texto de una opción de espacios: "2×4" para cámaras, el número para audio. */
export const seatCountLabel = (mode: string, count: number): string =>
  mode === 'multi_camera' ? cameraLayout(count).label : String(count);

/** Diseños multi-cámara además de la cuadrícula: protagonista (anfitrión grande arriba) y mosaico (anfitrión 2×2). */
/** Live vertical: anfitrión + 2 invitados. */
export const VERTICAL_SEATS = 3;

export type CameraDesign = 'grid' | 'spotlight' | 'mosaic';

export const CAMERA_DESIGNS: { id: CameraDesign; label: string }[] = [
  { id: 'grid', label: 'Cuadrícula' },
  { id: 'spotlight', label: 'Protagonista' },
  { id: 'mosaic', label: 'Mosaico' },
];

export type Rect = { x: number; y: number; w: number; h: number };

/** Posición de cada cámara (el índice 0 es el anfitrión). Nunca pasa de `maxH` de alto. */
export const cameraRects = (design: CameraDesign, count: number, width: number, maxH: number): { rects: Rect[]; height: number } => {
  const pad = 8;
  const gap = 6;
  const inner = width - pad * 2;
  const others = Math.max(0, count - 1);
  const cols = count <= 4 ? 3 : count <= 8 ? 4 : 5;
  const tw = (inner - gap * (cols - 1)) / cols;
  const rects: Rect[] = [];

  if (design === 'spotlight') {
    const rows = Math.ceil(others / cols);
    let th = tw * 1.05;
    let hostH = Math.min(inner * 0.62, maxH * 0.5);
    const need = hostH + gap + rows * (th + gap);
    if (need > maxH) {
      const k = maxH / need;
      th *= k;
      hostH *= k;
    }
    rects.push({ x: pad, y: 0, w: inner, h: hostH });
    for (let i = 0; i < others; i += 1) {
      const r = Math.floor(i / cols);
      const inRow = Math.min(cols, others - r * cols);
      const c = i % cols;
      const rowW = inRow * tw + (inRow - 1) * gap;
      rects.push({ x: pad + (inner - rowW) / 2 + c * (tw + gap), y: hostH + gap + r * (th + gap), w: tw, h: th });
    }
    return { rects, height: hostH + gap + rows * (th + gap) };
  }

  if (design === 'mosaic') {
    let th = tw * 1.1;
    const cells: { r: number; c: number }[] = [];
    for (let r = 0; cells.length < others; r += 1) {
      for (let c = 0; c < cols && cells.length < others; c += 1) {
        if (r < 2 && c < 2) continue;
        cells.push({ r, c });
      }
    }
    const rows = Math.max(2, (cells[cells.length - 1]?.r ?? 1) + 1);
    if (rows * (th + gap) > maxH) th = maxH / rows - gap;
    rects.push({ x: pad, y: 0, w: tw * 2 + gap, h: th * 2 + gap });
    cells.forEach(({ r, c }) => rects.push({ x: pad + c * (tw + gap), y: r * (th + gap), w: tw, h: th }));
    return { rects, height: rows * (th + gap) };
  }

  return { rects: [], height: 0 };
};
