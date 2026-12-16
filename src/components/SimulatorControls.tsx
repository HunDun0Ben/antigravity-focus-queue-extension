import { useState } from 'react';
import {
  BellPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FolderArchive,
  Layers,
  Monitor,
  Moon,
  PanelRight,
  RotateCcw,
  SlidersHorizontal,
  Sun
} from 'lucide-react';
import type { FocusQueueLayoutMetrics } from '../simulator/focusQueueMount';
import type {
  FocusQueueSettings,
  FontSizePreset,
  RailMode,
  RequestNotifyMode,
  VerticalAnchor
} from '../simulator/types';

export type ViewportPreset = 'wide' | 'medium' | 'narrow';

interface SimulatorControlsProps {
  theme: 'light' | 'dark';
  viewportPreset: ViewportPreset;
  auxOpen: boolean;
  metrics: FocusQueueLayoutMetrics;
  documentTitle: string;
  settings: FocusQueueSettings;
  onTriggerRequest: () => void;
  onTriggerCompleted: () => void;
  onTriggerStress8: () => void;
  onResetSim: () => void;
  onToggleAux: () => void;
  onCycleViewport: () => void;
  onToggleTheme: () => void;
  onUpdateSettings: (patch: Partial<FocusQueueSettings>) => void;
  onOpenExtensionFiles: () => void;
}

