(function () {
  const Languages = window.YOCF_Languages;
  const Discovery = window.YOCF_Discovery;
  const Storage = window.YOCF_Storage;
  const I18n = window.YOCF_I18n;
  const t = I18n.t;

  I18n.applyToDocument(document);

  const toggleEnabled = document.getElementById('toggle-enabled');
  const toggleOriginalAudio = document.getElementById('toggle-original-audio');
  const toggleAutoCcSearch = document.getElementById('toggle-auto-cc-search');
  const toggleAutoLoad = document.getElementById('toggle-auto-load');
  const criteriaHint = document.getElementById('criteria-hint');
  const statusSubtitle = document.getElementById('status-subtitle');
  const languageSelect = document.getElementById('language-select');
  const topicsGrid = document.getElementById('topics-grid');
  const interestForm = document.getElementById('interest-form');
  const interestInput = document.getElementById('interest-input');
  const interestsList = document.getElementById('interests-list');
  const interestsEmptyHint = document.getElementById('interests-empty-hint');
  const youtubeStats = document.getElementById('youtube-stats');
  const nonYoutubeMsg = document.getElementById('non-youtube-msg');
  const rateLimitMsg = document.getElementById('rate-limit-msg');
  const pendingIndicator = document.getElementById('pending-indicator');
  const statVisible = document.getElementById('stat-visible');
  const statHidden = document.getElementById('stat-hidden');
  const recheckBtn = document.getElementById('recheck-btn');

  let activeYouTubeTabId = null;
  let pollInterval = null;
  let isRechecking = false;
  let currentSettings = { ...Storage.DEFAULT_SETTINGS, interests: [] };

  const topicRotationCounts = {};

  function populateLanguages(selectedCode) {
    languageSelect.textContent = '';
    const hasMatch = Languages.LANGUAGES.some((item) => item.code === selectedCode);
    const effectiveCode = hasMatch ? selectedCode : Storage.DEFAULT_SETTINGS.language;

    for (const item of Languages.LANGUAGES) {
      const option = document.createElement('option');
      option.value = item.code;
      option.textContent = Languages.getLanguageLabel(item.code);
      if (item.code === effectiveCode) {
        option.selected = true;
      }
      languageSelect.appendChild(option);
    }
  }

  function updateHeaderState(enabled) {
    toggleEnabled.checked = enabled;
    statusSubtitle.textContent = enabled
      ? t('popupSubtitleOn', undefined, 'Filter active on YouTube')
      : t('popupSubtitleOff', undefined, 'Filter paused');
  }

  function updateAudioCriteriaState(requireOriginalAudio) {
    toggleOriginalAudio.checked = requireOriginalAudio;
    criteriaHint.textContent = requireOriginalAudio
      ? t('hintOriginalOn', undefined, 'Shows only videos spoken in this language with official captions. Dubbed videos stay hidden.')
      : t('hintOriginalOff', undefined, 'Shows videos with official captions in this language, even if the audio is in another language.');
  }

  async function navigateYouTubeToUrl(targetUrl) {
    activeYouTubeTabId = await findActiveYouTubeTab();
    if (activeYouTubeTabId !== null) {
      await chrome.tabs.update(activeYouTubeTabId, { url: targetUrl });
    } else {
      await chrome.tabs.create({ url: targetUrl });
    }
    window.close();
  }

  function renderTopics() {
    topicsGrid.textContent = '';
    for (const topic of Discovery.TOPICS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        topic.id === 'variados' ? 'chip-btn chip-primary' : 'chip-btn';
      btn.textContent = t('topic_' + topic.id, undefined, topic.label);
      btn.addEventListener('click', () => {
        const seed =
          (topicRotationCounts[topic.id] || 0) + Math.floor(Date.now() / 1000);
        topicRotationCounts[topic.id] = (topicRotationCounts[topic.id] || 0) + 1;
        const query = Discovery.pickTopicQuery(
          currentSettings.language,
          topic.id,
          seed
        );
        if (!query) return;
        const url = Discovery.buildYouTubeSearchUrl(
          query,
          'https://www.youtube.com',
          true
        );
        navigateYouTubeToUrl(url);
      });
      topicsGrid.appendChild(btn);
    }
  }

  function renderInterests() {
    interestsList.textContent = '';
    const list = currentSettings.interests || [];
    interestsEmptyHint.classList.toggle('hidden', list.length > 0);

    for (const interest of list) {
      const wrapper = document.createElement('div');
      wrapper.className = 'interest-chip';

      const searchBtn = document.createElement('button');
      searchBtn.type = 'button';
      searchBtn.className = 'interest-chip-search';
      searchBtn.textContent = interest;
      searchBtn.addEventListener('click', () => {
        const query = Discovery.buildInterestQuery(
          interest,
          currentSettings.language
        );
        if (!query) return;
        const url = Discovery.buildYouTubeSearchUrl(
          query,
          'https://www.youtube.com',
          true
        );
        navigateYouTubeToUrl(url);
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'interest-chip-remove';
      removeBtn.setAttribute('aria-label', t('removeInterestAria', interest, `Remove ${interest}`));
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', async () => {
        const nextList = (currentSettings.interests || []).filter(
          (item) => item.toLowerCase() !== interest.toLowerCase()
        );
        currentSettings = await Storage.saveSettings({ interests: nextList });
        renderInterests();
      });

      wrapper.appendChild(searchBtn);
      wrapper.appendChild(removeBtn);
      interestsList.appendChild(wrapper);
    }
  }

  function renderNonYouTubeState(needsReload) {
    youtubeStats.classList.add('hidden');
    pendingIndicator.classList.add('hidden');
    rateLimitMsg.classList.add('hidden');
    nonYoutubeMsg.textContent = needsReload
      ? t('reloadYoutubeMsg', undefined, 'Reload this YouTube tab to start filtering videos.')
      : t('nonYoutubeMsg', undefined, 'Open a YouTube tab to follow the filtered videos here.');
    nonYoutubeMsg.classList.remove('hidden');
    recheckBtn.disabled = true;
    recheckBtn.textContent = t('recheckBtn', undefined, 'Check this page again');
  }

  function renderStats(stats) {
    if (!stats) {
      renderNonYouTubeState(false);
      return;
    }

    youtubeStats.classList.remove('hidden');
    nonYoutubeMsg.classList.add('hidden');

    if (!isRechecking) {
      recheckBtn.disabled = !stats.enabled;
      recheckBtn.textContent = t('recheckBtn', undefined, 'Check this page again');
    }

    statVisible.textContent = String(stats.visible || 0);
    statHidden.textContent = String(stats.hidden || 0);

    if (stats.enabled && stats.pending > 0) {
      pendingIndicator.textContent =
        stats.pending === 1
          ? t('pendingOne', undefined, 'Checking 1 video...')
          : t('pendingMany', stats.pending, `Checking ${stats.pending} videos...`);
      pendingIndicator.classList.remove('hidden');
    } else {
      pendingIndicator.classList.add('hidden');
    }

    if (stats.rateLimited) {
      rateLimitMsg.classList.remove('hidden');
    } else {
      rateLimitMsg.classList.add('hidden');
    }
  }

  async function findActiveYouTubeTab() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (!tab || typeof tab.id !== 'number') return null;

    if (tab.url && tab.url.startsWith('https://www.youtube.com/')) {
      return tab.id;
    }

    return null;
  }

  async function refreshStats() {
    activeYouTubeTabId = await findActiveYouTubeTab();

    if (activeYouTubeTabId === null) {
      renderNonYouTubeState(false);
      return;
    }

    try {
      const response = await chrome.tabs.sendMessage(activeYouTubeTabId, {
        type: 'YOCF_GET_STATS'
      });
      renderStats(response);
    } catch (_err) {
      renderNonYouTubeState(true);
    }
  }

  async function init() {
    currentSettings = await Storage.getSettings();
    populateLanguages(currentSettings.language);
    updateHeaderState(currentSettings.enabled);
    updateAudioCriteriaState(currentSettings.requireOriginalAudio);
    toggleAutoCcSearch.checked = currentSettings.autoSearchCcFilter;
    toggleAutoLoad.checked = currentSettings.autoLoadMore;
    renderTopics();
    renderInterests();

    await refreshStats();

    pollInterval = setInterval(refreshStats, 1000);
    window.addEventListener('unload', () => {
      if (pollInterval !== null) clearInterval(pollInterval);
    });

    toggleEnabled.addEventListener('change', async () => {
      const enabled = toggleEnabled.checked;
      updateHeaderState(enabled);
      currentSettings = await Storage.saveSettings({ enabled });
      setTimeout(refreshStats, 250);
    });

    toggleOriginalAudio.addEventListener('change', async () => {
      const requireOriginalAudio = toggleOriginalAudio.checked;
      updateAudioCriteriaState(requireOriginalAudio);
      currentSettings = await Storage.saveSettings({ requireOriginalAudio });
      setTimeout(refreshStats, 250);
    });

    toggleAutoCcSearch.addEventListener('change', async () => {
      const autoSearchCcFilter = toggleAutoCcSearch.checked;
      currentSettings = await Storage.saveSettings({ autoSearchCcFilter });
    });

    toggleAutoLoad.addEventListener('change', async () => {
      const autoLoadMore = toggleAutoLoad.checked;
      currentSettings = await Storage.saveSettings({ autoLoadMore });
    });

    languageSelect.addEventListener('change', async () => {
      const language = languageSelect.value;
      currentSettings = await Storage.saveSettings({ language });
      setTimeout(refreshStats, 250);
    });

    interestForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const raw = interestInput.value.trim();
      if (!raw) return;
      const nextList = Discovery.normalizeInterestsList([
        ...(currentSettings.interests || []),
        raw
      ]);
      currentSettings = await Storage.saveSettings({ interests: nextList });
      interestInput.value = '';
      renderInterests();
    });

    recheckBtn.addEventListener('click', async () => {
      if (activeYouTubeTabId === null || isRechecking) return;
      isRechecking = true;
      recheckBtn.disabled = true;
      recheckBtn.textContent = t('checking', undefined, 'Checking...');
      try {
        const response = await chrome.tabs.sendMessage(activeYouTubeTabId, {
          type: 'YOCF_RECHECK_PAGE'
        });
        isRechecking = false;
        renderStats(response);
      } catch (_err) {
        isRechecking = false;
        renderNonYouTubeState(true);
      }
    });
  }

  init();
})();
