/**
 * Antigravity Focus Queue — ISOLATED World Content Script & Shadow DOM UI (content.js)
 *
 * Strictly fingerprints Antigravity Web UI before mounting a calm, 3-stage hybrid
 * Shadow DOM Focus Queue locked to a consistent visual-center vertical anchor:
 *   - Wide (>= preset wideMinRightPx): Borderless margin strip (card border fades in on hover)
 *   - Medium (64..wideMinRightPx-1 or Micro mode): Micro icon-dot rail (hover expands leftward)
 *   - Narrow / Aux open / Collapsed (< 64px): 26px edge-docked vertical ear at the exact same vertical anchor
 */

(function () {
  if (window.__AGY_FOCUS_CONTENT_LOADED__) return;
  window.__AGY_FOCUS_CONTENT_LOADED__ = true;

  const BRIDGE_SOURCE = 'AGY_FOCUS_BRIDGE';
  const EXT_SOURCE = 'AGY_FOCUS_EXT';
  const SETTINGS_KEY = 'agy_focus_settings_v1';
  const DETECT_TIMEOUT_MS = 10000;
  const MEDIUM_MIN_RIGHT_PX = 64;
  const HOVER_CLOSE_DELAY_MS = 180;
  const TITLE_PREFIX_RE = /^\[(?:!\d+(?:\s*·\s*✓\d+)?|✓\d+)\]\s*/;

  const FONT_PRESETS = {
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

  const DEFAULT_SETTINGS = {
    notifyOnCompleted: true,
    requestNotifyMode: 'smart',
    updateDocumentTitle: true,
    maxVisiblePerSection: 3,
    unreadBootstrapHours: 2,
    verticalAnchor: 'middle',
    railMode: 'auto',
    fontSize: 'normal',
    mockMode: false,
    manualCollapsed: false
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
  };

  const CSS_TOKEN_NAMES = Object.keys(THEME_FALLBACKS.light);

  let initialized = false;
  let settings = { ...DEFAULT_SETTINGS };

  // State machine
  let hasBootstrapped = false;
  let liveRecordsById = new Map();
  let prevStateById = new Map();
  let requestOrder = [];
  let completedOrder = [];
  let dismissedCompletedAt = new Map();
  let expandedSections = { requests: false, completed: false };

  // Hover & pin state for Micro / Ear drawers
  let drawerHoverOpen = false;
  let drawerPinnedOpen = false;
  let hoverLeaveTimer = null;

  // Layout metrics
  let availableRightPx = 0;
  let convRightInsetPx = 0;
  let lastEffectiveStage = 'strip';
  let currentCascadeId = parseCascadeIdFromPath(window.location.pathname);

  // DOM refs inside Shadow DOM
  let hostEl = null;
  let shadowRoot = null;
  let containerEl = null;
  let tooltipEl = null;
  let convResizeObserver = null;
  let observedConvEl = null;
  let titleObserver = null;
  let isUpdatingTitle = false;
  let cleanBaseTitle = stripTitlePrefix(document.title);

  function getFontPreset() {
    return FONT_PRESETS[settings.fontSize] || FONT_PRESETS.normal;
  }

  function applyFontTokens() {
    if (!hostEl) return;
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
  }

  function isAntigravityDom() {
    if (document.querySelector('[data-testid="sidebar-navigation-items"]')) return true;
    if (document.querySelector('div[role="navigation"][aria-label="Sidebar"]')) return true;
    if (
      document.body &&
      document.body.classList.contains('theme-standalone') &&
      document.getElementById('root')
    ) {
      return true;
    }
    return false;
  }

  function parseCascadeIdFromPath(pathname) {
    if (!pathname) return null;
    const match = pathname.match(/^\/c\/([^/?#]+)/);
    return match ? decodeURIComponent(match[1]) : null;
  }

  function stripTitlePrefix(title) {
    return String(title || '').replace(TITLE_PREFIX_RE, '');
  }

  function formatRelativeTime(ms) {
    if (!ms || ms <= 0) return 'Just now';
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 45) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return `${Math.floor(diffHr / 24)}d ago`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getTypeIconSvg(type, size) {
    const px = size || getFontPreset().iconSize;
    switch (type) {
      case 'command':
        return `<svg viewBox="0 0 16 16" width="${px}" height="${px}" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 5 7 8 4 11"></polyline><line x1="8.5" y1="11" x2="12.5" y2="11"></line></svg>`;
      case 'file':
        return `<svg viewBox="0 0 16 16" width="${px}" height="${px}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2H4.5A1.5 1.5 0 0 0 3 3.5v9A1.5 1.5 0 0 0 4.5 14h7a1.5 1.5 0 0 0 1.5-1.5V5.5L9.5 2Z"></path><polyline points="9.5 2 9.5 5.5 13 5.5"></polyline></svg>`;
      case 'question':
        return `<svg viewBox="0 0 16 16" width="${px}" height="${px}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6"></circle><path d="M6.4 6.2a1.7 1.7 0 0 1 3.3.55c0 1.15-1.7 1.45-1.7 2.4"></path><circle cx="8" cy="11.5" r="0.65" fill="currentColor" stroke="none"></circle></svg>`;
      case 'permission':
      case 'url':
        return `<svg viewBox="0 0 16 16" width="${px}" height="${px}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5"></rect><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"></path></svg>`;
      default:
        return `<svg viewBox="0 0 16 16" width="${px}" height="${px}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6"></circle><line x1="8" y1="5" x2="8" y2="8.5"></line><circle cx="8" cy="11.2" r="0.65" fill="currentColor" stroke="none"></circle></svg>`;
    }
  }

  function refineWaitingClassification(record) {
    if (!record || !record.isPending) return record;
    const type = record.waitingType;
    if (type === 'command' || type === 'file' || type === 'question' || type === 'permission') {
      return record;
    }
    const hint = `${record.waitingLabel || ''} ${record.waitingDetail || ''} ${record.title || ''}`.toLowerCase();
    if (/\b(url|https?:\/\/|read_url|fetch|web\s?page)\b/i.test(hint)) {
      return { ...record, waitingType: 'permission', waitingLabel: 'URL permission' };
    }
    if (/\b(allow|permission|approve|authorize)\b/i.test(hint)) {
      return { ...record, waitingType: 'permission', waitingLabel: 'Permission required' };
    }
    return record;
  }

  function getVerticalAnchorTopCss() {
    switch (settings.verticalAnchor) {
      case 'top':
        return 'clamp(72px, 12vh, 140px)';
      case 'lower':
        return 'clamp(340px, 52vh, 560px)';
      case 'middle':
      default:
        return 'clamp(240px, 38vh, 420px)';
    }
  }

  function getEffectiveStage() {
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
  }

  function sendRuntimeMessageSafe(message) {
    if (!chrome || !chrome.runtime || !chrome.runtime.sendMessage) return;
    try {
      chrome.runtime.sendMessage(message, () => {
        void chrome.runtime.lastError;
      });
    } catch {
      // Ignore invalidated extension context
    }
  }

  function buildMockRecords() {
    const now = Date.now();
    return [
      {
        cascadeId: 'mock-req-1',
        title: 'Migrate Postgres pool to pgBouncer',
        projectLabel: 'payments-api',
        status: 'IDLE',
        isPending: true,
        isRunning: false,
        waitingCount: 1,
        waitingType: 'command',
        waitingLabel: 'Command approval',
        waitingDetail: 'pnpm test --filter @payments/db-pool',
        lastModifiedMs: now - 45_000,
        lastUserViewMs: now - 300_000,
        markedAsUnread: true
      },
      {
        cascadeId: 'mock-req-2',
        title: 'Allow reading this URL?',
        projectLabel: 'auth-gateway',
        status: 'IDLE',
        isPending: true,
        isRunning: false,
        waitingCount: 1,
        waitingType: 'permission',
        waitingLabel: 'URL permission',
        waitingDetail: 'https://docs.antigravity.google/api/cascades',
        lastModifiedMs: now - 110_000,
        lastUserViewMs: now - 400_000,
        markedAsUnread: true
      },
      {
        cascadeId: 'mock-done-1',
        title: 'Fix Safari sticky table header jitter',
        projectLabel: 'web-console',
        status: 'IDLE',
        isPending: false,
        isRunning: false,
        waitingCount: 0,
        waitingType: null,
        waitingLabel: '',
        waitingDetail: '',
        lastModifiedMs: now - 180_000,
        lastUserViewMs: now - 900_000,
        markedAsUnread: true
      },
      {
        cascadeId: 'mock-done-2',
        title: 'Add unit tests for retry backoff',
        projectLabel: 'worker-core',
        status: 'IDLE',
        isPending: false,
        isRunning: false,
        waitingCount: 0,
        waitingType: null,
        waitingLabel: '',
        waitingDetail: '',
        lastModifiedMs: now - 360_000,
        lastUserViewMs: now - 1200_000,
        markedAsUnread: true
      },
      {
        cascadeId: 'mock-run-1',
        title: 'Benchmark vector index compaction',
        projectLabel: 'search-engine',
        status: 'RUNNING',
        isPending: false,
        isRunning: true,
        waitingCount: 0,
        waitingType: null,
        waitingLabel: '',
        waitingDetail: '',
        lastModifiedMs: now - 12_000,
        lastUserViewMs: now - 200_000,
        markedAsUnread: false
      },
      {
        cascadeId: 'mock-run-2',
        title: 'Refactor streaming markdown renderer',
        projectLabel: 'web-console',
        status: 'RUNNING',
        isPending: false,
        isRunning: true,
        waitingCount: 0,
        waitingType: null,
        waitingLabel: '',
        waitingDetail: '',
        lastModifiedMs: now - 8_000,
        lastUserViewMs: now - 150_000,
        markedAsUnread: false
      }
    ];
  }

  function getActiveQueueData() {
    if (settings.mockMode) {
      const mockList = buildMockRecords();
      const map = new Map(mockList.map((r) => [r.cascadeId, r]));
      const requests = mockList.filter((r) => r.isPending);
      const completed = mockList.filter(
        (r) => !r.isPending && !r.isRunning && !dismissedCompletedAt.has(r.cascadeId)
      );
      const runningCount = mockList.filter((r) => r.isRunning).length;
      return { map, requests, completed, runningCount };
    }

    const requests = requestOrder
      .map((id) => liveRecordsById.get(id))
      .filter((r) => r && r.isPending);

    const completed = completedOrder
      .map((id) => liveRecordsById.get(id))
      .filter((r) => r && !r.isPending && !r.isRunning);

    let runningCount = 0;
    for (const r of liveRecordsById.values()) {
      if (r.isRunning) runningCount++;
    }

    return { map: liveRecordsById, requests, completed, runningCount };
  }

  function shouldNotifyRequest(cascadeId) {
    const mode = settings.requestNotifyMode || 'smart';
    if (mode === 'off') return false;

    const isViewingTarget = currentCascadeId === cascadeId && document.hasFocus();
    if (isViewingTarget) return false;

    if (mode === 'always') return true;

    const nativePermissionGranted =
      typeof Notification !== 'undefined' && Notification.permission === 'granted';

    if (document.hasFocus()) {
      return currentCascadeId !== cascadeId;
    }

    return !nativePermissionGranted;
  }

  function dispatchNotification(record, kind) {
    const isRequest = kind === 'request';
    const title = isRequest
      ? `${record.waitingLabel || 'Action required'} · ${record.title}`
      : `Completed · ${record.title}`;
    const message = isRequest
      ? record.waitingDetail || 'Waiting for your input in Antigravity.'
      : record.projectLabel
        ? `Finished in ${record.projectLabel}. Click to review.`
        : 'Background agent finished. Click to review.';

    sendRuntimeMessageSafe({
      type: 'AGY_NOTIFY',
      payload: {
        cascadeId: record.cascadeId,
        kind,
        title,
        message,
        contextMessage: record.projectLabel || 'Antigravity',
        origin: window.location.origin
      }
    });
  }

  function clearNotificationsForCascade(cascadeId) {
    if (!cascadeId) return;
    sendRuntimeMessageSafe({
      type: 'AGY_CLEAR_CASCADE_NOTIFICATIONS',
      cascadeId
    });
  }

  function processSnapshot(rawSummaries) {
    if (!Array.isArray(rawSummaries)) return;

    const summaries = rawSummaries.map(refineWaitingClassification);
    const nextMap = new Map();
    for (const item of summaries) {
      if (item && item.cascadeId) {
        nextMap.set(item.cascadeId, item);
      }
    }
    liveRecordsById = nextMap;

    const now = Date.now();

    if (!hasBootstrapped) {
      hasBootstrapped = true;

      const initialRequests = summaries
        .filter((r) => r.isPending)
        .sort((a, b) => (a.lastModifiedMs || 0) - (b.lastModifiedMs || 0));
      requestOrder = initialRequests.map((r) => r.cascadeId);

      const windowHours = Number(settings.unreadBootstrapHours || 0);
      if (windowHours > 0) {
        const cutoffMs = now - windowHours * 3600_000;
        const candidates = summaries
          .filter((r) => {
            if (r.isPending || r.isRunning || r.status !== 'IDLE') return false;
            if (r.cascadeId === currentCascadeId) return false;
            const isUnread =
              r.markedAsUnread ||
              (r.lastModifiedMs > 0 && r.lastModifiedMs > (r.lastUserViewMs || 0));
            return isUnread && r.lastModifiedMs >= cutoffMs;
          })
          .sort((a, b) => (b.lastModifiedMs || 0) - (a.lastModifiedMs || 0))
          .slice(0, 3);

        completedOrder = candidates.map((r) => r.cascadeId);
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
          if (!wasPending) {
            if (shouldNotifyRequest(curr.cascadeId)) {
              dispatchNotification(curr, 'request');
            }
          }
        } else if (requestOrder.includes(curr.cascadeId)) {
          requestOrder = requestOrder.filter((id) => id !== curr.cascadeId);
        }

        const wasActive = Boolean(prev && (prev.isRunning || prev.isPending));
        if (wasActive && !curr.isRunning && !curr.isPending && curr.status === 'IDLE') {
          const isFocusedOnThis = currentCascadeId === curr.cascadeId && document.hasFocus();
          if (!isFocusedOnThis) {
            if (!completedOrder.includes(curr.cascadeId)) {
              completedOrder.push(curr.cascadeId);
            }
            if (settings.notifyOnCompleted) {
              dispatchNotification(curr, 'completed');
            }
          }
        }

        if (
          !curr.isPending &&
          !curr.isRunning &&
          currentCascadeId === curr.cascadeId &&
          document.hasFocus()
        ) {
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

    const nextPrev = new Map();
    for (const curr of summaries) {
      nextPrev.set(curr.cascadeId, {
        isRunning: curr.isRunning,
        isPending: curr.isPending,
        status: curr.status
      });
    }
    prevStateById = nextPrev;

    updateDocumentTitleBadge();
    render();
  }

  function updateDocumentTitleBadge() {
    const { requests, completed } = getActiveQueueData();
    const reqCount = requests.length;
    const compCount = completed.length;

    let desiredPrefix = '';
    if (settings.updateDocumentTitle) {
      if (reqCount > 0 && compCount > 0) {
        desiredPrefix = `[!${reqCount} · ✓${compCount}] `;
      } else if (reqCount > 0) {
        desiredPrefix = `[!${reqCount}] `;
      } else if (compCount > 0) {
        desiredPrefix = `[✓${compCount}] `;
      }
    }

    const currentStripped = stripTitlePrefix(document.title);
    if (currentStripped) {
      cleanBaseTitle = currentStripped;
    }

    const nextTitle = `${desiredPrefix}${cleanBaseTitle}`;
    if (document.title !== nextTitle) {
      isUpdatingTitle = true;
      document.title = nextTitle;
      window.setTimeout(() => {
        isUpdatingTitle = false;
      }, 0);
    }
  }

  function observeDocumentTitle() {
    const titleEl = document.querySelector('title');
    if (!titleEl) return;
    titleObserver = new MutationObserver(() => {
      if (isUpdatingTitle) return;
      const stripped = stripTitlePrefix(document.title);
      if (stripped) {
        cleanBaseTitle = stripped;
      }
      updateDocumentTitleBadge();
    });
    titleObserver.observe(titleEl, { childList: true, characterData: true, subtree: true });
  }

  function syncThemeTokens() {
    if (!hostEl) return;
    const body = document.body;
    const html = document.documentElement;
    const isDark =
      (body && (body.classList.contains('theme-dark') || body.classList.contains('dark'))) ||
      (html && html.classList.contains('dark'));

    const fallbacks = isDark ? THEME_FALLBACKS.dark : THEME_FALLBACKS.light;
    const computed = body ? window.getComputedStyle(body) : null;

    hostEl.setAttribute('data-theme', isDark ? 'dark' : 'light');

    for (const token of CSS_TOKEN_NAMES) {
      const val = computed ? computed.getPropertyValue(token).trim() : '';
      hostEl.style.setProperty(token, val || fallbacks[token]);
    }
  }

  function updateHostPosition() {
    if (!hostEl) return;
    const stage = getEffectiveStage();
    hostEl.style.top = getVerticalAnchorTopCss();
    if (stage === 'ear') {
      hostEl.style.right = `${Math.max(0, convRightInsetPx)}px`;
    } else {
      hostEl.style.right = `${Math.max(10, convRightInsetPx + 12)}px`;
    }
  }

  function measureRightWhitespace() {
    const convView = document.querySelector('[data-testid="conversation-view"]');
    if (!convView) {
      availableRightPx = 0;
      convRightInsetPx = 0;
      updateHostPosition();
      return;
    }

    if (convView !== observedConvEl && convResizeObserver) {
      if (observedConvEl) convResizeObserver.unobserve(observedConvEl);
      observedConvEl = convView;
      convResizeObserver.observe(convView);
    }

    const convRect = convView.getBoundingClientRect();
    const inputBox = convView.querySelector('[data-testid="agent-input-box"]');
    const chatRight = inputBox
      ? inputBox.getBoundingClientRect().right
      : convRect.left + (convRect.width + Math.min(960, convRect.width)) / 2;

    availableRightPx = Math.max(0, Math.floor(convRect.right - chatRight));
    convRightInsetPx = Math.max(0, Math.round(window.innerWidth - convRect.right));

    const nextStage = getEffectiveStage();
    updateHostPosition();

    if (nextStage !== lastEffectiveStage) {
      lastEffectiveStage = nextStage;
      drawerHoverOpen = false;
      drawerPinnedOpen = false;
      hideHoverTooltip();
      render();
    }
  }

  function navigateToCascade(cascadeId, fromSection) {
    if (!cascadeId) return;

    if (fromSection === 'completed') {
      if (settings.mockMode) {
        dismissedCompletedAt.set(cascadeId, Date.now());
      } else {
        completedOrder = completedOrder.filter((id) => id !== cascadeId);
      }
    }

    clearNotificationsForCascade(cascadeId);
    drawerHoverOpen = false;
    drawerPinnedOpen = false;
    hideHoverTooltip();

    if (!cascadeId.startsWith('mock-')) {
      window.postMessage(
        {
          source: EXT_SOURCE,
          type: 'NAVIGATE_CONVERSATION',
          cascadeId
        },
        window.location.origin
      );
    }
    currentCascadeId = cascadeId;

    updateDocumentTitleBadge();
    render();
  }

  function dismissCompletedItem(cascadeId) {
    if (!cascadeId) return;
    if (settings.mockMode) {
      dismissedCompletedAt.set(cascadeId, Date.now());
    } else {
      completedOrder = completedOrder.filter((id) => id !== cascadeId);
    }
    clearNotificationsForCascade(cascadeId);
    hideHoverTooltip();
    updateDocumentTitleBadge();
    render();
  }

  function persistSetting(patch) {
    settings = { ...settings, ...patch };
    if (chrome && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ [SETTINGS_KEY]: settings }).catch(() => {});
    }
  }

  function syncDrawerOpenClass() {
    if (!containerEl) return;
    const isOpen = drawerHoverOpen || drawerPinnedOpen;
    containerEl.classList.toggle('is-open', isOpen);
    const earBtn = containerEl.querySelector('.fq-ear');
    if (earBtn) {
      earBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    }
    if (!isOpen) {
      hideHoverTooltip();
    }
  }

  function openDrawerOnHover() {
    if (hoverLeaveTimer) {
      window.clearTimeout(hoverLeaveTimer);
      hoverLeaveTimer = null;
    }
    if (!drawerHoverOpen) {
      drawerHoverOpen = true;
      syncDrawerOpenClass();
    }
  }

  function scheduleDrawerHoverClose() {
    if (hoverLeaveTimer) window.clearTimeout(hoverLeaveTimer);
    hoverLeaveTimer = window.setTimeout(() => {
      hoverLeaveTimer = null;
      drawerHoverOpen = false;
      syncDrawerOpenClass();
    }, HOVER_CLOSE_DELAY_MS);
  }

  function createShadowHost() {
    hostEl = document.createElement('div');
    hostEl.id = 'agy-focus-queue-host';
    hostEl.style.position = 'fixed';
    hostEl.style.top = getVerticalAnchorTopCss();
    hostEl.style.right = '12px';
    hostEl.style.zIndex = '2147483000';
    hostEl.style.pointerEvents = 'none';

    shadowRoot = hostEl.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host {
        all: initial;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
        color: var(--foreground);
        font-size: var(--fq-row-font, 14px);
        line-height: 1.3;
        -webkit-font-smoothing: antialiased;
      }

      * {
        box-sizing: border-box;
      }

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

      .fq-count-sep {
        opacity: 0.45;
      }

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
      .fq-row .fq-row-inline-action {
        opacity: 0;
      }

      .fq-strip:hover .fq-collapse-hover,
      .fq-strip:focus-within .fq-collapse-hover,
      .fq-row:hover .fq-row-inline-action,
      .fq-row:focus-within .fq-row-inline-action {
        opacity: 1;
      }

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

      .fq-row:hover {
        background: var(--muted);
      }

      .fq-row.is-active {
        background: color-mix(in srgb, var(--primary) 13%, transparent);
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

      .fq-dot.is-completed {
        background: var(--success);
      }

      @keyframes fq-pulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.45; transform: scale(0.86); }
      }

      @media (prefers-reduced-motion: reduce) {
        .fq-dot.is-request {
          animation: none;
        }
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
      .fq-dismiss:focus-visible {
        opacity: 1;
      }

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

      .fq-root.stage-ear .fq-drawer {
        right: 30px;
      }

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
        position: fixed;
        width: 272px;
        background: var(--card);
        color: var(--foreground);
        border: 1px solid var(--card-border, var(--border));
        border-radius: 10px;
        padding: 10px 12px;
        box-shadow: 0 8px 26px rgba(0, 0, 0, 0.14);
        pointer-events: none;
        z-index: 2147483001;
        display: none;
        flex-direction: column;
        gap: 5px;
      }

      .fq-tooltip.is-visible {
        display: flex;
      }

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
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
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

    containerEl = document.createElement('div');
    containerEl.className = 'fq-root';

    tooltipEl = document.createElement('div');
    tooltipEl.className = 'fq-tooltip';

    shadowRoot.appendChild(style);
    shadowRoot.appendChild(containerEl);
    shadowRoot.appendChild(tooltipEl);
    document.body.appendChild(hostEl);
    applyFontTokens();

    document.addEventListener('click', (e) => {
      if (!drawerPinnedOpen) return;
      const path = e.composedPath ? e.composedPath() : [];
      if (!path.includes(hostEl)) {
        drawerPinnedOpen = false;
        drawerHoverOpen = false;
        syncDrawerOpenClass();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && (drawerPinnedOpen || drawerHoverOpen)) {
        drawerPinnedOpen = false;
        drawerHoverOpen = false;
        syncDrawerOpenClass();
      }
    });
  }

  function showHoverTooltip(record, rowEl) {
    if (!tooltipEl || !record || !rowEl) return;
    const preset = getFontPreset();

    const metaParts = [];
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
    const tipWidth = 272;
    const leftPos = Math.max(12, rowRect.left - tipWidth - 10);
    const maxTop = Math.max(12, window.innerHeight - 150);
    const topPos = Math.min(maxTop, Math.max(12, rowRect.top - 4));

    tooltipEl.style.left = `${Math.round(leftPos)}px`;
    tooltipEl.style.top = `${Math.round(topPos)}px`;
  }

  function hideHoverTooltip() {
    if (tooltipEl) {
      tooltipEl.classList.remove('is-visible');
    }
  }

  function buildStageActionButtonHtml(stage, extraClass) {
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

  function buildRowsHtml(kind, items, inlineActionHtml) {
    if (!items.length) return '';
    const isReq = kind === 'requests';
    const preset = getFontPreset();
    const maxCap = Math.max(2, Math.min(6, Number(settings.maxVisiblePerSection) || 3));
    const isExpanded = Boolean(expandedSections[kind]);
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

  function buildOption1InnerHtml(requests, completed, runningCount, stage) {
    const totalItems = requests.length + completed.length;
    const showSummaryRow = totalItems >= 2 || (totalItems === 0 && runningCount > 0);

    let summaryHtml = '';
    let inlineReqAction = '';
    let inlineCompAction = '';

    if (showSummaryRow) {
      const segs = [];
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
      // Single-item queue: hide redundant top counter row and reveal collapse/restore on row hover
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

  function buildMicroTriggerHtml(requests, completed, runningCount) {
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

  function buildEarTriggerHtml(requests, completed, runningCount) {
    const segs = [];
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
    if (!containerEl) return;

    const { map, requests, completed, runningCount } = getActiveQueueData();
    const hasItems = requests.length > 0 || completed.length > 0;

    if (!hasItems && runningCount === 0) {
      containerEl.innerHTML = '';
      containerEl.className = 'fq-root';
      hideHoverTooltip();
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

    bindRenderedEvents(map, stage);
  }

  function bindRenderedEvents(recordsMap, stage) {
    if (!containerEl) return;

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
          persistSetting({ manualCollapsed: true });
          hideHoverTooltip();
          render();
        } else if (action === 'expand-rail') {
          drawerHoverOpen = false;
          drawerPinnedOpen = false;
          persistSetting({ manualCollapsed: false });
          hideHoverTooltip();
          render();
        } else if (action === 'toggle-ear') {
          drawerPinnedOpen = !drawerPinnedOpen;
          if (!drawerPinnedOpen) {
            drawerHoverOpen = false;
          }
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
        const sec = btn.getAttribute('data-toggle-more');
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
        dismissCompletedItem(cid);
      });
    });

    containerEl.querySelectorAll('.fq-row').forEach((row) => {
      const cid = row.getAttribute('data-cascade-id');
      const sec = row.getAttribute('data-section');
      const record = recordsMap.get(cid);

      row.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('[data-dismiss], [data-action]')) {
          return;
        }
        e.stopPropagation();
        navigateToCascade(cid, sec);
      });

      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigateToCascade(cid, sec);
        }
      });

      row.addEventListener('mouseenter', () => {
        if (record) showHoverTooltip(record, row);
      });

      row.addEventListener('mouseleave', () => {
        hideHoverTooltip();
      });
    });
  }

  function handlePathChange(newPath) {
    const nextId = parseCascadeIdFromPath(newPath || window.location.pathname);
    if (nextId === currentCascadeId) return;
    currentCascadeId = nextId;

    if (currentCascadeId && document.hasFocus()) {
      completedOrder = completedOrder.filter((id) => id !== currentCascadeId);
      clearNotificationsForCascade(currentCascadeId);
    }

    updateDocumentTitleBadge();
    render();
  }

  async function loadInitialSettings() {
    if (!chrome || !chrome.storage || !chrome.storage.local) return;
    try {
      const res = await chrome.storage.local.get(SETTINGS_KEY);
      if (res && res[SETTINGS_KEY]) {
        settings = { ...DEFAULT_SETTINGS, ...res[SETTINGS_KEY] };
      }
    } catch {
      // Fallback to defaults
    }
  }

  async function bootContentScript() {
    if (initialized) return;
    initialized = true;

    await loadInitialSettings();
    createShadowHost();
    syncThemeTokens();
    observeDocumentTitle();

    const themeObserver = new MutationObserver(() => syncThemeTokens());
    if (document.body) {
      themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    if (document.documentElement) {
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class']
      });
    }

    convResizeObserver = new ResizeObserver(() => measureRightWhitespace());
    window.addEventListener('resize', measureRightWhitespace);

    const domLayoutObserver = new MutationObserver(() => {
      const conv = document.querySelector('[data-testid="conversation-view"]');
      if (conv && conv !== observedConvEl) {
        measureRightWhitespace();
      }
      if (window.location.pathname !== `/c/${currentCascadeId || ''}`) {
        handlePathChange(window.location.pathname);
      }
    });
    domLayoutObserver.observe(document.body, { childList: true, subtree: true });

    measureRightWhitespace();

    window.addEventListener('message', (event) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || data.source !== BRIDGE_SOURCE) return;

      if (data.type === 'SUMMARIES_SNAPSHOT') {
        if (data.currentPath) {
          currentCascadeId = parseCascadeIdFromPath(data.currentPath);
        }
        processSnapshot(data.summaries);
      } else if (data.type === 'PATH_CHANGED') {
        handlePathChange(data.currentPath);
      }
    });

    window.addEventListener('focus', () => {
      if (currentCascadeId) {
        completedOrder = completedOrder.filter((id) => id !== currentCascadeId);
        clearNotificationsForCascade(currentCascadeId);
        updateDocumentTitleBadge();
        render();
      }
    });

    if (chrome && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local' || !changes[SETTINGS_KEY]) return;
        const nextVal = changes[SETTINGS_KEY].newValue || {};
        settings = { ...DEFAULT_SETTINGS, ...nextVal };
        if (settings.mockMode) {
          dismissedCompletedAt.clear();
        }
        drawerHoverOpen = false;
        drawerPinnedOpen = false;
        applyFontTokens();
        measureRightWhitespace();
        updateDocumentTitleBadge();
        render();
      });
    }

    if (chrome && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (!message || typeof message !== 'object') return;

        if (message.type === 'AGY_NAVIGATE' && message.cascadeId) {
          navigateToCascade(message.cascadeId, 'completed');
          sendResponse({ ok: true });
          return;
        }

        if (message.type === 'AGY_TRIGGER_TEST_NOTIFICATION') {
          const { requests, completed } = getActiveQueueData();
          const sample =
            requests[0] ||
            completed[0] || {
              cascadeId: currentCascadeId || '68fffb43-3736-4838-8f9d-207ee00356a1',
              title: 'Allow reading this URL?',
              projectLabel: 'core-backend',
              waitingLabel: 'URL permission',
              waitingDetail: 'https://docs.antigravity.google/api/cascades'
            };
          dispatchNotification(sample, 'request');
          sendResponse({ ok: true });
          return;
        }
      });
    }

    window.postMessage(
      { source: EXT_SOURCE, type: 'REQUEST_SNAPSHOT' },
      window.location.origin
    );

    render();
  }

  if (isAntigravityDom()) {
    bootContentScript();
  } else {
    const startTime = Date.now();
    const observer = new MutationObserver(() => {
      if (isAntigravityDom()) {
        observer.disconnect();
        bootContentScript();
      } else if (Date.now() - startTime >= DETECT_TIMEOUT_MS) {
        observer.disconnect();
      }
    });

    const target = document.documentElement || document.body;
    if (target) {
      observer.observe(target, { childList: true, subtree: true, attributes: true });
      window.setTimeout(() => {
        observer.disconnect();
      }, DETECT_TIMEOUT_MS);
    }
  }
})();
