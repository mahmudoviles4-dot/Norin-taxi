import { CarId, MpChatMessage, MpConnectionStatus, RemotePlayerState } from './types';

export interface MultiplayerCallbacks {
  onStatusChange: (status: MpConnectionStatus, error?: string) => void;
  onRoomJoined: (code: string, selfId: string, players: RemotePlayerState[], chat: MpChatMessage[]) => void;
  onRoomLeft: () => void;
  onPlayerJoined: (player: RemotePlayerState) => void;
  onPlayerState: (player: RemotePlayerState) => void;
  onPlayerLeft: (id: string, name: string) => void;
  onChat: (message: MpChatMessage) => void;
  onError: (message: string) => void;
}

export interface LocalBroadcastState {
  name: string;
  carId: CarId;
  paintId: string;
  plateRegion: string;
  plateSeries: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  isWalking: boolean;
  crouching: boolean;
  headlights: boolean;
  braking: boolean;
  doorOpen: boolean;
}

function getWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private status: MpConnectionStatus = 'disconnected';
  private roomCode: string | null = null;
  private selfId: string | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private lastAction: { type: 'create_room' | 'join_room'; code?: string; player?: LocalBroadcastState } | null = null;
  private manualDisconnect = false;
  private callbacks: MultiplayerCallbacks;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public getStatus(): MpConnectionStatus {
    return this.status;
  }

  public getRoomCode(): string | null {
    return this.roomCode;
  }

  private setStatus(next: MpConnectionStatus, error?: string): void {
    this.status = next;
    this.callbacks.onStatusChange(next, error);
  }

  private connect(onOpenSend?: () => void): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      if (this.ws.readyState === WebSocket.OPEN && onOpenSend) onOpenSend();
      return;
    }

    this.manualDisconnect = false;
    this.setStatus(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    try {
      const ws = new WebSocket(getWsUrl());
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.setStatus('connected');
        if (onOpenSend) onOpenSend();
      };

      ws.onmessage = (evt) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(msg.type || '');
        if (type === 'welcome') {
          this.selfId = String(msg.id || '');
        } else if (type === 'room_joined') {
          this.roomCode = String(msg.code || '');
          this.selfId = String(msg.selfId || this.selfId || '');
          this.callbacks.onRoomJoined(
            this.roomCode,
            this.selfId,
            (msg.players as RemotePlayerState[]) || [],
            (msg.chat as MpChatMessage[]) || []
          );
        } else if (type === 'room_left') {
          this.roomCode = null;
          this.callbacks.onRoomLeft();
        } else if (type === 'player_joined' && msg.player) {
          this.callbacks.onPlayerJoined(msg.player as RemotePlayerState);
        } else if (type === 'player_state' && msg.player) {
          this.callbacks.onPlayerState(msg.player as RemotePlayerState);
        } else if (type === 'player_left') {
          this.callbacks.onPlayerLeft(String(msg.id || ''), String(msg.name || 'Driver'));
        } else if (type === 'chat' && msg.message) {
          this.callbacks.onChat(msg.message as MpChatMessage);
        } else if (type === 'error') {
          this.callbacks.onError(String(msg.message || 'Multiplayer error'));
        }
      };

      ws.onclose = () => {
        this.ws = null;
        if (!this.manualDisconnect && this.lastAction) {
          this.scheduleReconnect();
        } else {
          this.setStatus('disconnected');
        }
      };

      ws.onerror = () => {
        this.setStatus('error', 'Connection failed');
      };
    } catch {
      this.setStatus('error', 'WebSocket unavailable');
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    this.reconnectAttempts++;
    const delay = Math.min(8000, 1000 * Math.pow(1.6, this.reconnectAttempts));
    this.setStatus('reconnecting');
    this.reconnectTimer = window.setTimeout(() => {
      if (this.lastAction && this.lastAction.type === 'join_room' && this.lastAction.code) {
        const code = this.lastAction.code;
        const player = this.lastAction.player;
        this.connect(() => this.send({ type: 'join_room', code, player }));
      } else {
        this.connect();
      }
    }, delay);
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public createRoom(player: LocalBroadcastState): void {
    this.lastAction = { type: 'create_room', player };
    this.connect(() => this.send({ type: 'create_room', player }));
  }

  public joinRoom(code: string, player: LocalBroadcastState): void {
    const clean = code.trim().toUpperCase();
    this.lastAction = { type: 'join_room', code: clean, player };
    this.connect(() => this.send({ type: 'join_room', code: clean, player }));
  }

  public leaveRoom(): void {
    this.manualDisconnect = true;
    this.lastAction = null;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({ type: 'leave_room' });
      this.ws.close();
    }
    this.ws = null;
    this.roomCode = null;
    this.setStatus('disconnected');
    this.callbacks.onRoomLeft();
  }

  public sendState(state: LocalBroadcastState): void {
    if (!this.roomCode) return;
    if (this.lastAction) this.lastAction.player = state;
    this.send({ type: 'state', ...state });
  }

  public sendChat(text: string): void {
    if (!this.roomCode || !text.trim()) return;
    this.send({ type: 'chat', text: text.trim().slice(0, 140) });
  }

  public dispose(): void {
    this.manualDisconnect = true;
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
