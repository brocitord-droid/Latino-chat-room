import { appAlert } from '@/components/ui/AppAlert';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { FlatList, Image, Platform, RefreshControl, StyleSheet, Text, View } from 'react-native';

import {
  Avatar,
  Button,
  CoinAmount,
  FadeIn,
  GlassView,
  PressableScale,
  Screen,
  Sheet,
  SkeletonList,
  TextField,
  showToast,
} from '@/components/ui';
import { FAMILY_CREATE_COST, FAMILY_FREE_RENAMES, FAMILY_RENAME_COST } from '@/constants/catalog';
import { useAsync } from '@/hooks/useAsync';
import { toPublicUser } from '@/services/authService';
import { pickImage } from '@/services/deviceService';
import { createFamily, fetchFamilies, joinFamily, leaveFamily, renameCost, updateFamily } from '@/services/socialService';
import { useApp } from '@/store/appStore';
import { colors, radius, typography } from '@/theme';
import type { Family } from '@/types';
import { formatNumber } from '@/utils';
import { Glyph } from '@/components/ui/Glyph';

const BADGES = ['🦁', '🐺', '🦅', '🐉', '🦄', '🌶️', '🔥', '💜'];

const confirmAction = (title: string, message: string, confirmText: string, onOk: () => void) => {
  if (Platform.OS === 'web') {
    onOk();
    return;
  }
  appAlert(title, message, [
    { text: 'Cancelar', style: 'cancel' },
    { text: confirmText, onPress: onOk },
  ]);
};

/** Foto de la familia o, si no tiene, su insignia emoji sobre un círculo. */
const FamilyPhoto = ({ family, uri, size = 56 }: { family?: Pick<Family, 'photoUrl' | 'badge'>; uri?: string | null; size?: number }) => {
  const source = uri ?? family?.photoUrl ?? null;
  return (
    <View style={[styles.photo, { width: size, height: size, borderRadius: size / 2 }]}>
      {source ? (
        <Image source={{ uri: source }} style={{ width: size, height: size }} />
      ) : (
        <Glyph e={family?.badge ?? '👥'} size={size * 0.52} />
      )}
      {source && family?.badge ? (
        <View style={styles.photoBadge}>
          <Glyph e={family.badge} size={size * 0.24} />
        </View>
      ) : null}
    </View>
  );
};

/** Selector de foto: muestra la elegida y permite cambiarla o quitarla. */
const PhotoPicker = ({ uri, fallback, onChange }: { uri: string | null; fallback: Pick<Family, 'photoUrl' | 'badge'>; onChange: (uri: string | null) => void }) => (
  <View style={styles.pickerRow}>
    <FamilyPhoto family={fallback} uri={uri} size={76} />
    <View style={{ flex: 1, gap: 6 }}>
      <Button
        small
        variant="purple"
        icon="image"
        title={uri || fallback.photoUrl ? 'Cambiar foto' : 'Elegir foto'}
        onPress={async () => {
          const picked = await pickImage();
          if (picked) onChange(picked);
          else showToast('No se eligió foto o falta el permiso de fotos.', 'info');
        }}
      />
      <Text style={typography.tiny}>Cambiar la foto es gratis.</Text>
    </View>
  </View>
);

