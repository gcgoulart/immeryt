importScripts('storage.js');

const Storage = self.YOCF_Storage;

async function updateBadgeForTab(tabId, stats) {
  if (typeof tabId !== 'number') return;

  try {
    if (!stats || !stats.enabled) {
      await chrome.action.setBadgeText({ tabId, text: 'OFF' });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#6b7280' });
      return;
    }

    const hidden = Number(stats.hidden) || 0;
    if (hidden > 0) {
      const label = hidden > 99 ? '99+' : String(hidden);
      await chrome.action.setBadgeText({ tabId, text: label });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#cc0000' });
    } else {
      await chrome.action.setBadgeText({ tabId, text: '' });
    }
  } catch (_err) {
    // Tab may have closed before badge update completed.
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const current = await Storage.getSettings();
  await Storage.saveSettings(current);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'YOCF_STATS_UPDATE' && sender.tab && typeof sender.tab.id === 'number') {
    updateBadgeForTab(sender.tab.id, message.stats);
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
