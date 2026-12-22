import { createContext, useContext } from 'react';

import { colors, darkColors, type Palette } from './colors';

/** Las salas en vivo fuerzan la paleta oscura (fondo de vídeo); el resto de la app sigue el modo elegido. */
const PaletteContext = createContext<Palette>(colors);
export const ForceDarkPalette = ({ children }: { children: React.ReactNode }) => <PaletteContext.Provider value={darkColors}>{children}</PaletteContext.Provider>;
export const usePalette = () => useContext(PaletteContext);
export const useIsDark = () => useContext(PaletteContext).text === darkColors.text;
