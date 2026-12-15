import { useEffect, useRef } from 'react';
import { Animated, Easing, Image } from 'react-native';

/** Logo redondo de la app, sin aro, con una animación suave: "respira" y se balancea un poco. */
export const AnimatedLogo = ({ size = 58 }: { size?: number }) => {
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [t]);

  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '3deg'] });

  return (
    <Animated.View style={{ transform: [{ scale }, { rotate }] }} accessibilityRole="image" accessibilityLabel="Latino Live Chat Voz">
      <Image source={require('../../assets/logo-256.webp')} style={{ width: size, height: size, borderRadius: size / 2 }} />
    </Animated.View>
  );
};
