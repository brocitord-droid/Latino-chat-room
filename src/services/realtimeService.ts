import type { RealtimeChannel } from '@supabase/supabase-js';

import { GIFTS } from '@/constants/catalog';
import type { PresenceMember, PublicUser, RoomEvent, RoomEventHandler } from '@/types';
import { pick, uid } from '@/utils';
import { TypedEmitter } from '@/utils/emitter';

import { BOT_CHAT_LINES, MOCK_USERS } from './mockData';
import { supabase } from './supabase';

const BOT_REPLY_LINES = ['¡Jaja, totalmente! 😂', '¡Bienvenido! 💜', 'Sí, de acuerdo contigo 👍', '¿En serio? Cuéntame más 👀', '¡Qué buena onda! ✨', 'Jajaja me encanta 🔥'];

export type ChannelStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface RoomChannel {
  connect(me: PublicUser): Promise<void>;
  send(event: RoomEvent): Promise<void>;
  onEvent(handler: RoomEventHandler): () => void;
  onPresence(handler: (members: PresenceMember[]) => void): () => void;
  onStatus(handler: (status: ChannelStatus) => void): () => void;
  disconnect(): Promise<void>;
}

type ChannelEvents = {
  event: RoomEvent;
  presence: PresenceMember[];
  status: ChannelStatus;
};

// ======================================================================
// Supabase Realtime (broadcast + presence)
// ======================================================================

class SupabaseRoomChannel implements RoomChannel {
  private channel: RealtimeChannel | null = null;
  private emitter = new TypedEmitter<ChannelEvents>();

  constructor(private readonly roomId: string) {}

  async connect(me: PublicUser): Promise<void> {
    if (!supabase) throw new Error('Supabase no configurado');
    this.emitter.emit('status', 'connecting');
    const channel = supabase.channel(`room:${this.roomId}`, {
      config: { broadcast: { self: true, ack: false }, presence: { key: me.id } },
    });

    channel.on('broadcast', { event: 'room_event' }, ({ payload }) => {
      this.emitter.emit('event', payload as RoomEvent);
    });

    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState<PresenceMember>();
      const members = Object.values(state)
        .map((entries) => entries[0])
        .filter((m): m is typeof m & PresenceMember => Boolean(m?.user));
      this.emitter.emit('presence', members.map((m) => ({ user: m.user, onlineAt: m.onlineAt })));
    });

    await new Promise<void>((resolve) => {
      let resolved = false;
      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          this.emitter.emit('status', 'connected');
          await channel.track({ user: me, onlineAt: Date.now() });
          if (!resolved) {
            resolved = true;
            resolve();
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this.emitter.emit('status', 'reconnecting');
          if (!resolved) {
            resolved = true;
            resolve();
          }
        } else if (status === 'CLOSED') {
          this.emitter.emit('status', 'disconnected');
        }
      });
    });
    this.channel = channel;
  }

  async send(event: RoomEvent): Promise<void> {
    if (!this.channel) return;
    await this.channel.send({ type: 'broadcast', event: 'room_event', payload: event });
  }

  onEvent(handler: RoomEventHandler): () => void {
    return this.emitter.on('event', handler);
  }

  onPresence(handler: (members: PresenceMember[]) => void): () => void {
    return this.emitter.on('presence', handler);
  }

  onStatus(handler: (status: ChannelStatus) => void): () => void {
    return this.emitter.on('status', handler);
  }

  async disconnect(): Promise<void> {
    if (this.channel) {
      await this.channel.untrack();
      await supabase?.removeChannel(this.channel);
    }
    this.channel = null;
    this.emitter.emit('status', 'disconnected');
    this.emitter.removeAll();
  }
}

// ======================================================================
// Mock: bus en memoria + simulador de usuarios (bots)
// ======================================================================

const mockBuses = new Map<string, TypedEmitter<ChannelEvents>>();

class MockRoomChannel implements RoomChannel {
  private bus: TypedEmitter<ChannelEvents>;
  private local = new TypedEmitter<ChannelEvents>();
  private unsubscribers: (() => void)[] = [];
  private botTimer: ReturnType<typeof setInterval> | null = null;
  private members: PresenceMember[] = [];
  private me: PublicUser | null = null;

  constructor(private readonly roomId: string, private readonly hostId: string) {
    this.bus = mockBuses.get(roomId) ?? new TypedEmitter<ChannelEvents>();
    mockBuses.set(roomId, this.bus);
  }

