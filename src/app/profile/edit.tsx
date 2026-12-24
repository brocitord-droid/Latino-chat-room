import { appAlert } from '@/components/ui/AppAlert';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Avatar, Button, Chip, GlassView, Screen, SectionTitle, TextField, showToast } from '@/components/ui';
import { MAX_COVERS } from '@/components/profile/ProfileCovers';
import { DISPLAY_ID_MAX, displayIdPrice, isValidDisplayId, shownId } from '@/constants/profileId';
import { changeDisplayId, saveProfile } from '@/services/authService';
import { pickImage } from '@/services/deviceService';
import { uploadImage } from '@/services/socialService';
import { useApp } from '@/store/appStore';
import { colors, radius, typography } from '@/theme';
import { formatNumber } from '@/utils';
import type { Gender } from '@/types';
import { Glyph } from '@/components/ui/Glyph';

export default function EditProfileScreen() {
  const user = useApp((s) => s.user);
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [country, setCountry] = useState(user?.country ?? 'MX');
  const [gender, setGender] = useState<Gender>(user?.gender ?? 'other');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [newId, setNewId] = useState('');
  const [idBusy, setIdBusy] = useState(false);
  const coins = useApp((s) => s.wallet.coins);
  const { width } = useWindowDimensions();
  if (!user) return null;
  const covers = user.coverUrls ?? [];
  const slot = (Math.min(width, 720) - 32 - 32 - 16) / 3;
  const isTeamFree = user.teamRole === 'owner' || user.teamRole === 'admin';
  const idClean = newId.trim().toUpperCase();
  const idPrice = isTeamFree ? 0 : displayIdPrice(Math.max(4, idClean.length));

  const addCover = async () => {
    const uri = await pickImage();
    if (!uri) return;
    setCoverBusy(true);
    try {
      const url = await uploadImage('avatars', uri, user.id);
      await saveProfile({ coverUrls: [...covers, url].slice(0, MAX_COVERS) });
      showToast('Foto de portada agregada', 'success');
    } catch {
      showToast('No se pudo subir la foto', 'error');
    } finally {
      setCoverBusy(false);
    }
  };
  const removeCover = (i: number) => void saveProfile({ coverUrls: covers.filter((_, k) => k !== i) });
  const firstCover = (i: number) => void saveProfile({ coverUrls: [covers[i], ...covers.filter((_, k) => k !== i)] });

  const buyId = async () => {
    setIdBusy(true);
    const r = await changeDisplayId(idClean);
    setIdBusy(false);
    if (!r.ok) return showToast(r.error, 'error');
    setNewId('');
    showToast(r.cost > 0 ? `¡Listo! Tu nuevo ID es ${idClean} (−${formatNumber(r.cost)} monedas)` : `¡Listo! Tu nuevo ID es ${idClean}`, 'success');
  };
  const confirmBuy = () => {
    if (!isValidDisplayId(idClean)) return showToast('El ID debe tener de 4 a 10 letras o números, sin espacios.', 'error');
    const msg = idPrice > 0 ? `Cambiar tu ID a ${idClean} cuesta ${formatNumber(idPrice)} monedas.` : `Cambiar tu ID a ${idClean} es gratis para el equipo.`;
    if (Platform.OS === 'web') return void buyId();
    appAlert('Cambiar ID', msg, [
      { text: 'Cancelar', style: 'cancel' },
      { text: idPrice > 0 ? 'Pagar y cambiar' : 'Cambiar', onPress: () => void buyId() },
    ]);
  };

  const save = async () => {
    if (displayName.trim().length < 2) {
      showToast('El nombre debe tener al menos 2 caracteres', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveProfile({ displayName: displayName.trim(), bio: bio.trim(), country: country.toUpperCase().slice(0, 2), gender });
      showToast('Perfil actualizado', 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al guardar', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen back title="Editar perfil" scroll>
      <SectionTitle title={`Fotos de portada (${covers.length}/${MAX_COVERS})`} />
      <GlassView padded style={{ gap: 10 }}>
        <View style={styles.covers}>
          {Array.from({ length: MAX_COVERS }).map((_, i) => {
            const url = covers[i];
            if (url)
              return (
                <View key={url + i} style={[styles.cover, { width: slot, height: slot * 1.35 }]}>
                  <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  {i === 0 ? (
                    <View style={styles.mainTag}>
                      <Text style={styles.mainText}>Principal</Text>
                    </View>
                  ) : (
                    <Pressable onPress={() => firstCover(i)} style={styles.mainTagOff} accessibilityLabel={`Poner la foto ${i + 1} como principal`}>
                      <Text style={styles.mainText}>Principal</Text>
                    </Pressable>
                  )}
                  <Pressable onPress={() => removeCover(i)} style={styles.remove} accessibilityLabel={`Quitar foto de portada ${i + 1}`}>
                    <Ionicons name="close" size={16} color="#fff" />
                  </Pressable>
                </View>
              );
            return (
              <Pressable
                key={`empty${i}`}
                onPress={() => void addCover()}
                disabled={coverBusy || i !== covers.length}
                style={[styles.cover, styles.coverEmpty, { width: slot, height: slot * 1.35, opacity: i === covers.length ? 1 : 0.4 }]}
                accessibilityRole="button"
                accessibilityLabel="Agregar foto de portada"
              >
                <Ionicons name={coverBusy && i === covers.length ? 'cloud-upload' : 'add'} size={28} color={colors.goldLight} />
                <Text style={styles.addText}>{coverBusy && i === covers.length ? 'Subiendo…' : 'Agregar'}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={typography.tiny}>Se ven arriba de tu perfil y se pasan deslizando. La primera es la principal.</Text>
      </GlassView>

      <SectionTitle title="Datos del perfil" />
      <GlassView padded style={{ gap: 12 }}>
        <Pressable
          style={styles.avatarRow}
          disabled={uploading}
          onPress={async () => {
            const uri = await pickImage();
            if (!uri) return;
            setUploading(true);
            try {
              const url = await uploadImage('avatars', uri, user.id);
              await saveProfile({ avatarUrl: url });
              showToast('Foto actualizada', 'success');
            } catch {
              showToast('No se pudo subir la foto', 'error');
            } finally {
              setUploading(false);
            }
          }}
          accessibilityRole="button"
          accessibilityLabel="Cambiar foto de perfil"
        >
          <Avatar uri={user.avatarUrl} size={64} frameId={user.frameId} />
          <Text style={styles.change}>{uploading ? 'Subiendo…' : 'Cambiar foto'}</Text>
        </Pressable>
        <TextField label="Nombre" value={displayName} onChangeText={setDisplayName} maxLength={24} />
        <TextField label="Biografía" value={bio} onChangeText={setBio} maxLength={140} multiline />
        <TextField label="País (código ISO, ej. MX, CO, US)" value={country} onChangeText={setCountry} maxLength={2} autoCapitalize="characters" />
        <View style={styles.row}>
          {(['female', 'male', 'other'] as Gender[]).map((g) => (
            <Chip key={g} label={g === 'female' ? 'Mujer' : g === 'male' ? 'Hombre' : 'Otro'} active={gender === g} onPress={() => setGender(g)} />
          ))}
        </View>
        <Button title="Guardar" onPress={() => void save()} loading={saving} />
      </GlassView>

      <SectionTitle title="ID de la cuenta" />
      <GlassView padded style={{ gap: 10 }}>
        <View style={styles.idNow}>
          <Text style={typography.caption}>Tu ID actual</Text>
          <Text style={styles.idText}>{shownId(user)}</Text>
        </View>
        <TextField
          label="Nuevo ID (4 a 10 letras o números)"
          value={newId}
          onChangeText={(t) => setNewId(t.replace(/[^A-Za-z0-9]/g, '').slice(0, DISPLAY_ID_MAX))}
          autoCapitalize="characters"
          maxLength={DISPLAY_ID_MAX}
        />
        <View style={styles.prices}>
          {[
            ['4 caracteres', 50000],
            ['5 caracteres', 20000],
            ['6 a 10', 5000],
          ].map(([l, p]) => (
            <View key={String(l)} style={styles.price}>
              <Text style={styles.priceLabel}>{l}</Text>
              <Text style={styles.priceValue}><Glyph e="🪙" /> {formatNumber(Number(p))}</Text>
            </View>
          ))}
        </View>
        <Button
          title={isValidDisplayId(idClean) ? (idPrice > 0 ? `Cambiar ID · ${formatNumber(idPrice)} monedas` : 'Cambiar ID · Gratis') : 'Cambiar ID'}
          disabled={!isValidDisplayId(idClean) || (idPrice > coins)}
          loading={idBusy}
          onPress={confirmBuy}
        />
        <Text style={typography.tiny}>
          {isTeamFree ? 'Como parte del equipo, cambiar tu ID es gratis.' : `Tienes ${formatNumber(coins)} monedas. El cobro se hace al confirmar y no se devuelve.`}
        </Text>
      </GlassView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  change: { color: colors.gold, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  covers: { flexDirection: 'row', gap: 8 },
  cover: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface },
  coverEmpty: { alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.glassGoldBorder, backgroundColor: 'rgba(245,197,66,0.06)' },
  addText: { color: colors.goldLight, fontWeight: '700', fontSize: 12 },
  remove: { position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  mainTag: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: colors.gold },
  mainTagOff: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
  mainText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  idNow: { alignItems: 'center', paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.glassGoldBorder, backgroundColor: 'rgba(245,197,66,0.08)' },
  idText: { color: colors.goldLight, fontSize: 24, fontWeight: '900', letterSpacing: 3 },
  prices: { flexDirection: 'row', gap: 6 },
  price: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.06)' },
  priceLabel: { color: colors.textSecondary, fontSize: 11, fontWeight: '700' },
  priceValue: { color: colors.gold, fontSize: 12.5, fontWeight: '800' },
});
