import type React from 'react';
import { useRef, type ReactNode } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

import { measureSeat } from './seatPositions';

/** Envuelve un asiento y guarda su posición en pantalla (para que los dados nazcan encima). */
export const SeatAnchor = ({ index, style, children, onLayout }: { index: number; style?: StyleProp<ViewStyle>; children: ReactNode; onLayout?: (e: LayoutChangeEvent) => void }) => {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  return (
    <View
      ref={ref}
      style={style}
      onLayout={(e) => {
        onLayout?.(e);
        measureSeat(index, ref.current);
      }}
    >
      {children}
    </View>
  );
};
