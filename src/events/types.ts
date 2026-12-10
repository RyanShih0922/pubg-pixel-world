export type InternalEventType =
  | 'gift'
  | 'join'
  | 'chat'
  | 'activity'
  | 'inactivity'
  | 'system';

export interface InternalEvent {
  id: string;
  type: InternalEventType;
  viewerId?: string;
  username?: string;
  displayName?: string;
  payload?: Record<string, unknown>;
  timestamp: number;
  simulated?: boolean;
}
