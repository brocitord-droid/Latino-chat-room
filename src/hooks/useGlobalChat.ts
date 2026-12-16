import { useEffect, useRef, useState } from 'react';

import { GLOBAL_DEFAULT_PRICE, fetchGlobalMessages, fetchGlobalPrice, subscribeGlobal } from '@/services/globalChatService';
import type { ChatMessage } from '@/types';

/** Chat global: últimos mensajes, precio por mensaje y aviso de no leídos mientras ves el chat de la sala. */
export const useGlobalChat = (viewing: boolean) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [price, setPrice] = useState(GLOBAL_DEFAULT_PRICE);
  const [unread, setUnread] = useState(0);
  const viewingRef = useRef(viewing);
  viewingRef.current = viewing;

  useEffect(() => {
    let alive = true;
    void fetchGlobalMessages().then((m) => alive && setMessages(m));
    void fetchGlobalPrice().then((p) => alive && setPrice(p));
    const off = subscribeGlobal((m) => {
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m].slice(-60)));
      if (!viewingRef.current) setUnread((n) => n + 1);
    });
    return () => {
      alive = false;
      off();
    };
  }, []);

  useEffect(() => {
    if (viewing) setUnread(0);
  }, [viewing]);

  return { messages, price, unread };
};
