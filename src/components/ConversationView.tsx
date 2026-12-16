import { useState, type FormEvent } from 'react';
import {
  Check,
  FileCode2,
  HelpCircle,
  Lock,
  PanelRight,
  Send,
  ShieldAlert,
  Terminal,
  X
} from 'lucide-react';
import type { SimConversation } from '../simulator/types';

interface ConversationViewProps {
  conversation: SimConversation;
  auxOpen: boolean;
  onToggleAux: () => void;
  onApprovePending: (cascadeId: string, choice?: string) => void;
  onDenyPending: (cascadeId: string) => void;
  onSendMessage: (cascadeId: string, text: string) => void;
}

export function ConversationView({
  conversation,
  auxOpen,
  onToggleAux,
  onApprovePending,
  onDenyPending,
  onSendMessage
}: ConversationViewProps) {
  const [draft, setDraft] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(conversation.cascadeId, trimmed);
    setDraft('');
  };

  const pending = conversation.pendingAction;
  const isRunning = !pending && (conversation.status === 'RUNNING' || conversation.status === 'BUSY');

  const PendingIcon =
    pending?.type === 'command'
      ? Terminal
      : pending?.type === 'file'
        ? FileCode2
        : pending?.type === 'question'
          ? HelpCircle
          : pending?.type === 'permission'
            ? Lock
            : ShieldAlert;

  return (
    <main
      data-testid="conversation-view"
      className="flex-1 min-w-0 h-full flex flex-col relative"
      style={{
        backgroundColor: 'var(--background)',
        color: 'var(--foreground)'
      }}
    >
      {/* Top conversation breadcrumb bar */}
      <header
        className="h-12 px-5 flex items-center justify-between gap-4 border-b shrink-0"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="min-w-0 flex items-center gap-2 text-[13px]">
          <span
            className="whitespace-nowrap shrink-0"
            style={{ color: 'var(--muted-foreground)' }}
          >
            {conversation.projectLabel}
          </span>
          <span aria-hidden="true" style={{ color: 'var(--muted-foreground)', opacity: 0.5 }}>
            /
          </span>
          <h1 className="font-medium truncate m-0 text-[13px]">{conversation.title}</h1>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span
            className="text-[11.5px] font-mono hidden sm:inline whitespace-nowrap"
            style={{ color: 'var(--muted-foreground)' }}
          >
            /c/{conversation.cascadeId.slice(0, 8)}
          </span>
          <button
            type="button"
            onClick={onToggleAux}
            className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: auxOpen ? 'var(--muted)' : 'transparent',
              borderColor: 'var(--border)',
              color: 'var(--foreground)'
            }}
            aria-pressed={auxOpen}
            title="Toggle right Auxiliary Pane (Artifact / Diff / Terminal)"
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span>{auxOpen ? 'Hide Aux' : 'Aux Pane'}</span>
          </button>
        </div>
      </header>

      {/* Antigravity's native subtle left conversation-turn dots (~50% vertical) */}
      <div
        aria-hidden="true"
        className="hidden lg:flex flex-col items-center gap-2 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none opacity-45"
      >
        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--muted-foreground)' }} />
        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--muted-foreground)' }} />
        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--muted-foreground)' }} />
        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--foreground)' }} />
      </div>

      {/* Scrollable centered conversation column (real Antigravity width: max-width 960px) */}
      <div className="flex-1 overflow-y-auto px-5 py-6">
        <div className="w-full max-w-[960px] mx-auto space-y-6 pb-20">
          {conversation.messages.map((msg) => (
            <div key={msg.id} className="space-y-2">
              <div
                className="flex items-center gap-2 text-xs"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <span className="font-medium" style={{ color: 'var(--foreground)' }}>
                  {msg.role === 'user' ? 'You' : 'Agent'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{msg.timestamp}</span>
              </div>

              <div
                className="text-[14px] leading-relaxed"
                style={{
                  color: 'var(--foreground)',
                  padding: msg.role === 'user' ? '10px 14px' : '0',
                  borderRadius: msg.role === 'user' ? '8px' : '0',
                  backgroundColor: msg.role === 'user' ? 'var(--muted)' : 'transparent'
                }}
              >
                <p className="m-0 whitespace-pre-wrap">{msg.text}</p>
                {msg.codeBlock && (
                  <pre
                    className="mt-3 p-3.5 rounded-lg text-[12px] leading-relaxed overflow-x-auto border font-mono"
                    style={{
                      backgroundColor: 'var(--sidebar)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)'
                    }}
                  >
                    <code>{msg.codeBlock.content}</code>
                  </pre>
                )}
              </div>
            </div>
          ))}

          {/* Running state */}
          {isRunning && (
            <div
              className="px-4 py-3 rounded-lg border text-[13px] flex items-center justify-between"
              style={{
                backgroundColor: 'var(--card)',
                borderColor: 'var(--border)',
                color: 'var(--muted-foreground)'
              }}
            >
              <span>Agent is executing steps in the background...</span>
              <span className="text-xs font-mono tabular-nums" style={{ color: 'var(--primary)' }}>
                RUNNING
              </span>
            </div>
          )}

          {/* Interactive Pending Approval / Question Card */}
          {pending && (
            <div
              className="p-4 rounded-lg border space-y-3"
              style={{
                backgroundColor: 'var(--card)',
                borderColor: 'var(--border)'
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div
                  className="flex items-center gap-2 text-xs font-semibold"
                  style={{ color: 'var(--warning)' }}
                >
                  <PendingIcon className="w-4 h-4 shrink-0" />
                  <span>{pending.label}</span>
                </div>
                <span className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                  Waiting for response
                </span>
              </div>

              <p className="m-0 text-[13.5px] leading-snug">{pending.prompt}</p>

              {pending.detail && (
                <div
                  className="px-3 py-2 rounded-md text-xs font-mono overflow-x-auto border"
                  style={{
                    backgroundColor: 'var(--sidebar)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)'
                  }}
                >
                  {pending.detail}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onApprovePending(conversation.cascadeId)}
                  className="h-8 px-3.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--primary)',
                    color: '#ffffff'
                  }}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{pending.type === 'question' ? 'Confirm default' : 'Approve & Run'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDenyPending(conversation.cascadeId)}
                  className="h-8 px-3.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border cursor-pointer transition-colors hover:bg-[var(--muted)] whitespace-nowrap"
                  style={{
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)'
                  }}
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Decline</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Agent Input Box (exact data-testid measured by ResizeObserver) */}
      <div className="px-5 pb-5 pt-2 shrink-0">
        <form
          onSubmit={handleSubmit}
          data-testid="agent-input-box"
          className="w-full max-w-[960px] mx-auto rounded-xl border p-2.5 flex items-center gap-2"
          style={{
            backgroundColor: 'var(--card)',
            borderColor: 'var(--border)'
          }}
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask Antigravity to edit, run tests, or inspect diffs..."
            className="flex-1 bg-transparent border-none outline-none text-[13.5px] px-2 py-1"
            style={{ color: 'var(--foreground)' }}
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-opacity disabled:opacity-40 whitespace-nowrap shrink-0"
            style={{
              backgroundColor: 'var(--primary)',
              color: '#ffffff'
            }}
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </main>
  );
}