export function SimulatorControls({
  theme,
  viewportPreset,
  auxOpen,
  metrics,
  documentTitle,
  settings,
  onTriggerRequest,
  onTriggerCompleted,
  onTriggerStress8,
  onResetSim,
  onToggleAux,
  onCycleViewport,
  onToggleTheme,
  onUpdateSettings,
  onOpenExtensionFiles
}: SimulatorControlsProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const stripWidthLabel =
    settings.fontSize === 'compact' ? '156px' : settings.fontSize === 'large' ? '188px' : '172px';
  const microWidthLabel =
    settings.fontSize === 'compact' ? '38px' : settings.fontSize === 'large' ? '42px' : '40px';

  const stageLabel =
    metrics.mode === 'strip'
      ? `Strip ${stripWidthLabel}`
      : metrics.mode === 'micro'
        ? `Micro ${microWidthLabel}`
        : metrics.mode === 'ear'
          ? 'Edge Ear 26px'
          : 'Idle';

  const viewportLabel =
    viewportPreset === 'wide' ? '1699px' : viewportPreset === 'medium' ? '1512px' : '1180px';

  return (
    <div className="fixed bottom-4 left-4 z-[60] flex flex-col items-start gap-2 max-w-[calc(100vw-32px)]">
      {/* Settings Popover (mirrors extension/popup.html) */}
      {settingsOpen && !collapsed && (
        <div
          className="w-[312px] rounded-xl border p-3.5 shadow-xl space-y-3 text-xs"
          style={{
            backgroundColor: 'var(--card)',
            borderColor: 'var(--border)',
            color: 'var(--foreground)'
          }}
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[12.5px]">Extension Popup Settings</span>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="text-[11px] cursor-pointer hover:underline"
              style={{ color: 'var(--muted-foreground)' }}
            >
              Done
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span>Rail mode</span>
            <select
              value={settings.railMode}
              onChange={(e) =>
                onUpdateSettings({
                  railMode: e.target.value as RailMode,
                  manualCollapsed: false
                })
              }
              className="rounded-md border px-2 py-1 text-xs outline-none"
              style={{
                backgroundColor: 'var(--sidebar)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)'
              }}
            >
              <option value="auto">Auto (3-Stage)</option>
              <option value="micro">Micro (Hover)</option>
              <option value="expanded">Expanded</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span>Vertical anchor</span>
            <select
              value={settings.verticalAnchor}
              onChange={(e) =>
                onUpdateSettings({ verticalAnchor: e.target.value as VerticalAnchor })
              }
              className="rounded-md border px-2 py-1 text-xs outline-none"
              style={{
                backgroundColor: 'var(--sidebar)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)'
              }}
            >
              <option value="top">Top (12vh)</option>
              <option value="middle">Middle (38vh)</option>
              <option value="lower">Lower (52vh)</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span>Font size</span>
            <select
              value={settings.fontSize}
              onChange={(e) =>
                onUpdateSettings({ fontSize: e.target.value as FontSizePreset })
              }
              className="rounded-md border px-2 py-1 text-xs outline-none"
              style={{
                backgroundColor: 'var(--sidebar)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)'
              }}
            >
              <option value="compact">Compact (13px)</option>
              <option value="normal">Normal (14px)</option>
              <option value="large">Large (15.5px)</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span>Max items per section</span>
            <select
              value={settings.maxVisiblePerSection}
              onChange={(e) =>
                onUpdateSettings({ maxVisiblePerSection: Number(e.target.value) || 3 })
              }
              className="rounded-md border px-2 py-1 text-xs outline-none tabular-nums"
              style={{
                backgroundColor: 'var(--sidebar)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)'
              }}
            >
              {[2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div className="h-px" style={{ backgroundColor: 'var(--border)' }} />

          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span>Notify on completed tasks</span>
            <input
              type="checkbox"
              checked={settings.notifyOnCompleted}
              onChange={(e) => onUpdateSettings({ notifyOnCompleted: e.target.checked })}
              className="accent-[var(--primary)] cursor-pointer"
            />
          </label>

          <div className="flex items-center justify-between gap-3">
            <span>Approval alerts</span>
            <select
              value={settings.requestNotifyMode}
              onChange={(e) =>
                onUpdateSettings({ requestNotifyMode: e.target.value as RequestNotifyMode })
              }
              className="rounded-md border px-2 py-1 text-xs outline-none"
              style={{
                backgroundColor: 'var(--sidebar)',
                borderColor: 'var(--border)',
                color: 'var(--foreground)'
              }}
            >
              <option value="smart">Smart</option>
              <option value="always">Always</option>
              <option value="off">Off</option>
            </select>
          </div>

          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span>Tab title badge</span>
            <input
              type="checkbox"
              checked={settings.updateDocumentTitle}
              onChange={(e) => onUpdateSettings({ updateDocumentTitle: e.target.checked })}
              className="accent-[var(--primary)] cursor-pointer"
            />
          </label>

          <div
            className="pt-2 border-t text-[11px] space-y-1"
            style={{
              borderColor: 'var(--border)',
              color: 'var(--muted-foreground)'
            }}
          >
            <div>Tab title preview</div>
            <div
              className="font-mono text-[11px] px-2 py-1 rounded truncate"
              style={{
                backgroundColor: 'var(--sidebar)',
                color: 'var(--foreground)'
              }}
              title={documentTitle}
            >
              {documentTitle}
            </div>
          </div>
        </div>
      )}

      {/* Main Simulator Dock */}
      <div
        className="rounded-xl border shadow-lg px-2.5 py-2 flex flex-wrap items-center gap-1.5"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--card) 96%, transparent)',
          borderColor: 'var(--border)',
          color: 'var(--foreground)',
          backdropFilter: 'blur(10px)'
        }}
      >
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="h-7 px-2 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--muted)] whitespace-nowrap shrink-0"
          title={collapsed ? 'Expand simulator controls' : 'Collapse simulator controls'}
        >
          <span>Simulator</span>
          {collapsed ? (
            <ChevronUp className="w-3.5 h-3.5 opacity-75" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 opacity-75" />
          )}
        </button>

        {!collapsed && (
          <>
            <div
              className="h-4 w-px mx-0.5 shrink-0"
              style={{ backgroundColor: 'var(--border)' }}
            />

            <button
              type="button"
              onClick={onTriggerRequest}
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--muted)] whitespace-nowrap shrink-0"
              title="Trigger a Permission Request / Question on a background chat"
            >
              <BellPlus className="w-3.5 h-3.5" style={{ color: 'var(--warning)' }} />
              <span>+ Request</span>
            </button>

            <button
              type="button"
              onClick={onTriggerCompleted}
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--muted)] whitespace-nowrap shrink-0"
              title="Complete a running background agent (RUNNING -> IDLE)"
            >
              <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--success)' }} />
              <span>+ Completed</span>
            </button>

            <button
              type="button"
              onClick={onTriggerStress8}
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--muted)] whitespace-nowrap shrink-0"
              title="Stress-test 8 concurrent agents (+N overflow & append-only stability)"
            >
              <Layers className="w-3.5 h-3.5 opacity-80" />
              <span>Stress 8</span>
            </button>

            <div
              className="h-4 w-px mx-0.5 shrink-0"
              style={{ backgroundColor: 'var(--border)' }}
            />

            <button
              type="button"
              onClick={onToggleAux}
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              style={{
                backgroundColor: auxOpen ? 'var(--muted)' : 'transparent'
              }}
              aria-pressed={auxOpen}
              title="Toggle right Aux pane (shrinks to 26px Edge Ear)"
            >
              <PanelRight className="w-3.5 h-3.5 opacity-80" />
              <span>Aux</span>
            </button>

            <button
              type="button"
              onClick={onCycleViewport}
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums"
              style={{
                backgroundColor: viewportPreset !== 'wide' ? 'var(--muted)' : 'transparent'
              }}
              title="Cycle simulated viewport width: 1699px (Wide) → 1512px (Micro) → 1180px (Ear)"
            >
              <Monitor className="w-3.5 h-3.5 opacity-80" />
              <span>{viewportLabel}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--muted)] whitespace-nowrap shrink-0"
              title="Switch Antigravity Light / Dark theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 opacity-80" />
              ) : (
                <Moon className="w-3.5 h-3.5 opacity-80" />
              )}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen((o) => !o)}
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              style={{
                backgroundColor: settingsOpen ? 'var(--muted)' : 'transparent'
              }}
              title="Open Extension Popup Settings (Rail Mode, Vertical Anchor, Notifications)"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 opacity-80" />
              <span>Settings</span>
            </button>

            <button
              type="button"
              onClick={onResetSim}
              className="h-7 w-7 rounded-md inline-flex items-center justify-center cursor-pointer hover:bg-[var(--muted)] shrink-0"
              style={{ color: 'var(--muted-foreground)' }}
              title="Reset simulator conversations"
              aria-label="Reset simulator"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <div
              className="h-4 w-px mx-0.5 shrink-0"
              style={{ backgroundColor: 'var(--border)' }}
            />

            <button
              type="button"
              onClick={onOpenExtensionFiles}
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
              style={{
                backgroundColor: 'var(--primary)',
                color: '#ffffff'
              }}
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>Extension Files</span>
            </button>

            <span
              className="text-[11px] font-mono tabular-nums pl-1.5 hidden xl:inline whitespace-nowrap"
              style={{ color: 'var(--muted-foreground)' }}
            >
              {metrics.availableRightPx}px · {stageLabel}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
