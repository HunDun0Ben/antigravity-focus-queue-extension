export type CascadeStatus = 'IDLE' | 'RUNNING' | 'BUSY' | 'CANCELING' | 'UNSPECIFIED';
export type WaitingType = 'command' | 'file' | 'question' | 'permission' | 'interaction';
export type RequestNotifyMode = 'smart' | 'always' | 'off';
export type FontSizePreset = 'compact' | 'normal' | 'large';

export interface SimMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  codeBlock?: {
    language: string;
    content: string;
  };
  timestamp: string;
}

export interface SimPendingAction {
  type: WaitingType;
  label: string;
  detail: string;
  prompt: string;
  options?: string[];
}

export interface SimConversation {
  cascadeId: string;
  projectId: string;
  projectLabel: string;
  title: string;
  status: CascadeStatus;
  pendingAction: SimPendingAction | null;
  lastModifiedMs: number;
  lastUserViewMs: number;
  markedAsUnread: boolean;
  messages: SimMessage[];
}

export interface SimProject {
  id: string;
  name: string;
  path: string;
  defaultCollapsed?: boolean;
}

export interface NormalizedSummary {
  cascadeId: string;
  title: string;
  projectLabel: string;
  status: CascadeStatus;
  isPending: boolean;
  isRunning: boolean;
  waitingCount: number;
  waitingType: WaitingType | null;
  waitingLabel: string;
  waitingDetail: string;
  lastModifiedMs: number;
  lastUserViewMs: number;
  markedAsUnread: boolean;
}

export type VerticalAnchor = 'top' | 'middle' | 'lower';
export type RailMode = 'auto' | 'micro' | 'expanded';
export type EffectiveStage = 'strip' | 'micro' | 'ear' | 'hidden';

export interface FocusQueueSettings {
  notifyOnCompleted: boolean;
  requestNotifyMode: RequestNotifyMode;
  updateDocumentTitle: boolean;
  maxVisiblePerSection: number;
  unreadBootstrapHours: number;
  verticalAnchor: VerticalAnchor;
  railMode: RailMode;
  fontSize: FontSizePreset;
  manualCollapsed: boolean;
}

export interface SimulatedToast {
  id: string;
  cascadeId: string;
  kind: 'request' | 'completed';
  title: string;
  message: string;
  contextMessage: string;
  createdAt: number;
}
