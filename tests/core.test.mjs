import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Languages = require('../src/languages.js');
const Parser = require('../src/caption-parser.js');
const Discovery = require('../src/discovery.js');
const Storage = require('../src/storage.js');

test('isOfficialCaptionTrack accepts official manual tracks including caps=asr capability param', () => {
  assert.equal(
    Parser.isOfficialCaptionTrack({
      baseUrl: 'https://www.youtube.com/api/timedtext?v=abc12345678&caps=asr&lang=pt-BR',
      name: { simpleText: 'Português (Brasil)' },
      vssId: '.pt-BR',
      languageCode: 'pt-BR'
    }),
    true
  );

  assert.equal(
    Parser.isOfficialCaptionTrack({
      baseUrl: 'https://www.youtube.com/api/timedtext?v=abc12345678&lang=en',
      name: { simpleText: 'English - Official' },
      vssId: '.en.nP7-2PuUl7o',
      languageCode: 'en'
    }),
    true
  );
});

test('isOfficialCaptionTrack rejects auto-generated (ASR), forced (frc), and auto-translated tracks', () => {
  // Auto-generated via kind
  assert.equal(
    Parser.isOfficialCaptionTrack({
      baseUrl: 'https://www.youtube.com/api/timedtext?v=abc12345678&kind=asr&lang=en',
      vssId: 'a.en',
      languageCode: 'en',
      kind: 'asr'
    }),
    false
  );

  // Auto-generated via vssId even if kind omitted
  assert.equal(
    Parser.isOfficialCaptionTrack({
      baseUrl: 'https://www.youtube.com/api/timedtext?v=abc12345678&lang=pt',
      vssId: 'a.pt',
      languageCode: 'pt'
    }),
    false
  );

  // Auto-generated via baseUrl kind=asr
  assert.equal(
    Parser.isOfficialCaptionTrack({
      baseUrl: 'https://www.youtube.com/api/timedtext?v=abc12345678&kind=asr&lang=es',
      vssId: '.es',
      languageCode: 'es'
    }),
    false
  );

  // Forced captions
  assert.equal(
    Parser.isOfficialCaptionTrack({
      baseUrl: 'https://www.youtube.com/api/timedtext?v=abc12345678&lang=en',
      vssId: 'f.en',
      languageCode: 'en',
      kind: 'frc'
    }),
    false
  );

  // Auto-translated track
  assert.equal(
    Parser.isOfficialCaptionTrack({
      baseUrl: 'https://www.youtube.com/api/timedtext?v=abc12345678&lang=en&tlang=pt',
      vssId: '.pt',
      languageCode: 'pt'
    }),
    false
  );
});

test('extractOfficialInfoFromPlayerResponse keeps only official languages', () => {
  const playerResponse = {
    playabilityStatus: { status: 'OK' },
    videoDetails: { videoId: 'dQw4w9WgXcQ', isLive: false },
    captions: {
      playerCaptionsTracklistRenderer: {
        captionTracks: [
          { languageCode: 'en', vssId: 'a.en', kind: 'asr' },
          { languageCode: 'pt-BR', vssId: '.pt-BR' },
          { languageCode: 'en-US', vssId: '.en-US' },
          { languageCode: 'pt-BR', vssId: '.pt-BR.custom' }
        ]
      }
    }
  };

  const info = Parser.extractOfficialInfoFromPlayerResponse(playerResponse);
  assert.deepEqual(info.langs, ['en-us', 'pt-br']);
  assert.equal(info.isLiveNow, false);
  assert.equal(info.hasPlayerData, true);
});

