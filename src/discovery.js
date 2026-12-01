(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.YOCF_Discovery = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  // YouTube protobuf filter for Subtitles/CC (EgIoAQ==)
  const YOUTUBE_CC_SP = 'EgIoAQ==';

  const TOPICS = [
    { id: 'variados', label: 'Variados' },
    { id: 'jogos', label: 'Jogos' },
    { id: 'viagem', label: 'Viagem' },
    { id: 'vlogs', label: 'Vlogs' },
    { id: 'ciencia', label: 'Ciência' },
    { id: 'culinaria', label: 'Culinária' },
    { id: 'noticias', label: 'Notícias' },
    { id: 'cultura', label: 'Cultura' }
  ];

  // Native search query pools per base language and topic (rotated on repeated clicks for variety)
  const TOPIC_QUERIES = {
    ja: {
      jogos: [
        'ゲーム 解説 日本語',
        '任天堂 ゲーム レビュー',
        'ゲーム 実況 ストーリー',
        'RPG ゲーム 紹介',
        'インディーゲーム 紹介'
      ],
      viagem: [
        '日本 旅行 vlog',
        '一人旅 日本',
        '東京 観光 vlog',
        '京都 旅行 グルメ',
        '北海道 一人旅'
      ],
      vlogs: [
        '日常 vlog 日本',
        '東京 一人暮らし vlog',
        '週末 ルーティン vlog',
        '日本語 ポッドキャスト',
        '日本の生活 vlog'
      ],
      ciencia: [
        '科学 解説 日本語',
        '宇宙 解説',
        'テクノロジー 解説',
        '歴史 科学 ドキュメンタリー',
        '雑学 解説 日本語'
      ],
      culinaria: [
        '日本 料理 レシピ',
        '簡単 料理 vlog',
        'ラーメン 食べ歩き 日本',
        '和食 作り方',
        'お弁当 作り方'
      ],
      noticias: [
        'ニュース 解説 日本',
        '経済 解説 日本語',
        'ドキュメンタリー 日本',
        '世界 ニュース 解説'
      ],
      cultura: [
        '日本 文化 解説',
        '日本の歴史 解説',
        'アニメ 考察 日本語',
        '映画 レビュー 日本語',
        '日本語 勉強 会話'
      ]
    },
    en: {
      jogos: [
        'video game essay documentary',
        'nintendo game review analysis',
        'rpg game retrospective',
        'indie games worth playing'
      ],
      viagem: [
        'travel documentary vlog',
        'solo travel guide',
        'hidden gems travel vlog',
        'train travel journey'
      ],
      vlogs: [
        'day in the life vlog',
        'minimalist living vlog',
        'weekly routine vlog',
        'documentary storytime'
      ],
      ciencia: [
        'science explained documentary',
        'space physics explained',
        'engineering how it works',
        'technology deep dive'
      ],
      culinaria: [
        'cooking recipe chef',
        'street food documentary',
        'easy weeknight recipes',
        'baking tutorial'
      ],
      noticias: [
        'world news explainer',
        'economics explained documentary',
        'investigative journalism documentary'
      ],
      cultura: [
        'history documentary explained',
        'film analysis video essay',
        'music theory explained',
        'architecture design documentary'
      ]
    },
    pt: {
      jogos: [
        'análise de jogos história',
        'curiosidades games documentário',
        'review jogos nintendo',
        'melhores rpgs história'
      ],
      viagem: [
        'viagem documentário brasil',
        'vlog de viagem roteiro',
        'mochilão viagem dicas',
        'lugares incríveis viagem'
      ],
      vlogs: [
        'rotina vlog dia a dia',
        'histórias reais documentário',
        'conversa podcast português'
      ],
      ciencia: [
        'ciência explicada documentário',
        'astronomia universo explicado',
        'tecnologia como funciona',
        'curiosidades científicas'
      ],
      culinaria: [
        'receita fácil culinária',
        'gastronomia comida de rua',
        'como fazer receita caseira'
      ],
      noticias: [
        'reportagem especial documentário',
        'geopolítica explicada português',
        'economia explicada brasil'
      ],
      cultura: [
        'história do brasil documentário',
        'análise de filmes cinema',
        'literatura cultura curiosidades'
      ]
    },
    es: {
      jogos: [
        'análisis videojuegos historia',
        'reseña videojuegos nintendo',
        'documental videojuegos'
      ],
      viagem: [
        'vlog de viajes documental',
        'viajando solo guía',
        'comida callejera viaje'
      ],
      vlogs: [
        'un día conmigo vlog',
        'podcast español conversación',
        'vida diaria vlog español'
      ],
      ciencia: [
        'ciencia explicada documental',
        'universo astronomía explicación',
        'tecnología cómo funciona'
      ],
      culinaria: [
        'recetas fáciles cocina',
        'gastronomía comida tradicional'
      ],
      noticias: [
        'documental noticias análisis',
        'geopolítica economía explicada'
      ],
      cultura: [
        'historia documental español',
        'análisis de cine películas'
      ]
    },
    fr: {
      jogos: ['analyse jeu vidéo documentaire', 'histoire jeux vidéo français'],
      viagem: ['vlog voyage documentaire', 'voyage solo découverte'],
      vlogs: ['vlog quotidien français', 'podcast français conversation'],
      ciencia: ['vulgarisation scientifique français', 'science documentaire'],
      culinaria: ['recette cuisine française', 'gastronomie chef'],
      noticias: ['documentaire actualité géopolitique', 'reportage français'],
      cultura: ['histoire documentaire français', 'analyse cinéma film']
    },
    de: {
      jogos: ['videospiele analyse deutsch', 'gaming dokumentation deutsch'],
      viagem: ['reise vlog dokumentation deutsch', 'weltreise bericht'],
      vlogs: ['alltag vlog deutsch', 'podcast deutsch gespräch'],
      ciencia: ['wissenschaft erklärt deutsch', 'doku technologie weltraum'],
      culinaria: ['kochen rezept deutsch', 'küche einfach kochen'],
      noticias: ['dokumentation nachrichten erklärung', 'wirtschaft erklärt deutsch'],
      cultura: ['geschichte dokumentation deutsch', 'filmanalyse deutsch']
    },
    it: {
      jogos: ['recensione videogiochi italiano', 'storia videogiochi'],
      viagem: ['vlog viaggio documentario italiano', 'viaggio scoperta'],
      vlogs: ['vlog quotidiano italiano', 'podcast italiano'],
      ciencia: ['scienza spiegata italiano', 'documentario spazio tecnologia'],
      culinaria: ['ricette cucina italiana', 'cucinare tradizionale'],
      noticias: ['approfondimento notizie italiano', 'documentario economia'],
      cultura: ['storia documentario italiano', 'analisi film cinema']
    },
    ko: {
      jogos: ['게임 리뷰 한국어', '닌텐도 게임 추천', '게임 스토리 정리'],
      viagem: ['여행 브이로그 한국', '혼자 여행 브이로그', '일본 여행 브이로그'],
      vlogs: ['일상 브이로그 한국', '자취 브이로그', '한국어 팟캐스트'],
      ciencia: ['과학 다큐멘터리 한국어', '우주 과학 설명', '기술 리뷰'],
      culinaria: ['요리 레시피 한국', '집밥 브이로그', '길거리 음식'],
      noticias: ['뉴스 해설 한국', '경제 다큐멘터리', '시사 분석'],
      cultura: ['한국 역사 다큐멘터리', '영화 리뷰 해석', '문화 이야기']
    },
    zh: {
      jogos: ['游戏 评测 中文', '任天堂 游戏 推荐', '游戏 剧情 解说'],
      viagem: ['旅行 vlog 中文', '独自 旅行 纪录片', '美食 旅行'],
      vlogs: ['日常 vlog 中文', '生活 记录', '中文 播客'],
      ciencia: ['科普 科学 纪录片', '宇宙 物理 讲解', '科技 评测'],
      culinaria: ['美食 做法 教程', '家常菜 教学', '街头 美食'],
      noticias: ['新闻 深度 解析', '经济 纪录片', '世界 历史'],
      cultura: ['历史 纪录片 中文', '电影 解说 影评', '文化 故事']
    },
    ru: {
      jogos: ['обзор игр на русском', 'история видеоигр'],
      viagem: ['путешествия влог документальный', 'обзор стран'],
      vlogs: ['влог повседневная жизнь', 'подкаст на русском'],
      ciencia: ['научпоп наука документальный', 'космос технологии'],
      culinaria: ['рецепты кулинария вкусно', 'готовим дома'],
      noticias: ['аналитика документальный фильм', 'экономика объяснение'],
      cultura: ['история документальный фильм', 'разбор фильмов кино']
    }
  };

  // Language anchor words appended when translating arbitrary custom interests
  const LANGUAGE_ANCHORS = {
    ja: '日本語',
    en: 'explained',
    pt: 'português',
    es: 'español',
    fr: 'français',
    de: 'deutsch',
    it: 'italiano',
    ko: '한국어',
    zh: '中文',
    ru: 'на русском',
    ar: 'بالعربية',
    hi: 'हिंदी',
    nl: 'nederlands',
    pl: 'po polsku',
    tr: 'türkçe',
    sv: 'svenska',
    uk: 'українською',
    vi: 'tiếng việt',
    id: 'bahasa indonesia',
    th: 'ภาษาไทย',
    he: 'עברית',
    el: 'ελληνικά',
    cs: 'česky',
    ro: 'română',
    da: 'dansk',
    fi: 'suomeksi',
    no: 'norsk'
  };

  // Common PT/EN interests mapped directly to natural native search terms
  const INTEREST_DICTIONARY = {
    jogos: { ja: 'ゲーム', en: 'video games', pt: 'jogos', es: 'videojuegos', fr: 'jeux vidéo', de: 'videospiele', it: 'videogiochi', ko: '게임', zh: '游戏', ru: 'игры' },
    games: { ja: 'ゲーム', en: 'video games', pt: 'jogos', es: 'videojuegos', fr: 'jeux vidéo', de: 'videospiele', it: 'videogiochi', ko: '게임', zh: '游戏', ru: 'игры' },
    gaming: { ja: 'ゲーム', en: 'gaming', pt: 'jogos', es: 'videojuegos', fr: 'jeux vidéo', de: 'gaming', it: 'videogiochi', ko: '게임', zh: '游戏', ru: 'игры' },
    zelda: { ja: 'ゼルダの伝説', en: 'The Legend of Zelda', pt: 'Zelda', es: 'Zelda', ko: '젤다의 전설', zh: '塞尔达传说' },
    pokemon: { ja: 'ポケモン', en: 'Pokemon', pt: 'Pokemon', ko: '포켓몬', zh: '宝可梦' },
    'fire emblem': { ja: 'ファイアーエムブレム', en: 'Fire Emblem', ko: '파이어 엠블렘' },
    'final fantasy': { ja: 'ファイナルファンタジー', en: 'Final Fantasy', ko: '파이널 판타지' },
    mario: { ja: 'マリオ', en: 'Super Mario', ko: '마리오' },
    nintendo: { ja: '任天堂', en: 'Nintendo', ko: '닌텐도', zh: '任天堂' },
    'nintendo switch': { ja: 'Nintendo Switch 日本語', en: 'Nintendo Switch', ko: '닌텐도 스위치' },
    anime: { ja: 'アニメ 考察', en: 'anime video essay', pt: 'anime análise', es: 'anime análisis', ko: '애니메이션 리뷰' },
    manga: { ja: '漫画 紹介', en: 'manga review', pt: 'mangá', ko: '만화 추천' },
    viagem: { ja: '旅行 vlog', en: 'travel vlog', pt: 'viagem', es: 'viajes', fr: 'voyage', de: 'reise', it: 'viaggio', ko: '여행', zh: '旅行', ru: 'путешествия' },
    viagens: { ja: '旅行 vlog', en: 'travel vlog', pt: 'viagens', es: 'viajes', fr: 'voyage', de: 'reise', it: 'viaggio', ko: '여행', zh: '旅行' },
    culinaria: { ja: '料理 レシピ', en: 'cooking recipes', pt: 'culinária', es: 'cocina recetas', fr: 'cuisine recette', de: 'kochen rezept', it: 'cucina ricette', ko: '요리 레시피', zh: '美食 做法' },
    comida: { ja: 'グルメ 料理', en: 'food documentary', pt: 'comida gastronomia', es: 'comida gastronomía', ko: '음식 먹방', zh: '美食' },
    cafe: { ja: 'コーヒー 淹れ方', en: 'coffee brewing', pt: 'café especial', es: 'café', fr: 'café', de: 'kaffee', it: 'caffè', ko: '커피', zh: '咖啡' },
    tecnologia: { ja: 'テクノロジー 解説', en: 'technology explained', pt: 'tecnologia', es: 'tecnología', fr: 'technologie', de: 'technologie', it: 'tecnologia', ko: '테크 기술', zh: '科技' },
    programacao: { ja: 'プログラミング 解説', en: 'programming software', pt: 'programação', es: 'programación', fr: 'programmation', de: 'programmieren', ko: '프로그래밍', zh: '编程' },
    ciencia: { ja: '科学 解説', en: 'science documentary', pt: 'ciência', es: 'ciencia', fr: 'science', de: 'wissenschaft', it: 'scienza', ko: '과학', zh: '科学 科普' },
    historia: { ja: '歴史 解説', en: 'history documentary', pt: 'história', es: 'historia', fr: 'histoire', de: 'geschichte', it: 'storia', ko: '역사', zh: '历史' },
    musica: { ja: '音楽 解説', en: 'music analysis', pt: 'música', es: 'música', fr: 'musique', de: 'musik', it: 'musica', ko: '음악', zh: '音乐' },
    filmes: { ja: '映画 レビュー 解説', en: 'movie analysis', pt: 'filmes cinema', es: 'películas cine', fr: 'cinéma film', de: 'film analyse', it: 'cinema film', ko: '영화 리뷰', zh: '电影 解说' },
    cinema: { ja: '映画 解説', en: 'cinema video essay', pt: 'cinema', es: 'cine', fr: 'cinéma', de: 'kino film', it: 'cinema', ko: '영화', zh: '电影' },
    livros: { ja: '本 紹介 読書', en: 'book review', pt: 'livros leitura', es: 'libros lectura', fr: 'livres lecture', de: 'bücher', it: 'libri', ko: '책 추천 독서', zh: '读书 书评' },
    financas: { ja: '経済 投資 解説', en: 'personal finance economics', pt: 'finanças economia', es: 'finanzas economía', ko: '경제 재테크', zh: '理财 经济' },
    economia: { ja: '経済 解説', en: 'economics explained', pt: 'economia', es: 'economía', ko: '경제', zh: '经济' },
    fotografia: { ja: 'カメラ 写真 撮影', en: 'photography camera', pt: 'fotografia', es: 'fotografía', fr: 'photographie', de: 'fotografie', ko: '사진 카메라', zh: '摄影' },
    desenho: { ja: 'イラスト 描き方', en: 'drawing illustration', pt: 'desenho ilustração', es: 'dibujo ilustración', ko: '그림 일러스트', zh: '绘画 插画' },
    carros: { ja: '車 レビュー', en: 'car review', pt: 'carros', es: 'autos coches', fr: 'voitures', de: 'autos', it: 'auto', ko: '자동차 리뷰', zh: '汽车' },
    futebol: { ja: 'サッカー 解説', en: 'football analysis', pt: 'futebol', es: 'fútbol', fr: 'football', de: 'fußball', it: 'calcio', ko: '축구', zh: '足球' },
    esportes: { ja: 'スポーツ 解説', en: 'sports documentary', pt: 'esportes', es: 'deportes', ko: '스포츠', zh: '体育' },
    academia: { ja: '筋トレ トレーニング', en: 'fitness workout', pt: 'academia treino', es: 'gimnasio entrenamiento', ko: '운동 헬스', zh: '健身' },
    natureza: { ja: '自然 ドキュメンタリー', en: 'nature documentary', pt: 'natureza', es: 'naturaleza', fr: 'nature', de: 'natur', it: 'natura', ko: '자연 다큐멘터리', zh: '自然 纪录片' },
    psicologia: { ja: '心理学 解説', en: 'psychology explained', pt: 'psicologia', es: 'psicología', ko: '심리학', zh: '心理学' },
    arquitetura: { ja: '建築 デザイン', en: 'architecture design', pt: 'arquitetura', es: 'arquitectura', fr: 'architecture', de: 'architektur', ko: '건축 디자인', zh: '建筑 设计' },
    gatos: { ja: '猫 日常 vlog', en: 'cat vlog', pt: 'gatos', es: 'gatos', ko: '고양이', zh: '猫咪' },
    cachorros: { ja: '犬 日常 vlog', en: 'dog vlog', pt: 'cachorros', es: 'perros', ko: '강아지', zh: '狗狗' },
    japao: { ja: '日本の文化 生活', en: 'Japan documentary', pt: 'Japão', es: 'Japón', ko: '일본 문화', zh: '日本 文化' },
    podcast: { ja: '日本語 ポッドキャスト', en: 'podcast interview', pt: 'podcast entrevista', es: 'podcast español', fr: 'podcast français', de: 'podcast deutsch', ko: '한국어 팟캐스트', zh: '中文 播客' }
  };

  function getBaseLanguage(code) {
    if (typeof code !== 'string') return 'en';
    const normalized = code.trim().toLowerCase().replace(/_/g, '-');
    if (!normalized) return 'en';
    return normalized.split('-')[0];
  }

  function stripDiacritics(str) {
    return str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function hasNonLatinScript(text) {
    return /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF\u0600-\u06FF\u0590-\u05FF\u0370-\u03FF\u0E00-\u0E7F\u0900-\u097F]/.test(
      text
    );
  }

  function getQueriesForTopic(languageCode, topicId) {
    const base = getBaseLanguage(languageCode);
    const langPool = TOPIC_QUERIES[base];

    if (langPool) {
      if (topicId === 'variados') {
        const all = [];
        for (const list of Object.values(langPool)) {
          all.push(...list);
        }
        return all;
      }
      if (Array.isArray(langPool[topicId]) && langPool[topicId].length > 0) {
        return langPool[topicId];
      }
    }

    // Fallback for languages without dedicated topic pools: combine topic keyword + language anchor.
    const anchor = LANGUAGE_ANCHORS[base] || base;
    const topicObj = TOPICS.find((t) => t.id === topicId);
    const topicWord = topicObj && topicId !== 'variados' ? topicObj.label : 'documentary';
    return [`${topicWord} ${anchor}`, `vlog ${anchor}`];
  }

  function pickTopicQuery(languageCode, topicId, rotationSeed = 0) {
    const queries = getQueriesForTopic(languageCode, topicId);
    if (queries.length === 0) return '';
    const idx = Math.abs(Math.floor(rotationSeed)) % queries.length;
    return queries[idx];
  }

  function buildInterestQuery(interestText, languageCode) {
    if (typeof interestText !== 'string') return '';
    const trimmed = interestText.trim();
    if (!trimmed) return '';

    const base = getBaseLanguage(languageCode);
    const lookupKey = stripDiacritics(trimmed);
    const mapped = INTEREST_DICTIONARY[lookupKey];
    if (mapped && mapped[base]) {
      return mapped[base];
    }

    // If user already wrote in a non-Latin script (e.g. Japanese/Korean/Chinese), use as-is.
    if (hasNonLatinScript(trimmed)) {
      return trimmed;
    }

    const anchor = LANGUAGE_ANCHORS[base];
    if (!anchor) return trimmed;

    // Avoid duplicating anchor if already present in the interest text.
    if (trimmed.toLowerCase().includes(anchor.toLowerCase())) {
      return trimmed;
    }

    return `${trimmed} ${anchor}`;
  }

  function buildYouTubeSearchUrl(query, origin = 'https://www.youtube.com', withCcFilter = true) {
    const cleanOrigin = (origin || 'https://www.youtube.com').replace(/\/+$/, '');
    const url = new URL('/results', cleanOrigin);
    url.searchParams.set('search_query', String(query || '').trim());
    if (withCcFilter) {
      url.searchParams.set('sp', YOUTUBE_CC_SP);
    }
    return url.toString();
  }

  /**
   * Returns an updated URL string with YouTube's native Subtitles/CC filter (`sp=EgIoAQ==`)
   * if `href` is a YouTube `/results?search_query=...` URL without an existing `sp` filter.
   * Returns `null` if no rewrite is needed.
   */
  function getAutoCcSearchRedirectUrl(href) {
    if (typeof href !== 'string' || !href) return null;

    let url;
    try {
      url = new URL(href);
    } catch (_err) {
      return null;
    }

    if (url.pathname !== '/results') return null;
    const query = (url.searchParams.get('search_query') || '').trim();
    if (!query) return null;

    // Respect any existing filter the user or extension already applied.
    if (url.searchParams.has('sp')) return null;

    url.searchParams.set('sp', YOUTUBE_CC_SP);
    return url.toString();
  }

  function normalizeInterestsList(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const cleaned = [];
    for (const item of list) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim().slice(0, 40);
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      cleaned.push(trimmed);
      if (cleaned.length >= 15) break;
    }
    return cleaned;
  }

  return {
    YOUTUBE_CC_SP,
    TOPICS,
    getQueriesForTopic,
    pickTopicQuery,
    buildInterestQuery,
    buildYouTubeSearchUrl,
    getAutoCcSearchRedirectUrl,
    normalizeInterestsList
  };
});