export default function FamiliesScreen() {
  const profile = useApp((s) => s.user);
  const coins = useApp((s) => s.wallet.coins);
  const myFamilyId = useApp((s) => s.familyId);
  const families = useAsync(fetchFamilies, [myFamilyId]);

  // Crear
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [badge, setBadge] = useState(BADGES[0]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Editar (líder)
  const [editing, setEditing] = useState<Family | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editBadge, setEditBadge] = useState(BADGES[0]);
  const [editPhoto, setEditPhoto] = useState<string | null>(null);

  const resetCreate = () => {
    setName('');
    setDescription('');
    setBadge(BADGES[0]);
    setPhoto(null);
  };

  const create = () => {
    if (!profile) return;
    if (name.trim().length < 3) {
      showToast('El nombre debe tener al menos 3 caracteres.', 'error');
      return;
    }
    confirmAction('Crear familia', `Crear "${name.trim()}" cuesta ${FAMILY_CREATE_COST.toLocaleString()} monedas.`, 'Pagar y crear', async () => {
      setBusy(true);
      const result = await createFamily({ name, badge, description, leader: toPublicUser(profile), localPhotoUri: photo });
      setBusy(false);
      if (!result.ok) {
        showToast(result.error, 'error');
        return;
      }
      setCreating(false);
      resetCreate();
      showToast(`¡Familia "${result.family.name}" creada!`, 'success');
      void families.reload();
    });
  };

  const openEdit = (family: Family) => {
    setEditing(family);
    setEditName(family.name);
    setEditDescription(family.description);
    setEditBadge(family.badge);
    setEditPhoto(null);
  };

  const saveEdit = () => {
    if (!profile || !editing) return;
    const renaming = editName.trim() !== editing.name;
    const cost = renaming ? renameCost(editing) : 0;
    const run = async () => {
      setBusy(true);
      const result = await updateFamily(editing, { name: editName, description: editDescription, badge: editBadge, localPhotoUri: editPhoto }, profile.id);
      setBusy(false);
      if (!result.ok) {
        showToast(result.error, 'error');
        return;
      }
      setEditing(null);
      showToast(cost > 0 ? `Nombre cambiado (−${cost.toLocaleString()} monedas)` : 'Familia actualizada', 'success');
      void families.reload();
    };
    if (cost > 0) {
      confirmAction('Cambiar nombre', `Este cambio de nombre cuesta ${cost.toLocaleString()} monedas.`, 'Pagar', () => void run());
    } else {
      void run();
    }
  };

  const editRenaming = !!editing && editName.trim() !== editing.name;
  const editCost = editing && editRenaming ? renameCost(editing) : 0;

  return (
    <Screen
      back
      title="Familias"
      right={!myFamilyId ? <Button small title="Crear" icon="add" onPress={() => setCreating(true)} /> : undefined}
    >
      <FlatList
        data={families.data ?? []}
        keyExtractor={(f) => f.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={families.loading && !!families.data} onRefresh={families.reload} tintColor={colors.gold} />}
        ListEmptyComponent={families.loading ? <SkeletonList rows={4} /> : undefined}
        renderItem={({ item, index }) => {
          const mine = item.id === myFamilyId;
          const isLeader = item.leader.id === profile?.id;
          return (
            <FadeIn index={index}>
              <GlassView padded variant={mine ? 'gold' : 'default'} style={styles.card}>
                <View style={styles.row}>
                  <Text style={styles.rank}>#{index + 1}</Text>
                  <FamilyPhoto family={item} size={56} />
                  <View style={{ flex: 1 }}>
                    <Text style={typography.bodyBold} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={typography.caption}>
                      Nv. {item.level} · {item.memberCount}/{item.maxMembers} miembros · <Glyph e="🔥" /> {formatNumber(item.weeklyContribution)}
                    </Text>
                  </View>
                  {isLeader ? (
                    <PressableScale onPress={() => openEdit(item)} style={styles.editBtn} accessibilityRole="button" accessibilityLabel="Editar familia">
                      <Ionicons name="create-outline" size={18} color={colors.gold} />
                    </PressableScale>
                  ) : null}
                </View>
                {item.description ? <Text style={typography.caption}>{item.description}</Text> : null}
                <View style={styles.row}>
                  <Avatar uri={item.leader.avatarUrl} size={24} frameId={item.leader.frameId} />
                  <Text style={[typography.tiny, { flex: 1 }]}>Líder: {item.leader.displayName}</Text>
                  {mine ? (
                    <Button
                      small
                      variant="ghost"
                      title="Salir"
                      onPress={() =>
                        confirmAction('Salir de la familia', `¿Seguro que quieres salir de ${item.name}?`, 'Salir', () => {
                          if (profile) void leaveFamily(item.id, profile.id);
                        })
                      }
                    />
                  ) : (
                    <Button
                      small
                      title="Unirse"
                      disabled={!!myFamilyId || item.memberCount >= item.maxMembers}
                      onPress={() => profile && void joinFamily(item.id, profile.id).then(() => showToast(`Te uniste a ${item.name}`, 'success'))}
                    />
                  )}
                </View>
              </GlassView>
            </FadeIn>
          );
        }}
      />

      {/* ---------- Crear familia ---------- */}
      <Sheet visible={creating} onClose={() => setCreating(false)} title="Crear familia" maxHeight="90%" scroll>
        <View style={{ gap: 12 }}>
          <PhotoPicker uri={photo} fallback={{ photoUrl: null, badge }} onChange={setPhoto} />
          <TextField label="Nombre (3-20 caracteres)" value={name} onChangeText={setName} maxLength={20} />
          <TextField label="Descripción" value={description} onChangeText={setDescription} maxLength={120} multiline />
          <Text style={typography.caption}>Insignia</Text>
          <View style={styles.badges}>
            {BADGES.map((b) => (
              <PressableScale key={b} onPress={() => setBadge(b)} haptic="select" style={[styles.badgeOption, badge === b && styles.badgeActive]}>
                <Glyph e={b} size={28} />
              </PressableScale>
            ))}
          </View>
          <View style={styles.costRow}>
            <Text style={typography.caption}>Coste de creación</Text>
            <CoinAmount amount={FAMILY_CREATE_COST.toLocaleString()} />
          </View>
          <Text style={typography.tiny}>
            Tu saldo: {coins.toLocaleString()} <Glyph e="🪙" />. El primer cambio de nombre es gratis; después cada cambio cuesta {FAMILY_RENAME_COST.toLocaleString()} <Glyph e="🪙" />.
          </Text>
          <Button
            title={`Pagar ${FAMILY_CREATE_COST.toLocaleString()} monedas y crear`}
            onPress={create}
            loading={busy}
            disabled={coins < FAMILY_CREATE_COST || name.trim().length < 3}
          />
        </View>
      </Sheet>

      {/* ---------- Editar familia (líder) ---------- */}
      <Sheet visible={!!editing} onClose={() => setEditing(null)} title="Editar familia" maxHeight="90%" scroll>
        {editing ? (
          <View style={{ gap: 12 }}>
            <PhotoPicker uri={editPhoto} fallback={editing} onChange={setEditPhoto} />
            <TextField label="Nombre" value={editName} onChangeText={setEditName} maxLength={20} />
            <View style={styles.costRow}>
              <Text style={typography.caption}>
                {editing.nameChanges < FAMILY_FREE_RENAMES ? 'Primer cambio de nombre: gratis' : `Cambios de nombre hechos: ${editing.nameChanges}`}
              </Text>
              <Text style={[styles.costTag, editCost > 0 && { color: colors.gold }]}>
                {editRenaming ? (editCost > 0 ? `${editCost.toLocaleString()} monedas` : 'Gratis') : renameCost(editing) > 0 ? `Próximo: ${FAMILY_RENAME_COST.toLocaleString()} monedas` : 'Gratis'}
              </Text>
            </View>
            <TextField label="Descripción" value={editDescription} onChangeText={setEditDescription} maxLength={120} multiline />
            <View style={styles.badges}>
              {BADGES.map((b) => (
                <PressableScale key={b} onPress={() => setEditBadge(b)} haptic="select" style={[styles.badgeOption, editBadge === b && styles.badgeActive]}>
                  <Glyph e={b} size={28} />
                </PressableScale>
              ))}
            </View>
            <Button
              title={editCost > 0 ? `Guardar y pagar ${editCost.toLocaleString()} monedas` : 'Guardar cambios'}
              onPress={saveEdit}
              loading={busy}
              disabled={editCost > coins}
            />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12, paddingBottom: 60 },
  card: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rank: { color: colors.gold, fontWeight: '900', width: 28 },
  photo: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 2,
    borderColor: colors.glassGoldBorder,
  },
  photoBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    backgroundColor: 'rgba(11,6,20,0.85)',
    borderRadius: 12,
    paddingHorizontal: 2,
  },
  editBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(245,197,66,0.14)' },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 14, width: '100%' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badgeOption: { padding: 6, borderRadius: radius.md },
  badgeActive: { backgroundColor: 'rgba(245,197,66,0.25)' },
  costRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  costTag: { color: colors.success, fontWeight: '800', fontSize: 13 },
});
