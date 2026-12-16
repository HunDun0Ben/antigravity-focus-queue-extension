/**
 * Antigravity Focus Queue — MAIN World Page Bridge (page-bridge.js)
 *
 * Runs in the page's MAIN world to:
 * 1. Strictly fingerprint Antigravity Web UI before doing any work.
 * 2. Primary source: locate the Redux store via React Fiber BFS from #root and
 *    subscribe to trajectorySummaries with 250ms throttling.
 * 3. Fallback source: poll Connect-RPC GetAllCascadeTrajectories if Redux is unavailable.
 * 4. Normalize BigInt protobuf timestamps, numeric/string status enums, subagent
 *    attribution, and dictionary-key cascadeId routing.
 * 5. Execute zero-reload TanStack Router SPA navigation via window.history.pushState.
 */

(function () {
  if (window.__AGY_FOCUS_BRIDGE_LOADED__) return;
  window.__AGY_FOCUS_BRIDGE_LOADED__ = true;

  const BRIDGE_SOURCE = 'AGY_FOCUS_BRIDGE';
  const EXT_SOURCE = 'AGY_FOCUS_EXT';
  const DETECT_TIMEOUT_MS = 10000;
  const REDUX_RETRY_TIMEOUT_MS = 5000;
  const THROTTLE_MS = 250;
  const FALLBACK_POLL_MS = 4000;

  let initialized = false;
  let reduxStore = null;
  let reduxUnsubscribe = null;
  let throttleTimer = null;
  let fallbackTimer = null;
  let lastSnapshotHadActive = false;
  let currentDataSource = 'none';
  let cachedCsrfToken = null;
  let lastSerializedHash = '';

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

  /**
   * Unified BigInt-safe timestamp conversion.
   * Handles Redux Protobuf objects ({ seconds: 1797451810n, nanos: 694282775 }),
   * numeric timestamps, and Connect-RPC ISO 8601 strings.
   */
  function toEpochMs(ts) {
    if (ts == null) return 0;
    if (typeof ts === 'bigint') {
      const n = Number(ts);
      return n > 1e12 ? n : n * 1000;
    }
    if (typeof ts === 'number') {
      if (!Number.isFinite(ts)) return 0;
      return ts > 1e12 ? ts : ts * 1000;
    }
    if (typeof ts === 'string') {
      if (!ts) return 0;
      const numeric = Number(ts);
      if (Number.isFinite(numeric) && /^\d+(\.\d+)?$/.test(ts.trim())) {
        return numeric > 1e12 ? numeric : numeric * 1000;
      }
      const parsed = Date.parse(ts);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    if (typeof ts === 'object') {
      const sec = ts.seconds;
      const nanos = ts.nanos;
      if (sec !== undefined && sec !== null) {
        const secNum = typeof sec === 'bigint' ? Number(sec) : Number(sec);
        const nanoNum = typeof nanos === 'bigint' ? Number(nanos) : Number(nanos || 0);
        if (Number.isFinite(secNum)) {
          return Math.round(secNum * 1000 + (Number.isFinite(nanoNum) ? nanoNum / 1e6 : 0));
        }
      }
    }
    return 0;
  }

  /**
   * Normalizes both Redux numeric enums (0..4) and Connect-RPC string enums.
   */
  function normalizeStatus(rawStatus) {
    if (typeof rawStatus === 'number') {
      switch (rawStatus) {
        case 1:
          return 'IDLE';
        case 2:
          return 'RUNNING';
        case 3:
          return 'CANCELING';
        case 4:
          return 'BUSY';
        default:
          return 'UNSPECIFIED';
      }
    }
    if (typeof rawStatus === 'string') {
      const upper = rawStatus.toUpperCase();
      if (upper.includes('IDLE')) return 'IDLE';
      if (upper.includes('RUNNING')) return 'RUNNING';
      if (upper.includes('BUSY')) return 'BUSY';
      if (upper.includes('CANCELING')) return 'CANCELING';
    }
    return 'UNSPECIFIED';
  }

  function extractProjectLabel(entry) {
    if (!entry || typeof entry !== 'object') return '';
    const meta = entry.trajectoryMetadata || {};
    const annotations = entry.annotations || {};
    if (typeof annotations.projectName === 'string' && annotations.projectName.trim()) {
      return annotations.projectName.trim();
    }
    if (typeof meta.projectName === 'string' && meta.projectName.trim()) {
      return meta.projectName.trim();
    }
    const wsList = entry.workspaces || meta.workspaces || [];
    if (Array.isArray(wsList) && wsList.length > 0) {
      const ws = wsList[0];
      const uri =
        (ws && (ws.workspaceFolderAbsoluteUri || ws.gitRootAbsoluteUri || ws.name || ws.path)) || '';
      if (typeof uri === 'string' && uri.trim()) {
        const cleaned = uri.replace(/^file:\/\//i, '').replace(/\/+$/, '');
        const parts = cleaned.split('/').filter(Boolean);
        return parts.length > 0 ? parts[parts.length - 1] : cleaned;
      }
    }
    if (typeof entry.cwd === 'string' && entry.cwd.trim()) {
      const parts = entry.cwd.replace(/\/+$/, '').split('/').filter(Boolean);
      return parts.length > 0 ? parts[parts.length - 1] : '';
    }
    return '';
  }

  function classifyWaitingStep(step) {
    if (!step || typeof step !== 'object') {
      return { type: 'interaction', label: 'Action required', detail: '' };
    }

    const reqInteraction = step.requestedInteraction || {};
    const interactionObj = reqInteraction.interaction || {};
    const interactionCase = String(interactionObj.case || reqInteraction.case || '').toLowerCase();
    const interactionVal = interactionObj.value || {};

    const toolCall =
      step.toolCall ||
      (step.metadata && step.metadata.toolCall) ||
      interactionVal.toolCall ||
      {};

    const rawToolName = String(
      toolCall.name ||
        step.toolName ||
        step.actionName ||
        interactionVal.toolName ||
        interactionVal.permissionType ||
        step.type ||
        ''
    ).toLowerCase();

    // Extract concise detail when safely present
    let detail = '';
    const args = toolCall.arguments || toolCall.args || {};
    if (typeof args === 'object' && args !== null) {
      detail =
        args.CommandLine ||
        args.command ||
        args.Url ||
        args.url ||
        args.TargetFile ||
        args.AbsolutePath ||
        args.path ||
        args.question ||
        '';
    }
    if (!detail && typeof interactionVal.url === 'string') {
      detail = interactionVal.url;
    }
    if (!detail && typeof interactionVal.title === 'string') {
      detail = interactionVal.title;
    }
    if (!detail && typeof interactionVal.message === 'string') {
      detail = interactionVal.message;
    }
    if (!detail && typeof step.summary === 'string') {
      detail = step.summary;
    }
    if (!detail && typeof reqInteraction.prompt === 'string') {
      detail = reqInteraction.prompt;
    }
    detail = String(detail || '').trim().slice(0, 120);

    const promptHint = [
      rawToolName,
      interactionCase,
      detail,
      typeof reqInteraction.prompt === 'string' ? reqInteraction.prompt : '',
      typeof interactionVal.title === 'string' ? interactionVal.title : '',
      typeof interactionVal.description === 'string' ? interactionVal.description : '',
      typeof step.summary === 'string' ? step.summary : ''
    ]
      .join(' ')
      .toLowerCase();

    if (
      rawToolName.includes('run_command') ||
      rawToolName.includes('command_status') ||
      rawToolName.includes('send_command_input') ||
      rawToolName.includes('shell') ||
      rawToolName.includes('terminal')
    ) {
      return { type: 'command', label: 'Command approval', detail };
    }

    if (
      rawToolName.includes('view_file') ||
      rawToolName.includes('write_to_file') ||
      rawToolName.includes('replace_file_content') ||
      rawToolName.includes('multi_replace_file_content') ||
      rawToolName.includes('edit_file') ||
      rawToolName.includes('delete_file')
    ) {
      return { type: 'file', label: 'File permission', detail };
    }

    if (
      rawToolName.includes('ask_question') ||
      rawToolName.includes('user_input') ||
      interactionCase === 'question'
    ) {
      return { type: 'question', label: 'Question', detail };
    }

    // URL / Web fetch permissions (e.g. "Allow reading this URL?", read_url, fetch, web)
    const isUrlOrWeb =
      rawToolName.includes('read_url') ||
      rawToolName.includes('url') ||
      rawToolName.includes('fetch') ||
      rawToolName.includes('web') ||
      /\b(url|https?:\/\/|read_url|web\s?page|fetch)\b/i.test(promptHint);

    if (isUrlOrWeb) {
      return { type: 'permission', label: 'URL permission', detail };
    }

    // General permission interaction
    if (
      interactionCase === 'permission' ||
      rawToolName.includes('permission') ||
      /\b(allow|permission|approve|authorize)\b/i.test(promptHint)
    ) {
      return { type: 'permission', label: 'Permission required', detail };
    }

    return { type: 'interaction', label: 'Action required', detail };
  }

  /**
   * Normalizes raw trajectorySummaries map into a clean, structured-clone-safe array.
   * CRITICAL: Uses the dictionary KEY as cascadeId (never entry.trajectoryId).
   */
  function normalizeSummaries(rawSummaries) {
    if (!rawSummaries || typeof rawSummaries !== 'object') return [];

    const entries = Object.entries(rawSummaries);
    const attributedSubagentSteps = new Map();

    // Pass 1: Collect waitingSteps from subagents and attribute them to rootConversationId
    for (const [, entry] of entries) {
      if (!entry || typeof entry !== 'object') continue;
      const meta = entry.trajectoryMetadata || {};
      const isSubagent =
        (typeof meta.nestingDepth === 'number' && meta.nestingDepth > 0) ||
        Boolean(meta.parentConversationId);

      if (isSubagent && Array.isArray(entry.waitingSteps) && entry.waitingSteps.length > 0) {
        const rootId = meta.rootConversationId || meta.parentConversationId;
        if (rootId && !attributedSubagentSteps.has(rootId)) {
          attributedSubagentSteps.set(rootId, entry.waitingSteps);
        }
      }
    }

    // Pass 2: Normalize top-level conversations only
    const normalized = [];
    for (const [cascadeId, entry] of entries) {
      if (!cascadeId || !entry || typeof entry !== 'object') continue;

      const meta = entry.trajectoryMetadata || {};
      const isSubagent =
        (typeof meta.nestingDepth === 'number' && meta.nestingDepth > 0) ||
        Boolean(meta.parentConversationId);
      if (isSubagent) continue;

      const annotations = entry.annotations || {};
      const rawWaiting =
        Array.isArray(entry.waitingSteps) && entry.waitingSteps.length > 0
          ? entry.waitingSteps
          : attributedSubagentSteps.get(cascadeId) || [];

      const status = normalizeStatus(entry.status);
      const isPending = rawWaiting.length > 0;
      const isRunning =
        !isPending &&
        (status === 'RUNNING' ||
          status === 'BUSY' ||
          entry.notFullyIdle === true ||
          entry.hasActiveChildren === true ||
          (Number(entry.backgroundTaskCount) || 0) > 0 ||
          entry.hasRunningSubagents === true);

      const title =
        (typeof annotations.title === 'string' && annotations.title.trim()) ||
        (typeof entry.summary === 'string' && entry.summary.trim()) ||
        'Untitled Conversation';

      const lastModifiedMs = toEpochMs(entry.lastModifiedTime || entry.updatedAt);
      const lastUserViewMs = toEpochMs(annotations.lastUserViewTime);
      const markedAsUnread = Boolean(annotations.markedAsUnread);
      const waitingInfo = isPending ? classifyWaitingStep(rawWaiting[0]) : null;

      normalized.push({
        cascadeId: String(cascadeId),
        title: String(title),
        projectLabel: extractProjectLabel(entry),
        status,
        isPending,
        isRunning,
        waitingCount: rawWaiting.length,
        waitingType: waitingInfo ? waitingInfo.type : null,
        waitingLabel: waitingInfo ? waitingInfo.label : '',
        waitingDetail: waitingInfo ? waitingInfo.detail : '',
        lastModifiedMs,
        lastUserViewMs,
        markedAsUnread
      });
    }

    return normalized;
  }

  function postSnapshot(summaries, sourceLabel, force) {
    const payload = {
      source: BRIDGE_SOURCE,
      type: 'SUMMARIES_SNAPSHOT',
      dataSource: sourceLabel,
      currentPath: window.location.pathname,
      timestamp: Date.now(),
      summaries
    };

    lastSnapshotHadActive = summaries.some((s) => s.isRunning || s.isPending);

    // Light deduplication to avoid noisy redundant posts
    const hash =
      payload.currentPath +
      '|' +
      summaries
        .map(
          (s) =>
            `${s.cascadeId}:${s.status}:${s.isPending ? 1 : 0}:${s.isRunning ? 1 : 0}:${s.waitingCount}:${s.lastModifiedMs}:${s.markedAsUnread ? 1 : 0}:${s.title}`
        )
        .join(';');

    if (!force && hash === lastSerializedHash) return;
    lastSerializedHash = hash;

    try {
      window.postMessage(payload, window.location.origin);
    } catch {
      // Ignore postMessage failures
    }
  }

  /**
   * Bounded BFS over React Fiber tree from #root to locate the Redux store
   * without relying on minified component names.
   */
  function findReduxStore() {
    const rootEl = document.getElementById('root');
    if (!rootEl) return null;

    const fiberKey = Object.keys(rootEl).find(
      (k) => k.startsWith('__reactContainer$') || k.startsWith('__reactFiber$')
    );
    if (!fiberKey) return null;

    const startNode = rootEl[fiberKey];
    if (!startNode || typeof startNode !== 'object') return null;

    const queue = [startNode];
    if (startNode.current && typeof startNode.current === 'object') {
      queue.push(startNode.current);
    }

    const visited = new Set();
    let scanned = 0;
    const MAX_NODES = 150;

    while (queue.length > 0 && scanned < MAX_NODES) {
      const node = queue.shift();
      if (!node || typeof node !== 'object' || visited.has(node)) continue;
      visited.add(node);
      scanned++;

      const props = node.memoizedProps;
      if (props && typeof props === 'object') {
        const candidateA = props.store;
        if (
          candidateA &&
          typeof candidateA.getState === 'function' &&
          typeof candidateA.subscribe === 'function'
        ) {
          return candidateA;
        }
        const candidateB = props.value && props.value.store;
        if (
          candidateB &&
          typeof candidateB.getState === 'function' &&
          typeof candidateB.subscribe === 'function'
        ) {
          return candidateB;
        }
      }

      if (node.child) queue.push(node.child);
      if (node.sibling) queue.push(node.sibling);
    }

    return null;
  }

  function readReduxSummaries(store) {
    try {
      const state = store.getState();
      if (state && state.trajectorySummaries && state.trajectorySummaries.summaries) {
        return state.trajectorySummaries.summaries;
      }
      return null;
    } catch {
      return null;
    }
  }

  function attachReduxStore(store) {
    reduxStore = store;
    currentDataSource = 'redux';
    stopFallbackPolling();

    const emitFromRedux = (force) => {
      const raw = readReduxSummaries(reduxStore);
      if (raw) {
        postSnapshot(normalizeSummaries(raw), 'redux', Boolean(force));
      }
    };

    emitFromRedux(true);

    reduxUnsubscribe = reduxStore.subscribe(() => {
      if (throttleTimer) return;
      throttleTimer = window.setTimeout(() => {
        throttleTimer = null;
        emitFromRedux(false);
      }, THROTTLE_MS);
    });
  }

  function getCsrfToken() {
    if (cachedCsrfToken) return cachedCsrfToken;
    if (window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.csrfToken === 'string') {
      cachedCsrfToken = window.__APP_CONFIG__.csrfToken;
      return cachedCsrfToken;
    }
    try {
      const stored = window.localStorage.getItem('agy_session_csrf_token');
      if (stored) {
        cachedCsrfToken = stored;
        return cachedCsrfToken;
      }
    } catch {
      // Ignore storage access restrictions
    }
    return '';
  }

  async function refreshCsrfToken() {
    try {
      const res = await fetch(window.location.href, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin'
      });
      if (!res.ok) return '';
      const html = await res.text();
      const match = html.match(/"csrfToken"\s*:\s*"([^"]+)"/);
      if (match && match[1]) {
        cachedCsrfToken = match[1];
        return cachedCsrfToken;
      }
    } catch {
      // Ignore refresh failure
    }
    return '';
  }

  async function fetchConnectRpcSummaries(allowRetry) {
    const endpoint = '/exa.language_server_pb.LanguageServerService/GetAllCascadeTrajectories';
    const headers = {
      'Content-Type': 'application/json',
      'Connect-Protocol-Version': '1'
    };
    const csrf = getCsrfToken();
    if (csrf) {
      headers['x-codeium-csrf-token'] = csrf;
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: '{}',
        credentials: 'same-origin'
      });

      if ((res.status === 401 || res.status === 403) && allowRetry) {
        const refreshed = await refreshCsrfToken();
        if (refreshed) {
          return fetchConnectRpcSummaries(false);
        }
        return;
      }

      if (!res.ok) return;
      const data = await res.json();
      if (data && data.trajectorySummaries) {
        currentDataSource = 'connect-rpc';
        postSnapshot(normalizeSummaries(data.trajectorySummaries), 'connect-rpc', false);
      }
    } catch {
      // Stay completely silent on network failures
    }
  }

  function startFallbackPolling() {
    if (fallbackTimer) return;
    currentDataSource = 'connect-rpc';
    fetchConnectRpcSummaries(true);

    fallbackTimer = window.setInterval(() => {
      // If Redux became available later, switch seamlessly
      const lateStore = findReduxStore();
      if (lateStore && readReduxSummaries(lateStore)) {
        attachReduxStore(lateStore);
        return;
      }

      if (document.hidden && !lastSnapshotHadActive) return;
      fetchConnectRpcSummaries(true);
    }, FALLBACK_POLL_MS);
  }

  function stopFallbackPolling() {
    if (fallbackTimer) {
      window.clearInterval(fallbackTimer);
      fallbackTimer = null;
    }
  }

  /**
   * Zero-reload TanStack Router SPA navigation in MAIN world.
   */
  function navigateToConversation(cascadeId) {
    if (!cascadeId) return;
    const targetPath = `/c/${encodeURIComponent(cascadeId)}`;
    if (window.location.pathname !== targetPath) {
      const prev =
        window.history.state && typeof window.history.state === 'object'
          ? window.history.state
          : {};
      const nextState = {
        ...prev,
        __TSR_index: (typeof prev.__TSR_index === 'number' ? prev.__TSR_index : 0) + 1
      };
      window.history.pushState(nextState, '', targetPath);
      window.dispatchEvent(
        new CustomEvent('agy:focus-navigated', { detail: { cascadeId, pathname: targetPath } })
      );
    }

    // Immediately inform content.js of updated pathname
    window.postMessage(
      {
        source: BRIDGE_SOURCE,
        type: 'PATH_CHANGED',
        currentPath: window.location.pathname
      },
      window.location.origin
    );
  }

  function bootBridge() {
    if (initialized) return;
    initialized = true;

    window.addEventListener('message', (event) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || data.source !== EXT_SOURCE) return;

      if (data.type === 'NAVIGATE_CONVERSATION') {
        navigateToConversation(data.cascadeId);
      } else if (data.type === 'REQUEST_SNAPSHOT') {
        if (reduxStore) {
          const raw = readReduxSummaries(reduxStore);
          if (raw) {
            postSnapshot(normalizeSummaries(raw), 'redux', true);
          }
        } else {
          fetchConnectRpcSummaries(true);
        }
      }
    });

    // Notify content.js on browser back/forward
    window.addEventListener('popstate', () => {
      window.postMessage(
        {
          source: BRIDGE_SOURCE,
          type: 'PATH_CHANGED',
          currentPath: window.location.pathname
        },
        window.location.origin
      );
    });

    // Attempt Redux store discovery immediately, retrying briefly before Connect-RPC fallback
    const attemptRedux = (deadline) => {
      const store = findReduxStore();
      if (store && readReduxSummaries(store) !== null) {
        attachReduxStore(store);
        return;
      }
      if (Date.now() < deadline) {
        window.setTimeout(() => attemptRedux(deadline), 400);
      } else {
        startFallbackPolling();
      }
    };

    attemptRedux(Date.now() + REDUX_RETRY_TIMEOUT_MS);
  }

  // Strict page fingerprinting: stay 100% silent on non-Antigravity localhost apps
  if (isAntigravityDom()) {
    bootBridge();
  } else {
    const startTime = Date.now();
    const observer = new MutationObserver(() => {
      if (isAntigravityDom()) {
        observer.disconnect();
        bootBridge();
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
