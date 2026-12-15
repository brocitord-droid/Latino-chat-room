/** Marcos de multi-cámara: se ven alrededor del recuadro de la cámara de quien lo compró. */
export interface CameraFrame {
  id: string;
  name: string;
  image: number;
}

export const CAMERA_FRAMES: CameraFrame[] = [
  { id: 'cam-celestial', name: 'Cámara Celestial', image: require('../../assets/camframes/celestial.webp') },
  { id: 'cam-royal', name: 'Cámara Real Latino', image: require('../../assets/camframes/royal.webp') },
  { id: 'cam-gold-star', name: 'Cámara Estrella Dorada', image: require('../../assets/camframes/gold-star.webp') },
];

export const cameraFrameImage = (id: string | null | undefined): number | null =>
  (id ? CAMERA_FRAMES.find((f) => f.id === id)?.image : null) ?? null;

export const isCameraFrameRef = (refId: string): boolean => refId.startsWith('cam-');
