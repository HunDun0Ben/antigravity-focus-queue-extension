/**
 * Simulator Shadow DOM Focus Queue Runtime (focusQueueMount.ts)
 *
 * Mirrors extension/content.js 1:1 inside a genuine Shadow DOM root:
 *   - Configurable Font Size presets (Compact / Normal default / Large)
 *   - 3-stage hybrid layout (Borderless margin strip / Micro icon-dot rail / Edge-docked vertical ear)
 *   - Hides redundant top counter row when queue has only 1 item (hover collapse button on the single row)
 *   - Crisp lock icon for URL & general permissions
 */

import type {
  EffectiveStage,
  FocusQueueSettings,
  FontSizePreset,
  NormalizedSummary
} from './types';

const MEDIUM_MIN_RIGHT_PX = 64;
const HOVER_CLOSE_DELAY_MS = 180;
const TITLE_PREFIX_RE = /^\[(?:!\d+(?:\s*·\s*✓\d+)?|✓\d+)\]\s*/;

const FONT_PRESETS: Record<
  FontSizePreset,
  {
    rowFont: string;
    rowHeight: string;
    metaFont: string;
    tipTitle: string;
    tipMeta: string;
    earFont: string;
    stripWidth: string;
    drawerWidth: string;
    microWidth: string;
    iconSize: number;
    microIconSize: number;
    wideMinRightPx: number;
  }
> = {
  compact: {
    rowFont: '13px',
    rowHeight: '28px',
    metaFont: '11.5px',
    tipTitle: '13.5px',
    tipMeta: '12px',
    earFont: '11.5px',
    stripWidth: '156px',
    drawerWidth: '172px',
    microWidth: '38px',
    iconSize: 12,
    microIconSize: 13,
    wideMinRightPx: 188
  },
  normal: {
    rowFont: '14px',
    rowHeight: '31px',
    metaFont: '12.5px',
    tipTitle: '14.5px',
    tipMeta: '12.5px',
    earFont: '12px',
    stripWidth: '172px',
    drawerWidth: '188px',
    microWidth: '40px',
    iconSize: 13,
    microIconSize: 14,
    wideMinRightPx: 204
  },
  large: {
    rowFont: '15.5px',
    rowHeight: '34px',
    metaFont: '13px',
    tipTitle: '16px',
    tipMeta: '13px',
    earFont: '12.5px',
    stripWidth: '188px',
    drawerWidth: '204px',
    microWidth: '42px',
    iconSize: 14,
    microIconSize: 15,
    wideMinRightPx: 220
  }
};

const THEME_FALLBACKS = {
  light: {
    '--background': '#FFFFFF',
    '--foreground': '#0A0A0C',
    '--card': '#FFFFFF',
    '--card-border': 'rgb(10 10 12 / 0.08)',
    '--sidebar': '#F7F7F8',
    '--border': 'rgb(10 10 12 / 0.08)',
    '--muted': '#F2F2F5',
    '--muted-foreground': '#71717A',
    '--primary': '#2F75C3',
    '--warning': '#ac830b',
    '--success': '#58983f',
    '--error': '#c93b3b'
  },
  dark: {
    '--background': '#191919',
    '--foreground': '#cccccc',
    '--card': '#1f1f1f',
    '--card-border': '#262626',
    '--sidebar': '#141414',
    '--border': '#262626',
    '--muted': '#242424',
    '--muted-foreground': '#8a8a8a',
    '--primary': '#007acc',
    '--warning': '#e8975f',
    '--success': '#7aae66',
    '--error': '#e06c75'
  }
} as const;

const CSS_TOKEN_NAMES = Object.keys(THEME_FALLBACKS.light) as Array<
  keyof typeof THEME_FALLBACKS.light
>;

export interface FocusQueueNotificationEvent {
  cascadeId: string;
  kind: 'request' | 'completed';
  title: string;
  message: string;
  contextMessage: string;
}

export interface FocusQueueLayoutMetrics {
  availableRightPx: number;
  mode: EffectiveStage;
}

export interface FocusQueueController {
  updateSnapshot: (summaries: NormalizedSummary[], activeCascadeId: string | null) => void;
  updateSettings: (next: FocusQueueSettings) => void;
  forceMeasure: (scale?: number) => void;
  resetState: () => void;
  destroy: () => void;
}

