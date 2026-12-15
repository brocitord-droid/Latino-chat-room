import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Screen, TextField, showToast } from '@/components/ui';
import { toPublicUser } from '@/services/authService';
import { pickImage } from '@/services/deviceService';
import { publishMoment } from '@/services/socialService';
import { useApp } from '@/store/appStore';
import { colors, radius } from '@/theme';

export default function CreateMomentScreen() {
  const profile = useApp((s) => s.user);
  const [text, setText] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const publish = async () => {
    if (!profile || (!text.trim() && !image)) return;
    setLoading(true);
    try {
      await publishMoment({ author: toPublicUser(profile), text: text.trim(), localImageUri: image });
      showToast('¡Momento publicado! ✨', 'success');
      router.back();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo publicar', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen back title="Nuevo Momento" scroll>
      <TextField placeholder="¿Qué quieres compartir?" value={text} onChangeText={setText} multiline maxLength={500} />
      <Text style={styles.counter}>{text.length}/500</Text>
      {image ? (
        <View>
          <Image source={{ uri: image }} style={styles.image} />
          <Pressable style={styles.remove} onPress={() => setImage(null)} accessibilityLabel="Quitar foto">
            <Ionicons name="close" size={18} color="#fff" />
          </Pressable>
        </View>
      ) : (
        <Pressable
          style={styles.picker}
          onPress={async () => {
            const uri = await pickImage();
            if (uri) setImage(uri);
            else showToast('No se seleccionó imagen o falta permiso de fotos', 'info');
          }}
        >
          <Ionicons name="image" size={32} color={colors.goldLight} />
          <Text style={styles.pickerText}>Añadir foto</Text>
        </Pressable>
      )}
      <Button title="Publicar" icon="send" onPress={publish} loading={loading} disabled={!text.trim() && !image} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  counter: { color: colors.textMuted, fontSize: 11, textAlign: 'right' },
  image: { width: '100%', aspectRatio: 1, borderRadius: radius.lg },
  remove: { position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 16, padding: 6 },
  picker: {
    height: 160,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.glassGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pickerText: { color: colors.textSecondary, fontWeight: '700' },
});
