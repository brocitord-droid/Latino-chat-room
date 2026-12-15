import { useEffect, useState } from 'react';

import { rtcService, type RtcLocalState } from '@/services/rtcService';

export const useRtcState = (): RtcLocalState => {
  const [state, setState] = useState(rtcService.getState());
  useEffect(() => rtcService.subscribeState(setState), []);
  return state;
};