  async connect(me: PublicUser): Promise<void> {
    this.me = me;
    this.local.emit('status', 'connecting');
    await new Promise((r) => setTimeout(r, 300));
    this.unsubscribers.push(this.bus.on('event', (e) => this.local.emit('event', e)));
    this.members = [
      { user: me, onlineAt: Date.now() },
      ...MOCK_USERS.filter((u) => u.id !== me.id).slice(0, 12).map((user, i) => ({ user, onlineAt: Date.now() - i * 60_000 })),
    ];
    this.local.emit('status', 'connected');
    this.local.emit('presence', this.members);
    this.startBots();
  }

  async send(event: RoomEvent): Promise<void> {
    // Simula la latencia de red y el "eco" de broadcast.self.
    setTimeout(() => this.bus.emit('event', event), 60);
    // Demo: cuando se abre una mesa de juego, otros usuarios de la sala se unen solos (dejando un lugar para ti).
    if (event.type === 'game' && event.state.table?.status === 'lobby' && event.state.table.players.length === 0) {
      const t = event.state.table;
      const bots = this.members.filter((m) => m.user.id !== this.me?.id).map((m) => m.user).slice(0, t.maxPlayers - 1);
      bots.forEach((user, k) =>
        setTimeout(() => this.bus.emit('event', { type: 'game_join', sessionId: t.sessionId, user }), 1400 * (k + 1)),
      );
    }
    // Demo: a veces alguien de la sala responde a lo que escribes.
    if (event.type === 'chat' && event.message.user?.id === this.me?.id && Math.random() < 0.6) {
      const bots = this.members.filter((m) => m.user.id !== this.me?.id).map((m) => m.user);
      if (!bots.length) return;
      const bot = pick(bots);
      const original = event.message;
      setTimeout(() => {
        this.bus.emit('event', {
          type: 'chat',
          message: {
            id: uid('msg'),
            roomId: this.roomId,
            kind: 'text',
            user: bot,
            text: pick(BOT_REPLY_LINES),
            language: 'es',
            createdAt: Date.now(),
            replyTo: { id: original.id, userId: original.user?.id ?? null, userName: original.user?.displayName ?? '', text: original.text.slice(0, 120) },
          },
        });
      }, 1800);
    }
  }

  onEvent(handler: RoomEventHandler): () => void {
    return this.local.on('event', handler);
  }

  onPresence(handler: (members: PresenceMember[]) => void): () => void {
    return this.local.on('presence', handler);
  }

  onStatus(handler: (status: ChannelStatus) => void): () => void {
    return this.local.on('status', handler);
  }

  async disconnect(): Promise<void> {
    if (this.botTimer) clearInterval(this.botTimer);
    this.botTimer = null;
    this.unsubscribers.forEach((u) => u());
    this.unsubscribers = [];
    this.local.emit('status', 'disconnected');
    this.local.removeAll();
  }

  private startBots(): void {
    let tick = 0;
    this.botTimer = setInterval(() => {
      tick += 1;
      const bots = this.members.filter((m) => m.user.id !== this.me?.id).map((m) => m.user);
      if (bots.length === 0) return;
      const bot = pick(bots);

      if (tick % 3 === 0) {
        void this.send({
          type: 'chat',
          message: {
            id: uid('msg'),
            roomId: this.roomId,
            kind: 'text',
            user: bot,
            text: pick(BOT_CHAT_LINES),
            language: 'es',
            createdAt: Date.now(),
          },
        });
      }

      if (tick % 11 === 0) {
        const gift = pick(GIFTS.filter((g) => g.price <= 999));
        const host = MOCK_USERS.find((u) => u.id === this.hostId);
        void this.send({
          type: 'gift',
          gift: {
            id: uid('gift'),
            roomId: this.roomId,
            gift,
            count: pick([1, 1, 1, 10, 66]),
            sender: bot,
            receiverId: this.hostId,
            receiverName: host?.displayName ?? 'Anfitrión',
            createdAt: Date.now(),
          },
        });
      }

      if (tick % 17 === 0) {
        const newcomer = pick(MOCK_USERS.filter((u) => !this.members.some((m) => m.user.id === u.id)).concat(bot));
        if (!this.members.some((m) => m.user.id === newcomer.id)) {
          this.members = [...this.members, { user: newcomer, onlineAt: Date.now() }];
          this.local.emit('presence', this.members);
        }
        void this.send({ type: 'member_join', user: newcomer, entranceEffectId: pick(['none', 'golden-car', 'fireworks', 'none']) });
      }
    }, 1500);
  }
}

export const createRoomChannel = (roomId: string, hostId: string): RoomChannel =>
  supabase ? new SupabaseRoomChannel(roomId) : new MockRoomChannel(roomId, hostId);
