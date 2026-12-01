(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.YOCF_CaptionParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
  const LANG_CODE_REGEX = /^[a-z]{2,3}(?:-[a-z0-9]{2,4})*$/i;

  const ORIGINAL_LABEL_REGEX =
    /\boriginal\b|d'origine|originalsprache|originale|オリジナル|원본|원어|原声|原音|оригинал/i;
  const DUBBED_LABEL_REGEX =
    /auto[- ]?dubbed|\bdubbed\b|dublad|doblad|doubl[eé]|synchronisiert|doppiat|озвуч|吹き替え|吹替|自動音声|더빙|配音/i;

  function normalizeLang(code) {
    if (typeof code !== 'string') return '';
    return code.trim().toLowerCase().replace(/_/g, '-');
  }

  function isAsrCaptionTrack(track) {
    if (!track || typeof track !== 'object') return false;

    if (typeof track.kind === 'string' && track.kind.trim().toLowerCase() === 'asr') {
      return true;
    }

    if (typeof track.vssId === 'string' && track.vssId.trim().toLowerCase().startsWith('a.')) {
      return true;
    }

    if (typeof track.baseUrl === 'string' && track.baseUrl.length > 0) {
      try {
        const parsed = new URL(track.baseUrl, 'https://www.youtube.com');
        if ((parsed.searchParams.get('kind') || '').toLowerCase() === 'asr') {
          return true;
        }
      } catch (_err) {
        // Ignore malformed URLs.
      }
    }

    return false;
  }

  /**
   * Returns true ONLY for official (creator-uploaded / manual) caption tracks.
   * Rejects auto-generated speech recognition (ASR / AI), forced captions, and auto-translations.
   */
  function isOfficialCaptionTrack(track) {
    if (!track || typeof track !== 'object') return false;

    if (typeof track.kind === 'string' && track.kind.trim().length > 0) {
      return false;
    }

    if (typeof track.vssId === 'string' && track.vssId.trim().length > 0) {
      const vss = track.vssId.trim().toLowerCase();
      if (vss.startsWith('a.') || !vss.startsWith('.')) {
        return false;
      }
    }

    if (typeof track.baseUrl === 'string' && track.baseUrl.length > 0) {
      try {
        const parsed = new URL(track.baseUrl, 'https://www.youtube.com');
        const kindParam = (parsed.searchParams.get('kind') || '').toLowerCase();
        if (kindParam === 'asr' || kindParam === 'frc') {
          return false;
        }
        if (parsed.searchParams.get('tlang')) {
          return false;
        }
      } catch (_err) {
        // Ignore malformed URLs.
      }
    }

    const lang = normalizeLang(track.languageCode);
    return lang.length > 0;
  }

  function extractOfficialLanguagesFromTracks(captionTracks) {
    if (!Array.isArray(captionTracks)) return [];
    const seen = new Set();
    for (const track of captionTracks) {
      if (isOfficialCaptionTrack(track)) {
        const lang = normalizeLang(track.languageCode);
        if (lang) seen.add(lang);
      }
    }
    return Array.from(seen).sort();
  }

  function parseAudioTrackId(trackId) {
    if (typeof trackId !== 'string' || !trackId.trim()) return null;
    const parts = trackId.trim().split('.');
    const rawLang = normalizeLang(parts[0]);
    if (!rawLang || !LANG_CODE_REGEX.test(rawLang)) return null;
    return {
      lang: rawLang,
      suffix: parts[1] || ''
    };
  }

  function safeDecodeURIComponent(str) {
    let current = str;
    for (let i = 0; i < 2; i++) {
      try {
        const next = decodeURIComponent(current);
        if (next === current) break;
        current = next;
      } catch (_err) {
        break;
      }
    }
    return current;
  }

  /**
   * Scans raw player HTML or stream URLs for YouTube xtags metadata:
   * e.g. `xtags=acont%3Doriginal%3Alang%3Den-US` or `xtags=acont%3Ddubbed%3Alang%3Dja`.
   */
  function extractXtagsAudioSignals(text) {
    const originalLangs = new Set();
    const dubbedLangs = new Set();
    if (typeof text !== 'string' || !text) {
      return { originalLangs: [], dubbedLangs: [] };
    }

    const regex = /xtags(?:=|%3D|%253D)([^"&\\\s]+)/gi;
    let match;
    while ((match = regex.exec(text)) !== null) {
      const decoded = safeDecodeURIComponent(match[1]).split(/[&#\s]/)[0];
      const parts = decoded.split(':');
      let acont = '';
      let lang = '';
      for (let i = 0; i < parts.length; i++) {
        const eqIdx = parts[i].indexOf('=');
        if (eqIdx === -1) continue;
        const key = parts[i].slice(0, eqIdx).trim().toLowerCase();
        const val = parts[i].slice(eqIdx + 1).trim();
        if (key === 'acont') acont = val.toLowerCase();
        if (key === 'lang') lang = normalizeLang(val);
      }
      if (!lang || !LANG_CODE_REGEX.test(lang)) continue;

      if (acont === 'original') {
        originalLangs.add(lang);
      } else if (acont.startsWith('dubbed')) {
        dubbedLangs.add(lang);
      }
    }

    return {
      originalLangs: Array.from(originalLangs).sort(),
      dubbedLangs: Array.from(dubbedLangs).sort()
    };
  }

  function extractXtagsFromAdaptiveFormats(adaptiveFormats) {
    if (!Array.isArray(adaptiveFormats) || adaptiveFormats.length === 0) {
      return { originalLangs: [], dubbedLangs: [] };
    }
    const parts = [];
    for (let i = 0; i < adaptiveFormats.length; i++) {
      const fmt = adaptiveFormats[i];
      if (!fmt || typeof fmt !== 'object') continue;
      if (typeof fmt.url === 'string') parts.push(fmt.url);
      if (typeof fmt.signatureCipher === 'string') parts.push(fmt.signatureCipher);
      if (typeof fmt.xtags === 'string') parts.push(`xtags=${fmt.xtags}`);
    }
    return extractXtagsAudioSignals(parts.join(' '));
  }

  function detectDistinctScriptLanguage(text) {
    if (typeof text !== 'string' || !text.trim()) return null;

    if (/[\u3040-\u309F\u30A0-\u30FF]/.test(text)) return 'ja';
    if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(text)) return 'ko';
    if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';
    if (/[\u0400-\u04FF]/.test(text)) {
      return /[іїєґІЇЄҐ]/.test(text) ? 'uk' : 'ru';
    }
    if (/[\u0600-\u06FF]/.test(text)) return 'ar';
    if (/[\u0590-\u05FF]/.test(text)) return 'he';
    if (/[\u0370-\u03FF]/.test(text)) return 'el';
    if (/[\u0E00-\u0E7F]/.test(text)) return 'th';
    if (/[\u0900-\u097F]/.test(text)) return 'hi';

    return null;
  }

  function analyzeAudioTrackObjects(audioTracks) {
    const uniqueTracks = [];
    const seenKeys = new Set();

    if (Array.isArray(audioTracks)) {
      for (const track of audioTracks) {
        if (!track || typeof track !== 'object') continue;
        const parsed = parseAudioTrackId(track.id || track.audioTrackId);
        if (!parsed) continue;
        const displayName =
          typeof track.displayName === 'string' ? track.displayName.trim() : '';
        const key = `${parsed.lang}|${parsed.suffix}|${displayName}|${Boolean(track.original)}|${Boolean(track.isAutoDubbed)}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const isDubbed =
          track.isAutoDubbed === true ||
          track.isDubbed === true ||
          parsed.suffix === '3' ||
          parsed.suffix === '10' ||
          DUBBED_LABEL_REGEX.test(displayName);

        const isExplicitOriginal =
          !isDubbed &&
          (track.original === true || ORIGINAL_LABEL_REGEX.test(displayName));

        uniqueTracks.push({
          lang: parsed.lang,
          suffix: parsed.suffix,
          displayName,
          originalFlag: track.original === true,
          isDubbed,
          isExplicitOriginal
        });
      }
    }

    const dubbedLangs = new Set();
    const allLangs = new Set();
    for (const t of uniqueTracks) {
      allLangs.add(t.lang);
      if (t.isDubbed) {
        dubbedLangs.add(t.lang);
      }
    }

    // 1. Explicit original boolean flag
    const flagOriginal = uniqueTracks.find((t) => t.originalFlag && !t.isDubbed);
    if (flagOriginal) {
      return {
        audioLang: flagOriginal.lang,
        originalConfirmed: true,
        dubbedLangs: Array.from(dubbedLangs).sort(),
        hasMultipleAudioLangs: allLangs.size > 1
      };
    }

    // 2. Display name explicitly marks original ("English original", "Japanese (Original)", etc.)
    const namedOriginals = new Set(
      uniqueTracks.filter((t) => t.isExplicitOriginal).map((t) => t.lang)
    );
    if (namedOriginals.size === 1) {
      return {
        audioLang: Array.from(namedOriginals)[0],
        originalConfirmed: true,
        dubbedLangs: Array.from(dubbedLangs).sort(),
        hasMultipleAudioLangs: allLangs.size > 1
      };
    }

    // 3. Suffix ".4" ONLY when unambiguous (a single non-dubbed language carries ".4")
    const suffix4Langs = new Set(
      uniqueTracks
        .filter((t) => t.suffix === '4' && !t.isDubbed)
        .map((t) => t.lang)
    );
    if (suffix4Langs.size === 1) {
      return {
        audioLang: Array.from(suffix4Langs)[0],
        originalConfirmed: true,
        dubbedLangs: Array.from(dubbedLangs).sort(),
        hasMultipleAudioLangs: allLangs.size > 1
      };
    }

    // 4. All non-dubbed tracks share exactly one language (and it is not marked dubbed)
    const nonDubbedLangs = new Set(
      uniqueTracks
        .filter((t) => !t.isDubbed && !dubbedLangs.has(t.lang))
        .map((t) => t.lang)
    );
    if (nonDubbedLangs.size === 1) {
      return {
        audioLang: Array.from(nonDubbedLangs)[0],
        originalConfirmed: allLangs.size > 1,
        dubbedLangs: Array.from(dubbedLangs).sort(),
        hasMultipleAudioLangs: allLangs.size > 1
      };
    }

    return {
      audioLang: null,
      originalConfirmed: false,
      dubbedLangs: Array.from(dubbedLangs).sort(),
      hasMultipleAudioLangs: allLangs.size > 1
    };
  }

  /**
   * Determines the video's original spoken language and any known dubbed languages:
   * 1. xtags `acont=original` / `acont=dubbed` / `acont=dubbed-auto`
   * 2. ALL streamingData.adaptiveFormats[].audioTrack entries (no 30-item cutoff!)
   * 3. captions.playerCaptionsTracklistRenderer.audioTracks
   * 4. ASR (auto-generated) caption track (only when unambiguous & not in dubbedLangs)
   * 5. Title script / single official caption fallback (never on ambiguous multi-audio videos)
   */
  function extractOriginalAudioMetadata({
    streamingAudioTracks,
    xtagsSignals,
    captionTracks,
    captionAudioTracks,
    videoDetails,
    officialLangs
  }) {
    const dubbedSet = new Set();

    const safeXtags = xtagsSignals || { originalLangs: [], dubbedLangs: [] };
    for (const d of safeXtags.dubbedLangs || []) dubbedSet.add(d);

    const streamingAnalysis = analyzeAudioTrackObjects(streamingAudioTracks);
    for (const d of streamingAnalysis.dubbedLangs) dubbedSet.add(d);

    const captionAudioAnalysis = analyzeAudioTrackObjects(captionAudioTracks);
    for (const d of captionAudioAnalysis.dubbedLangs) dubbedSet.add(d);

    const hasMultipleAudioLangs =
      streamingAnalysis.hasMultipleAudioLangs ||
      captionAudioAnalysis.hasMultipleAudioLangs ||
      dubbedSet.size > 0;

    // Priority 1: xtags `acont=original` (most authoritative, locale-independent)
    if (safeXtags.originalLangs && safeXtags.originalLangs.length === 1) {
      return {
        audioLang: safeXtags.originalLangs[0],
        originalConfirmed: true,
        dubbedLangs: Array.from(dubbedSet).sort()
      };
    }

    // Priority 2: streamingData.adaptiveFormats[].audioTrack analysis
    if (streamingAnalysis.audioLang) {
      return {
        audioLang: streamingAnalysis.audioLang,
        originalConfirmed: streamingAnalysis.originalConfirmed,
        dubbedLangs: Array.from(dubbedSet).sort()
      };
    }

    // Priority 3: captions renderer audioTracks
    if (captionAudioAnalysis.audioLang) {
      return {
        audioLang: captionAudioAnalysis.audioLang,
        originalConfirmed: captionAudioAnalysis.originalConfirmed,
        dubbedLangs: Array.from(dubbedSet).sort()
      };
    }

    // Priority 4: Unambiguous non-dubbed ASR track
    if (Array.isArray(captionTracks)) {
      const asrLangs = new Set();
      for (const t of captionTracks) {
        if (!isAsrCaptionTrack(t)) continue;
        const lang = normalizeLang(t.languageCode);
        if (lang && !dubbedSet.has(lang)) {
          asrLangs.add(lang);
        }
      }
      if (asrLangs.size === 1) {
        return {
          audioLang: Array.from(asrLangs)[0],
          originalConfirmed: !hasMultipleAudioLangs,
          dubbedLangs: Array.from(dubbedSet).sort()
        };
      }
    }

    // If this is a multi-audio / dubbed video and none of the authoritative signals identified
    // the original track, do NOT guess from captions!
    if (hasMultipleAudioLangs) {
      return {
        audioLang: null,
        originalConfirmed: false,
        dubbedLangs: Array.from(dubbedSet).sort()
      };
    }

    // Priority 5: Single-audio video with no ASR (creator disabled auto-captions)
    const title =
      videoDetails && typeof videoDetails.title === 'string'
        ? videoDetails.title
        : '';
    const scriptLang = detectDistinctScriptLanguage(title);

    const safeOfficial = Array.isArray(officialLangs)
      ? officialLangs
      : extractOfficialLanguagesFromTracks(captionTracks);

    if (safeOfficial.length === 1) {
      if (scriptLang && !safeOfficial[0].startsWith(scriptLang)) {
        return {
          audioLang: scriptLang,
          originalConfirmed: false,
          dubbedLangs: Array.from(dubbedSet).sort()
        };
      }
      return {
        audioLang: safeOfficial[0],
        originalConfirmed: false,
        dubbedLangs: Array.from(dubbedSet).sort()
      };
    }

    if (scriptLang) {
      return {
        audioLang: scriptLang,
        originalConfirmed: false,
        dubbedLangs: Array.from(dubbedSet).sort()
      };
    }

    return {
      audioLang: null,
      originalConfirmed: false,
      dubbedLangs: Array.from(dubbedSet).sort()
    };
  }

  function extractOriginalAudioLanguage(params) {
    return extractOriginalAudioMetadata(params).audioLang;
  }

  function extractOfficialInfoFromPlayerResponse(playerResponse) {
    if (!playerResponse || typeof playerResponse !== 'object') {
      return {
        langs: [],
        audioLang: null,
        originalConfirmed: false,
        dubbedLangs: [],
        isLiveNow: false,
        status: 'UNKNOWN',
        hasPlayerData: false
      };
    }

    const status = playerResponse.playabilityStatus?.status || 'UNKNOWN';
    const isLiveNow =
      Boolean(playerResponse.videoDetails?.isLive) ||
      status === 'LIVE_STREAM_OFFLINE';
    const renderer = playerResponse.captions?.playerCaptionsTracklistRenderer;
    const tracks = renderer?.captionTracks;
    const captionAudioTracks = renderer?.audioTracks;

    const adaptiveFormats = playerResponse.streamingData?.adaptiveFormats;
    const streamingAudioTracks = Array.isArray(adaptiveFormats)
      ? adaptiveFormats.map((f) => f && f.audioTrack).filter(Boolean)
      : [];
    const xtagsSignals = extractXtagsFromAdaptiveFormats(adaptiveFormats);

    const langs = extractOfficialLanguagesFromTracks(tracks);
    const audioMeta = extractOriginalAudioMetadata({
      streamingAudioTracks,
      xtagsSignals,
      captionTracks: tracks,
      captionAudioTracks,
      videoDetails: playerResponse.videoDetails,
      officialLangs: langs
    });

    const hasPlayerData = Boolean(
      playerResponse.videoDetails ||
        playerResponse.playabilityStatus ||
        playerResponse.captions
    );

    return {
      langs,
      audioLang: audioMeta.audioLang,
      originalConfirmed: audioMeta.originalConfirmed,
      dubbedLangs: audioMeta.dubbedLangs,
      isLiveNow,
      status,
      hasPlayerData
    };
  }

  /**
   * Generic balanced-delimiter JSON extractor for an array (`[`/`]`) or object (`{`/`}`)
   * immediately following a literal key like `"captionTracks":` or `"playabilityStatus":`.
   * Safely ignores delimiters inside quoted strings and escaped characters.
   */
  function extractJsonStructureAfterKey(
    text,
    keyLiteral,
    openChar,
    closeChar,
    startIndex = 0
  ) {
    if (typeof text !== 'string' || !text) return null;

    let searchStart = startIndex;
    while (searchStart < text.length) {
      const keyIndex = text.indexOf(keyLiteral, searchStart);
      if (keyIndex === -1) return null;

      let idx = keyIndex + keyLiteral.length;
      while (idx < text.length && /\s/.test(text[idx])) {
        idx++;
      }

      if (text[idx] !== openChar) {
        searchStart = keyIndex + keyLiteral.length;
        continue;
      }

      let depth = 0;
      let inString = false;
      let escaped = false;
      const start = idx;

      for (; idx < text.length; idx++) {
        const ch = text[idx];
        if (inString) {
          if (escaped) {
            escaped = false;
          } else if (ch === '\\') {
            escaped = true;
          } else if (ch === '"') {
            inString = false;
          }
          continue;
        }

        if (ch === '"') {
          inString = true;
        } else if (ch === openChar) {
          depth++;
        } else if (ch === closeChar) {
          depth--;
          if (depth === 0) {
            const rawJson = text.slice(start, idx + 1);
            try {
              return { value: JSON.parse(rawJson), endIndex: idx + 1 };
            } catch (_err) {
              break;
            }
          }
        }
      }

      searchStart = keyIndex + keyLiteral.length;
    }

    return null;
  }

  function extractJsonArrayAfterKey(text, keyLiteral) {
    const found = extractJsonStructureAfterKey(text, keyLiteral, '[', ']');
    return found ? found.value : null;
  }

  function extractJsonObjectAfterKey(text, keyLiteral) {
    const found = extractJsonStructureAfterKey(text, keyLiteral, '{', '}');
    return found ? found.value : null;
  }

  function extractAllJsonObjectsAfterKey(text, keyLiteral, maxCount = 500) {
    const results = [];
    let cursor = 0;
    while (results.length < maxCount) {
      const found = extractJsonStructureAfterKey(text, keyLiteral, '{', '}', cursor);
      if (!found) break;
      results.push(found.value);
      cursor = found.endIndex;
    }
    return results;
  }

  function extractPlayerResponseSegment(html) {
    if (typeof html !== 'string' || !html) return '';
    const markerIndex = html.indexOf('ytInitialPlayerResponse');
    if (markerIndex === -1) return html;
    const nextDataIndex = html.indexOf('ytInitialData', markerIndex);
    if (nextDataIndex !== -1) {
      return html.slice(markerIndex, nextDataIndex);
    }
    return html.slice(markerIndex);
  }

  function extractPlayabilityStatusFromHtml(html) {
    const segment = extractPlayerResponseSegment(html);
    const playability = extractJsonObjectAfterKey(segment, '"playabilityStatus":');
    if (playability && typeof playability.status === 'string') {
      return playability.status;
    }
    return 'UNKNOWN';
  }

  function extractOfficialInfoFromWatchHtml(html) {
    if (typeof html !== 'string' || html.length === 0) {
      return {
        langs: [],
        audioLang: null,
        originalConfirmed: false,
        dubbedLangs: [],
        isLiveNow: false,
        status: 'UNKNOWN',
        hasPlayerData: false,
        reliable: false
      };
    }

    const segment = extractPlayerResponseSegment(html);
    const playability = extractJsonObjectAfterKey(segment, '"playabilityStatus":');
    const videoDetails = extractJsonObjectAfterKey(segment, '"videoDetails":');
    const tracks = extractJsonArrayAfterKey(segment, '"captionTracks":');
    const captionAudioTracks = extractJsonArrayAfterKey(segment, '"audioTracks":');
    const streamingAudioTracks = extractAllJsonObjectsAfterKey(
      segment,
      '"audioTrack":',
      500
    );
    const xtagsSignals = extractXtagsAudioSignals(segment);

    const status =
      playability && typeof playability.status === 'string'
        ? playability.status
        : 'UNKNOWN';

    const hasPlayerData = Boolean(
      playability || videoDetails || Array.isArray(tracks)
    );

    const langs = extractOfficialLanguagesFromTracks(tracks || []);
    const audioMeta = extractOriginalAudioMetadata({
      streamingAudioTracks,
      xtagsSignals,
      captionTracks: tracks,
      captionAudioTracks,
      videoDetails,
      officialLangs: langs
    });

    const isLiveNow =
      Boolean(videoDetails && videoDetails.isLive) ||
      status === 'LIVE_STREAM_OFFLINE';

    const reliable =
      Array.isArray(tracks) ||
      status === 'OK' ||
      status === 'LIVE_STREAM_OFFLINE';

    return {
      langs,
      audioLang: audioMeta.audioLang,
      originalConfirmed: audioMeta.originalConfirmed,
      dubbedLangs: audioMeta.dubbedLangs,
      isLiveNow,
      status,
      hasPlayerData,
      reliable
    };
  }

  function isMixOrPlaylistUrl(href) {
    if (typeof href !== 'string' || !href) return false;

    let url;
    try {
      url = new URL(href, 'https://www.youtube.com');
    } catch (_err) {
      return false;
    }

    if (url.pathname === '/playlist') {
      return true;
    }

    if (url.pathname === '/watch') {
      const list = url.searchParams.get('list') || '';
      const startRadio = url.searchParams.get('start_radio');
      if (startRadio === '1' || /^(RD|OLAK)/i.test(list)) {
        return true;
      }
    }

    return false;
  }

  function extractVideoIdFromUrl(href) {
    if (typeof href !== 'string' || !href) return null;

    let url;
    try {
      url = new URL(href, 'https://www.youtube.com');
    } catch (_err) {
      return null;
    }

    const host = url.hostname.toLowerCase();
    if (
      host !== 'www.youtube.com' &&
      host !== 'youtube.com' &&
      host !== 'm.youtube.com' &&
      host !== 'youtu.be'
    ) {
      return null;
    }

    if (host === 'youtu.be') {
      const id = url.pathname.replace(/^\/+/, '').split('/')[0];
      return VIDEO_ID_REGEX.test(id) ? id : null;
    }

    if (url.pathname === '/watch') {
      const id = url.searchParams.get('v') || '';
      return VIDEO_ID_REGEX.test(id) ? id : null;
    }

    const shortsMatch = url.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})(?:\/|$)/);
    if (shortsMatch) {
      return shortsMatch[1];
    }

    const liveMatch = url.pathname.match(/^\/live\/([A-Za-z0-9_-]{11})(?:\/|$)/);
    if (liveMatch) {
      return liveMatch[1];
    }

    return null;
  }

  return {
    isAsrCaptionTrack,
    isOfficialCaptionTrack,
    extractOfficialLanguagesFromTracks,
    parseAudioTrackId,
    extractXtagsAudioSignals,
    detectDistinctScriptLanguage,
    extractOriginalAudioMetadata,
    extractOriginalAudioLanguage,
    extractOfficialInfoFromPlayerResponse,
    extractJsonArrayAfterKey,
    extractJsonObjectAfterKey,
    extractPlayabilityStatusFromHtml,
    extractOfficialInfoFromWatchHtml,
    isMixOrPlaylistUrl,
    extractVideoIdFromUrl
  };
});