export interface FocusQueueMountOptions {
  stageEl: HTMLElement;
  initialSettings: FocusQueueSettings;
  onNavigate: (cascadeId: string) => void;
  onNotify: (event: FocusQueueNotificationEvent) => void;
  onSettingsChange: (patch: Partial<FocusQueueSettings>) => void;
  onMetricsChange?: (metrics: FocusQueueLayoutMetrics) => void;
  onTitleChange?: (title: string) => void;
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatRelativeTime(ms: number): string {
  if (!ms || ms <= 0) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

function getTypeIconSvg(type: string | null, size = 13): string {
  switch (type) {
    case 'command':
      return `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 5 7 8 4 11"></polyline><line x1="8.5" y1="11" x2="12.5" y2="11"></line></svg>`;
    case 'file':
      return `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2H4.5A1.5 1.5 0 0 0 3 3.5v9A1.5 1.5 0 0 0 4.5 14h7a1.5 1.5 0 0 0 1.5-1.5V5.5L9.5 2Z"></path><polyline points="9.5 2 9.5 5.5 13 5.5"></polyline></svg>`;
    case 'question':
      return `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6"></circle><path d="M6.4 6.2a1.7 1.7 0 0 1 3.3.55c0 1.15-1.7 1.45-1.7 2.4"></path><circle cx="8" cy="11.5" r="0.65" fill="currentColor" stroke="none"></circle></svg>`;
    case 'permission':
    case 'url':
      return `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5"></rect><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"></path></svg>`;
    default:
      return `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6"></circle><line x1="8" y1="5" x2="8" y2="8.5"></line><circle cx="8" cy="11.2" r="0.65" fill="currentColor" stroke="none"></circle></svg>`;
  }
}

export function mountShadowFocusQueue(options: FocusQueueMountOptions): FocusQueueController {
  let settings: FocusQueueSettings = { ...options.initialSettings };
  let hasBootstrapped = false;
  let recordsById = new Map<string, NormalizedSummary>();
  let prevStateById = new Map<
    string,
    { isRunning: boolean; isPending: boolean; status: string }
  >();
  let requestOrder: string[] = [];
  let completedOrder: string[] = [];
  const expandedSections: Record<'requests' | 'completed', boolean> = {
    requests: false,
    completed: false
  };

  let drawerHoverOpen = false;
  let drawerPinnedOpen = false;
  let hoverLeaveTimer: number | null = null;

  let currentCascadeId: string | null = null;
  let availableRightPx = 0;
  let convRightInsetPx = 0;
  let stageScale = 1;
  let lastEffectiveStage: 'strip' | 'micro' | 'ear' = 'strip';
  const cleanBaseTitle = 'Antigravity — Web UI';

  const getFontPreset = () => FONT_PRESETS[settings.fontSize] || FONT_PRESETS.normal;

  const getVerticalAnchorTopCss = () => {
    switch (settings.verticalAnchor) {
      case 'top':
        return 'clamp(72px, 12%, 140px)';
      case 'lower':
        return 'clamp(340px, 52%, 560px)';
      case 'middle':
      default:
        return 'clamp(240px, 38%, 420px)';
    }
  };

  const getEffectiveStage = (): 'strip' | 'micro' | 'ear' => {
    if (settings.manualCollapsed || availableRightPx < MEDIUM_MIN_RIGHT_PX) {
      return 'ear';
    }
    if (settings.railMode === 'micro') {
      return 'micro';
    }
    if (settings.railMode === 'expanded') {
      return 'strip';
    }
    return availableRightPx >= getFontPreset().wideMinRightPx ? 'strip' : 'micro';
  };

  const hostEl = document.createElement('div');
  hostEl.id = 'agy-focus-queue-sim-host';
  hostEl.style.position = 'absolute';
  hostEl.style.top = getVerticalAnchorTopCss();
  hostEl.style.right = '12px';
  hostEl.style.zIndex = '45';
  hostEl.style.pointerEvents = 'none';

  const applyFontTokens = () => {
    const p = getFontPreset();
    hostEl.style.setProperty('--fq-row-font', p.rowFont);
    hostEl.style.setProperty('--fq-row-h', p.rowHeight);
    hostEl.style.setProperty('--fq-meta-font', p.metaFont);
    hostEl.style.setProperty('--fq-tip-title', p.tipTitle);
    hostEl.style.setProperty('--fq-tip-meta', p.tipMeta);
    hostEl.style.setProperty('--fq-ear-font', p.earFont);
    hostEl.style.setProperty('--fq-strip-w', p.stripWidth);
    hostEl.style.setProperty('--fq-drawer-w', p.drawerWidth);
    hostEl.style.setProperty('--fq-micro-w', p.microWidth);
  };

  const shadowRoot = hostEl.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = `
    :host {
      all: initial;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
      color: var(--foreground);
      font-size: var(--fq-row-font, 14px);
      line-height: 1.3;
      -webkit-font-smoothing: antialiased;
    }

    * { box-sizing: border-box; }

    .fq-root {
      position: relative;
      pointer-events: auto;
    }

    /* Stage 1: Borderless Margin Strip */
    .fq-strip {
      width: var(--fq-strip-w, 172px);
      background: transparent;
      border: 1px solid transparent;
      border-radius: 10px;
      padding: 6px 5px 6px;
      box-shadow: none;
      display: flex;
      flex-direction: column;
      gap: 3px;
      transition:
        background-color 160ms cubic-bezier(0.16, 1, 0.3, 1),
        border-color 160ms cubic-bezier(0.16, 1, 0.3, 1),
        box-shadow 160ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    .fq-strip:hover,
    .fq-strip:focus-within {
      background: color-mix(in srgb, var(--card) 96%, transparent);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border-color: var(--card-border, var(--border));
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.07);
    }

    :host([data-theme="dark"]) .fq-strip:hover,
    :host([data-theme="dark"]) .fq-strip:focus-within,
    :host([data-theme="dark"]) .fq-drawer,
    :host([data-theme="dark"]) .fq-ear,
    :host([data-theme="dark"]) .fq-tooltip {
      box-shadow: 0 6px 22px rgba(0, 0, 0, 0.42);
    }

    .fq-summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 22px;
      padding: 0 5px 2px;
      font-size: var(--fq-meta-font, 12.5px);
      font-weight: 600;
      color: var(--muted-foreground);
      font-variant-numeric: tabular-nums;
    }

    .fq-summary-counts {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }

    .fq-count-seg {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .fq-count-sep { opacity: 0.45; }

    .fq-check-glyph {
      color: var(--success);
      font-weight: 700;
      font-size: 11.5px;
    }

    .fq-summary-actions {
      display: inline-flex;
      align-items: center;
      gap: 2px;
    }

    .fq-icon-btn {
      appearance: none;
      border: none;
      background: transparent;
      color: var(--muted-foreground);
      width: 20px;
      height: 20px;
      border-radius: 5px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      flex-shrink: 0;
      transition: opacity 140ms ease, background-color 140ms ease, color 140ms ease;
    }

    .fq-strip .fq-collapse-hover,
    .fq-row .fq-row-inline-action { opacity: 0; }
    .fq-strip:hover .fq-collapse-hover,
    .fq-strip:focus-within .fq-collapse-hover,
    .fq-row:hover .fq-row-inline-action,
    .fq-row:focus-within .fq-row-inline-action { opacity: 1; }

    .fq-icon-btn:hover {
      background: color-mix(in srgb, var(--foreground) 10%, transparent);
      color: var(--foreground);
    }

    .fq-list {
      display: flex;
      flex-direction: column;
      gap: 1px;
    }

    .fq-divider {
      height: 1px;
      background: var(--border);
      margin: 4px 5px;
    }

    .fq-row {
      position: relative;
      display: flex;
      align-items: center;
      gap: 6px;
      width: 100%;
      height: var(--fq-row-h, 31px);
      padding: 0 5px;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: var(--foreground);
      font-family: inherit;
      font-size: var(--fq-row-font, 14px);
      line-height: 1.3;
      text-align: left;
      cursor: pointer;
      transition: background-color 120ms ease;
    }

    .fq-row:hover { background: var(--muted); }

    .fq-row.is-active {
      background: color-mix(in srgb, var(--primary) 14%, transparent);
    }

    .fq-dot {
      width: 6.5px;
      height: 6.5px;
      border-radius: 50%;
      flex-shrink: 0;
    }

    .fq-dot.is-request {
      background: var(--warning);
      animation: fq-pulse 2.2s ease-in-out infinite;
    }

    .fq-dot.is-completed { background: var(--success); }

    @keyframes fq-pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.45; transform: scale(0.86); }
    }

    @media (prefers-reduced-motion: reduce) {
      .fq-dot.is-request { animation: none; }
    }

    .fq-type-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--warning);
      flex-shrink: 0;
      opacity: 0.92;
    }

    .fq-row-title {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: var(--fq-row-font, 14px);
      font-weight: 500;
      line-height: 1.3;
    }

    .fq-row-actions {
      display: inline-flex;
      align-items: center;
      gap: 1px;
      flex-shrink: 0;
    }

    .fq-dismiss {
      appearance: none;
      border: none;
      background: transparent;
      color: var(--muted-foreground);
      width: 19px;
      height: 19px;
      border-radius: 4px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      opacity: 0;
      flex-shrink: 0;
      padding: 0;
      font-size: 14px;
      line-height: 1;
      transition: opacity 120ms ease, background-color 120ms ease, color 120ms ease;
    }

    .fq-row:hover .fq-dismiss,
    .fq-dismiss:focus-visible { opacity: 1; }

    .fq-dismiss:hover {
      background: color-mix(in srgb, var(--foreground) 10%, transparent);
      color: var(--foreground);
    }

    .fq-more-btn {
      appearance: none;
      border: none;
      background: transparent;
      color: var(--muted-foreground);
      font-family: inherit;
      font-size: var(--fq-meta-font, 12.5px);
      font-weight: 500;
      text-align: left;
      padding: 3px 6px;
      border-radius: 5px;
      cursor: pointer;
      font-variant-numeric: tabular-nums;
    }

    .fq-more-btn:hover {
      background: var(--muted);
      color: var(--foreground);
    }

    .fq-footer {
      padding: 4px 5px 1px;
      font-size: var(--fq-meta-font, 12.5px);
      color: var(--muted-foreground);
      font-variant-numeric: tabular-nums;
      display: flex;
      align-items: center;
    }

    /* Stage 2: Micro Icon-Dot Rail */
    .fq-micro {
      width: var(--fq-micro-w, 40px);
      padding: 6px 4px;
      border-radius: 10px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      background: transparent;
      transition: opacity 140ms ease;
    }

    .fq-root.stage-micro.is-open .fq-micro {
      opacity: 0;
      pointer-events: none;
    }

    .fq-micro-pill {
      width: 30px;
      height: 28px;
      border-radius: 7px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      border: 1px solid transparent;
      transition: background-color 120ms ease, border-color 120ms ease;
    }

    .fq-micro-pill.is-req {
      background: color-mix(in srgb, var(--warning) 13%, transparent);
      color: var(--warning);
    }

    .fq-micro-pill.is-done {
      height: 24px;
      background: color-mix(in srgb, var(--success) 12%, transparent);
      color: var(--success);
    }

    .fq-micro-pill.is-active {
      border-color: color-mix(in srgb, var(--primary) 55%, transparent);
    }

    .fq-micro-more {
      font-size: 11px;
      font-weight: 600;
      color: var(--muted-foreground);
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
    }

    .fq-micro-div {
      width: 18px;
      height: 1px;
      background: var(--border);
      margin: 1px 0;
    }

    .fq-micro-run {
      font-size: 11.5px;
      font-weight: 500;
      color: var(--muted-foreground);
      font-variant-numeric: tabular-nums;
      padding-top: 2px;
    }

    /* Stage 3: Edge-Docked Vertical Ear */
    .fq-ear {
      appearance: none;
      width: 26px;
      padding: 8px 3px;
      border-radius: 8px 0 0 8px;
      background: color-mix(in srgb, var(--card) 96%, transparent);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border: 1px solid var(--card-border, var(--border));
      border-right: none;
      color: var(--foreground);
      font-family: inherit;
      font-size: var(--fq-ear-font, 12px);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      cursor: pointer;
      box-shadow: -2px 4px 12px rgba(0, 0, 0, 0.08);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      transition: background-color 140ms ease, border-color 140ms ease;
    }

    .fq-ear:hover {
      background: var(--card);
      border-color: color-mix(in srgb, var(--muted-foreground) 40%, transparent);
    }

    .fq-ear-seg {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      line-height: 1.05;
    }

    .fq-ear-run {
      font-size: 11px;
      font-weight: 500;
      color: var(--muted-foreground);
    }

    /* Shared Floating Expanded Drawer */
    .fq-drawer {
      position: absolute;
      top: 0;
      right: 0;
      width: var(--fq-drawer-w, 188px);
      background: color-mix(in srgb, var(--card) 97%, transparent);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border: 1px solid var(--card-border, var(--border));
      border-radius: 10px;
      padding: 7px 6px 7px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
      display: flex;
      flex-direction: column;
      gap: 3px;
      opacity: 0;
      transform: translateX(8px);
      pointer-events: none;
      transition:
        opacity 160ms cubic-bezier(0.16, 1, 0.3, 1),
        transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    .fq-root.stage-ear .fq-drawer { right: 30px; }

    .fq-root.stage-ear .fq-drawer::after {
      content: '';
      position: absolute;
      top: 0;
      right: -10px;
      width: 12px;
      height: 100%;
    }

    .fq-root.is-open .fq-drawer {
      opacity: 1;
      transform: translateX(0);
      pointer-events: auto;
    }

    /* Left Hover Detail Popover */
    .fq-tooltip {
      position: absolute;
      width: 272px;
      background: var(--card);
      color: var(--foreground);
      border: 1px solid var(--card-border, var(--border));
      border-radius: 10px;
      padding: 10px 12px;
      box-shadow: 0 8px 26px rgba(0, 0, 0, 0.14);
      pointer-events: none;
      z-index: 60;
      display: none;
      flex-direction: column;
      gap: 5px;
    }

    .fq-tooltip.is-visible { display: flex; }

    .fq-tip-title {
      font-size: var(--fq-tip-title, 14.5px);
      font-weight: 600;
      line-height: 1.35;
      color: var(--foreground);
      word-break: break-word;
    }

    .fq-tip-meta {
      font-size: var(--fq-tip-meta, 12.5px);
      color: var(--muted-foreground);
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
      font-variant-numeric: tabular-nums;
    }

    .fq-tip-reason {
      font-size: var(--fq-tip-meta, 12.5px);
      font-weight: 500;
      color: var(--warning);
      display: flex;
      align-items: center;
      gap: 5px;
    }

    .fq-tip-detail {
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.5px;
      color: var(--muted-foreground);
      background: var(--muted);
      border-radius: 5px;
      padding: 4px 7px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `;

  const containerEl = document.createElement('div');
  containerEl.className = 'fq-root';

  const tooltipEl = document.createElement('div');
  tooltipEl.className = 'fq-tooltip';

  shadowRoot.appendChild(styleEl);
  shadowRoot.appendChild(containerEl);
  shadowRoot.appendChild(tooltipEl);
  options.stageEl.appendChild(hostEl);
  applyFontTokens();

  function syncThemeTokens() {
    const body = document.body;
    const isDark =
      body.classList.contains('theme-dark') ||
      body.classList.contains('dark') ||
      document.documentElement.classList.contains('dark');
    const fallbacks = isDark ? THEME_FALLBACKS.dark : THEME_FALLBACKS.light;
    const computed = window.getComputedStyle(body);

    hostEl.setAttribute('data-theme', isDark ? 'dark' : 'light');
    for (const token of CSS_TOKEN_NAMES) {
      const val = computed.getPropertyValue(token).trim();
      hostEl.style.setProperty(token, val || fallbacks[token]);
    }
  }

  function hideTooltip() {
    tooltipEl.classList.remove('is-visible');
  }

  function showTooltip(record: NormalizedSummary, rowEl: Element) {
    const preset = getFontPreset();
    const metaParts: string[] = [];
    if (record.projectLabel) metaParts.push(escapeHtml(record.projectLabel));
    metaParts.push(escapeHtml(formatRelativeTime(record.lastModifiedMs)));

    const reasonHtml = record.isPending
      ? `<div class="fq-tip-reason">${getTypeIconSvg(
          record.waitingType,
          preset.iconSize
        )}<span>${escapeHtml(record.waitingLabel || 'Action required')}</span></div>`
      : '';

    const detailHtml =
      record.isPending && record.waitingDetail
        ? `<div class="fq-tip-detail">${escapeHtml(record.waitingDetail)}</div>`
        : '';

    tooltipEl.innerHTML = `
      <div class="fq-tip-title">${escapeHtml(record.title)}</div>
      <div class="fq-tip-meta">${metaParts.join(' <span>·</span> ')}</div>
      ${reasonHtml}
      ${detailHtml}
    `;

    tooltipEl.classList.add('is-visible');

    const rowRect = rowEl.getBoundingClientRect();
    const hostRect = hostEl.getBoundingClientRect();
    const scale = stageScale || 1;
    const tipWidth = 272;
    const relTop = Math.max(-8, Math.round((rowRect.top - hostRect.top) / scale) - 4);
    const relLeft = Math.round((rowRect.left - hostRect.left) / scale) - tipWidth - 10;

    tooltipEl.style.left = `${relLeft}px`;
    tooltipEl.style.top = `${relTop}px`;
  }

  function syncDrawerOpenClass() {
    const isOpen = drawerHoverOpen || drawerPinnedOpen;
    containerEl.classList.toggle('is-open', isOpen);
    const earBtn = containerEl.querySelector('.fq-ear');
    if (earBtn) {
      earBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    }
    if (!isOpen) {
      hideTooltip();
    }
  }

  function openDrawerOnHover() {
    if (hoverLeaveTimer !== null) {
      window.clearTimeout(hoverLeaveTimer);
      hoverLeaveTimer = null;
    }
    if (!drawerHoverOpen) {
      drawerHoverOpen = true;
      syncDrawerOpenClass();
    }
  }

  function scheduleDrawerHoverClose() {
    if (hoverLeaveTimer !== null) window.clearTimeout(hoverLeaveTimer);
    hoverLeaveTimer = window.setTimeout(() => {
      hoverLeaveTimer = null;
      drawerHoverOpen = false;
      syncDrawerOpenClass();
    }, HOVER_CLOSE_DELAY_MS);
  }

  function getQueueLists() {
    const requests = requestOrder
      .map((id) => recordsById.get(id))
      .filter((r): r is NormalizedSummary => Boolean(r && r.isPending));

    const completed = completedOrder
      .map((id) => recordsById.get(id))
      .filter((r): r is NormalizedSummary => Boolean(r && !r.isPending && !r.isRunning));

    let runningCount = 0;
    for (const r of recordsById.values()) {
      if (r.isRunning) runningCount++;
    }
    return { requests, completed, runningCount };
  }

  function updateDocumentTitleBadge() {
    const { requests, completed } = getQueueLists();
    let prefix = '';
    if (settings.updateDocumentTitle) {
      if (requests.length > 0 && completed.length > 0) {
        prefix = `[!${requests.length} · ✓${completed.length}] `;
      } else if (requests.length > 0) {
        prefix = `[!${requests.length}] `;
      } else if (completed.length > 0) {
        prefix = `[✓${completed.length}] `;
      }
    }
    const base = cleanBaseTitle.replace(TITLE_PREFIX_RE, '');
    const fullTitle = `${prefix}${base}`;
    document.title = fullTitle;
    options.onTitleChange?.(fullTitle);
  }

  function updateHostPosition() {
    const stage = getEffectiveStage();
    hostEl.style.top = getVerticalAnchorTopCss();
    if (stage === 'ear') {
      hostEl.style.right = `${Math.max(0, convRightInsetPx)}px`;
    } else {
      hostEl.style.right = `${Math.max(10, convRightInsetPx + 12)}px`;
    }
  }

  function reportMetrics() {
    const { requests, completed, runningCount } = getQueueLists();
    const hasAnything = requests.length > 0 || completed.length > 0 || runningCount > 0;
    const mode: EffectiveStage = hasAnything ? getEffectiveStage() : 'hidden';
    options.onMetricsChange?.({ availableRightPx, mode });
  }

  function buildStageActionButtonHtml(stage: 'strip' | 'micro' | 'ear', extraClass: string) {
    const canRestoreDesktop =
      stage === 'ear' && settings.manualCollapsed && availableRightPx >= MEDIUM_MIN_RIGHT_PX;
    const cls = extraClass ? ` ${extraClass}` : '';

    if (canRestoreDesktop) {
      return `<button type="button" class="fq-icon-btn${cls}" data-action="expand-rail" title="Restore margin rail" aria-label="Restore margin rail">
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"><polyline points="10 4 6 8 10 12"></polyline></svg>
      </button>`;
    }
    if (stage === 'ear') {
      return `<button type="button" class="fq-icon-btn${cls}" data-action="close-drawer" title="Close" aria-label="Close">×</button>`;
    }
    return `<button type="button" class="fq-icon-btn${cls}" data-action="collapse-rail" title="Dock to right edge" aria-label="Dock to right edge">
      <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"><line x1="4" y1="8" x2="12" y2="8"></line></svg>
    </button>`;
  }

  function buildRowsHtml(
    kind: 'requests' | 'completed',
    items: NormalizedSummary[],
    inlineActionHtml: string
  ) {
    if (!items.length) return '';
    const isReq = kind === 'requests';
    const preset = getFontPreset();
    const maxCap = Math.max(2, Math.min(6, Number(settings.maxVisiblePerSection) || 3));
    const isExpanded = expandedSections[kind];
    const visible = isExpanded ? items : items.slice(0, maxCap);
    const hiddenCount = items.length - visible.length;

    const rowsHtml = visible
      .map((item, idx) => {
        const activeClass = currentCascadeId === item.cascadeId ? ' is-active' : '';
        const dotClass = isReq ? 'is-request' : 'is-completed';
        const iconHtml = isReq
          ? `<span class="fq-type-icon">${getTypeIconSvg(item.waitingType, preset.iconSize)}</span>`
          : '';
        const dismissHtml = !isReq
          ? `<button type="button" class="fq-dismiss" data-dismiss="${escapeHtml(
              item.cascadeId
            )}" aria-label="Dismiss completed task" title="Dismiss">×</button>`
          : '';
        const rowCollapseHtml = idx === 0 && inlineActionHtml ? inlineActionHtml : '';
        const actionsWrap =
          dismissHtml || rowCollapseHtml
            ? `<span class="fq-row-actions">${dismissHtml}${rowCollapseHtml}</span>`
            : '';

        return `
          <div class="fq-row${activeClass}" role="button" tabindex="0" data-cascade-id="${escapeHtml(
            item.cascadeId
          )}" data-section="${kind}">
            <span class="fq-dot ${dotClass}" aria-hidden="true"></span>
            ${iconHtml}
            <span class="fq-row-title">${escapeHtml(item.title)}</span>
            ${actionsWrap}
          </div>
        `;
      })
      .join('');

    const toggleHtml =
      hiddenCount > 0
        ? `<button type="button" class="fq-more-btn" data-toggle-more="${kind}">+${hiddenCount} more</button>`
        : isExpanded && items.length > maxCap
          ? `<button type="button" class="fq-more-btn" data-toggle-more="${kind}">Show less</button>`
          : '';

    return `<div class="fq-list">${rowsHtml}${toggleHtml}</div>`;
  }

  function buildOption1InnerHtml(
    requests: NormalizedSummary[],
    completed: NormalizedSummary[],
    runningCount: number,
    stage: 'strip' | 'micro' | 'ear'
  ) {
    const totalItems = requests.length + completed.length;
    const showSummaryRow = totalItems >= 2 || (totalItems === 0 && runningCount > 0);

    let summaryHtml = '';
    let inlineReqAction = '';
    let inlineCompAction = '';

    if (showSummaryRow) {
      const segs: string[] = [];
      if (requests.length > 0) {
        segs.push(
          `<span class="fq-count-seg"><span class="fq-dot is-request" aria-hidden="true"></span><span>${requests.length}</span></span>`
        );
      }
      if (completed.length > 0) {
        segs.push(
          `<span class="fq-count-seg"><span class="fq-check-glyph" aria-hidden="true">✓</span><span>${completed.length}</span></span>`
        );
      }
      if (segs.length === 0 && runningCount > 0) {
        segs.push(`<span class="fq-count-seg">${runningCount} running</span>`);
      }

      const actionBtn = buildStageActionButtonHtml(
        stage,
        stage === 'strip' ? 'fq-collapse-hover' : ''
      );

      summaryHtml = `
        <div class="fq-summary">
          <span class="fq-summary-counts">${segs.join(
            '<span class="fq-count-sep" aria-hidden="true">·</span>'
          )}</span>
          <span class="fq-summary-actions">${actionBtn}</span>
        </div>
      `;
    } else if (totalItems === 1) {
      const inlineBtn = buildStageActionButtonHtml(stage, 'fq-row-inline-action');
      if (requests.length === 1) {
        inlineReqAction = inlineBtn;
      } else {
        inlineCompAction = inlineBtn;
      }
    }

    const reqHtml = buildRowsHtml('requests', requests, inlineReqAction);
    const compHtml = buildRowsHtml('completed', completed, inlineCompAction);
    const dividerHtml = reqHtml && compHtml ? '<div class="fq-divider"></div>' : '';
    const footerHtml =
      runningCount > 0 && totalItems > 0
        ? `<div class="fq-footer"><span>${runningCount} running</span></div>`
        : '';

    return `
      ${summaryHtml}
      ${reqHtml}
      ${dividerHtml}
      ${compHtml}
      ${footerHtml}
    `;
  }

  function buildMicroTriggerHtml(
    requests: NormalizedSummary[],
    completed: NormalizedSummary[],
    runningCount: number
  ) {
    const preset = getFontPreset();
    const maxCap = Math.max(2, Math.min(6, Number(settings.maxVisiblePerSection) || 3));
    const visReq = requests.slice(0, maxCap);
    const hiddenReq = requests.length - visReq.length;
    const visComp = completed.slice(0, maxCap);
    const hiddenComp = completed.length - visComp.length;

    const reqPills = visReq
      .map((item) => {
        const activeCls = currentCascadeId === item.cascadeId ? ' is-active' : '';
        return `<span class="fq-micro-pill is-req${activeCls}" title="${escapeHtml(
          item.title
        )}">${getTypeIconSvg(item.waitingType, preset.microIconSize)}</span>`;
      })
      .join('');

    const reqMore = hiddenReq > 0 ? `<span class="fq-micro-more">+${hiddenReq}</span>` : '';

    const compPills = visComp
      .map((item) => {
        const activeCls = currentCascadeId === item.cascadeId ? ' is-active' : '';
        return `<span class="fq-micro-pill is-done${activeCls}" title="${escapeHtml(
          item.title
        )}"><span class="fq-dot is-completed"></span></span>`;
      })
      .join('');

    const compMore = hiddenComp > 0 ? `<span class="fq-micro-more">+${hiddenComp}</span>` : '';
    const divider =
      requests.length > 0 && completed.length > 0 ? '<div class="fq-micro-div"></div>' : '';
    const runHtml =
      runningCount > 0
        ? `<span class="fq-micro-run" title="${runningCount} running">${runningCount}</span>`
        : '';

    return `
      <div class="fq-micro" aria-label="Focus Queue">
        ${reqPills}
        ${reqMore}
        ${divider}
        ${compPills}
        ${compMore}
        ${runHtml}
      </div>
    `;
  }

  function buildEarTriggerHtml(
    requests: NormalizedSummary[],
    completed: NormalizedSummary[],
    runningCount: number
  ) {
    const segs: string[] = [];
    if (requests.length > 0) {
      segs.push(
        `<span class="fq-ear-seg"><span class="fq-dot is-request" aria-hidden="true"></span><span>${requests.length}</span></span>`
      );
    }
    if (completed.length > 0) {
      segs.push(
        `<span class="fq-ear-seg"><span class="fq-check-glyph" aria-hidden="true">✓</span><span>${completed.length}</span></span>`
      );
    }
    if (segs.length === 0 && runningCount > 0) {
      segs.push(`<span class="fq-ear-run">${runningCount}</span>`);
    }

    return `
      <button type="button" class="fq-ear" data-action="toggle-ear" aria-expanded="${
        drawerHoverOpen || drawerPinnedOpen ? 'true' : 'false'
      }" title="Focus Queue">
        ${segs.join('')}
      </button>
    `;
  }

  function render() {
    const { requests, completed, runningCount } = getQueueLists();
    const hasItems = requests.length > 0 || completed.length > 0;

    reportMetrics();

    if (!hasItems && runningCount === 0) {
      containerEl.innerHTML = '';
      containerEl.className = 'fq-root';
      hideTooltip();
      return;
    }

    const stage = getEffectiveStage();
    lastEffectiveStage = stage;
    applyFontTokens();
    updateHostPosition();

    const isOpen = drawerHoverOpen || drawerPinnedOpen;
    containerEl.className = `fq-root stage-${stage}${isOpen && stage !== 'strip' ? ' is-open' : ''}`;

    if (stage === 'strip') {
      containerEl.innerHTML = `
        <div class="fq-strip" role="region" aria-label="Focus Queue">
          ${buildOption1InnerHtml(requests, completed, runningCount, 'strip')}
        </div>
      `;
    } else if (stage === 'micro') {
      containerEl.innerHTML = `
        ${buildMicroTriggerHtml(requests, completed, runningCount)}
        <div class="fq-drawer" role="region" aria-label="Focus Queue">
          ${buildOption1InnerHtml(requests, completed, runningCount, 'micro')}
        </div>
      `;
    } else {
      containerEl.innerHTML = `
        ${buildEarTriggerHtml(requests, completed, runningCount)}
        <div class="fq-drawer" role="dialog" aria-label="Focus Queue">
          ${buildOption1InnerHtml(requests, completed, runningCount, 'ear')}
        </div>
      `;
    }

    if (stage === 'micro' || stage === 'ear') {
      containerEl.onmouseenter = () => openDrawerOnHover();
      containerEl.onmouseleave = () => scheduleDrawerHoverClose();
    } else {
      containerEl.onmouseenter = null;
      containerEl.onmouseleave = null;
    }

    containerEl.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const action = btn.getAttribute('data-action');
        if (action === 'collapse-rail') {
          drawerHoverOpen = false;
          drawerPinnedOpen = false;
          settings = { ...settings, manualCollapsed: true };
          options.onSettingsChange({ manualCollapsed: true });
          hideTooltip();
          render();
        } else if (action === 'expand-rail') {
          drawerHoverOpen = false;
          drawerPinnedOpen = false;
          settings = { ...settings, manualCollapsed: false };
          options.onSettingsChange({ manualCollapsed: false });
          hideTooltip();
          render();
        } else if (action === 'toggle-ear') {
          drawerPinnedOpen = !drawerPinnedOpen;
          if (!drawerPinnedOpen) drawerHoverOpen = false;
          syncDrawerOpenClass();
        } else if (action === 'close-drawer') {
          drawerPinnedOpen = false;
          drawerHoverOpen = false;
          syncDrawerOpenClass();
        }
      });
    });

    containerEl.querySelectorAll('[data-toggle-more]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const sec = btn.getAttribute('data-toggle-more') as 'requests' | 'completed' | null;
        if (sec) {
          expandedSections[sec] = !expandedSections[sec];
          render();
        }
      });
    });

    containerEl.querySelectorAll('[data-dismiss]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cid = btn.getAttribute('data-dismiss');
        if (!cid) return;
        completedOrder = completedOrder.filter((id) => id !== cid);
        hideTooltip();
        updateDocumentTitleBadge();
        render();
      });
    });

    containerEl.querySelectorAll('.fq-row').forEach((row) => {
      const cid = row.getAttribute('data-cascade-id');
      const sec = row.getAttribute('data-section');
      if (!cid) return;
      const record = recordsById.get(cid);

      const handleSelect = () => {
        if (sec === 'completed') {
          completedOrder = completedOrder.filter((id) => id !== cid);
        }
        drawerHoverOpen = false;
        drawerPinnedOpen = false;
        hideTooltip();
        currentCascadeId = cid;
        options.onNavigate(cid);
        updateDocumentTitleBadge();
        render();
      };

      row.addEventListener('click', (e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest?.('[data-dismiss], [data-action]')) return;
        e.stopPropagation();
        handleSelect();
      });

      row.addEventListener('keydown', (e) => {
        const ke = e as KeyboardEvent;
        if (ke.key === 'Enter' || ke.key === ' ') {
          ke.preventDefault();
          handleSelect();
        }
      });

      row.addEventListener('mouseenter', () => {
        if (record) showTooltip(record, row);
      });

      row.addEventListener('mouseleave', () => {
        hideTooltip();
      });
    });
  }

  let observedConvEl: Element | null = null;
  const measureRightWhitespace = () => {
    const convView = options.stageEl.querySelector('[data-testid="conversation-view"]');
    if (!convView) {
      availableRightPx = 0;
      convRightInsetPx = 0;
      updateHostPosition();
      reportMetrics();
      return;
    }

    if (convView !== observedConvEl) {
      if (observedConvEl) resizeObserver.unobserve(observedConvEl);
      observedConvEl = convView;
      resizeObserver.observe(convView);
    }

    const scale = stageScale || 1;
    const stageRect = options.stageEl.getBoundingClientRect();
    const convRect = convView.getBoundingClientRect();
    const inputBox = convView.querySelector('[data-testid="agent-input-box"]');
    const chatRight = inputBox
      ? inputBox.getBoundingClientRect().right
      : convRect.left + (convRect.width + Math.min(960 * scale, convRect.width)) / 2;

    availableRightPx = Math.max(0, Math.floor((convRect.right - chatRight) / scale));
    convRightInsetPx = Math.max(0, Math.round((stageRect.right - convRect.right) / scale));

    const nextStage = getEffectiveStage();
    updateHostPosition();

    if (nextStage !== lastEffectiveStage) {
      lastEffectiveStage = nextStage;
      drawerHoverOpen = false;
      drawerPinnedOpen = false;
      hideTooltip();
      render();
    } else {
      reportMetrics();
    }
  };

  const resizeObserver = new ResizeObserver(() => measureRightWhitespace());
  window.addEventListener('resize', measureRightWhitespace);

  const themeObserver = new MutationObserver(() => syncThemeTokens());
  themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

  const handleDocClick = (e: MouseEvent) => {
    if (!drawerPinnedOpen) return;
    const path = e.composedPath ? e.composedPath() : [];
    if (!path.includes(hostEl)) {
      drawerPinnedOpen = false;
      drawerHoverOpen = false;
      syncDrawerOpenClass();
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && (drawerPinnedOpen || drawerHoverOpen)) {
      drawerPinnedOpen = false;
      drawerHoverOpen = false;
      syncDrawerOpenClass();
    }
  };

  document.addEventListener('click', handleDocClick);
  document.addEventListener('keydown', handleKeyDown);

  syncThemeTokens();
  measureRightWhitespace();

  function shouldNotifyRequest(cascadeId: string): boolean {
    if (settings.requestNotifyMode === 'off') return false;
    if (currentCascadeId === cascadeId) return false;
    return settings.requestNotifyMode === 'smart' || settings.requestNotifyMode === 'always';
  }

  return {
    updateSnapshot(summaries, activeCascadeId) {
      currentCascadeId = activeCascadeId;
      const nextMap = new Map<string, NormalizedSummary>();
      for (const s of summaries) {
        nextMap.set(s.cascadeId, s);
      }
      recordsById = nextMap;

      const now = Date.now();
      if (!hasBootstrapped) {
        hasBootstrapped = true;

        requestOrder = summaries
          .filter((r) => r.isPending)
          .sort((a, b) => a.lastModifiedMs - b.lastModifiedMs)
          .map((r) => r.cascadeId);

        const windowHours = Number(settings.unreadBootstrapHours || 0);
        if (windowHours > 0) {
          const cutoff = now - windowHours * 3600_000;
          completedOrder = summaries
            .filter((r) => {
              if (r.isPending || r.isRunning || r.status !== 'IDLE') return false;
              if (r.cascadeId === currentCascadeId) return false;
              const isUnread =
                r.markedAsUnread || (r.lastModifiedMs > 0 && r.lastModifiedMs > r.lastUserViewMs);
              return isUnread && r.lastModifiedMs >= cutoff;
            })
            .sort((a, b) => b.lastModifiedMs - a.lastModifiedMs)
            .slice(0, 3)
            .map((r) => r.cascadeId);
        }
      } else {
        for (const curr of summaries) {
          const prev = prevStateById.get(curr.cascadeId);

          if (curr.isPending) {
            if (!requestOrder.includes(curr.cascadeId)) {
              requestOrder.push(curr.cascadeId);
            }
            completedOrder = completedOrder.filter((id) => id !== curr.cascadeId);

            const wasPending = Boolean(prev && prev.isPending);
            if (!wasPending && shouldNotifyRequest(curr.cascadeId)) {
              options.onNotify({
                cascadeId: curr.cascadeId,
                kind: 'request',
                title: `${curr.waitingLabel || 'Action required'} · ${curr.title}`,
                message: curr.waitingDetail || 'Waiting for your input in Antigravity.',
                contextMessage: curr.projectLabel || 'Antigravity'
              });
            }
          } else if (requestOrder.includes(curr.cascadeId)) {
            requestOrder = requestOrder.filter((id) => id !== curr.cascadeId);
          }

          const wasActive = Boolean(prev && (prev.isRunning || prev.isPending));
          if (wasActive && !curr.isRunning && !curr.isPending && curr.status === 'IDLE') {
            if (currentCascadeId !== curr.cascadeId) {
              if (!completedOrder.includes(curr.cascadeId)) {
                completedOrder.push(curr.cascadeId);
              }
              if (settings.notifyOnCompleted) {
                options.onNotify({
                  cascadeId: curr.cascadeId,
                  kind: 'completed',
                  title: `Completed · ${curr.title}`,
                  message: curr.projectLabel
                    ? `Finished in ${curr.projectLabel}. Click to review.`
                    : 'Background agent finished. Click to review.',
                  contextMessage: curr.projectLabel || 'Antigravity'
                });
              }
            }
          }

          if (!curr.isPending && !curr.isRunning && currentCascadeId === curr.cascadeId) {
            completedOrder = completedOrder.filter((id) => id !== curr.cascadeId);
          }
        }

        requestOrder = requestOrder.filter((id) => {
          const r = nextMap.get(id);
          return Boolean(r && r.isPending);
        });
        completedOrder = completedOrder.filter((id) => {
          const r = nextMap.get(id);
          return Boolean(r && !r.isPending && !r.isRunning);
        });
      }

      const nextPrev = new Map<
        string,
        { isRunning: boolean; isPending: boolean; status: string }
      >();
      for (const curr of summaries) {
        nextPrev.set(curr.cascadeId, {
          isRunning: curr.isRunning,
          isPending: curr.isPending,
          status: curr.status
        });
      }
      prevStateById = nextPrev;

      updateDocumentTitleBadge();
      measureRightWhitespace();
      render();
    },

    updateSettings(next) {
      settings = { ...next };
      drawerHoverOpen = false;
      drawerPinnedOpen = false;
      applyFontTokens();
      measureRightWhitespace();
      updateDocumentTitleBadge();
      render();
    },

    forceMeasure(nextScale?: number) {
      if (typeof nextScale === 'number' && nextScale > 0) {
        stageScale = nextScale;
      }
      measureRightWhitespace();
      render();
    },

    resetState() {
      hasBootstrapped = false;
      requestOrder = [];
      completedOrder = [];
      prevStateById.clear();
      expandedSections.requests = false;
      expandedSections.completed = false;
      drawerHoverOpen = false;
      drawerPinnedOpen = false;
      hideTooltip();
    },

    destroy() {
      if (hoverLeaveTimer !== null) window.clearTimeout(hoverLeaveTimer);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      window.removeEventListener('resize', measureRightWhitespace);
      document.removeEventListener('click', handleDocClick);
      document.removeEventListener('keydown', handleKeyDown);
      hostEl.remove();
    }
  };
}
