/**
 * Antigravity Focus Queue — MV3 Service Worker (background.js)
 *
 * Manages cross-platform OS notifications with reliable click-to-jump routing.
 * Persists notification metadata in chrome.storage.session so Service Worker
 * sleep cycles never lose click targets.
 */

const NOTIF_STORAGE_KEY = 'agy_focus_notif_map_v1';
const MAX_STORED_NOTIFS = 80;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

// Valid embedded 48x48 RGBA PNG data URL so macOS/Linux/Windows notifications
// always render a crisp icon without depending on external files.
const ICON_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAADTUlEQVR42tWZWVZaQRCGewfuAAFRRIYntsFDnGdNoqioqLCBesoaROOQqESNcZ5RYUdZQB4qp7rrcghyze0LR+g+53v//nu663ZXCfHGimVKbdFMMRFdK2ajay8gWX2GCLHyxBQgki5AOP0I4WXiAcJLxD30EIt3itStJJS6gdACcQ2heeIKuom5S0XyQhJMnmeDs+eJ4OxZm9BdsWwpHsuU8tFMEaNrxIti9RkjxMoTU8BIuoDh9COGl4kHDC8R99hDLN4pUreSUOoGQwvENYbmiSvsJuYuFckLSTB5jsFZ4gyDM8RpvmvmNO5UHmKZEraQPHYRn38R8D/5XAvLY9enEyJn4pe35CWdH39CrT1virxi+jheWW3yhskT+cpSaZo8dk4dYWDqqE1wnTdRHgNThwnBPykT5TEweZgV/Ic1UR4Dkz9A8PXARHkMTFAAdbcxUR47JvIg+GJmojwHULdKLfk/xYCkyfLYMX5gBdCXL4eokG/E0pC3Asj7vCt5C+vLNyyAM3nsGNsHwY8RR3veNgBvm4YEcC6PfgrALynHB9ZOnvZ7I5aGPPrH9kDwM1Cr2tSSf4cDWy2P/lEZQL5hW7lU2smjf/Q7CH6AmyiP/hEZQHYPtOS//D6RNFkefSPfQHDrQ1veolLe9cF1J88BVN/GlXw5BH959wFcyaNveJcDONzz9gHUtnEdwJ08B1AdM8cH1k6e9rvb5VIefUM7KoButakl/w4HtloevRSAe5WtXCrt5NE7tA2CG60myqN3UAaQXWIteWsLNVkevYNbILjFrS1fDlEhr3Vw65dH74AMIPvzruQtrC+vHaA+eWwf+AqChwuO9vybAaaP9QLUL88B1GTE8YG1k9cN0AB5bO/f5ACa1aaW/Dsc2Gp5DqBmUq1cKu3ksb1vQwUwVB49FICngSbKo6c3lxU8yjRRnkgImsMaKo+e3nU1Q+Y5rGny+fKMjIbIhsmj58P6v4NvGiIbJF974E1DZAPkc29O62mIbNyXfxVi+jhOc9hWOrCv9ryTRXNYGmXSNJAGajSToqmIZPxAMbYPfskeUK+S2n3UMaOejWR4VzG0A17JNtBLih4jdJ+nG6Wkf1PRtwH0h6WfFNX5cqm0WX8BG3wOTAyAY24AAAAASUVORK5CYII=';

async function readNotifMap() {
  try {
    const result = await chrome.storage.session.get(NOTIF_STORAGE_KEY);
    const map = result[NOTIF_STORAGE_KEY];
    return map && typeof map === 'object' ? map : {};
  } catch {
    return {};
  }
}

async function writeNotifMap(map) {
  const now = Date.now();
  const entries = Object.entries(map)
    .filter(([, meta]) => meta && now - (meta.createdAt || 0) < MAX_AGE_MS)
    .sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0))
    .slice(0, MAX_STORED_NOTIFS);
  const pruned = Object.fromEntries(entries);
  try {
    await chrome.storage.session.set({ [NOTIF_STORAGE_KEY]: pruned });
  } catch {
    // Ignore transient storage errors
  }
}

function sendTabMessageSafe(tabId, message) {
  return new Promise((resolve) => {
    try {
      chrome.tabs.sendMessage(tabId, message, (response) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(response || null);
      });
    } catch {
      resolve(null);
    }
  });
}

