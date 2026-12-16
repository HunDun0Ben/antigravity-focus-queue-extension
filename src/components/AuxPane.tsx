import { useState } from 'react';
import { X } from 'lucide-react';
import type { SimConversation } from '../simulator/types';

interface AuxPaneProps {
  conversation: SimConversation;
  onClose: () => void;
}

type AuxTab = 'diff' | 'artifact' | 'terminal';

export function AuxPane({ conversation, onClose }: AuxPaneProps) {
  const [tab, setTab] = useState<AuxTab>('diff');

  return (
    <section
      data-testid="aux-pane-split"
      aria-label="Auxiliary Pane"
      className="w-[380px] shrink-0 h-full flex flex-col border-l"
      style={{
        backgroundColor: 'var(--sidebar)',
        borderColor: 'var(--border)',
        color: 'var(--foreground)'
      }}
    >
      <div
        className="h-12 px-3 flex items-center justify-between gap-2 border-b shrink-0"
        style={{ borderColor: 'var(--border)' }}
      >
        <div
          className="inline-flex items-center gap-1 p-0.5 rounded-md"
          style={{ backgroundColor: 'var(--muted)' }}
        >
          {(['diff', 'artifact', 'terminal'] as const).map((t) => {
            const active = tab === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className="px-2.5 py-1 rounded text-xs font-medium capitalize cursor-pointer transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--card)' : 'transparent',
                  color: active ? 'var(--foreground)' : 'var(--muted-foreground)'
                }}
              >
                {t}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--muted)]"
          style={{ color: 'var(--muted-foreground)' }}
          aria-label="Close auxiliary pane"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 text-xs leading-relaxed">
        {tab === 'diff' && (
          <div className="space-y-3">
            <div style={{ color: 'var(--muted-foreground)' }}>
              {conversation.projectLabel} · 2 files changed
            </div>
            <pre
              className="p-3 rounded-lg border font-mono text-[11.5px] overflow-x-auto leading-5"
              style={{
                backgroundColor: 'var(--card)',
                borderColor: 'var(--border)'
              }}
            >
              <code>
                <span style={{ color: 'var(--muted-foreground)' }}>
                  @@ -42,6 +42,11 @@ export function attachStream()
                </span>
                {'\n'}
                <span>{'  const sink = createBufferedSink(id);'}</span>
                {'\n'}
                <span style={{ color: 'var(--error)' }}>
                  {'- return hub.subscribeDirect(id, sink);'}
                </span>
                {'\n'}
                <span style={{ color: 'var(--success)' }}>
                  {'+ const detach = multiplexer.attach(id, sink);'}
                </span>
                {'\n'}
                <span style={{ color: 'var(--success)' }}>
                  {'+ heartbeat.track(id, detach);'}
                </span>
                {'\n'}
                <span style={{ color: 'var(--success)' }}>{'+ return detach;'}</span>
              </code>
            </pre>
            <p className="m-0" style={{ color: 'var(--muted-foreground)' }}>
              Opening this Aux pane narrows right whitespace below 64px, shrinking the Focus Queue
              in-place horizontally into a 26px edge-docked vertical ear at the exact same vertical
              anchor.
            </p>
          </div>
        )}

        {tab === 'artifact' && (
          <div className="space-y-3">
            <h2 className="text-[13px] font-semibold m-0">Implementation Summary</h2>
            <p className="m-0" style={{ color: 'var(--muted-foreground)' }}>
              Conversation: {conversation.title}
            </p>
            <ul className="pl-4 space-y-1.5 m-0" style={{ color: 'var(--foreground)' }}>
              <li>Isolated stream fan-out to avoid redundant server polling.</li>
              <li>Added graceful teardown when browser tabs close or sleep.</li>
              <li>Verified zero memory growth across 8 concurrent cascades.</li>
            </ul>
          </div>
        )}

        {tab === 'terminal' && (
          <pre
            className="p-3 rounded-lg border font-mono text-[11.5px] overflow-x-auto leading-5 m-0"
            style={{
              backgroundColor: 'var(--card)',
              borderColor: 'var(--border)'
            }}
          >
            <code>{`$ pnpm test --filter ${conversation.projectLabel}\n✓ transport/multiplexer.spec.ts (14 tests) 82ms\n✓ transport/heartbeat.spec.ts (8 tests) 41ms\n✓ router/push-state.spec.ts (6 tests) 19ms\n\nTest Files  3 passed (3)\n     Tests  28 passed (28)`}</code>
          </pre>
        )}
      </div>
    </section>
  );
}
