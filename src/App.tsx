/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuxPane } from './components/AuxPane';
import { ConversationView } from './components/ConversationView';
import { ExtensionFilesModal } from './components/ExtensionFilesModal';
import { OsNotificationToast } from './components/OsNotificationToast';
import { Sidebar } from './components/Sidebar';
import { SimulatorControls, type ViewportPreset } from './components/SimulatorControls';
import {
  mountShadowFocusQueue,
  type FocusQueueController,
  type FocusQueueLayoutMetrics
} from './simulator/focusQueueMount';
import {
  createInitialConversations,
  EXTRA_STRESS_TEMPLATES,
  INITIAL_PROJECTS
} from './simulator/mockData';
import type {
  FocusQueueSettings,
  NormalizedSummary,
  SimConversation,
  SimulatedToast
} from './simulator/types';

const DEFAULT_SETTINGS: FocusQueueSettings = {
  notifyOnCompleted: true,
  requestNotifyMode: 'smart',
  updateDocumentTitle: true,
  maxVisiblePerSection: 3,
  unreadBootstrapHours: 2,
  verticalAnchor: 'middle',
  railMode: 'auto',
  fontSize: 'normal',
  manualCollapsed: false
};

function toNormalizedSummaries(conversations: SimConversation[]): NormalizedSummary[] {
  return conversations.map((c) => {
    const isPending = Boolean(c.pendingAction);
    const isRunning = !isPending && (c.status === 'RUNNING' || c.status === 'BUSY');
    return {
      cascadeId: c.cascadeId,
      title: c.title,
      projectLabel: c.projectLabel,
      status: c.status,
      isPending,
      isRunning,
      waitingCount: isPending ? 1 : 0,
      waitingType: c.pendingAction ? c.pendingAction.type : null,
      waitingLabel: c.pendingAction ? c.pendingAction.label : '',
      waitingDetail: c.pendingAction ? c.pendingAction.detail : '',
      lastModifiedMs: c.lastModifiedMs,
      lastUserViewMs: c.lastUserViewMs,
      markedAsUnread: c.markedAsUnread
    };
  });
}

