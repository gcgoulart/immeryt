<p align="center">
  <img src="docs/images/hero.png" alt="Immerty: only videos spoken in the language you choose, with official captions" width="100%">
</p>

<p align="center">
  <img alt="Chrome" src="https://img.shields.io/badge/Google%20Chrome-extension-cc0000?logo=googlechrome&logoColor=white">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-1f2937">
  <img alt="Languages" src="https://img.shields.io/badge/languages-30%20options-15803d">
  <img alt="No servers" src="https://img.shields.io/badge/data-100%25%20local-374151">
</p>

# Immerty

**Immerty** is a Google Chrome extension that turns YouTube into a language-immersion environment. It hides everything that gets in the way of learning and keeps on screen **only videos spoken in the language you picked that also have official captions in that same language**, made by the channel itself.

No auto-generated captions, no machine translations, no AI dubbing, no foreign videos that are merely subtitled, no Mixes and no community posts. Just native content with captions written by people.

> The interface is available in **English** and **Portuguese** and follows your browser's language automatically. Any other browser language falls back to English.

---

## Contents

- [Why use it](#why-use-it)
- [Features](#features)
- [Installation](#installation)
- [How to use](#how-to-use)
- [How it works](#how-it-works)
- [Supported languages](#supported-languages)
- [Privacy and permissions](#privacy-and-permissions)
- [FAQ](#faq)
- [Known limitations](#known-limitations)
- [For developers](#for-developers)

---

## Why use it

Anyone learning a language on YouTube keeps running into the same problems:

- The “Spanish” captions are actually auto-generated and full of mistakes.
- The video looks like it is in French, but it is an English video with **automatic dubbing**.
- The channel is foreign and only has **translated captions**; the audio is still in another language.
- The feed is cluttered with Mixes, playlists and posts that are not videos to watch.

Immerty fixes this by checking **every video** before letting it appear. The result is a feed of authentic content where what you hear and what you read are in the same language.

<p align="center">
  <img src="docs/images/compare.png" alt="Comparison: on the left, regular YouTube with auto-captioned, dubbed, Mix and community post items; on the right, with Immerty, only videos with official captions and audio in the chosen language" width="100%">
  <br>
  <sub>Illustration: the same feed before and after the filter. Videos are checked first and only appear once approved.</sub>
</p>

---

## Features

### Official captions only
- Shows only videos with **official captions created by the channel** in the chosen language.
- Ignores **auto-generated (ASR)**, **auto-translated** and forced captions.
- Works on the home page, search results, subscriptions, channel pages, the recommended videos sidebar and Shorts.

### Original audio requirement
- By default, requires the video's **original audio** to be in the chosen language.
- Blocks foreign videos that are **dubbed** (including AI auto-dubbing) and videos that only have captions in your language.
- Can be turned off if you want any video with official captions, even when the audio is in another language.

### No flicker
- Videos start **hidden** and only appear after they are checked and approved. You never see, even for an instant, a video that fails the filter.
- Shelves and sections that would end up empty are hidden too.

### A cleaner feed
- Hides **Mixes**, **playlists**, **music albums** and **community posts** while the filter is on.
- Smart exceptions: on a channel's *Playlists* or *Posts/Community* tab, that content stays visible.
- Channels and ads are left untouched.

### Discover videos in your language
- Ready-made topic buttons: **Mixed, Gaming, Travel, Vlogs, Science, Cooking, News and Culture**. Each click runs a different search, already written in the chosen language.
- **My interests**: save up to 15 topics (for example “Zelda”, “coffee”, “history”) and turn each one into a search with one click. Known topics are translated into the chosen language.

### Searches with YouTube's captions filter
- When you search, the extension automatically applies YouTube's native **“Subtitles/CC”** filter, so results already lean towards captioned videos.

### Automatic loading
- When only a few videos are approved, the extension asks YouTube for **more videos automatically** until the screen fills up, without interfering if you are already scrolling.
- A small notice in the corner shows progress, with buttons to **stop searching**, **load more** or **pause the filter**.

### Real-time stats
- The popup shows how many videos are **shown** and **hidden** on the current page, and how many are still being checked.
- The extension icon shows a **hidden-videos counter** (or `OFF` when the filter is paused).
- A **“Check this page again”** button re-runs the check.

### Fast and gentle on YouTube
- Results are **cached** in your browser (24 h for videos with captions, 6 h for videos without, 5 min for live streams).
- Checks at most 4 videos at a time, in the order they appear on screen.
- If YouTube asks for a break (HTTP 429), the extension waits about 15 seconds and resumes on its own.

---

## Installation

Immerty is not on the Chrome Web Store yet. It is installed through Chrome's **developer mode** and takes less than two minutes.

### 1. Download the files

Pick one option:

- **Direct download:** [download the ZIP](https://github.com/gcgoulart/immerty/archive/refs/heads/main.zip) and extract it to a folder on your computer (for example `Documents/immerty`).
- **With Git:**
  ```bash
  git clone https://github.com/gcgoulart/immerty.git
  ```

> Keep the folder in a permanent place. Chrome loads the extension directly from it; if the folder is deleted or moved, the extension stops working.

### 2. Load the extension in Chrome

1. Open Chrome and go to `chrome://extensions`.
2. Turn on **Developer mode** in the top-right corner.
3. Click **Load unpacked**.
4. Select the folder that contains `manifest.json` (if you downloaded the ZIP, it is usually `immerty-main`).
5. **Immerty** shows up in the list. Done!

### 3. Pin the icon and open YouTube

1. Click the puzzle icon 🧩 next to the address bar and pin Immerty 📌.
2. Open YouTube (or **reload** the tab if it was already open).

> **Other browsers:** Chromium-based browsers such as Microsoft Edge and Brave also accept unpacked extensions (`edge://extensions`, `brave://extensions`).

### Updating

1. Get the new version (download a new ZIP or run `git pull` in the folder).
2. In `chrome://extensions`, click the **reload** button ↻ on the Immerty card.
3. Reload your YouTube tabs.

---

## How to use

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/popup-dark.png">
    <img src="docs/images/popup-light.png" alt="Immerty popup with language selector, options, discovery topics, interests and page stats" width="344">
  </picture>
</p>

Click the **CC** icon to open the panel:

| Control | What it does |
| --- | --- |
| **Top switch** | Turns the filter on or pauses it. While paused, YouTube goes back to normal. |
| **Target language** | The language you want to hear and read. Changes apply immediately. |
| **Require the video to be spoken in this language** | Hides dubbed videos and videos whose original audio is in another language. On by default. |
| **Apply YouTube's captions filter to searches** | Adds YouTube's “Subtitles/CC” filter to every search. On by default. |
| **Automatically load more videos at start** | Asks YouTube for more videos when only a few are left on screen. On by default. |
| **Discover videos in this language** | Opens a ready-made search on that topic, in the chosen language. |
| **My interests** | Your favourite topics become one-click searches. Use **×** to remove one. |
| **On this YouTube page** | How many videos are shown, hidden and still being checked. |
| **Check this page again** | Clears the cache of checked videos and re-checks every video on the page. |

**Tips**

- When you open YouTube, the screen may stay empty for a few seconds while the first videos are checked. A notice in the bottom-right corner shows progress.
- To get started, try the **Mixed** button: it generates a different search on every click.
- Languages with less captioned content (for example Finnish or Czech) work better with topic searches than with the home page.

---

## How it works

```mermaid
flowchart LR
    A[YouTube renders<br>a video card] --> B{Is it a video?}
    B -- Mix, playlist<br>or post --> H[Hidden]
    B -- Channel or ad --> P[Left alone]
    B -- Yes --> C{In cache?}
    C -- Yes --> E
    C -- No --> D[Fetch the video's<br>data from YouTube]
    D --> E{Official captions<br>in the language?}
    E -- No --> H
    E -- Yes --> F{Original audio<br>in the language?}
    F -- No or dubbed --> H
    F -- Yes --> V[Shown ✓]
```

1. **Hide first.** As soon as the page starts loading, a CSS rule hides every video card. Nothing shows up before it is approved.
2. **Classify each card.** An observer follows the feed as YouTube loads new items, telling apart videos, Shorts, Mixes, playlists, posts, channels and ads.
3. **Read the video's data.** For each new video, the extension reads YouTube's public player data (the same information behind the captions button) and extracts:
   - the list of caption tracks, discarding auto-generated (`asr`), translated and forced ones;
   - the audio tracks, identifying the original audio and any dubs.
4. **Decide and reveal.** If the video has official captions in the language and, when required, original audio in that language, it is revealed. Otherwise it stays hidden.
5. **Cache the result.** The result is stored locally so the same video does not need to be checked again any time soon.

---

## Supported languages

| | | |
| --- | --- | --- |
| Portuguese (Brazil and Portugal) | Portuguese (Brazil only) | Portuguese (Portugal only) |
| English | Spanish | French |
| German | Italian | Japanese |
| Korean | Chinese (Simplified) | Chinese (Traditional) |
| Russian | Arabic | Hindi |
| Dutch | Polish | Turkish |
| Swedish | Ukrainian | Vietnamese |
| Indonesian | Thai | Hebrew |
| Greek | Czech | Romanian |
| Danish | Finnish | Norwegian |

When you pick a “base” language (for example **English**), every regional variant is accepted (`en-US`, `en-GB`...). When you pick a specific variant (for example **Portuguese (Brazil only)**), only that variant is accepted.

---

## Privacy and permissions

Immerty has **no server**, no analytics, and sends your data to no one.

| Permission | Why it is needed |
| --- | --- |
| `storage` | Saves your preferences (language, options, interests) and the cache of checked videos, **only in your browser**. |
| Access to `https://www.youtube.com/*` | Hides and shows videos on the page and looks up each video's caption and audio data on YouTube itself. |

Every request the extension makes goes to `youtube.com` only.

---

## FAQ

<details>
<summary><b>The home page is empty. What should I do?</b></summary>

Wait a few seconds: videos stay hidden until they are checked. If nothing appears after that, none of the loaded videos passed the filter. Use the **Load more videos** button in the on-screen notice, try a topic under **Discover videos in this language**, or search for a subject.
</details>

<details>
<summary><b>A video has captions in my language but does not show up. Why?</b></summary>

The most common reasons:
- The captions are **auto-generated** or **auto-translated**, not official.
- **Require the video to be spoken in this language** is on and the video's original audio is in another language.
- The video has a **dub** in your language rather than original audio.

Turn off the original-audio requirement if you want videos with official captions regardless of the audio.
</details>

<details>
<summary><b>I see a notice saying YouTube asked for a short break.</b></summary>

YouTube limits how many requests can be made in a row. The extension notices this, waits about 15 seconds and resumes on its own. You do not need to do anything.
</details>

<details>
<summary><b>How do I turn the filter off quickly?</b></summary>

Use the switch at the top of the popup or the **Pause filter** button in the on-screen notice. The extension icon will show `OFF`.
</details>

<details>
<summary><b>Chrome shows a warning about developer-mode extensions.</b></summary>

Chrome shows this warning for any extension installed outside the Chrome Web Store. It does not mean anything is wrong with the extension; you can dismiss it.
</details>

<details>
<summary><b>Does it work on YouTube Music or the mobile app?</b></summary>

No. The extension works on `www.youtube.com` in a desktop browser.
</details>

---

## Known limitations

- YouTube changes its page structure often. If some kind of card stops being filtered, please open an [issue](https://github.com/gcgoulart/immerty/issues).
- Detecting the original audio depends on the information YouTube publishes about each video. When there is no reliable signal, the video stays hidden (the extension prefers hiding over showing something wrong).
- Each new video has to be checked once, so the first pages take a few seconds to fill up.

---

## For developers

### Project structure

```
immerty/
├── manifest.json          # Extension manifest (Manifest V3)
├── icons/                 # 16, 48 and 128 px icons
├── _locales/              # Interface text: en, pt_BR and pt_PT
├── src/
│   ├── i18n.js            # Small helper that applies the localized text
│   ├── content.js         # Injected into YouTube: classifies cards, checks videos, applies the filter
│   ├── content.css        # "Hide first" rule and on-page status notice
│   ├── caption-parser.js  # Reads player data: official captions, original audio and dubs
│   ├── languages.js       # Language list and code-matching rules
│   ├── discovery.js       # Discovery topics, interests and the "Subtitles/CC" search filter
│   ├── storage.js         # Preferences and cache of checked videos
│   ├── background.js      # Service worker: counter on the extension icon
│   └── popup.html/css/js  # Extension control panel
└── tests/
    └── core.test.mjs      # Automated tests for the core logic
```

### Running the tests

Requires [Node.js](https://nodejs.org/) 18 or newer. There are no dependencies to install.

```bash
node --test tests/core.test.mjs
```

### Development workflow

1. Load the folder as an unpacked extension (see [Installation](#installation)).
2. Edit the files in `src/`.
3. Click ↻ on the Immerty card in `chrome://extensions` and reload the YouTube tab.

### Translations

Every piece of interface text lives in `_locales/<locale>/messages.json` (`en`, `pt_BR` and `pt_PT`), with English as the default. To add a language, copy `_locales/en/messages.json` to a new [Chrome locale folder](https://developer.chrome.com/docs/extensions/reference/api/i18n#locales) and translate the `message` values.

Suggestions and fixes are welcome through [issues](https://github.com/gcgoulart/immerty/issues) and pull requests.
