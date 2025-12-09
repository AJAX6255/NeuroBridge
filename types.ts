export enum AppMode {
  HOME = 'HOME',
  LIVE_COMPANION = 'LIVE_COMPANION',
  ND_MONITOR = 'ND_MONITOR'
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export enum ConnectionStatus {
  DISCONNECTED = 'DISCONNECTED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  ERROR = 'ERROR'
}