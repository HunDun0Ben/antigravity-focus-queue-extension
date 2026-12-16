/**
 * Antigravity Focus Queue — Extension Popup Controller (popup.js)
 */

const SETTINGS_KEY = 'agy_focus_settings_v1';

const DEFAULT_SETTINGS = {
  notifyOnCompleted: true,
  requestNotifyMode: 'smart',
  updateDocumentTitle: true,
  maxVisiblePerSection: 3,
  unreadBootstrapHours: 2,
  verticalAnchor: 'middle',
  railMode: 'auto',
  mockMode: false,
  manualCollapsed: false
};

const els = {
  railMode: document.getElementById('railMode'),
  verticalAnchor: document.getElementById('verticalAnchor'),
  notifyOnCompleted: document.getElementById('notifyOnCompleted'),
  requestNotifyMode: document.getElementById('requestNotifyMode'),
  updateDocumentTitle: document.getElementById('updateDocumentTitle'),
  maxVisiblePerSection: document.getElementById('maxVisiblePerSection'),
  unreadBootstrapHours: document.getElementById('unreadBootstrapHours'),
  mockMode: document.getElementById('mockMode'),
  testNotifyBtn: document.getElementById('testNotifyBtn'),
  resetCollapseBtn: document.getElementById('resetCollapseBtn'),
  statusNote: document.getElementById('statusNote')
};

function showStatus(text) {
  els.statusNote.textContent = text;
  window.clearTimeout(showStatus._t);
  showStatus._t = window.setTimeout(() => {
    els.statusNote.textContent = '';
  }, 2400);
}

async function loadSettings() {
  try {
    const res = await chrome.storage.local.get(SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS, ...(res[SETTINGS_KEY] || {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

async function saveSettings(patch) {
  const current = await loadSettings();
  const next = { ...current, ...patch };
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

async function sendToActiveTab(message) {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs || !tabs[0] || typeof tabs[0].id !== 'number') return null;
    return await chrome.tabs.sendMessage(tabs[0].id, message);
  } catch {
    return null;
  }
}

async function init() {
  const settings = await loadSettings();

  els.railMode.value = settings.railMode || 'auto';
  els.verticalAnchor.value = settings.verticalAnchor || 'middle';
  els.notifyOnCompleted.checked = Boolean(settings.notifyOnCompleted);
  els.requestNotifyMode.value = settings.requestNotifyMode || 'smart';
  els.updateDocumentTitle.checked = Boolean(settings.updateDocumentTitle);
  els.maxVisiblePerSection.value = String(settings.maxVisiblePerSection || 3);
  els.unreadBootstrapHours.value = String(
    settings.unreadBootstrapHours !== undefined ? settings.unreadBootstrapHours : 2
  );
  els.mockMode.checked = Boolean(settings.mockMode);

  els.railMode.addEventListener('change', async () => {
    await saveSettings({ railMode: els.railMode.value, manualCollapsed: false });
    showStatus('Updated rail display mode.');
  });

  els.verticalAnchor.addEventListener('change', async () => {
    await saveSettings({ verticalAnchor: els.verticalAnchor.value });
    showStatus('Updated vertical anchor position.');
  });

  els.notifyOnCompleted.addEventListener('change', async () => {
    await saveSettings({ notifyOnCompleted: els.notifyOnCompleted.checked });
    showStatus('Saved notification setting.');
  });

  els.requestNotifyMode.addEventListener('change', async () => {
    await saveSettings({ requestNotifyMode: els.requestNotifyMode.value });
    showStatus('Saved approval alert mode.');
  });

  els.updateDocumentTitle.addEventListener('change', async () => {
    await saveSettings({ updateDocumentTitle: els.updateDocumentTitle.checked });
    showStatus('Updated tab title badge preference.');
  });

  els.maxVisiblePerSection.addEventListener('change', async () => {
    await saveSettings({ maxVisiblePerSection: Number(els.maxVisiblePerSection.value) || 3 });
    showStatus('Updated visible row cap.');
  });

  els.unreadBootstrapHours.addEventListener('change', async () => {
    await saveSettings({ unreadBootstrapHours: Number(els.unreadBootstrapHours.value) || 0 });
    showStatus('Updated recent unread window.');
  });

  els.mockMode.addEventListener('change', async () => {
    const enabled = els.mockMode.checked;
    await saveSettings({ mockMode: enabled });
    showStatus(enabled ? 'Mock Demo enabled on Antigravity tabs.' : 'Mock Demo disabled.');
  });

  els.testNotifyBtn.addEventListener('click', async () => {
    const resp = await sendToActiveTab({ type: 'AGY_TRIGGER_TEST_NOTIFICATION' });
    if (resp && resp.ok) {
      showStatus('Test notification dispatched from active tab.');
      return;
    }

    try {
      await chrome.runtime.sendMessage({
        type: 'AGY_NOTIFY',
        payload: {
          cascadeId: '68fffb43-3736-4838-8f9d-207ee00356a1',
          kind: 'request',
          title: 'Command approval · Refactor SQLite pooling',
          message: 'Agent wants to run: pnpm test --filter @core/db',
          contextMessage: 'Antigravity Focus Queue (Test)',
          origin: 'http://localhost:4400'
        }
      });
      showStatus('Test notification sent via background worker.');
    } catch {
      showStatus('Unable to dispatch notification.');
    }
  });

  els.resetCollapseBtn.addEventListener('click', async () => {
    els.railMode.value = 'auto';
    els.verticalAnchor.value = 'middle';
    await saveSettings({ manualCollapsed: false, railMode: 'auto', verticalAnchor: 'middle' });
    showStatus('Restored default 3-stage Middle layout.');
  });
}

init();