test('extractOfficialInfoFromWatchHtml handles brackets, unicode escapes, and playabilityStatus', () => {
  const fakeHtml = `
    <script>
      var ytInitialPlayerResponse = {
        "playabilityStatus":{"status":"OK"},
        "videoDetails":{"videoId":"abc12345678","isLive":false},
        "captions":{
          "playerCaptionsTracklistRenderer":{
            "captionTracks":[
              {"baseUrl":"https://www.youtube.com/api/timedtext?v=abc12345678\\u0026lang=en","name":{"simpleText":"English [CC] \\"Official\\""},"vssId":".en","languageCode":"en"},
              {"baseUrl":"https://www.youtube.com/api/timedtext?v=abc12345678\\u0026kind=asr\\u0026lang=pt","name":{"simpleText":"Português (gerada automaticamente)"},"vssId":"a.pt","languageCode":"pt","kind":"asr"}
            ]
          }
        }
      };
    </script>
  `;

  const info = Parser.extractOfficialInfoFromWatchHtml(fakeHtml);
  assert.equal(info.hasPlayerData, true);
  assert.equal(info.status, 'OK');
  assert.equal(info.reliable, true);
  assert.deepEqual(info.langs, ['en']);

  const restrictedHtml = `
    <script>
      var ytInitialPlayerResponse = {
        "playabilityStatus":{"status":"LOGIN_REQUIRED","reason":"Sign in"}
      };
    </script>
  `;
  const restricted = Parser.extractOfficialInfoFromWatchHtml(restrictedHtml);
  assert.equal(restricted.reliable, false);
});

test('extractOfficialInfoFromWatchHtml handles reordered playabilityStatus keys and ignores sidebar isLive', () => {
  const fakeHtml = `
    <script>
      var ytInitialPlayerResponse = {
        "playabilityStatus":{"playableInEmbed":true,"contextParams":"abc","status":"OK"},
        "videoDetails":{"videoId":"abc12345678","title":"Normal Video","isLive":false}
      };
      var ytInitialData = {
        "relatedVideo":{"isLive":true,"videoId":"otherLive99"}
      };
    </script>
  `;

  const info = Parser.extractOfficialInfoFromWatchHtml(fakeHtml);
  assert.equal(info.status, 'OK');
  assert.equal(info.reliable, true);
  assert.equal(info.isLiveNow, false);
  assert.deepEqual(info.langs, []);
});

test('isMixOrPlaylistUrl detects Mix, Album, and Playlist links without flagging normal videos', () => {
  assert.equal(Parser.isMixOrPlaylistUrl('/playlist?list=PL1234567890'), true);
  assert.equal(
    Parser.isMixOrPlaylistUrl('/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ&start_radio=1'),
    true
  );
  assert.equal(
    Parser.isMixOrPlaylistUrl('/watch?v=dQw4w9WgXcQ&list=RDMM12345'),
    true
  );
  assert.equal(
    Parser.isMixOrPlaylistUrl('/watch?v=dQw4w9WgXcQ&list=OLAK5uy_abc123'),
    true
  );
  assert.equal(Parser.isMixOrPlaylistUrl('/watch?v=dQw4w9WgXcQ'), false);
  assert.equal(
    Parser.isMixOrPlaylistUrl('/watch?v=dQw4w9WgXcQ&list=PLregularPlaylist'),
    false
  );
  assert.equal(Parser.isMixOrPlaylistUrl('/shorts/abcdefghijk'), false);
});

test('languageMatches supports base languages, regional specificity, and legacy codes', () => {
  assert.equal(Languages.languageMatches('pt', 'pt'), true);
  assert.equal(Languages.languageMatches('pt', 'pt-BR'), true);
  assert.equal(Languages.languageMatches('pt', 'pt-PT'), true);
  assert.equal(Languages.languageMatches('pt-BR', 'pt-BR'), true);
  assert.equal(Languages.languageMatches('pt-BR', 'pt-PT'), false);
  assert.equal(Languages.languageMatches('pt-BR', 'pt'), false);

  assert.equal(Languages.languageMatches('en', 'en-GB'), true);
  assert.equal(Languages.languageMatches('en', 'es'), false);

  assert.equal(Languages.languageMatches('zh-Hans', 'zh-CN'), true);
  assert.equal(Languages.languageMatches('zh-Hant', 'zh-TW'), true);
  assert.equal(Languages.languageMatches('zh-Hans', 'zh-TW'), false);

  assert.equal(Languages.languageMatches('he', 'iw'), true);
  assert.equal(Languages.languageMatches('id', 'in'), true);
  assert.equal(Languages.languageMatches('no', 'nb'), true);
});

