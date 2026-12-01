(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.YOCF_Storage = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  const SETTINGS_KEY = 'yocf_settings_v1';
  const CACHE_KEY = 'yocf_caption_cache_v4';
  const LEGACY_CACHE_KEYS = [
    'yocf_caption_cache_v1',
    'yocf_caption_cache_v2',
    'yocf_caption_cache_v3'
  ];

  const DEFAULT_SETTINGS = {
    enabled: true,
    language: 'pt',
    requireOriginalAudio: true,
    autoSearchCcFilter: true,
    autoLoadMore: true,
    interests: []
  };

  const TTL_HAS_CAPTIONS_MS = 24 * 60 * 60 * 1000;
  const TTL_NO_CAPTIONS_MS = 6 * 60 * 60 * 1000;
  const TTL_LIVE_MS = 5 * 60 * 1000;
  const MAX_CACHE_ENTRIES = 4000;

  let memoryCache = null;
  let cacheLoadPromise = null;
  let pendingWrites = new Map();
  let pendingDeletes = new Set();
  let flushTimer = null;

  function hasChromeStorage() {
    return (
      typeof chrome !== 'undefined' &&
      chrome.storage &&
      chrome.storage.local
    );
  }

  function computeTtlMs(langs, isLiveNow) {
    if (isLiveNow) return TTL_LIVE_MS;
    return Array.isArray(langs) && langs.length > 0
      ? TTL_HAS_CAPTIONS_MS
      : TTL_NO_CAPTIONS_MS;
  }

  function isCacheEntryValid(entry, now = Date.now()) {
    if (!entry || typeof entry !== 'object') return false;
    if (!Array.isArray(entry.langs)) return false;
    if (typeof entry.checkedAt !== 'number') return false;
    const ttl =
      typeof entry.ttl === 'number'
        ? entry.ttl
        : computeTtlMs(entry.langs, Boolean(entry.isLiveNow));
    return now - entry.checkedAt < ttl;
  }

  function pruneCacheObject(cacheObj, now = Date.now(), maxEntries = MAX_CACHE_ENTRIES) {
    const validEntries = [];
    for (const [videoId, entry] of Object.entries(cacheObj || {})) {
      if (isCacheEntryValid(entry, now)) {
        validEntries.push([videoId, entry]);
      }
    }

    if (validEntries.length > maxEntries) {
      validEntries.sort((a, b) => (b[1].checkedAt || 0) - (a[1].checkedAt || 0));
      validEntries.length = maxEntries;
    }

    return Object.fromEntries(validEntries);
  }

  function mergeCacheObjects(storedObj, updatesMap, deletesSet, now = Date.now()) {
    const merged = { ...(storedObj || {}) };
    if (deletesSet) {
      for (const id of deletesSet) {
        delete merged[id];
      }
    }
    if (updatesMap) {
      for (const [id, entry] of updatesMap.entries()) {
        merged[id] = entry;
      }
    }
    return pruneCacheObject(merged, now);
  }

  function normalizeInterests(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim().slice(0, 40);
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(trimmed);
      if (out.length >= 15) break;
    }
    return out;
  }

  function normalizeSettings(saved) {
    if (!saved || typeof saved !== 'object') {
      return { ...DEFAULT_SETTINGS, interests: [] };
    }
    return {
      enabled:
        typeof saved.enabled === 'boolean'
          ? saved.enabled
          : DEFAULT_SETTINGS.enabled,
      language:
        typeof saved.language === 'string' && saved.language.trim()
          ? saved.language.trim()
          : DEFAULT_SETTINGS.language,
      requireOriginalAudio:
        typeof saved.requireOriginalAudio === 'boolean'
          ? saved.requireOriginalAudio
          : DEFAULT_SETTINGS.requireOriginalAudio,
      autoSearchCcFilter:
        typeof saved.autoSearchCcFilter === 'boolean'
          ? saved.autoSearchCcFilter
          : DEFAULT_SETTINGS.autoSearchCcFilter,
      autoLoadMore:
        typeof saved.autoLoadMore === 'boolean'
          ? saved.autoLoadMore
          : DEFAULT_SETTINGS.autoLoadMore,
      interests: normalizeInterests(saved.interests)
    };
  }

  async function getSettings() {
    if (!hasChromeStorage()) {
      return { ...DEFAULT_SETTINGS };
    }
    const result = await chrome.storage.local.get(SETTINGS_KEY);
    return normalizeSettings(result[SETTINGS_KEY]);
  }

  async function saveSettings(partial) {
    const current = await getSettings();
    const next = normalizeSettings({
      ...current,
      ...(partial || {})
    });
    if (hasChromeStorage()) {
      await chrome.storage.local.set({ [SETTINGS_KEY]: next });
    }
    return next;
  }

  async function loadCache() {
    if (memoryCache !== null) return memoryCache;
    if (cacheLoadPromise !== null) return cacheLoadPromise;

    cacheLoadPromise = (async () => {
      if (!hasChromeStorage()) {
        memoryCache = {};
        return memoryCache;
      }
      try {
        const result = await chrome.storage.local.get(CACHE_KEY);
        const raw = result[CACHE_KEY];
        memoryCache =
          raw && typeof raw === 'object' ? pruneCacheObject(raw) : {};
        chrome.storage.local.remove(LEGACY_CACHE_KEYS).catch(() => {});
      } catch (_err) {
        memoryCache = {};
      }
      return memoryCache;
    })().finally(() => {
      cacheLoadPromise = null;
    });

    return cacheLoadPromise;
  }

  async function getCachedVideoInfo(videoId) {
    const cache = await loadCache();
    const entry = cache[videoId];
    if (!isCacheEntryValid(entry)) {
      if (entry) {
        delete cache[videoId];
        pendingWrites.delete(videoId);
        pendingDeletes.add(videoId);
        scheduleFlush();
      }
      return null;
    }
    return entry;
  }

  async function setCachedVideoInfo(
    videoId,
    langs,
    isLiveNow,
    audioLang = null,
    dubbedLangs = [],
    originalConfirmed = false
  ) {
    const cache = await loadCache();
    const cleanLangs = Array.isArray(langs) ? langs : [];
    const cleanAudioLang =
      typeof audioLang === 'string' && audioLang.trim()
        ? audioLang.trim().toLowerCase()
        : null;
    const cleanDubbedLangs = Array.isArray(dubbedLangs) ? dubbedLangs : [];
    const entry = {
      langs: cleanLangs,
      audioLang: cleanAudioLang,
      dubbedLangs: cleanDubbedLangs,
      originalConfirmed: Boolean(originalConfirmed),
      isLiveNow: Boolean(isLiveNow),
      checkedAt: Date.now(),
      ttl: computeTtlMs(cleanLangs, isLiveNow)
    };
    cache[videoId] = entry;
    pendingDeletes.delete(videoId);
    pendingWrites.set(videoId, entry);
    scheduleFlush();
  }

  function scheduleFlush() {
    if (!hasChromeStorage()) return;
    if (flushTimer !== null) return;
    flushTimer = setTimeout(async () => {
      flushTimer = null;
      if (pendingWrites.size === 0 && pendingDeletes.size === 0) return;

      const writesSnapshot = new Map(pendingWrites);
      const deletesSnapshot = new Set(pendingDeletes);
      pendingWrites.clear();
      pendingDeletes.clear();

      try {
        const latestResult = await chrome.storage.local.get(CACHE_KEY);
        const latestStored =
          latestResult[CACHE_KEY] && typeof latestResult[CACHE_KEY] === 'object'
            ? latestResult[CACHE_KEY]
            : {};
        const merged = mergeCacheObjects(
          latestStored,
          writesSnapshot,
          deletesSnapshot
        );
        memoryCache = merged;
        await chrome.storage.local.set({ [CACHE_KEY]: merged });
      } catch (_err) {
        // Ignore transient storage quota errors.
      }
    }, 1500);
  }

  async function clearCache() {
    memoryCache = {};
    cacheLoadPromise = null;
    pendingWrites.clear();
    pendingDeletes.clear();
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (hasChromeStorage()) {
      await chrome.storage.local.remove(CACHE_KEY);
    }
  }

  return {
    SETTINGS_KEY,
    CACHE_KEY,
    DEFAULT_SETTINGS,
    TTL_HAS_CAPTIONS_MS,
    TTL_NO_CAPTIONS_MS,
    TTL_LIVE_MS,
    computeTtlMs,
    isCacheEntryValid,
    pruneCacheObject,
    mergeCacheObjects,
    normalizeSettings,
    getSettings,
    saveSettings,
    getCachedVideoInfo,
    setCachedVideoInfo,
    clearCache
  };
});
