(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.YOCF_I18n = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  function hasChromeI18n() {
    return (
      typeof chrome !== 'undefined' &&
      chrome.i18n &&
      typeof chrome.i18n.getMessage === 'function'
    );
  }

  /**
   * Returns the localized message for `key` (from _locales/<locale>/messages.json),
   * or `fallback` when it is unavailable (e.g. outside the extension, in tests).
   */
  function t(key, substitutions, fallback = '') {
    if (hasChromeI18n()) {
      try {
        const subs =
          substitutions === undefined
            ? undefined
            : (Array.isArray(substitutions) ? substitutions : [substitutions]).map(String);
        const message = chrome.i18n.getMessage(key, subs);
        if (message) return message;
      } catch (_err) {
        // Extension context may be invalidated during reloads.
      }
    }
    return fallback;
  }

  function getUILanguage() {
    if (hasChromeI18n() && typeof chrome.i18n.getUILanguage === 'function') {
      try {
        return chrome.i18n.getUILanguage();
      } catch (_err) {
        // Ignore and fall through.
      }
    }
    return 'en';
  }

  /**
   * Localizes static markup:
   *   data-i18n="key"             -> textContent
   *   data-i18n-placeholder="key" -> placeholder attribute
   *   data-i18n-aria-label="key"  -> aria-label attribute
   */
  function applyToDocument(doc) {
    if (!doc) return;
    doc.documentElement.lang = getUILanguage();

    doc.querySelectorAll('[data-i18n]').forEach((el) => {
      const text = t(el.getAttribute('data-i18n'));
      if (text) el.textContent = text;
    });
    doc.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const text = t(el.getAttribute('data-i18n-placeholder'));
      if (text) el.setAttribute('placeholder', text);
    });
    doc.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
      const text = t(el.getAttribute('data-i18n-aria-label'));
      if (text) el.setAttribute('aria-label', text);
    });
  }

  return { t, getUILanguage, applyToDocument };
});
