import { Redirect } from 'expo-router';

/** Vuelta del inicio con Google: la sesión la completa el layout raíz; aquí solo volvemos al inicio. */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
