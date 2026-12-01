(function () {
  if (window.__YOCF_INITIALIZED__) return;
  window.__YOCF_INITIALIZED__ = true;

  const Languages = window.YOCF_Languages;
  const Parser = window.YOCF_CaptionParser;
  const Discovery = window.YOCF_Discovery;
  const Storage = window.YOCF_Storage;
  const t = window.YOCF_I18n.t;

  const SESSION_ENABLED_HINT_KEY = 'yocf_enabled_hint';

  // Apply hide-first root gate synchronously at document_start so unverified videos never flash.
  function applyRootActiveClass(enabled) {
    if (document.documentElement) {
      document.documentElement.classList.toggle('yocf-active', Boolean(enabled));
    }
    try {
      sessionStorage.setItem(SESSION_ENABLED_HINT_KEY, enabled ? '1' : '0');
    } catch (_err) {
      // Ignore restricted sessionStorage contexts.
    }
  }

  try {
    const hint = sessionStorage.getItem(SESSION_ENABLED_HINT_KEY);
    if (hint !== '0') {
      document.documentElement.classList.add('yocf-active');
    }
  } catch (_err) {
    document.documentElement.classList.add('yocf-active');
  }

  const CARD_SELECTORS = [
    'ytd-rich-item-renderer',
    'ytd-video-renderer',
    'ytd-compact-video-renderer',
    'ytd-grid-video-renderer',
    'ytd-playlist-video-renderer',
    'ytd-reel-item-renderer',
    'ytd-radio-renderer',
    'ytd-playlist-renderer',
    'ytd-compact-radio-renderer',
    'ytd-compact-playlist-renderer',
    'ytm-shorts-lockup-view-model-v2',
    'ytm-shorts-lockup-view-model',
    'yt-lockup-view-model',
    'ytd-backstage-post-thread-renderer',
    'ytd-backstage-post-renderer',
    'ytd-post-renderer',
    'ytd-shared-post-renderer'
  ];

  const COMBINED_CARD_SELECTOR = CARD_SELECTORS.join(',');

  const SHELF_SELECTORS = [
    'ytd-reel-shelf-renderer',
    'ytd-rich-shelf-renderer',
    'grid-shelf-view-model',
    'ytd-shelf-renderer',
    'ytd-rich-grid-row'
  ];

  const COMBINED_SHELF_SELECTOR = SHELF_SELECTORS.join(',');

  const INACTIVE_PAGE_SELECTOR = [
    'ytd-page-manager > [hidden]',
    'ytd-browse[hidden]',
    'ytd-search[hidden]',
    'ytd-watch-flexy[hidden]',
    'ytd-watch-grid[hidden]',
    'ytd-shorts[hidden]'
  ].join(',');

  const EXCLUDED_ZONE_SELECTOR = [
    INACTIVE_PAGE_SELECTOR,
    '#movie_player',
    'ytd-miniplayer',
    'ytd-popup-container',
    'ytd-watch-metadata',
    '#comments',
    '#masthead',
    '#guide',
    'ytd-mini-guide-renderer',
    'ytd-playlist-panel-renderer'
  ].join(',');

  const IGNORED_MUTATION_ZONE_SELECTOR = [
    '#movie_player',
    '#yocf-status-banner',
    'ytd-live-chat-frame',
    'ytd-miniplayer'
  ].join(',');

  // Non-video items we leave visible as passthrough (channels and ads).
  const PASSTHROUGH_INNER_SELECTOR = [
    'ytd-ad-slot-renderer',
    'ytd-in-feed-ad-layout-renderer',
    'ad-badge-view-model',
    'ytd-promoted-sparkles-web-renderer',
    'ytd-channel-renderer'
  ].join(',');

  // Community posts (hidden when filter is active, except on a channel's dedicated Posts/Community tab).
  const POST_INNER_SELECTOR = [
    'ytd-backstage-post-thread-renderer',
    'ytd-backstage-post-renderer',
    'ytd-post-renderer',
    'ytd-shared-post-renderer'
  ].join(',');

  const POST_CARD_TAGS = new Set([
    'ytd-backstage-post-thread-renderer',
    'ytd-backstage-post-renderer',
    'ytd-post-renderer',
    'ytd-shared-post-renderer'
  ]);

  // Mixes, albums, and playlists that do not represent a single verified captioned video.
  const COLLECTION_INNER_SELECTOR = [
    'yt-collections-stack',
    'yt-collection-thumbnail-view-model',
    'ytd-playlist-thumbnail',
    'ytd-playlist-renderer',
    'ytd-radio-renderer',
    'ytd-compact-playlist-renderer',
    'ytd-compact-radio-renderer'
  ].join(',');

  const COLLECTION_CARD_TAGS = new Set([
    'ytd-radio-renderer',
    'ytd-playlist-renderer',
    'ytd-compact-radio-renderer',
    'ytd-compact-playlist-renderer'
  ]);

  const PREFERRED_LINK_SELECTORS = [
    'a#thumbnail[href]',
    'a#video-title[href]',
    'a#video-title-link[href]',
    'a.yt-lockup-view-model__content-image[href]',
    'a.yt-lockup-metadata-view-model__title[href]',
    'a.shortsLockupViewModelHostEndpoint[href]',
    'a[href*="/watch?v="]',
    'a[href*="/shorts/"]',
    'a[href*="/live/"]'
  ];

  const MAX_CONCURRENCY = 4;
  const RATE_LIMIT_COOLDOWN_MS = 15000;
  const MAX_AUTO_LOAD_NUDGES = 12;
  const MIN_APPROVED_FOR_FEED_FILL = 10;

  let settings = { ...Storage.DEFAULT_SETTINGS };
  let ytConfigCache = null;

  // card element -> { kind: 'video' | 'collection' | 'passthrough', videoId: string | null, state: 'pending' | 'visible' | 'hidden' | 'passthrough' }
  const trackedCards = new Map();
  // videoId -> Set<HTMLElement>
  const cardsByVideoId = new Map();
  // videoId -> { langs: string[], audioLang: string | null, isLiveNow: boolean }
  const resolvedVideos = new Map();
  // videoId -> Promise
  const inFlightVideos = new Map();
  // videoId -> number of transient retries attempted
  const retryCounts = new Map();

  // FIFO queue preserving natural top-to-bottom DOM order so top videos appear first.
  const fetchQueue = [];
  const queuedVideoIds = new Set();

  let activeRequests = 0;
  let rateLimitedUntil = 0;
  let retryTimer = null;
  let scanScheduled = false;
  let statsTimer = null;
  let shelfSyncScheduled = false;
  let noticeDismissedForUrl = null;
  let lastReportedStatsKey = '';
  let lastNudgeUrl = '';
  let autoNudgeCount = 0;
  let autoLoadStoppedForUrl = null;
  let lastAutoCcQuery = null;

  function isPlaylistsDedicatedPage() {
    const path = location.pathname.toLowerCase();
    return path === '/feed/playlists' || /\/playlists\/?$/.test(path);
  }

  function isPostsDedicatedPage() {
    const path = location.pathname.toLowerCase();
    return /\/(posts|community)\/?$/.test(path);
  }

  function isWatchOrShortsPlaybackPage() {
    const path = location.pathname.toLowerCase();
    return path === '/watch' || path.startsWith('/shorts/') || path.startsWith('/live/');
  }

  function readYouTubePageConfig() {
    if (ytConfigCache) return ytConfigCache;

    let apiKey = null;
    const scripts = document.scripts;
    for (let i = 0; i < scripts.length; i++) {
      const text = scripts[i].textContent;
      if (!text || text.length < 40) continue;
      const keyMatch = text.match(/"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/);
      if (keyMatch) {
        apiKey = keyMatch[1];
        break;
      }
    }

    ytConfigCache = { apiKey };
    return ytConfigCache;
  }

  async function fetchViaWatchHtml(videoId) {
    const response = await fetch(
      `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
      { credentials: 'same-origin' }
    );

    if (response.status === 429) {
      return { rateLimited: true };
    }

    if (!response.ok) {
      return { failed: true };
    }

    const html = await response.text();
    const info = Parser.extractOfficialInfoFromWatchHtml(html);
    return {
      rateLimited: false,
      failed: !info.reliable,
      langs: info.langs,
      audioLang: info.audioLang,
      dubbedLangs: info.dubbedLangs,
      originalConfirmed: info.originalConfirmed,
      isLiveNow: info.isLiveNow
    };
  }

  async function fetchViaAndroidInnerTube(videoId) {
    const { apiKey } = readYouTubePageConfig();
    const endpoint = apiKey
      ? `https://www.youtube.com/youtubei/v1/player?key=${encodeURIComponent(apiKey)}&prettyPrint=false`
      : 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false';

    const response = await fetch(endpoint, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
        context: {
          client: {
            clientName: 'ANDROID',
            clientVersion: '20.10.38',
            androidSdkVersion: 30,
            hl: 'en',
            gl: 'US'
          }
        }
      })
    });

    if (response.status === 429) {
      return { rateLimited: true };
    }

    if (!response.ok) {
      return { failed: true };
    }

    const data = await response.json();
    const info = Parser.extractOfficialInfoFromPlayerResponse(data);
    const reliable =
      info.status === 'OK' ||
      info.status === 'LIVE_STREAM_OFFLINE' ||
      info.langs.length > 0;

    return {
      rateLimited: false,
      failed: !reliable,
      langs: info.langs,
      audioLang: info.audioLang,
      dubbedLangs: info.dubbedLangs,
      originalConfirmed: info.originalConfirmed,
      isLiveNow: info.isLiveNow
    };
  }

  async function fetchOfficialCaptions(videoId) {
    try {
      const primary = await fetchViaWatchHtml(videoId);
      if (primary.rateLimited) return primary;
      if (!primary.failed) {
        return primary;
      }

      const fallback = await fetchViaAndroidInnerTube(videoId);
      if (fallback.rateLimited) return fallback;
      if (!fallback.failed) {
        return fallback;
      }

      return { failed: true };
    } catch (_err) {
      return { failed: true };
    }
  }

  function isMixOrPlaylistCard(card) {
    const tag = card.tagName.toLowerCase();
    if (COLLECTION_CARD_TAGS.has(tag)) return true;

    if (card.querySelector(COLLECTION_INNER_SELECTOR)) {
      return true;
    }

    const links = card.querySelectorAll('a[href]');
    for (let i = 0; i < links.length; i++) {
      const href = links[i].getAttribute('href');
      if (Parser.isMixOrPlaylistUrl(href)) {
        return true;
      }
    }

    return false;
  }

  function isCommunityPostCard(card) {
    const tag = card.tagName.toLowerCase();
    if (POST_CARD_TAGS.has(tag)) return true;
    return Boolean(card.querySelector(POST_INNER_SELECTOR) || card.querySelector('a[href*="/post/"]'));
  }

  function classifyCard(card) {
    if (!card || !card.isConnected) return null;
    if (card.closest(EXCLUDED_ZONE_SELECTOR)) return null;

    // Ignore nested cards; manage only the outermost wrapper.
    if (card.parentElement && card.parentElement.closest(COMBINED_CARD_SELECTOR)) {
      return null;
    }

    // Channels and ads pass through untouched.
    if (card.querySelector(PASSTHROUGH_INNER_SELECTOR)) {
      return { kind: 'passthrough', videoId: null };
    }

    // Community posts are hidden when filtering, except on a channel's Posts/Community tab.
    if (isCommunityPostCard(card)) {
      if (isPostsDedicatedPage()) {
        return { kind: 'passthrough', videoId: null };
      }
      return { kind: 'collection', videoId: null };
    }

    // Mixes, albums, and playlists are hidden when filtering, except on dedicated Playlists pages.
    if (isMixOrPlaylistCard(card)) {
      if (isPlaylistsDedicatedPage()) {
        return { kind: 'passthrough', videoId: null };
      }
      return { kind: 'collection', videoId: null };
    }

    for (const selector of PREFERRED_LINK_SELECTORS) {
      const link = card.querySelector(selector);
      if (link) {
        const id = Parser.extractVideoIdFromUrl(link.getAttribute('href'));
        if (id) return { kind: 'video', videoId: id };
      }
    }

    return null;
  }

  function doesVideoPassFilter(info) {
    const hasOfficialCaption = Languages.hasMatchingLanguage(
      settings.language,
      info.langs
    );
    if (!hasOfficialCaption) return false;

    if (settings.requireOriginalAudio) {
      if (!info.audioLang) return false;

      const matchesOriginal = Languages.spokenLanguageMatches(
        settings.language,
        info.audioLang
      );
      if (!matchesOriginal) return false;

      const isSelectedDubbed =
        Array.isArray(info.dubbedLangs) &&
        info.dubbedLangs.some((lang) =>
          Languages.spokenLanguageMatches(settings.language, lang)
        );

      if (isSelectedDubbed && !info.originalConfirmed) return false;
    }

    return true;
  }

  function registerCard(card, classification) {
    const existing = trackedCards.get(card);
    if (
      existing &&
      existing.kind === classification.kind &&
      existing.videoId === classification.videoId
    ) {
      return;
    }

    if (existing) {
      unregisterCard(card);
    }

    if (classification.kind === 'passthrough') {
      trackedCards.set(card, { kind: 'passthrough', videoId: null, state: 'passthrough' });
      card.dataset.yocfManaged = 'passthrough';
      applyCardVisibility(card, 'passthrough');
      return;
    }

    if (classification.kind === 'collection') {
      trackedCards.set(card, { kind: 'collection', videoId: null, state: 'hidden' });
      card.dataset.yocfManaged = 'collection';
      applyCardVisibility(card, settings.enabled ? 'hidden' : 'visible');
      return;
    }

    const videoId = classification.videoId;
    trackedCards.set(card, { kind: 'video', videoId, state: 'pending' });
    card.dataset.yocfManaged = 'video';
    card.dataset.yocfVideoId = videoId;

    let set = cardsByVideoId.get(videoId);
    if (!set) {
      set = new Set();
      cardsByVideoId.set(videoId, set);
    }
    set.add(card);

    if (!settings.enabled) {
      applyCardVisibility(card, 'visible');
      return;
    }

    const resolved = resolvedVideos.get(videoId);
    if (resolved) {
      evaluateCardWithInfo(card, resolved);
      return;
    }

    // Keep hidden until verified (hide-first mode), then reveal ONLY if approved.
    applyCardVisibility(card, 'pending');
    ensureVideoChecked(videoId);
  }

  function unregisterCard(card) {
    const existing = trackedCards.get(card);
    if (!existing) return;

    if (existing.videoId) {
      const set = cardsByVideoId.get(existing.videoId);
      if (set) {
        set.delete(card);
        if (set.size === 0) {
          cardsByVideoId.delete(existing.videoId);
        }
      }
    }

    trackedCards.delete(card);
    card.classList.remove('yocf-hidden', 'yocf-approved', 'yocf-passthrough');
    delete card.dataset.yocfManaged;
    delete card.dataset.yocfVideoId;

    scheduleShelfSync();
  }

  function applyCardVisibility(card, state) {
    const meta = trackedCards.get(card);
    if (meta) {
      meta.state = state;
    }

    if (!settings.enabled) {
      card.classList.remove('yocf-hidden', 'yocf-approved', 'yocf-passthrough');
      scheduleShelfSync();
      return;
    }

    if (state === 'passthrough') {
      card.classList.add('yocf-passthrough');
      card.classList.remove('yocf-hidden', 'yocf-approved');
    } else if (state === 'visible') {
      card.classList.add('yocf-approved');
      card.classList.remove('yocf-hidden', 'yocf-passthrough');
    } else if (state === 'hidden') {
      card.classList.add('yocf-hidden');
      card.classList.remove('yocf-approved', 'yocf-passthrough');
    } else {
      // 'pending': stays hidden by html.yocf-active CSS gate until approved.
      card.classList.remove('yocf-approved', 'yocf-passthrough', 'yocf-hidden');
    }

    scheduleShelfSync();
  }

  function evaluateCardWithInfo(card, info) {
    if (!settings.enabled) {
      applyCardVisibility(card, 'visible');
      return;
    }

    applyCardVisibility(card, doesVideoPassFilter(info) ? 'visible' : 'hidden');
  }

  function syncAllShelvesVisibility() {
    const shelves = document.querySelectorAll(COMBINED_SHELF_SELECTOR);
    for (let i = 0; i < shelves.length; i++) {
      const shelf = shelves[i];
      if (!settings.enabled || shelf.closest(INACTIVE_PAGE_SELECTOR)) {
        shelf.classList.remove('yocf-empty-container');
        continue;
      }

      if (shelf.querySelector('ytd-channel-renderer')) {
        shelf.classList.remove('yocf-empty-container');
        continue;
      }

      const candidateCards = shelf.querySelectorAll(COMBINED_CARD_SELECTOR);
      if (candidateCards.length === 0) {
        shelf.classList.remove('yocf-empty-container');
        continue;
      }

      // Hide shelf until at least one card inside is approved or passthrough.
      const hasVisibleCard = Boolean(
        shelf.querySelector('.yocf-approved, .yocf-passthrough')
      );
      shelf.classList.toggle('yocf-empty-container', !hasVisibleCard);
    }
  }

  function scheduleShelfSync() {
    if (shelfSyncScheduled) return;
    shelfSyncScheduled = true;
    requestAnimationFrame(() => {
      shelfSyncScheduled = false;
      syncAllShelvesVisibility();
    });
  }

  function findActiveContinuationElement() {
    const items = document.querySelectorAll('ytd-continuation-item-renderer');
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item.closest(INACTIVE_PAGE_SELECTOR) && !item.closest('#comments')) {
        return item;
      }
    }
    return null;
  }

  function canAutoNudgeFeed(visibleCount) {
    if (!settings.autoLoadMore) return false;
    if (isWatchOrShortsPlaybackPage()) return false;
    if (Date.now() < rateLimitedUntil) return false;
    if (autoLoadStoppedForUrl === location.href) return false;
    // Never hijack scroll if the user already scrolled down into the feed.
    if (visibleCount > 0 && window.scrollY > 120) return false;
    return document.documentElement.scrollHeight <= window.innerHeight + 500;
  }

  function maybeApplyAutoSearchCcFilter() {
    if (!settings.enabled || !settings.autoSearchCcFilter || !Discovery) return false;
    const redirectUrl = Discovery.getAutoCcSearchRedirectUrl(location.href);
    if (!redirectUrl) return false;

    try {
      const currentQuery = new URL(location.href).searchParams.get('search_query') || '';
      if (!currentQuery || lastAutoCcQuery === currentQuery) return false;
      lastAutoCcQuery = currentQuery;
      location.replace(redirectUrl);
      return true;
    } catch (_err) {
      return false;
    }
  }

  function nudgeYouTubeToLoadMore() {
    const continuation = findActiveContinuationElement();
    if (!continuation) return false;

    try {
      continuation.scrollIntoView({ behavior: 'instant', block: 'center' });
      window.dispatchEvent(new Event('scroll'));
      return true;
    } catch (_err) {
      return false;
    }
  }

  async function ensureVideoChecked(videoId) {
    if (resolvedVideos.has(videoId)) {
      applyResolvedVideoToCards(videoId, resolvedVideos.get(videoId));
      return;
    }

    if (inFlightVideos.has(videoId) || queuedVideoIds.has(videoId)) {
      return;
    }

    const cached = await Storage.getCachedVideoInfo(videoId);
    if (cached) {
      const info = {
        langs: cached.langs,
        audioLang: cached.audioLang || null,
        dubbedLangs: Array.isArray(cached.dubbedLangs) ? cached.dubbedLangs : [],
        originalConfirmed: Boolean(cached.originalConfirmed),
        isLiveNow: Boolean(cached.isLiveNow)
      };
      resolvedVideos.set(videoId, info);
      applyResolvedVideoToCards(videoId, info);
      scheduleStatsUpdate();
      return;
    }

    if (
      resolvedVideos.has(videoId) ||
      inFlightVideos.has(videoId) ||
      queuedVideoIds.has(videoId)
    ) {
      return;
    }

    queuedVideoIds.add(videoId);
    fetchQueue.push(videoId);
    pumpQueue();
  }

  function pumpQueue() {
    if (!settings.enabled) return;

    const now = Date.now();
    if (now < rateLimitedUntil) {
      scheduleRetryAfter(rateLimitedUntil - now + 200);
      return;
    }

    while (activeRequests < MAX_CONCURRENCY) {
      const videoId = fetchQueue.shift();
      if (!videoId) break;

      queuedVideoIds.delete(videoId);

      if (!cardsByVideoId.has(videoId)) continue;
      if (resolvedVideos.has(videoId)) {
        applyResolvedVideoToCards(videoId, resolvedVideos.get(videoId));
        continue;
      }

      runVideoFetch(videoId);
    }
  }

  function scheduleRetryAfter(ms) {
    if (retryTimer !== null) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      pumpQueue();
    }, ms);
  }

  function runVideoFetch(videoId) {
    activeRequests++;

    const task = fetchOfficialCaptions(videoId)
      .then(async (result) => {
        if (result.rateLimited) {
          rateLimitedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
          if (cardsByVideoId.has(videoId)) {
            queuedVideoIds.add(videoId);
            fetchQueue.unshift(videoId);
          }
          scheduleRetryAfter(RATE_LIMIT_COOLDOWN_MS + 250);
          return;
        }

        if (result.failed) {
          // Retry transient error once before marking hidden (never leak unverified videos).
          const attempts = retryCounts.get(videoId) || 0;
          if (attempts < 1 && cardsByVideoId.has(videoId)) {
            retryCounts.set(videoId, attempts + 1);
            setTimeout(() => {
              if (
                settings.enabled &&
                cardsByVideoId.has(videoId) &&
                !resolvedVideos.has(videoId) &&
                !inFlightVideos.has(videoId) &&
                !queuedVideoIds.has(videoId)
              ) {
                queuedVideoIds.add(videoId);
                fetchQueue.push(videoId);
                pumpQueue();
              }
            }, 2500);
            return;
          }

          const cards = cardsByVideoId.get(videoId);
          if (cards) {
            cards.forEach((card) => applyCardVisibility(card, 'hidden'));
          }
          return;
        }

        retryCounts.delete(videoId);
        const info = {
          langs: result.langs,
          audioLang: result.audioLang || null,
          dubbedLangs: Array.isArray(result.dubbedLangs) ? result.dubbedLangs : [],
          originalConfirmed: Boolean(result.originalConfirmed),
          isLiveNow: Boolean(result.isLiveNow)
        };
        resolvedVideos.set(videoId, info);
        await Storage.setCachedVideoInfo(
          videoId,
          info.langs,
          info.isLiveNow,
          info.audioLang,
          info.dubbedLangs,
          info.originalConfirmed
        );
        applyResolvedVideoToCards(videoId, info);
      })
      .finally(() => {
        activeRequests--;
        inFlightVideos.delete(videoId);
        scheduleStatsUpdate();
        pumpQueue();
      });

    inFlightVideos.set(videoId, task);
  }

  function applyResolvedVideoToCards(videoId, info) {
    const cards = cardsByVideoId.get(videoId);
    if (!cards) return;
    cards.forEach((card) => {
      if (card.isConnected && !card.closest(INACTIVE_PAGE_SELECTOR)) {
        evaluateCardWithInfo(card, info);
      }
    });
  }

  function pruneDisconnectedAndRecycledCards() {
    for (const [card, meta] of trackedCards.entries()) {
      if (!card.isConnected || card.closest(INACTIVE_PAGE_SELECTOR)) {
        unregisterCard(card);
        continue;
      }

      const current = classifyCard(card);
      if (!current) {
        unregisterCard(card);
      } else if (
        current.kind !== meta.kind ||
        current.videoId !== meta.videoId
      ) {
        unregisterCard(card);
        registerCard(card, current);
      }
    }
  }

  function scanPageForCards() {
    if (document.documentElement) {
      document.documentElement.classList.toggle('yocf-posts-page', isPostsDedicatedPage());
    }
    pruneDisconnectedAndRecycledCards();

    const candidates = document.querySelectorAll(COMBINED_CARD_SELECTOR);
    for (let i = 0; i < candidates.length; i++) {
      const card = candidates[i];
      const classification = classifyCard(card);
      if (classification) {
        registerCard(card, classification);
      }
    }

    scheduleShelfSync();
    scheduleStatsUpdate();
  }

  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    setTimeout(() => {
      scanScheduled = false;
      scanPageForCards();
    }, 180);
  }

  function reevaluateAllTrackedCards() {
    applyRootActiveClass(settings.enabled);

    if (!settings.enabled) {
      for (const card of trackedCards.keys()) {
        applyCardVisibility(card, 'visible');
      }
      document
        .querySelectorAll('.yocf-empty-container')
        .forEach((el) => el.classList.remove('yocf-empty-container'));
      removeStatusBanner();
      scheduleStatsUpdate();
      return;
    }

    for (const [card, meta] of trackedCards.entries()) {
      if (!card.isConnected || card.closest(INACTIVE_PAGE_SELECTOR)) continue;

      if (meta.kind === 'passthrough') {
        applyCardVisibility(card, 'passthrough');
        continue;
      }

      if (meta.kind === 'collection') {
        applyCardVisibility(card, 'hidden');
        continue;
      }

      const resolved = resolvedVideos.get(meta.videoId);
      if (resolved) {
        evaluateCardWithInfo(card, resolved);
      } else {
        applyCardVisibility(card, 'pending');
        ensureVideoChecked(meta.videoId);
      }
    }

    scheduleShelfSync();
    scheduleStatsUpdate();
  }

  async function recheckCurrentPage() {
    await Storage.clearCache();
    resolvedVideos.clear();
    retryCounts.clear();
    fetchQueue.length = 0;
    queuedVideoIds.clear();
    rateLimitedUntil = 0;
    noticeDismissedForUrl = null;
    autoNudgeCount = 0;

    for (const [card, meta] of trackedCards.entries()) {
      if (!card.isConnected || card.closest(INACTIVE_PAGE_SELECTOR)) continue;
      if (meta.kind === 'passthrough') {
        applyCardVisibility(card, 'passthrough');
        continue;
      }
      if (meta.kind === 'collection') {
        applyCardVisibility(card, settings.enabled ? 'hidden' : 'visible');
        continue;
      }
      applyCardVisibility(card, settings.enabled ? 'pending' : 'visible');
      if (settings.enabled) {
        ensureVideoChecked(meta.videoId);
      }
    }

    scanPageForCards();
  }

  function computeStats() {
    let visible = 0;
    let hidden = 0;
    let pending = 0;

    for (const [card, meta] of trackedCards.entries()) {
      if (!card.isConnected || card.closest(INACTIVE_PAGE_SELECTOR)) continue;
      if (meta.kind === 'passthrough') continue;

      if (!settings.enabled) {
        visible++;
      } else if (meta.state === 'hidden') {
        hidden++;
      } else if (meta.state === 'visible') {
        visible++;
      } else {
        pending++;
      }
    }

    return {
      enabled: settings.enabled,
      language: settings.language,
      requireOriginalAudio: settings.requireOriginalAudio,
      visible,
      hidden,
      pending,
      rateLimited: Date.now() < rateLimitedUntil
    };
  }

  function updateStatusBanner(stats) {
    if (!document.body) return;

    const currentUrl = location.href;
    if (lastNudgeUrl !== currentUrl) {
      lastNudgeUrl = currentUrl;
      autoNudgeCount = 0;
    }

    const batchFinishedWithFewMatches =
      stats.enabled &&
      stats.pending === 0 &&
      stats.hidden > 0 &&
      stats.visible < MIN_APPROVED_FOR_FEED_FILL;

    if (
      batchFinishedWithFewMatches &&
      autoNudgeCount < MAX_AUTO_LOAD_NUDGES &&
      canAutoNudgeFeed(stats.visible)
    ) {
      const nudged = nudgeYouTubeToLoadMore();
      if (nudged) {
        autoNudgeCount++;
      }
    }

    const isLoadingInitial =
      stats.enabled && stats.pending > 0 && stats.visible === 0;
    const isLoadingMoreFill =
      stats.enabled &&
      settings.autoLoadMore &&
      stats.pending > 0 &&
      stats.visible > 0 &&
      stats.visible < MIN_APPROVED_FOR_FEED_FILL &&
      autoNudgeCount > 0 &&
      autoLoadStoppedForUrl !== currentUrl;
    const isScreenEmpty =
      stats.enabled &&
      stats.pending === 0 &&
      stats.hidden > 0 &&
      stats.visible === 0;

    if (
      (!isLoadingInitial && !isLoadingMoreFill && !isScreenEmpty) ||
      noticeDismissedForUrl === currentUrl
    ) {
      removeStatusBanner();
      return;
    }

    const langLabel = Languages.getLanguageLabel(stats.language);
    let message;
    if (isLoadingInitial) {
      const countLabel =
        stats.pending === 1
          ? t('queueOne', undefined, '1 video in queue')
          : t('queueMany', stats.pending, `${stats.pending} videos in queue`);
      message = stats.requireOriginalAudio
        ? t('bannerFilteringAudio', [langLabel, countLabel],
            `Filtering videos spoken in ${langLabel} with official captions (${countLabel})...`)
        : t('bannerFiltering', [langLabel, countLabel],
            `Filtering videos with official captions in ${langLabel} (${countLabel})...`);
    } else if (isLoadingMoreFill) {
      message = t('bannerLoadingMore', [langLabel, stats.visible],
        `Looking for more videos in ${langLabel} (${stats.visible} found)...`);
    } else {
      message = stats.requireOriginalAudio
        ? t('bannerEmptyAudio', langLabel,
            `No video loaded here is spoken in ${langLabel} with official captions.`)
        : t('bannerEmpty', langLabel,
            `No video loaded here has official captions in ${langLabel}.`);
    }

    const hasMore = Boolean(findActiveContinuationElement());
    let banner = document.getElementById('yocf-status-banner');

    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'yocf-status-banner';

      const row = document.createElement('div');
      row.className = 'yocf-banner-row';

      const dot = document.createElement('span');
      dot.className = 'yocf-pulse-dot';

      const textSpan = document.createElement('span');
      textSpan.className = 'yocf-banner-text';

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'yocf-banner-close';
      closeBtn.setAttribute('aria-label', t('bannerClose', undefined, 'Close notice'));
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', () => {
        noticeDismissedForUrl = location.href;
        removeStatusBanner();
      });

      row.appendChild(dot);
      row.appendChild(textSpan);
      row.appendChild(closeBtn);

      const actions = document.createElement('div');
      actions.className = 'yocf-banner-actions';

      const loadMoreBtn = document.createElement('button');
      loadMoreBtn.type = 'button';
      loadMoreBtn.className = 'yocf-banner-btn yocf-load-more-btn';
      loadMoreBtn.textContent = t('bannerLoadMore', undefined, 'Load more videos');
      loadMoreBtn.addEventListener('click', () => {
        autoLoadStoppedForUrl = null;
        nudgeYouTubeToLoadMore();
      });

      const stopBtn = document.createElement('button');
      stopBtn.type = 'button';
      stopBtn.className = 'yocf-banner-btn yocf-stop-btn';
      stopBtn.textContent = t('bannerStop', undefined, 'Stop searching');
      stopBtn.addEventListener('click', () => {
        autoLoadStoppedForUrl = location.href;
        removeStatusBanner();
      });

      const pauseBtn = document.createElement('button');
      pauseBtn.type = 'button';
      pauseBtn.className = 'yocf-banner-btn yocf-pause-btn';
      pauseBtn.textContent = t('bannerPause', undefined, 'Pause filter');
      pauseBtn.addEventListener('click', () => {
        Storage.saveSettings({ enabled: false });
      });

      actions.appendChild(loadMoreBtn);
      actions.appendChild(stopBtn);
      actions.appendChild(pauseBtn);

      banner.appendChild(row);
      banner.appendChild(actions);
      document.body.appendChild(banner);
    }

    const dotNode = banner.querySelector('.yocf-pulse-dot');
    if (dotNode) {
      dotNode.style.display = isLoadingInitial || isLoadingMoreFill ? '' : 'none';
    }

    const textNode = banner.querySelector('.yocf-banner-text');
    if (textNode && textNode.textContent !== message) {
      textNode.textContent = message;
    }

    const actionsNode = banner.querySelector('.yocf-banner-actions');
    if (actionsNode) {
      actionsNode.style.display = isScreenEmpty || isLoadingMoreFill ? 'flex' : 'none';
    }

    const loadMoreBtn = banner.querySelector('.yocf-load-more-btn');
    if (loadMoreBtn) {
      loadMoreBtn.style.display = isScreenEmpty && hasMore ? '' : 'none';
    }

    const stopBtn = banner.querySelector('.yocf-stop-btn');
    if (stopBtn) {
      stopBtn.style.display = isLoadingMoreFill ? '' : 'none';
    }

    const pauseBtn = banner.querySelector('.yocf-pause-btn');
    if (pauseBtn) {
      pauseBtn.style.display = isScreenEmpty ? '' : 'none';
    }
  }

  function removeStatusBanner() {
    const existing = document.getElementById('yocf-status-banner');
    if (existing) existing.remove();
  }

  function scheduleStatsUpdate() {
    if (statsTimer !== null) return;
    statsTimer = setTimeout(() => {
      statsTimer = null;
      const stats = computeStats();
      updateStatusBanner(stats);

      const key = `${stats.enabled}|${stats.hidden}|${stats.visible}|${stats.pending}`;
      if (key !== lastReportedStatsKey) {
        lastReportedStatsKey = key;
        try {
          const maybePromise = chrome.runtime.sendMessage({
            type: 'YOCF_STATS_UPDATE',
            stats
          });
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch (_err) {
          // Extension context may reload during updates.
        }
      }
    }, 250);
  }

  function isIgnoredMutationTarget(node) {
    if (!node) return true;
    const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    if (!el) return true;
    return Boolean(el.closest(IGNORED_MUTATION_ZONE_SELECTOR));
  }

  function setupObservers() {
    const observer = new MutationObserver((mutations) => {
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (isIgnoredMutationTarget(m.target)) continue;

        if (m.type === 'attributes') {
          if (m.attributeName === 'href') {
            scheduleScan();
            return;
          }
          if (
            m.attributeName === 'hidden' &&
            m.target.parentElement &&
            m.target.parentElement.tagName === 'YTD-PAGE-MANAGER'
          ) {
            scheduleScan();
            return;
          }
          continue;
        }

        if (
          m.type === 'childList' &&
          (m.addedNodes.length > 0 || m.removedNodes.length > 0)
        ) {
          scheduleScan();
          return;
        }
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href', 'hidden']
    });

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        scanPageForCards();
      });
    }

    const onNavigate = () => {
      noticeDismissedForUrl = null;
      autoLoadStoppedForUrl = null;
      autoNudgeCount = 0;
      if (maybeApplyAutoSearchCcFilter()) return;
      scheduleScan();
    };

    window.addEventListener('yt-navigate-finish', onNavigate);
    window.addEventListener('yt-page-data-updated', () => {
      if (maybeApplyAutoSearchCcFilter()) return;
      scheduleScan();
    });
    window.addEventListener('popstate', onNavigate);
  }

  function setupMessagingAndStorageSync() {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes[Storage.SETTINGS_KEY]) return;
      const next = Storage.normalizeSettings(changes[Storage.SETTINGS_KEY].newValue);
      settings = next;
      noticeDismissedForUrl = null;
      autoNudgeCount = 0;
      reevaluateAllTrackedCards();
    });

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== 'object') return false;

      if (message.type === 'YOCF_GET_STATS') {
        sendResponse(computeStats());
        return false;
      }

      if (message.type === 'YOCF_RECHECK_PAGE') {
        recheckCurrentPage().then(() => {
          sendResponse(computeStats());
        });
        return true;
      }

      return false;
    });
  }

  async function init() {
    settings = await Storage.getSettings();
    applyRootActiveClass(settings.enabled);
    if (maybeApplyAutoSearchCcFilter()) return;
    setupObservers();
    setupMessagingAndStorageSync();
    scanPageForCards();
  }

  init();
})();
