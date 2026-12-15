import { useNetworkState } from 'expo-network';

export interface NetworkStatus {
  isOnline: boolean;
  type: string;
}

/** Estado de red del dispositivo (Wi-Fi / datos / sin conexión). */
export const useNetworkStatus = (): NetworkStatus => {
  const state = useNetworkState();
  return {
    isOnline: state.isConnected !== false && state.isInternetReachable !== false,
    type: state.type ?? 'UNKNOWN',
  };
};
