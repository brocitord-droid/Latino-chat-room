import type { ImageSourcePropType } from 'react-native';

/**
 * Imágenes de regalos. Se resuelven por id para que el evento de regalo que viaja
 * por tiempo real siga siendo JSON puro (sin `require`).
 * Para añadir un regalo con imagen: pon el .webp en assets/gifts, regístralo aquí
 * y crea su entrada en GIFTS (catalog.ts) con hasImage: true.
 */
export const GIFT_IMAGES: Record<string, ImageSourcePropType> = {
  // + regalos del panel web (src/services/remoteCatalog.ts)
  rabano: require('../../assets/gifts/rabano.webp'),
  tomatazo: require('../../assets/gifts/tomatazo.webp'),
  'dona-arcoiris': require('../../assets/gifts/dona-arcoiris.webp'),
  berenjena: require('../../assets/gifts/berenjena.webp'),
  desayuno: require('../../assets/gifts/desayuno.webp'),
  pizza: require('../../assets/gifts/pizza.webp'),
  elote: require('../../assets/gifts/elote.webp'),
  'taco-supremo': require('../../assets/gifts/taco-supremo.webp'),
  sushi: require('../../assets/gifts/sushi.webp'),
  'wok-fideos': require('../../assets/gifts/wok-fideos.webp'),
  'audifonos-gatito': require('../../assets/gifts/audifonos-gatito.webp'),
  parrillada: require('../../assets/gifts/parrillada.webp'),
  flechazo: require('../../assets/gifts/flechazo.webp'),
  'trineo-navidad': require('../../assets/gifts/trineo-navidad.webp'),
};

export const giftImage = (giftId: string): ImageSourcePropType | null => GIFT_IMAGES[giftId] ?? null;
