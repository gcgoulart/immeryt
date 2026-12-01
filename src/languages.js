(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.YOCF_Languages = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  const LANGUAGES = [
    { code: 'pt', label: 'Português (Brasil e Portugal)' },
    { code: 'pt-BR', label: 'Português (somente Brasil)' },
    { code: 'pt-PT', label: 'Português (somente Portugal)' },
    { code: 'en', label: 'Inglês' },
    { code: 'es', label: 'Espanhol' },
    { code: 'fr', label: 'Francês' },
    { code: 'de', label: 'Alemão' },
    { code: 'it', label: 'Italiano' },
    { code: 'ja', label: 'Japonês' },
    { code: 'ko', label: 'Coreano' },
    { code: 'zh-Hans', label: 'Chinês Simplificado' },
    { code: 'zh-Hant', label: 'Chinês Tradicional' },
    { code: 'ru', label: 'Russo' },
    { code: 'ar', label: 'Árabe' },
    { code: 'hi', label: 'Hindi' },
    { code: 'nl', label: 'Holandês' },
    { code: 'pl', label: 'Polonês' },
    { code: 'tr', label: 'Turco' },
    { code: 'sv', label: 'Sueco' },
    { code: 'uk', label: 'Ucraniano' },
    { code: 'vi', label: 'Vietnamita' },
    { code: 'id', label: 'Indonésio' },
    { code: 'th', label: 'Tailandês' },
    { code: 'he', label: 'Hebraico' },
    { code: 'el', label: 'Grego' },
    { code: 'cs', label: 'Tcheco' },
    { code: 'ro', label: 'Romeno' },
    { code: 'da', label: 'Dinamarquês' },
    { code: 'fi', label: 'Finlandês' },
    { code: 'no', label: 'Norueguês' }
  ];

  const SPECIAL_MATCH_GROUPS = {
    'zh-hans': ['zh-hans', 'zh-cn', 'zh-sg'],
    'zh-hant': ['zh-hant', 'zh-tw', 'zh-hk', 'zh-mo'],
    he: ['he', 'iw'],
    id: ['id', 'in'],
    no: ['no', 'nb', 'nn']
  };

  function normalizeLanguageCode(code) {
    if (typeof code !== 'string') return '';
    return code.trim().toLowerCase().replace(/_/g, '-');
  }

  function getBaseLanguage(code) {
    const normalized = normalizeLanguageCode(code);
    if (!normalized) return '';
    return normalized.split('-')[0];
  }

  function matchesBaseOrPrefix(prefix, candidate) {
    return candidate === prefix || candidate.startsWith(prefix + '-');
  }

  function languageMatches(selectedCode, availableCode) {
    const selected = normalizeLanguageCode(selectedCode);
    const available = normalizeLanguageCode(availableCode);

    if (!selected || !available) return false;
    if (selected === available) return true;

    const specialGroup = SPECIAL_MATCH_GROUPS[selected];
    if (specialGroup) {
      return specialGroup.some((prefix) => matchesBaseOrPrefix(prefix, available));
    }

    // If user selected a base language (no region subtag, e.g. "pt" or "en"),
    // accept regional variants like "pt-br", "en-us", "es-419".
    if (!selected.includes('-')) {
      return available.startsWith(selected + '-');
    }

    // If user selected a specific regional/script variant (e.g. "pt-BR"),
    // allow subtags under that exact variant (e.g. "pt-br-..."), not other regions.
    return available.startsWith(selected + '-');
  }

  /**
   * Matches a video's detected original spoken audio language against the user's selected language.
   * More forgiving on regional subtags than caption matching because YouTube ASR and audio metadata
   * often report base codes (e.g. "pt" or "zh") even for regional videos ("pt-BR" or "zh-Hans").
   */
  function spokenLanguageMatches(selectedCode, detectedAudioCode) {
    const selected = normalizeLanguageCode(selectedCode);
    const detected = normalizeLanguageCode(detectedAudioCode);

    if (!selected || !detected) return false;
    if (languageMatches(selected, detected)) return true;

    // Allow base-code audio to satisfy regional selection (e.g. audio "pt" matches "pt-BR",
    // audio "zh" matches "zh-Hans" or "zh-Hant").
    const selectedBase = getBaseLanguage(selected);
    const detectedBase = getBaseLanguage(detected);

    if (detected === selectedBase) return true;

    // Also allow same base language when selected is a regional variant (e.g. audio "pt-pt" vs "pt-br"
    // is still rejected unless audio is generic "pt", while "en-us" audio matches "en").
    if (!selected.includes('-') && detectedBase === selectedBase) {
      return true;
    }

    // Handle legacy/alias pairs in reverse direction too (e.g. detected "iw" vs selected "he").
    const specialGroup = SPECIAL_MATCH_GROUPS[selectedBase];
    if (specialGroup && specialGroup.includes(detectedBase)) {
      return true;
    }

    return false;
  }

  function hasMatchingLanguage(selectedCode, availableLanguages) {
    if (!Array.isArray(availableLanguages) || availableLanguages.length === 0) {
      return false;
    }
    return availableLanguages.some((lang) => languageMatches(selectedCode, lang));
  }

  function getLanguageLabel(code) {
    const normalized = normalizeLanguageCode(code);
    const match = LANGUAGES.find(
      (item) => normalizeLanguageCode(item.code) === normalized
    );
    if (!match) return code;

    // Localized name from _locales (e.g. "lang_pt_BR"); falls back to the built-in label.
    const I18n = typeof globalThis !== 'undefined' ? globalThis.YOCF_I18n : null;
    if (I18n) {
      return I18n.t('lang_' + match.code.replace(/-/g, '_'), undefined, match.label);
    }
    return match.label;
  }

  return {
    LANGUAGES,
    normalizeLanguageCode,
    getBaseLanguage,
    languageMatches,
    spokenLanguageMatches,
    hasMatchingLanguage,
    getLanguageLabel
  };
});
