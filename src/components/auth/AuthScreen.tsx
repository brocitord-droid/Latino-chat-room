import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, GlassView, PressableScale, TextField, showToast } from '@/components/ui';
import { POLICY_SECTIONS, POLICY_UPDATED } from '@/constants/policy';
import { TEXTURES } from '@/constants/textures';
import {
  resetPassword,
  sendPhoneCode,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  verifyPhoneCode,
  type AuthResult,
} from '@/services/authService';
import { isMockBackend } from '@/services/supabase';
import { colors, radius } from '@/theme';

type Method = 'email' | 'phone';

/** Pantalla de registro e inicio de sesión: correo y contraseña, Google o número de teléfono. */
export const AuthScreen = () => {
  const [method, setMethod] = useState<Method>('email');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; info?: boolean } | null>(null);
  const [showPolicy, setShowPolicy] = useState(false);

  const run = async (key: string, fn: () => Promise<AuthResult | { ok: true; sent: true }>) => {
    setBusy(key);
    setNotice(null);
    try {
      const r = await fn();
      if (!r.ok) setNotice({ text: r.error, info: r.info });
      else if ('profile' in r) showToast(`¡Bienvenido, ${r.profile.displayName}! 💛`, 'success');
      return r;
    } catch {
      setNotice({ text: 'Algo salió mal. Inténtalo otra vez.' });
      return null;
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.root}>
      <Image source={TEXTURES.appBackground} style={StyleSheet.absoluteFill} contentFit="cover" />
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <Image source={require('../../../assets/logo-256.webp')} style={styles.logo} contentFit="cover" accessibilityLabel="Latino Live Chat Voz" />
            <Text style={styles.title}>{mode === 'signup' && method === 'email' ? 'Crea tu cuenta' : 'Bienvenido'}</Text>
            <Text style={styles.subtitle}>Entra para unirte a las salas, enviar regalos y jugar.</Text>
            {isMockBackend ? <Text style={styles.demo}>Modo demo: cualquier dato sirve para entrar.</Text> : null}

            <PressableScale
              style={styles.google}
              onPress={() => void run('google', signInWithGoogle)}
              disabled={!!busy}
              accessibilityRole="button"
              accessibilityLabel="Continuar con Google"
            >
              <Text style={styles.gLogo}>G</Text>
              <Text style={styles.googleText}>{busy === 'google' ? 'Abriendo Google…' : 'Continuar con Google'}</Text>
            </PressableScale>

            <View style={styles.orRow}>
              <View style={styles.line} />
              <Text style={styles.or}>o con</Text>
              <View style={styles.line} />
            </View>

            <GlassView style={styles.tabs} intensity={30} translucent>
              {(['email', 'phone'] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => {
                    setMethod(m);
                    setNotice(null);
                  }}
                  style={[styles.tab, method === m && styles.tabOn]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: method === m }}
                >
                  <Ionicons name={m === 'email' ? 'mail' : 'call'} size={15} color={method === m ? '#2A1A00' : colors.textSecondary} />
                  <Text style={[styles.tabText, method === m && styles.tabTextOn]}>{m === 'email' ? 'Correo' : 'Teléfono'}</Text>
                </Pressable>
              ))}
            </GlassView>

            <GlassView style={styles.card} intensity={40} translucent>
              {method === 'email' ? (
                <>
                  {mode === 'signup' ? (
                    <TextField style={styles.glassInput} label="Tu nombre" value={name} onChangeText={setName} maxLength={24} placeholder="Como te verán en las salas" />
                  ) : null}
                  <TextField
                    style={styles.glassInput}
                    label="Correo"
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    placeholder="tucorreo@ejemplo.com"
                  />
                  <View>
                    <TextField
                    style={styles.glassInput}
                      label="Contraseña"
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPw}
                      autoCapitalize="none"
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      placeholder="Mínimo 6 caracteres"
                    />
                    <Pressable style={styles.eye} onPress={() => setShowPw((v) => !v)} hitSlop={10} accessibilityLabel={showPw ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                      <Ionicons name={showPw ? 'eye-off' : 'eye'} size={20} color={colors.textMuted} />
                    </Pressable>
                  </View>
                  <Button
                    title={mode === 'signup' ? 'Crear cuenta' : 'Iniciar sesión'}
                    loading={busy === 'email'}
                    disabled={!!busy}
                    onPress={() =>
                      void run('email', () => (mode === 'signup' ? signUpWithEmail(name, email, password) : signInWithEmail(email, password)))
                    }
                  />
                  {mode === 'login' ? (
                    <Pressable onPress={() => void run('reset', () => resetPassword(email))} style={styles.linkBtn}>
                      <Text style={styles.link}>¿Olvidaste tu contraseña?</Text>
                    </Pressable>
                  ) : null}
                </>
              ) : (
                <>
                  <TextField
                    style={styles.glassInput}
                    label="Número de teléfono"
                    value={phone}
                    onChangeText={(t) => {
                      setPhone(t);
                      setCodeSent(false);
                    }}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    placeholder="+52 55 1234 5678"
                  />
                  {codeSent ? (
                    <TextField
                    style={styles.glassInput}
                      label="Código de 6 dígitos"
                      value={code}
                      onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                      keyboardType="number-pad"
                      autoComplete="sms-otp"
                      placeholder="123456"
                    />
                  ) : null}
                  <Button
                    title={codeSent ? 'Verificar y entrar' : 'Enviarme un código por SMS'}
                    loading={busy === 'phone'}
                    disabled={!!busy}
                    onPress={() =>
                      void (codeSent
                        ? run('phone', () => verifyPhoneCode(phone, isMockBackend && !code ? '123456' : code))
                        : run('phone', () => sendPhoneCode(phone)).then((r) => {
                            if (r && r.ok && 'sent' in r) {
                              setCodeSent(true);
                              setNotice({ text: isMockBackend ? 'Demo: escribe cualquier código de 6 dígitos.' : 'Te enviamos un SMS con el código.', info: true });
                            }
                          }))
                    }
                  />
                  {codeSent ? (
                    <Pressable onPress={() => void run('phone', () => sendPhoneCode(phone))} style={styles.linkBtn}>
                      <Text style={styles.link}>Reenviar código</Text>
                    </Pressable>
                  ) : null}
                </>
              )}
              {notice ? (
                <View style={[styles.notice, notice.info && styles.noticeInfo]}>
                  <Ionicons name={notice.info ? 'information-circle' : 'alert-circle'} size={16} color={notice.info ? colors.info : colors.danger} />
                  <Text style={styles.noticeText}>{notice.text}</Text>
                </View>
              ) : null}
            </GlassView>

            {method === 'email' ? (
              <Pressable
                onPress={() => {
                  setMode((m) => (m === 'login' ? 'signup' : 'login'));
                  setNotice(null);
                }}
                style={styles.switch}
              >
                <Text style={styles.switchText}>
                  {mode === 'login' ? '¿No tienes cuenta? ' : '¿Ya tienes cuenta? '}
                  <Text style={styles.link}>{mode === 'login' ? 'Regístrate' : 'Inicia sesión'}</Text>
                </Text>
              </Pressable>
            ) : null}
            <Text style={styles.legal}>
              Al continuar aceptas la{' '}
              <Text style={styles.legalLink} onPress={() => setShowPolicy(true)} accessibilityRole="link">
                Política de privacidad, seguridad y términos de uso
              </Text>
              . Debes tener 18 años o más.
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      <LinearGradient colors={['transparent', 'rgba(0,0,0,0.35)']} style={styles.bottomFade} pointerEvents="none" />
      <Modal visible={showPolicy} animationType="slide" onRequestClose={() => setShowPolicy(false)}>
        <View style={styles.policyRoot}>
          <View pointerEvents="none" style={styles.policyBgWrap}>
            <Image source={require("../../../assets/logo.png")} style={styles.policyBg} contentFit="contain" />
          </View>
          <SafeAreaView style={styles.flex}>
            <View style={styles.policyHead}>
              <Text style={styles.policyTitle}>Privacidad, seguridad y términos</Text>
              <Pressable onPress={() => setShowPolicy(false)} hitSlop={10} accessibilityLabel="Cerrar">
                <Ionicons name="close" size={26} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.policyBody}>
              <Text style={styles.policyDate}>Última actualización: {POLICY_UPDATED}</Text>
              {POLICY_SECTIONS.map((sec) => (
                <View key={sec.title} style={styles.policySec}>
                  <Text style={styles.policyH}>{sec.title}</Text>
                  {sec.body.map((b) => (
                    <Text key={b} style={styles.policyP}>
                      • {b}
                    </Text>
                  ))}
                </View>
              ))}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { padding: 22, paddingTop: 18, gap: 14, alignItems: 'stretch' },
  logo: { width: 132, height: 132, borderRadius: 30, alignSelf: 'center', borderWidth: 2, borderColor: colors.glassGoldBorder },
  title: { color: colors.text, fontSize: 26, fontWeight: '900', textAlign: 'center' },
  subtitle: { color: colors.textSecondary, fontSize: 14, textAlign: 'center', marginTop: -8 },
  demo: { color: colors.warning, fontSize: 12, textAlign: 'center' },
  google: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: radius.pill, paddingVertical: 13, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  gLogo: { fontSize: 18, fontWeight: '900', color: '#fff', backgroundColor: '#4285F4', width: 26, height: 26, borderRadius: 13, textAlign: 'center', lineHeight: 26, overflow: 'hidden' },
  googleText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.15)' },
  or: { color: colors.textMuted, fontSize: 12 },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: radius.pill },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: radius.pill },
  tabOn: { backgroundColor: 'rgba(245,197,66,0.85)' },
  tabText: { color: colors.textSecondary, fontWeight: '800' },
  tabTextOn: { color: '#2A1A00' },
  card: { gap: 12, padding: 16, borderRadius: radius.xl ?? radius.lg },
  glassInput: { backgroundColor: 'rgba(255,255,255,0.07)', borderColor: 'rgba(255,255,255,0.22)' },
  eye: { position: 'absolute', right: 12, bottom: 12 },
  linkBtn: { alignSelf: 'center', paddingVertical: 2 },
  link: { color: colors.goldLight, fontWeight: '800' },
  notice: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 10, borderRadius: radius.md, backgroundColor: 'rgba(239,68,68,0.14)' },
  noticeInfo: { backgroundColor: 'rgba(56,189,248,0.14)' },
  noticeText: { color: colors.text, fontSize: 13, flex: 1 },
  switch: { alignSelf: 'center', padding: 6 },
  switchText: { color: colors.textSecondary },
  legal: { color: colors.textMuted, fontSize: 11, textAlign: 'center' },
  legalLink: { color: colors.goldLight, fontWeight: '800', textDecorationLine: 'underline' },
  policyRoot: { flex: 1, backgroundColor: colors.background },
  policyBgWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  policyBg: { width: '92%', aspectRatio: 1, opacity: 0.12 },
  policyHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 54 },
  policyTitle: { color: colors.text, fontSize: 17, fontWeight: '900', flex: 1 },
  policyBody: { padding: 16, paddingBottom: 40, gap: 14, width: '100%', maxWidth: 720, alignSelf: 'center' },
  policyDate: { color: colors.textMuted, fontSize: 12 },
  policySec: { gap: 6 },
  policyH: { color: colors.goldLight, fontWeight: '800', fontSize: 15 },
  policyP: { color: colors.text, lineHeight: 20 },
  bottomFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 80 },
});