test('extractVideoIdFromUrl parses watch, shorts, live, and rejects non-videos', () => {
  assert.equal(Parser.extractVideoIdFromUrl('/watch?v=dQw4w9WgXcQ&t=42s'), 'dQw4w9WgXcQ');
  assert.equal(Parser.extractVideoIdFromUrl('https://www.youtube.com/shorts/abcdefghijk'), 'abcdefghijk');
  assert.equal(Parser.extractVideoIdFromUrl('/live/1234567890_?si=test'), '1234567890_');
  assert.equal(Parser.extractVideoIdFromUrl('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');

  assert.equal(Parser.extractVideoIdFromUrl('/playlist?list=PL1234567890'), null);
  assert.equal(Parser.extractVideoIdFromUrl('/@SomeChannel'), null);
  assert.equal(Parser.extractVideoIdFromUrl('/watch?v=short'), null);
  assert.equal(Parser.extractVideoIdFromUrl('https://example.com/watch?v=dQw4w9WgXcQ'), null);
});

test('storage cache pruning expires stale entries and keeps newest entries within limit', () => {
  const now = 1_000_000_000;
  const cache = {
    expired: { langs: ['pt'], checkedAt: now - Storage.TTL_HAS_CAPTIONS_MS - 10, ttl: Storage.TTL_HAS_CAPTIONS_MS },
    older: { langs: ['en'], checkedAt: now - 5000, ttl: Storage.TTL_HAS_CAPTIONS_MS },
    newer: { langs: ['pt-br'], checkedAt: now - 1000, ttl: Storage.TTL_HAS_CAPTIONS_MS }
  };

  const pruned = Storage.pruneCacheObject(cache, now, 1);
  assert.deepEqual(Object.keys(pruned), ['newer']);
});

test('mergeCacheObjects preserves other tabs entries while applying local writes and deletes', () => {
  const now = 2_000_000_000;
  const storedByTabA = {
    fromTabA: { langs: ['en'], checkedAt: now - 1000, ttl: Storage.TTL_HAS_CAPTIONS_MS },
    staleEntry: { langs: ['pt'], checkedAt: now - 1000, ttl: Storage.TTL_HAS_CAPTIONS_MS }
  };
  const tabBWrites = new Map([
    ['fromTabB', { langs: ['pt-br'], checkedAt: now - 500, ttl: Storage.TTL_HAS_CAPTIONS_MS }]
  ]);
  const tabBDeletes = new Set(['staleEntry']);

  const merged = Storage.mergeCacheObjects(storedByTabA, tabBWrites, tabBDeletes, now);
  assert.deepEqual(Object.keys(merged).sort(), ['fromTabA', 'fromTabB']);
  assert.deepEqual(merged.fromTabA.langs, ['en']);
  assert.deepEqual(merged.fromTabB.langs, ['pt-br']);
});

test('original audio detection distinguishes English video with Japanese subtitles from native Japanese video', () => {
  // English spoken video (ASR = en) with official Japanese subtitles
  const englishWithJaSubsHtml = `
    <script>
      var ytInitialPlayerResponse = {
        "playabilityStatus":{"status":"OK"},
        "videoDetails":{"videoId":"enVideo1234","title":"Nintendo Switch Review","isLive":false},
        "captions":{
          "playerCaptionsTracklistRenderer":{
            "captionTracks":[
              {"vssId":"a.en","languageCode":"en","kind":"asr"},
              {"vssId":".ja","languageCode":"ja"}
            ]
          }
        }
      };
    </script>
  `;
  const enInfo = Parser.extractOfficialInfoFromWatchHtml(englishWithJaSubsHtml);
  assert.deepEqual(enInfo.langs, ['ja']);
  assert.equal(enInfo.audioLang, 'en');
  assert.equal(Languages.spokenLanguageMatches('ja', enInfo.audioLang), false);

  // Native Japanese video (ASR = ja) with official Japanese and English subtitles
  const japaneseNativeHtml = `
    <script>
      var ytInitialPlayerResponse = {
        "playabilityStatus":{"status":"OK"},
        "videoDetails":{"videoId":"jaVideo1234","title":"【日本語】東京旅行","isLive":false},
        "captions":{
          "playerCaptionsTracklistRenderer":{
            "captionTracks":[
              {"vssId":"a.ja","languageCode":"ja","kind":"asr"},
              {"vssId":".ja","languageCode":"ja"},
              {"vssId":".en","languageCode":"en"}
            ]
          }
        }
      };
    </script>
  `;
  const jaInfo = Parser.extractOfficialInfoFromWatchHtml(japaneseNativeHtml);
  assert.deepEqual(jaInfo.langs, ['en', 'ja']);
  assert.equal(jaInfo.audioLang, 'ja');
  assert.equal(Languages.spokenLanguageMatches('ja', jaInfo.audioLang), true);
  assert.equal(Languages.spokenLanguageMatches('en', jaInfo.audioLang), false);
});

test('original audio detection ignores AI auto-dubbed tracks and picks original streaming audioTrack', () => {
  const autoDubbedHtml = `
    <script>
      var ytInitialPlayerResponse = {
        "playabilityStatus":{"status":"OK"},
        "streamingData":{
          "adaptiveFormats":[
            {"itag":140,"audioTrack":{"id":"ja.10","displayName":"Japanese (auto-dubbed)","isAutoDubbed":true,"audioIsDefault":true}},
            {"itag":140,"audioTrack":{"id":"en-US.4","displayName":"English original","original":true,"isAutoDubbed":false,"audioIsDefault":false}}
          ]
        },
        "videoDetails":{"videoId":"dubVideo123","title":"Auto dubbed clip","isLive":false},
        "captions":{
          "playerCaptionsTracklistRenderer":{
            "captionTracks":[
              {"vssId":".ja","languageCode":"ja"},
              {"vssId":".en","languageCode":"en"}
            ]
          }
        }
      };
    </script>
  `;
  const info = Parser.extractOfficialInfoFromWatchHtml(autoDubbedHtml);
  assert.equal(info.audioLang, 'en-us');
  assert.equal(Languages.spokenLanguageMatches('ja', info.audioLang), false);
  assert.equal(Languages.spokenLanguageMatches('en', info.audioLang), true);
});

test('spokenLanguageMatches allows base ASR language (pt) for regional selection (pt-BR)', () => {
  assert.equal(Languages.spokenLanguageMatches('pt-BR', 'pt'), true);
  assert.equal(Languages.spokenLanguageMatches('pt-BR', 'pt-BR'), true);
  assert.equal(Languages.spokenLanguageMatches('pt-BR', 'pt-PT'), false);
  assert.equal(Languages.spokenLanguageMatches('zh-Hans', 'zh'), true);
  assert.equal(Languages.spokenLanguageMatches('ja', 'en'), false);
});

test('original audio fallback uses title script when ASR and audioTrack are absent', () => {
  const noAsrMultiSubHtml = `
    <script>
      var ytInitialPlayerResponse = {
        "playabilityStatus":{"status":"OK"},
        "videoDetails":{"videoId":"jaNoAsr1234","title":"日本語の会話レッスン","isLive":false},
        "captions":{
          "playerCaptionsTracklistRenderer":{
            "captionTracks":[
              {"vssId":".ja","languageCode":"ja"},
              {"vssId":".en","languageCode":"en"}
            ]
          }
        }
      };
    </script>
  `;
  const info = Parser.extractOfficialInfoFromWatchHtml(noAsrMultiSubHtml);
  assert.equal(info.audioLang, 'ja');

  // Contradicting Korean title with single Japanese subtitle should not misclassify as Japanese audio
  const koreanTitleJaSub = Parser.extractOriginalAudioLanguage({
    streamingAudioTracks: [],
    captionTracks: [{ vssId: '.ja', languageCode: 'ja' }],
    captionAudioTracks: [],
    videoDetails: { title: '한국어 브이로그 도쿄 여행' },
    officialLangs: ['ja']
  });
  assert.equal(koreanTitleJaSub, 'ko');
});

test('normalizeSettings defaults requireOriginalAudio to true and respects false', () => {
  assert.equal(Storage.normalizeSettings({ enabled: true, language: 'ja' }).requireOriginalAudio, true);
  assert.equal(
    Storage.normalizeSettings({ enabled: true, language: 'ja', requireOriginalAudio: false })
      .requireOriginalAudio,
    false
  );
});

test('multi-audio dubbed video with 50+ tracks finds original language past 30-item mark and flags Japanese dub', () => {
  // Simulate 40 dubbed format entries (e.g. Arabic, French, German, Japanese, Spanish)
  // appearing BEFORE the English original track, with NO "original": true boolean (real YouTube format).
  const dubbedEntries = [];
  const dubbedLangs = ['ar', 'de', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt-BR'];
  for (const lang of dubbedLangs) {
    for (let i = 0; i < 4; i++) {
      dubbedEntries.push(
        `{"itag":${139 + i},"url":"https://rr1.googlevideo.com/videoplayback?xtags=acont%3Ddubbed%3Alang%3D${lang}","audioTrack":{"displayName":"${lang.toUpperCase()}","id":"${lang}.3","audioIsDefault":false}}`
      );
    }
  }
  dubbedEntries.push(
    '{"itag":140,"url":"https://rr1.googlevideo.com/videoplayback?xtags=acont%3Doriginal%3Alang%3Den-US","audioTrack":{"displayName":"English original","id":"en-US.4","audioIsDefault":true}}'
  );

  const html = `
    <script>
      var ytInitialPlayerResponse = {
        "playabilityStatus":{"status":"OK"},
        "streamingData":{"adaptiveFormats":[${dubbedEntries.join(',')}]},
        "videoDetails":{"videoId":"mrBeastDub1","title":"Big Challenge","isLive":false},
        "captions":{
          "playerCaptionsTracklistRenderer":{
            "captionTracks":[
              {"vssId":"a.ja","languageCode":"ja","kind":"asr"},
              {"vssId":"a.en","languageCode":"en","kind":"asr"},
              {"vssId":".ja","languageCode":"ja"},
              {"vssId":".en","languageCode":"en"}
            ]
          }
        }
      };
    </script>
  `;

  const info = Parser.extractOfficialInfoFromWatchHtml(html);
  assert.equal(info.audioLang, 'en-us');
  assert.equal(info.originalConfirmed, true);
  assert.equal(info.dubbedLangs.includes('ja'), true);
  assert.equal(Languages.spokenLanguageMatches('ja', info.audioLang), false);
  assert.equal(Languages.spokenLanguageMatches('en', info.audioLang), true);
});

test('human-dubbed Japanese track with .4 suffix does not override displayName original English track', () => {
  const html = `
    <script>
      var ytInitialPlayerResponse = {
        "playabilityStatus":{"status":"OK"},
        "streamingData":{
          "adaptiveFormats":[
            {"itag":140,"audioTrack":{"displayName":"Japanese (dubbed)","id":"ja.4","audioIsDefault":true}},
            {"itag":140,"audioTrack":{"displayName":"English (Original)","id":"en.4","audioIsDefault":false}}
          ]
        },
        "videoDetails":{"videoId":"humanDub123","title":"Science Video","isLive":false},
        "captions":{
          "playerCaptionsTracklistRenderer":{
            "captionTracks":[
              {"vssId":".ja","languageCode":"ja"},
              {"vssId":".en","languageCode":"en"}
            ]
          }
        }
      };
    </script>
  `;

  const info = Parser.extractOfficialInfoFromWatchHtml(html);
  assert.equal(info.audioLang, 'en');
  assert.equal(info.originalConfirmed, true);
  assert.equal(info.dubbedLangs.includes('ja'), true);
  assert.equal(Languages.spokenLanguageMatches('ja', info.audioLang), false);
});

test('ambiguous multi-audio video with no original marker returns null instead of guessing dubbed Japanese', () => {
  const html = `
    <script>
      var ytInitialPlayerResponse = {
        "playabilityStatus":{"status":"OK"},
        "streamingData":{
          "adaptiveFormats":[
            {"itag":140,"audioTrack":{"displayName":"Japanese","id":"ja","audioIsDefault":true}},
            {"itag":140,"audioTrack":{"displayName":"English","id":"en","audioIsDefault":false}}
          ]
        },
        "videoDetails":{"videoId":"ambigDub123","title":"Ambiguous Video","isLive":false},
        "captions":{
          "playerCaptionsTracklistRenderer":{
            "captionTracks":[
              {"vssId":".ja","languageCode":"ja"},
              {"vssId":".en","languageCode":"en"}
            ]
          }
        }
      };
    </script>
  `;

  const info = Parser.extractOfficialInfoFromWatchHtml(html);
  assert.equal(info.audioLang, null);
});

test('extractXtagsAudioSignals parses double-encoded signatureCipher URLs cleanly', () => {
  const cipherSample =
    's=abc&sp=sig&url=https%3A%2F%2Frr1.googlevideo.com%2Fvideoplayback%3Fitag%3D140%26xtags%3Dacont%253Doriginal%253Alang%253Den-US%26lmt%3D1700000 ' +
    's=def&sp=sig&url=https%3A%2F%2Frr1.googlevideo.com%2Fvideoplayback%3Fitag%3D140%26xtags%3Dacont%253Ddubbed-auto%253Alang%253Dja%26lmt%3D1700000';

  const signals = Parser.extractXtagsAudioSignals(cipherSample);
  assert.deepEqual(signals.originalLangs, ['en-us']);
  assert.deepEqual(signals.dubbedLangs, ['ja']);
});

test('Discovery topic queries rotate varieties and generate CC-filtered YouTube search URLs', () => {
  const q1 = Discovery.pickTopicQuery('ja', 'jogos', 0);
  const q2 = Discovery.pickTopicQuery('ja', 'jogos', 1);
  assert.ok(q1.length > 0);
  assert.notEqual(q1, q2);

  const url = Discovery.buildYouTubeSearchUrl(q1, 'https://m.youtube.com', true);
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://m.youtube.com');
  assert.equal(parsed.pathname, '/results');
  assert.equal(parsed.searchParams.get('search_query'), q1);
  assert.equal(parsed.searchParams.get('sp'), 'EgIoAQ==');
});

test('Discovery buildInterestQuery translates known PT/EN interests and appends language anchor for custom ones', () => {
  assert.equal(Discovery.buildInterestQuery('Zelda', 'ja'), 'ゼルダの伝説');
  assert.equal(Discovery.buildInterestQuery('História', 'ja'), '歴史 解説');
  assert.equal(Discovery.buildInterestQuery('café', 'ko'), '커피');
  assert.equal(Discovery.buildInterestQuery('Hollow Knight', 'ja'), 'Hollow Knight 日本語');
  // Already written in Japanese -> stays untouched
  assert.equal(Discovery.buildInterestQuery('東京グルメ', 'ja'), '東京グルメ');
});

test('Discovery getAutoCcSearchRedirectUrl adds sp=EgIoAQ== only when missing', () => {
  const rewritten = Discovery.getAutoCcSearchRedirectUrl(
    'https://www.youtube.com/results?search_query=zelda'
  );
  assert.ok(rewritten);
  assert.equal(new URL(rewritten).searchParams.get('sp'), 'EgIoAQ==');

  // Already has an sp filter -> must not override user filter
  assert.equal(
    Discovery.getAutoCcSearchRedirectUrl(
      'https://www.youtube.com/results?search_query=zelda&sp=EgIoAQ%3D%3D'
    ),
    null
  );
  assert.equal(
    Discovery.getAutoCcSearchRedirectUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    null
  );
});

test('Storage normalizeSettings preserves discovery toggles and deduplicates interests', () => {
  const normalized = Storage.normalizeSettings({
    enabled: true,
    language: 'ja',
    autoSearchCcFilter: false,
    autoLoadMore: true,
    interests: ['Zelda', ' zelda ', 'Café', '', 'História']
  });
  assert.equal(normalized.autoSearchCcFilter, false);
  assert.equal(normalized.autoLoadMore, true);
  assert.deepEqual(normalized.interests, ['Zelda', 'Café', 'História']);
});