function nowTimeString(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  const [viewportPreset, setViewportPreset] = useState<ViewportPreset>('wide');
  const [auxOpen, setAuxOpen] = useState(false);
  const [extensionModalOpen, setExtensionModalOpen] = useState(false);

  const [conversations, setConversations] = useState<SimConversation[]>(() =>
    createInitialConversations()
  );
  const [activeCascadeId, setActiveCascadeId] = useState<string>(
    '68fffb43-3736-4838-8f9d-207ee00356a1'
  );
  const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const p of INITIAL_PROJECTS) {
      initial[p.id] = Boolean(p.defaultCollapsed);
    }
    return initial;
  });

  const [settings, setSettings] = useState<FocusQueueSettings>(DEFAULT_SETTINGS);
  const [metrics, setMetrics] = useState<FocusQueueLayoutMetrics>({
    availableRightPx: 0,
    mode: 'strip'
  });
  const [docTitle, setDocTitle] = useState<string>('Antigravity — Web UI');
  const [toasts, setToasts] = useState<SimulatedToast[]>([]);
  const [windowWidth, setWindowWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1699
  );

  const stageRef = useRef<HTMLDivElement | null>(null);
  const queueCtrlRef = useRef<FocusQueueController | null>(null);
  const templateCursorRef = useRef(0);

  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const stageWidthPx =
    viewportPreset === 'wide'
      ? Math.max(1699, windowWidth)
      : viewportPreset === 'medium'
        ? 1512
        : 1180;
  const stageScale =
    windowWidth > 0 && windowWidth < stageWidthPx ? windowWidth / stageWidthPx : 1;

  // Sync authentic Antigravity theme classes on document.body & html
  useEffect(() => {
    const body = document.body;
    const html = document.documentElement;
    body.classList.add('theme-standalone');
    if (theme === 'dark') {
      body.classList.add('theme-dark', 'dark');
      body.classList.remove('theme-light');
      html.classList.add('dark');
    } else {
      body.classList.add('theme-light');
      body.classList.remove('theme-dark', 'dark');
      html.classList.remove('dark');
    }
  }, [theme]);

  const navigateToConversation = useCallback((cascadeId: string) => {
    setActiveCascadeId(cascadeId);
    setConversations((prev) =>
      prev.map((c) =>
        c.cascadeId === cascadeId
          ? { ...c, markedAsUnread: false, lastUserViewMs: Date.now() }
          : c
      )
    );
    // Clear any matching simulated OS toast
    setToasts((prev) => prev.filter((t) => t.cascadeId !== cascadeId));
    // Mirror TanStack Router zero-reload pushState
    try {
      const targetPath = `/c/${encodeURIComponent(cascadeId)}`;
      if (window.location.pathname !== targetPath) {
        const prev =
          window.history.state && typeof window.history.state === 'object'
            ? window.history.state
            : {};
        window.history.pushState(
          { ...prev, __TSR_index: (typeof prev.__TSR_index === 'number' ? prev.__TSR_index : 0) + 1 },
          '',
          targetPath
        );
      }
    } catch {
      // Ignore sandbox history restrictions if any
    }
  }, []);

  const pushSimulatedToast = useCallback(
    (evt: Omit<SimulatedToast, 'id' | 'createdAt'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => {
        const deduped = prev.filter(
          (t) => !(t.cascadeId === evt.cascadeId && t.kind === evt.kind)
        );
        return [{ ...evt, id, createdAt: Date.now() }, ...deduped].slice(0, 3);
      });
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 8000);
    },
    []
  );

  // Mount the real Shadow DOM Focus Queue once inside stageRef
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const ctrl = mountShadowFocusQueue({
      stageEl,
      initialSettings: DEFAULT_SETTINGS,
      onNavigate: (cid) => navigateToConversation(cid),
      onNotify: (evt) => pushSimulatedToast(evt),
      onSettingsChange: (patch) => setSettings((prev) => ({ ...prev, ...patch })),
      onMetricsChange: (m) => setMetrics(m),
      onTitleChange: (t) => setDocTitle(t)
    });
    queueCtrlRef.current = ctrl;
    return () => {
      ctrl.destroy();
      queueCtrlRef.current = null;
    };
  }, [navigateToConversation, pushSimulatedToast]);

  // Push normalized snapshots to Shadow DOM Focus Queue whenever state updates
  const normalizedSummaries = useMemo(
    () => toNormalizedSummaries(conversations),
    [conversations]
  );

  useEffect(() => {
    queueCtrlRef.current?.updateSnapshot(normalizedSummaries, activeCascadeId);
  }, [normalizedSummaries, activeCascadeId]);

  useEffect(() => {
    queueCtrlRef.current?.updateSettings(settings);
  }, [settings]);

  // Re-measure right whitespace when Aux pane, viewport preset, or scale changes
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      queueCtrlRef.current?.forceMeasure(stageScale);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [auxOpen, viewportPreset, stageScale, windowWidth]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.cascadeId === activeCascadeId) ?? conversations[0],
    [conversations, activeCascadeId]
  );

  const handleUpdateSettings = useCallback((patch: Partial<FocusQueueSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleProject = useCallback((projectId: string) => {
    setCollapsedProjects((prev) => ({ ...prev, [projectId]: !prev[projectId] }));
  }, []);

  const handleApprovePending = useCallback((cascadeId: string) => {
    const ts = nowTimeString();
    setConversations((prev) =>
      prev.map((c) => {
        if (c.cascadeId !== cascadeId) return c;
        return {
          ...c,
          status: 'RUNNING',
          pendingAction: null,
          lastModifiedMs: Date.now(),
          messages: [
            ...c.messages,
            {
              id: `m-${Date.now()}`,
              role: 'agent',
              text: 'Approval received. Executing requested step now...',
              timestamp: ts
            }
          ]
        };
      })
    );

    // Finish the approved run after 2.2s
    window.setTimeout(() => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.cascadeId !== cascadeId || c.status !== 'RUNNING') return c;
          return {
            ...c,
            status: 'IDLE',
            lastModifiedMs: Date.now(),
            markedAsUnread: true,
            messages: [
              ...c.messages,
              {
                id: `m-done-${Date.now()}`,
                role: 'agent',
                text: 'Step completed cleanly with exit code 0. Ready for review or next instruction.',
                timestamp: nowTimeString()
              }
            ]
          };
        })
      );
    }, 2200);
  }, []);

  const handleDenyPending = useCallback((cascadeId: string) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.cascadeId !== cascadeId) return c;
        return {
          ...c,
          status: 'IDLE',
          pendingAction: null,
          lastModifiedMs: Date.now(),
          messages: [
            ...c.messages,
            {
              id: `m-deny-${Date.now()}`,
              role: 'agent',
              text: 'Action declined by user. Standing by for alternative instructions.',
              timestamp: nowTimeString()
            }
          ]
        };
      })
    );
  }, []);

  const handleSendMessage = useCallback((cascadeId: string, text: string) => {
    const ts = nowTimeString();
    setConversations((prev) =>
      prev.map((c) => {
        if (c.cascadeId !== cascadeId) return c;
        return {
          ...c,
          status: 'RUNNING',
          pendingAction: null,
          lastModifiedMs: Date.now(),
          messages: [
            ...c.messages,
            {
              id: `u-${Date.now()}`,
              role: 'user',
              text,
              timestamp: ts
            }
          ]
        };
      })
    );

    window.setTimeout(() => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.cascadeId !== cascadeId || c.status !== 'RUNNING') return c;
          return {
            ...c,
            status: 'IDLE',
            lastModifiedMs: Date.now(),
            markedAsUnread: true,
            messages: [
              ...c.messages,
              {
                id: `a-${Date.now()}`,
                role: 'agent',
                text: 'Applied the requested update and verified typechecks pass with zero warnings.',
                timestamp: nowTimeString()
              }
            ]
          };
        })
      );
    }, 2800);
  }, []);

  const handleCreateConversation = useCallback(() => {
    const id = `conv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const newConv: SimConversation = {
      cascadeId: id,
      projectId: 'proj-hub',
      projectLabel: 'antigravity-hub',
      title: 'New agent session',
      status: 'IDLE',
      pendingAction: null,
      lastModifiedMs: Date.now(),
      lastUserViewMs: Date.now(),
      markedAsUnread: false,
      messages: [
        {
          id: `init-${id}`,
          role: 'agent',
          text: 'Ready. Describe a task below, or use the Simulator bar to trigger background agent approvals and completions.',
          timestamp: nowTimeString()
        }
      ]
    };
    setConversations((prev) => [newConv, ...prev]);
    navigateToConversation(id);
  }, [navigateToConversation]);

  // Trigger a Permission Request / Question on a background chat
  const handleTriggerRequest = useCallback(() => {
    setConversations((prev) => {
      // First look for an existing background conversation that isn't already pending
      const candidate = prev.find(
        (c) => c.cascadeId !== activeCascadeId && !c.pendingAction
      );
      const tpl =
        EXTRA_STRESS_TEMPLATES[templateCursorRef.current % EXTRA_STRESS_TEMPLATES.length];
      templateCursorRef.current += 1;

      if (candidate) {
        return prev.map((c) =>
          c.cascadeId === candidate.cascadeId
            ? {
                ...c,
                status: 'IDLE',
                lastModifiedMs: Date.now(),
                markedAsUnread: true,
                pendingAction: {
                  type: tpl.pendingType,
                  label: tpl.pendingLabel,
                  detail: tpl.pendingDetail,
                  prompt: tpl.pendingPrompt
                }
              }
            : c
        );
      }

      const newId = `req-${Date.now().toString(36)}-${templateCursorRef.current}`;
      const created: SimConversation = {
        cascadeId: newId,
        projectId: tpl.projectId,
        projectLabel: tpl.projectLabel,
        title: tpl.title,
        status: 'IDLE',
        pendingAction: {
          type: tpl.pendingType,
          label: tpl.pendingLabel,
          detail: tpl.pendingDetail,
          prompt: tpl.pendingPrompt
        },
        lastModifiedMs: Date.now(),
        lastUserViewMs: Date.now() - 600_000,
        markedAsUnread: true,
        messages: [
          {
            id: `u-${newId}`,
            role: 'user',
            text: `Investigate and resolve: ${tpl.title}`,
            timestamp: nowTimeString()
          },
          {
            id: `a-${newId}`,
            role: 'agent',
            text: `Prepared changes for ${tpl.projectLabel}. Waiting on your confirmation before continuing.`,
            timestamp: nowTimeString()
          }
        ]
      };
      return [...prev, created];
    });
  }, [activeCascadeId]);

  // Trigger a Task Completed transition (RUNNING -> IDLE) on a background chat
  const handleTriggerCompleted = useCallback(() => {
    setConversations((prev) => {
      const runningBg = prev.find(
        (c) =>
          c.cascadeId !== activeCascadeId &&
          !c.pendingAction &&
          (c.status === 'RUNNING' || c.status === 'BUSY')
      );

      if (runningBg) {
        return prev.map((c) =>
          c.cascadeId === runningBg.cascadeId
            ? {
                ...c,
                status: 'IDLE',
                lastModifiedMs: Date.now(),
                markedAsUnread: true,
                messages: [
                  ...c.messages,
                  {
                    id: `fin-${Date.now()}`,
                    role: 'agent',
                    text: 'Background run finished cleanly. All checks passed and diff is ready for review.',
                    timestamp: nowTimeString()
                  }
                ]
              }
            : c
        );
      }

      // If no background running chat exists, spin up one as RUNNING and complete it immediately on next tick
      const tpl =
        EXTRA_STRESS_TEMPLATES[templateCursorRef.current % EXTRA_STRESS_TEMPLATES.length];
      templateCursorRef.current += 1;
      const newId = `done-${Date.now().toString(36)}-${templateCursorRef.current}`;
      const started: SimConversation = {
        cascadeId: newId,
        projectId: tpl.projectId,
        projectLabel: tpl.projectLabel,
        title: tpl.title,
        status: 'RUNNING',
        pendingAction: null,
        lastModifiedMs: Date.now(),
        lastUserViewMs: Date.now() - 600_000,
        markedAsUnread: false,
        messages: [
          {
            id: `u-${newId}`,
            role: 'user',
            text: `Complete task: ${tpl.title}`,
            timestamp: nowTimeString()
          }
        ]
      };

      window.setTimeout(() => {
        setConversations((curr) =>
          curr.map((c) =>
            c.cascadeId === newId
              ? {
                  ...c,
                  status: 'IDLE',
                  lastModifiedMs: Date.now(),
                  markedAsUnread: true,
                  messages: [
                    ...c.messages,
                    {
                      id: `a-${newId}`,
                      role: 'agent',
                      text: 'Task finished cleanly in the background. Ready for your review.',
                      timestamp: nowTimeString()
                    }
                  ]
                }
              : c
          )
        );
      }, 220);

      return [...prev, started];
    });
  }, [activeCascadeId]);

  // Stress-test 8 concurrent agents (overflow +N collapse & append-only stability)
  const handleStress8 = useCallback(() => {
    const now = Date.now();
    const batchId = now.toString(36);
    const addedRunningIds: string[] = [];

    const newItems: SimConversation[] = EXTRA_STRESS_TEMPLATES.map((tpl, idx) => {
      const id = `stress-${batchId}-${idx}`;
      // 4 new pending requests, 2 immediately transitioning to completed, 2 staying running
      const isPending = idx < 4;
      const willComplete = idx >= 4 && idx < 6;
      if (willComplete) addedRunningIds.push(id);

      return {
        cascadeId: id,
        projectId: tpl.projectId,
        projectLabel: tpl.projectLabel,
        title: tpl.title,
        status: isPending ? 'IDLE' : 'RUNNING',
        pendingAction: isPending
          ? {
              type: tpl.pendingType,
              label: tpl.pendingLabel,
              detail: tpl.pendingDetail,
              prompt: tpl.pendingPrompt
            }
          : null,
        lastModifiedMs: now - (8 - idx) * 15_000,
        lastUserViewMs: now - 900_000,
        markedAsUnread: isPending,
        messages: [
          {
            id: `u-${id}`,
            role: 'user',
            text: `Execute background workflow: ${tpl.title}`,
            timestamp: nowTimeString()
          },
          {
            id: `a-${id}`,
            role: 'agent',
            text: isPending
              ? `Paused awaiting confirmation (${tpl.pendingLabel}).`
              : 'Executing automated verification suite in background...',
            timestamp: nowTimeString()
          }
        ]
      };
    });

    setConversations((prev) => [...prev, ...newItems]);

    // Transition the 2 running stress items to IDLE shortly after so Completed also tests +N overflow
    window.setTimeout(() => {
      setConversations((curr) =>
        curr.map((c) =>
          addedRunningIds.includes(c.cascadeId)
            ? {
                ...c,
                status: 'IDLE',
                lastModifiedMs: Date.now(),
                markedAsUnread: true,
                messages: [
                  ...c.messages,
                  {
                    id: `fin-${c.cascadeId}`,
                    role: 'agent',
                    text: 'Completed background run with all tests passing.',
                    timestamp: nowTimeString()
                  }
                ]
              }
            : c
        )
      );
    }, 350);
  }, []);

  const handleResetSim = useCallback(() => {
    queueCtrlRef.current?.resetState();
    setToasts([]);
    const fresh = createInitialConversations();
    setConversations(fresh);
    setActiveCascadeId(fresh[0].cascadeId);
    setAuxOpen(false);
    setViewportPreset('wide');
    setSettings(DEFAULT_SETTINGS);
  }, []);

  return (
    <div
      className="h-screen w-screen overflow-hidden flex justify-center relative"
      style={{
        backgroundColor:
          viewportPreset !== 'wide'
            ? theme === 'dark'
              ? '#0e0e10'
              : '#e8e8ec'
            : 'var(--background)'
      }}
    >
      {/* Simulated Antigravity Web UI Viewport (1699px Wide / 1512px Medium / 1180px Narrow) */}
      <div
        className="overflow-hidden h-full"
        style={{
          width: `${Math.round(stageWidthPx * stageScale)}px`
        }}
      >
        <div
          ref={stageRef}
          className="relative flex overflow-hidden"
          style={{
            width: `${stageWidthPx}px`,
            height: `${100 / stageScale}vh`,
            transform: stageScale < 1 ? `scale(${stageScale})` : 'none',
            transformOrigin: 'top left',
            boxShadow: viewportPreset !== 'wide' ? '0 0 0 1px var(--border)' : 'none',
            backgroundColor: 'var(--background)'
          }}
        >
          <Sidebar
            projects={INITIAL_PROJECTS}
            conversations={conversations}
            activeCascadeId={activeConversation.cascadeId}
            collapsedProjects={collapsedProjects}
            onToggleProject={handleToggleProject}
            onSelectConversation={navigateToConversation}
            onCreateConversation={handleCreateConversation}
          />

          <ConversationView
            conversation={activeConversation}
            auxOpen={auxOpen}
            onToggleAux={() => setAuxOpen((o) => !o)}
            onApprovePending={handleApprovePending}
            onDenyPending={handleDenyPending}
            onSendMessage={handleSendMessage}
          />

          {auxOpen && (
            <AuxPane conversation={activeConversation} onClose={() => setAuxOpen(false)} />
          )}
        </div>
      </div>

      {/* Simulated Cross-Platform OS Notification Toast */}
      <OsNotificationToast
        toasts={toasts}
        onClickToast={(toast) => {
          navigateToConversation(toast.cascadeId);
          setToasts((prev) => prev.filter((t) => t.id !== toast.id));
        }}
        onDismissToast={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      {/* Floating Simulator Control Bar */}
      <SimulatorControls
        theme={theme}
        viewportPreset={viewportPreset}
        auxOpen={auxOpen}
        metrics={metrics}
        documentTitle={docTitle}
        settings={settings}
        onTriggerRequest={handleTriggerRequest}
        onTriggerCompleted={handleTriggerCompleted}
        onTriggerStress8={handleStress8}
        onResetSim={handleResetSim}
        onToggleAux={() => setAuxOpen((o) => !o)}
        onCycleViewport={() =>
          setViewportPreset((m) =>
            m === 'wide' ? 'medium' : m === 'medium' ? 'narrow' : 'wide'
          )
        }
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onUpdateSettings={handleUpdateSettings}
        onOpenExtensionFiles={() => setExtensionModalOpen(true)}
      />

      {/* Standalone Extension File Inspector & ZIP Download */}
      <ExtensionFilesModal
        open={extensionModalOpen}
        onClose={() => setExtensionModalOpen(false)}
      />
    </div>
  );
}
