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