async function createSmartNotification(payload, sender) {
  const {
    cascadeId,
    kind = 'request',
    title = 'Antigravity',
    message = 'Agent requires attention',
    contextMessage = '',
    origin = ''
  } = payload || {};

  if (!cascadeId) return { ok: false, error: 'Missing cascadeId' };

  const tabId = sender && sender.tab ? sender.tab.id : undefined;
  const windowId = sender && sender.tab ? sender.tab.windowId : undefined;
  let safeOrigin = origin;
  if (!safeOrigin && sender && sender.url) {
    try {
      safeOrigin = new URL(sender.url).origin;
    } catch {
      safeOrigin = 'http://localhost:4400';
    }
  }
  if (!safeOrigin) safeOrigin = 'http://localhost:4400';

  const map = await readNotifMap();

  for (const [existingId, meta] of Object.entries(map)) {
    if (meta && meta.cascadeId === cascadeId && meta.kind === kind) {
      try {
        await chrome.notifications.clear(existingId);
      } catch {
        // Ignore
      }
      delete map[existingId];
    }
  }

  const notificationId = `agy_${kind}_${cascadeId}_${Date.now()}`;
  const options = {
    type: 'basic',
    iconUrl: ICON_DATA_URL,
    title: String(title).slice(0, 120),
    message: String(message).slice(0, 220),
    priority: kind === 'request' ? 2 : 1,
    requireInteraction: false
  };

  if (contextMessage) {
    options.contextMessage = String(contextMessage).slice(0, 80);
  }

  await new Promise((resolve) => {
    try {
      chrome.notifications.create(notificationId, options, () => {
        void chrome.runtime.lastError;
        resolve();
      });
    } catch {
      resolve();
    }
  });

  map[notificationId] = {
    tabId,
    windowId,
    origin: safeOrigin,
    cascadeId,
    kind,
    createdAt: Date.now()
  };

  await writeNotifMap(map);
  return { ok: true, notificationId };
}

async function clearCascadeNotifications(cascadeId) {
  if (!cascadeId) return { ok: true };
  const map = await readNotifMap();
  let changed = false;
  for (const [id, meta] of Object.entries(map)) {
    if (meta && meta.cascadeId === cascadeId) {
      try {
        await chrome.notifications.clear(id);
      } catch {
        // Ignore
      }
      delete map[id];
      changed = true;
    }
  }
  if (changed) {
    await writeNotifMap(map);
  }
  return { ok: true };
}

async function focusAndNavigateTab(tab, origin, cascadeId) {
  const targetUrl = `${origin}/c/${encodeURIComponent(cascadeId)}`;
  try {
    if (typeof tab.windowId === 'number') {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
    await chrome.tabs.update(tab.id, { active: true });
  } catch {
    // Continue to navigation attempt
  }

  const response = await sendTabMessageSafe(tab.id, {
    type: 'AGY_NAVIGATE',
    cascadeId
  });
  if (response && response.ok) {
    return;
  }

  try {
    await chrome.tabs.update(tab.id, { url: targetUrl, active: true });
  } catch {
    try {
      await chrome.tabs.create({ url: targetUrl, active: true });
    } catch {
      // Ignore
    }
  }
}

chrome.notifications.onClicked.addListener(async (notificationId) => {
  const map = await readNotifMap();
  const meta = map[notificationId];

  try {
    await chrome.notifications.clear(notificationId);
  } catch {
    // Ignore
  }

  if (!meta) return;

  delete map[notificationId];
  await writeNotifMap(map);

  const { tabId, origin, cascadeId } = meta;
  const targetUrl = `${origin}/c/${encodeURIComponent(cascadeId)}`;

  if (typeof tabId === 'number') {
    try {
      const existingTab = await chrome.tabs.get(tabId);
      if (existingTab && existingTab.id) {
        await focusAndNavigateTab(existingTab, origin, cascadeId);
        return;
      }
    } catch {
      // Original tab was closed
    }
  }

  try {
    const matchingTabs = await chrome.tabs.query({ url: `${origin}/*` });
    if (matchingTabs && matchingTabs.length > 0) {
      await focusAndNavigateTab(matchingTabs[0], origin, cascadeId);
      return;
    }
  } catch {
    // Ignore query failure
  }

  try {
    await chrome.tabs.create({ url: targetUrl, active: true });
  } catch {
    // Ignore
  }
});

chrome.notifications.onClosed.addListener(async (notificationId) => {
  const map = await readNotifMap();
  if (map[notificationId]) {
    delete map[notificationId];
    await writeNotifMap(map);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return;

  const respondAsync = (promise) => {
    let sent = false;
    const safeRespond = (val) => {
      if (sent) return;
      sent = true;
      try {
        sendResponse(val);
      } catch {
        // Channel already closed
      }
    };

    Promise.resolve(promise)
      .then((res) => safeRespond(res || { ok: true }))
      .catch((err) => safeRespond({ ok: false, error: String(err) }))
      .finally(() => safeRespond({ ok: false }));
  };

  if (message.type === 'AGY_NOTIFY') {
    respondAsync(createSmartNotification(message.payload, sender));
    return true;
  }

  if (message.type === 'AGY_CLEAR_CASCADE_NOTIFICATIONS') {
    respondAsync(clearCascadeNotifications(message.cascadeId));
    return true;
  }

  // Return undefined for non-matching messages so Chrome never waits for an async response
});
