(() => {
  const CONTROLLER_VERSION = '2.5.0';
  if (
    window.__tabVideoSpeedController &&
    window.__tabVideoSpeedControllerVersion === CONTROLLER_VERSION &&
    typeof chrome !== 'undefined' &&
    chrome.runtime &&
    chrome.runtime.id
  ) {
    return;
  }
  if (typeof window.__tabVideoSpeedCleanup === 'function') {
    try {
      window.__tabVideoSpeedCleanup();
    } catch (_) {}
  }
  window.__tabVideoSpeedControllerVersion = CONTROLLER_VERSION;

  const UI_SETTINGS_KEY = 'tvsUiSettings';
  const DEFAULT_UI_SETTINGS = {
    osdEnabled: true,
    osdShowRemaining: true,
    osdPosition: 'top-right', // 'top-right' | 'top-left' | 'center' | 'bottom-center'
    shiftWheelSpeed: true,
    ytInPlayerRemaining: true
  };

  let uiSettings = { ...DEFAULT_UI_SETTINGS };
  let activeSpeed = null;
  let pendingSiteAutoToast = false;
  let enforceTimer = null;
  let topDeferTimer = null;
  let lastChildOsdAt = 0;
  let lastWheelStepAt = 0;
  let lastYtInPlayerUpdateAt = 0;
  const observedRoots = new WeakSet();

  const SHORTCUT_CODES = new Set([
    'BracketRight',  // Alt + ] (أو د بالعربي) -> تسريع +0.25x
    'BracketLeft',   // Alt + [ (أو ج بالعربي) -> تبطيء -0.25x
    'Backslash',     // Alt + \ -> إرجاع إلى 1x
    'IntlBackslash'  // Alt + \ على لوحات المفاتيح القياسية ISO
  ]);

  function loadUiSettings() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.sync) return;
    try {
      chrome.storage.sync.get(UI_SETTINGS_KEY, (data) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        const saved = data && data[UI_SETTINGS_KEY];
        if (saved && typeof saved === 'object') {
          uiSettings = { ...DEFAULT_UI_SETTINGS, ...saved };
        }
        updateYouTubeInPlayerRemaining(true);
      });
    } catch (_) {}
  }

  const onStorageChanged = (changes, areaName) => {
    if (areaName !== 'sync' || !changes || !changes[UI_SETTINGS_KEY]) return;
    const nextVal = changes[UI_SETTINGS_KEY].newValue;
    uiSettings = {
      ...DEFAULT_UI_SETTINGS,
      ...(nextVal && typeof nextVal === 'object' ? nextVal : {})
    };
    if (!uiSettings.osdEnabled) {
      SmartOSD.hideImmediate();
    } else {
      SmartOSD.reposition();
    }
    updateYouTubeInPlayerRemaining(true);
  };

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    try {
      chrome.storage.onChanged.addListener(onStorageChanged);
    } catch (_) {}
  }
  loadUiSettings();

  function isVideoOrMedia(el) {
    return Boolean(
      el &&
      (el instanceof HTMLVideoElement ||
        el instanceof HTMLMediaElement ||
        el.tagName === 'VIDEO' ||
        el.tagName === 'AUDIO')
    );
  }

  function isVideoElement(el) {
    return Boolean(el && (el instanceof HTMLVideoElement || el.tagName === 'VIDEO'));
  }

  function getOpenOrClosedShadow(el) {
    if (!el) return null;
    if (el.shadowRoot) return el.shadowRoot;
    if (typeof chrome !== 'undefined' && chrome.dom && chrome.dom.openOrClosedShadowRoot) {
      try {
        return chrome.dom.openOrClosedShadowRoot(el);
      } catch (_) {}
    }
    return null;
  }

  // البحث في جميع عناصر video (والوسائط المرتبطة) بما فيها Shadow DOM المفتوح والمغلق
  function findAllMediaInFrame(root = document, visited = new Set(), found = []) {
    if (!root || visited.has(root)) return found;
    visited.add(root);

    if (isVideoOrMedia(root) && !found.includes(root)) {
      found.push(root);
    }

    const directShadow = getOpenOrClosedShadow(root);
    if (directShadow) {
      observeShadowRoot(directShadow);
      findAllMediaInFrame(directShadow, visited, found);
    }

    let videos = [];
    try {
      videos = root.querySelectorAll ? root.querySelectorAll('video') : [];
    } catch (_) {}
    for (const v of videos) {
      if (!found.includes(v)) found.push(v);
    }

    let elements = [];
    try {
      elements = root.querySelectorAll ? root.querySelectorAll('*') : [];
    } catch (_) {}

    for (const el of elements) {
      if (isVideoOrMedia(el) && !found.includes(el)) {
        found.push(el);
      }
      const shadow = getOpenOrClosedShadow(el);
      if (shadow) {
        observeShadowRoot(shadow);
        findAllMediaInFrame(shadow, visited, found);
      }
    }
    return found;
  }

  function getVisibleMetrics(el) {
    if (!el || typeof el.getBoundingClientRect !== 'function') {
      return { rect: null, area: 0, visible: false };
    }
    try {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) {
        return { rect: r, area: 0, visible: false };
      }
      const vw = window.innerWidth || document.documentElement.clientWidth || 0;
      const vh = window.innerHeight || document.documentElement.clientHeight || 0;
      const ix = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
      const iy = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      const area = ix * iy;
      return { rect: r, area, visible: r.width >= 80 && r.height >= 60 && area > 0 };
    } catch (_) {
      return { rect: null, area: 0, visible: false };
    }
  }

  // اختيار الفيديو النشط (الذي يعمل حالياً أو الأكبر مساحة مرئية في الإطار)
  function pickActiveMedia(mediaList = findAllMediaInFrame(document)) {
    if (!mediaList || mediaList.length === 0) return null;
    const videos = mediaList.filter(isVideoElement);
    const candidates = videos.length > 0 ? videos : mediaList;

    let best = null;
    let bestScore = -1;
    for (const m of candidates) {
      const { area, visible } = getVisibleMetrics(m);
      const isPlaying = !m.paused && !m.ended && m.readyState > 0;
      const hasMeta = m.readyState >= 1;
      const score =
        (isPlaying ? 1e12 : 0) +
        (visible ? 1e9 : 0) +
        (hasMeta ? 1e6 : 0) +
        area;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  }

  // ===================== منطق مشترك لحساب الوقت المتبقي الفعلي =====================
  function formatDuration(totalSeconds) {
    if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '00:00';
    const sec = Math.floor(totalSeconds);
    const hours = Math.floor(sec / 3600);
    const minutes = Math.floor((sec % 3600) / 60);
    const seconds = sec % 60;
    const mm = String(minutes).padStart(2, '0');
    const ss = String(seconds).padStart(2, '0');
    if (hours > 0) {
      return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
    }
    return `${mm}:${ss}`;
  }

  function isYouTubeLiveStream(media) {
    if (!/(^|\.)youtube\.com$/i.test(location.hostname)) return false;
    try {
      const player = media && media.closest ? media.closest('.html5-video-player') : null;
      if (player) {
        const badge = player.querySelector('.ytp-live-badge');
        if (badge && !badge.disabled && badge.offsetParent !== null) {
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  function computeAdjustedTimeData(media, overrideRate = null) {
    if (!media) {
      return { hasVideo: false };
    }
    const { rect, area, visible } = getVisibleMetrics(media);
    const rateRaw =
      typeof overrideRate === 'number' && overrideRate > 0
        ? overrideRate
        : activeSpeed !== null
          ? activeSpeed
          : media.playbackRate || 1;
    const rate = Math.max(0.25, Math.min(16, Math.round(rateRaw * 100) / 100));
    const duration = media.duration;
    const currentTime = Number.isFinite(media.currentTime) ? Math.max(0, media.currentTime) : 0;
    const readyState = typeof media.readyState === 'number' ? media.readyState : 0;
    const isLive =
      isYouTubeLiveStream(media) ||
      readyState < 1 ||
      !Number.isFinite(duration) ||
      duration <= 0 ||
      duration > 86400 * 7; // البث المباشر في يوتيوب/DASH قد يعطي نافذة DVR ضخمة جداً

    if (isLive) {
      return {
        hasVideo: true,
        isLive: true,
        readyState,
        currentTime,
        duration: null,
        playbackRate: rate,
        paused: Boolean(media.paused),
        area,
        visible,
        rect
      };
    }

    const rawRemaining = Math.max(0, duration - currentTime);
    const adjustedRemaining = rawRemaining / rate;
    const timeSaved = rate > 1 ? Math.max(0, rawRemaining - adjustedRemaining) : 0;
    const etaTimestamp = Date.now() + adjustedRemaining * 1000;

    return {
      hasVideo: true,
      isLive: false,
      readyState,
      currentTime,
      duration,
      rawRemaining,
      adjustedRemaining,
      formattedAdjusted: formatDuration(adjustedRemaining),
      timeSaved,
      formattedSaved: formatDuration(timeSaved),
      etaTimestamp,
      playbackRate: rate,
      paused: Boolean(media.paused),
      area,
      visible,
      rect
    };
  }

  function getVideoTimeInfo() {
    const active = pickActiveMedia();
    if (!active) return { hasVideo: false };
    const data = computeAdjustedTimeData(active);
    // إزالة الكائن rect قبل إرساله عبر الرسائل التسلسلية
    const { rect: _rect, ...serializable } = data;
    return serializable;
  }

  // ===================== العرض داخل شريط مشغّل يوتيوب =====================
  function removeYouTubeInPlayerBadge() {
    try {
      const existing = document.querySelectorAll('#__tvs-yt-remaining');
      existing.forEach((el) => el.remove());
    } catch (_) {}
  }

  function updateYouTubeInPlayerRemaining(force = false) {
    if (!/(^|\.)youtube\.com$/i.test(location.hostname)) return;
    if (!uiSettings.ytInPlayerRemaining) {
      removeYouTubeInPlayerBadge();
      return;
    }

    const now = Date.now();
    if (!force && now - lastYtInPlayerUpdateAt < 450) return;
    lastYtInPlayerUpdateAt = now;

    const active = pickActiveMedia();
    if (!active || !isVideoElement(active)) {
      removeYouTubeInPlayerBadge();
      return;
    }

    const timeDisplay = document.querySelector('.html5-video-player .ytp-time-display');
    if (!timeDisplay) return;

    const info = computeAdjustedTimeData(active);
    let badge = timeDisplay.querySelector('#__tvs-yt-remaining');

    if (!info.hasVideo || info.isLive) {
      if (badge) badge.remove();
      return;
    }

    // إزالة أي نسخة يتيمة خارج شريط الوقت الحالي عند انتقالات SPA
    document.querySelectorAll('#__tvs-yt-remaining').forEach((el) => {
      if (el !== badge) el.remove();
    });

    if (!badge) {
      badge = document.createElement('span');
      badge.id = '__tvs-yt-remaining';
      Object.assign(badge.style, {
        marginInlineStart: '6px',
        color: 'rgba(255, 255, 255, 0.78)',
        fontSize: '12px',
        fontWeight: '500',
        fontVariantNumeric: 'tabular-nums',
        unicodeBidi: 'plaintext',
        pointerEvents: 'none',
        userSelect: 'none'
      });
      const contents = timeDisplay.querySelector('.ytp-time-contents') || timeDisplay;
      contents.appendChild(badge);
    }

    const nextText = ` • باقي ${info.formattedAdjusted}`;
    if (badge.textContent !== nextText) {
      badge.textContent = nextText;
    }
  }

  // ===================== وحدة المؤشر العائم غير المزعج (SmartOSD) =====================
  const SmartOSD = (() => {
    let hostEl = null;
    let shadow = null;
    let cardEl = null;
    let iconEl = null;
    let speedEl = null;
    let labelEl = null;
    let subEl = null;
    let hideTimer = null;
    let isVisible = false;
    let lastRateShown = 1;

    function getMountParent() {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (fsEl && fsEl.tagName !== 'VIDEO' && fsEl.tagName !== 'IFRAME') {
        return fsEl;
      }
      return document.body || document.documentElement;
    }

    function ensureMounted() {
      const parent = getMountParent();
      if (!parent) return false;

      if (!hostEl) {
        hostEl = document.createElement('div');
        hostEl.id = '__tvs-smart-osd-host';
        Object.assign(hostEl.style, {
          position: 'fixed',
          top: '0',
          left: '0',
          width: '0',
          height: '0',
          overflow: 'visible',
          pointerEvents: 'none',
          userSelect: 'none',
          zIndex: '2147483647'
        });

        shadow = hostEl.attachShadow({ mode: 'open' });
        const style = document.createElement('style');
        style.textContent = `
          :host {
            all: initial;
            pointer-events: none !important;
            user-select: none !important;
            z-index: 2147483647 !important;
          }
          .osd-card {
            position: fixed;
            top: 18px;
            left: 18px;
            display: inline-flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 3px;
            min-width: 88px;
            max-width: 260px;
            padding: 8px 14px;
            border-radius: 12px;
            background: rgba(18, 18, 23, 0.80);
            backdrop-filter: blur(12px) saturate(140%);
            -webkit-backdrop-filter: blur(12px) saturate(140%);
            border: 1px solid rgba(255, 255, 255, 0.13);
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.06);
            color: #f4f4f6;
            font-family: 'Segoe UI', system-ui, -apple-system, Tahoma, Arial, sans-serif;
            pointer-events: none !important;
            user-select: none !important;
            opacity: 0;
            transform: scale(0.94) translateY(-3px);
            transition: opacity 150ms cubic-bezier(0.2, 0, 0, 1), transform 150ms cubic-bezier(0.2, 0, 0, 1);
            will-change: opacity, transform;
            direction: rtl;
            box-sizing: border-box;
          }
          .osd-card.visible {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
          .osd-main {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            direction: ltr;
            line-height: 1.15;
          }
          .osd-icon {
            font-size: 13px;
            font-weight: 700;
            color: #a1a1aa;
            line-height: 1;
          }
          .osd-icon.fast {
            color: #4ade80;
          }
          .osd-icon.slow {
            color: #fbbf24;
          }
          .osd-speed {
            font-size: 16.5px;
            font-weight: 700;
            letter-spacing: -0.01em;
            font-variant-numeric: tabular-nums;
            color: #fafafa;
          }
          .osd-label {
            font-size: 10.5px;
            font-weight: 500;
            color: #a1a1aa;
            max-width: 210px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            direction: rtl;
          }
          .osd-sub {
            font-size: 11px;
            font-weight: 500;
            color: rgba(228, 228, 234, 0.82);
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
            direction: rtl;
            line-height: 1.2;
          }
          .hidden {
            display: none !important;
          }
        `;

        cardEl = document.createElement('div');
        cardEl.className = 'osd-card';

        const mainRow = document.createElement('div');
        mainRow.className = 'osd-main';

        iconEl = document.createElement('span');
        iconEl.className = 'osd-icon';

        speedEl = document.createElement('span');
        speedEl.className = 'osd-speed';

        mainRow.appendChild(iconEl);
        mainRow.appendChild(speedEl);

        labelEl = document.createElement('div');
        labelEl.className = 'osd-label hidden';

        subEl = document.createElement('div');
        subEl.className = 'osd-sub hidden';

        cardEl.appendChild(mainRow);
        cardEl.appendChild(labelEl);
        cardEl.appendChild(subEl);

        shadow.appendChild(style);
        shadow.appendChild(cardEl);
        parent.appendChild(hostEl);
      } else if (hostEl.parentElement !== parent) {
        parent.appendChild(hostEl);
      }

      return true;
    }

    function positionCard(targetMedia) {
      if (!cardEl) return;
      const vw = window.innerWidth || document.documentElement.clientWidth || 800;
      const vh = window.innerHeight || document.documentElement.clientHeight || 600;
      if (vw < 100 || vh < 80) return;

      let bounds = { left: 0, top: 0, right: vw, bottom: vh, width: vw, height: vh };
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (!fsEl && targetMedia) {
        const { rect, visible } = getVisibleMetrics(targetMedia);
        if (visible && rect) {
          const left = Math.max(0, rect.left);
          const top = Math.max(0, rect.top);
          const right = Math.min(vw, rect.right);
          const bottom = Math.min(vh, rect.bottom);
          if (right - left >= 100 && bottom - top >= 70) {
            bounds = {
              left,
              top,
              right,
              bottom,
              width: right - left,
              height: bottom - top
            };
          }
        }
      }

      const cardRect = cardEl.getBoundingClientRect();
      const cw = cardRect.width || 110;
      const ch = cardRect.height || 44;
      const pad = 16;
      const pos = uiSettings.osdPosition || 'top-right';

      let x = bounds.right - cw - pad;
      let y = bounds.top + pad;

      if (pos === 'top-left') {
        x = bounds.left + pad;
        y = bounds.top + pad;
      } else if (pos === 'center') {
        x = bounds.left + (bounds.width - cw) / 2;
        y = bounds.top + (bounds.height - ch) / 2;
      } else if (pos === 'bottom-center') {
        x = bounds.left + (bounds.width - cw) / 2;
        y = bounds.bottom - ch - Math.min(54, Math.max(20, bounds.height * 0.1));
      } else {
        // top-right
        x = bounds.right - cw - pad;
        y = bounds.top + pad;
      }

      const clampedX = Math.max(10, Math.min(vw - cw - 10, Math.round(x)));
      const clampedY = Math.max(10, Math.min(vh - ch - 10, Math.round(y)));

      cardEl.style.left = `${clampedX}px`;
      cardEl.style.top = `${clampedY}px`;
    }

    function show(speed, options = {}) {
      if (!uiSettings.osdEnabled) return;
      if (!ensureMounted()) return;

      const numericRate = Math.max(0.25, Math.min(16, Math.round((Number(speed) || 1) * 100) / 100));
      lastRateShown = numericRate;

      const activeMedia = options.media || pickActiveMedia();

      if (Math.abs(numericRate - 1) < 0.005) {
        iconEl.textContent = '●';
        iconEl.className = 'osd-icon';
      } else if (numericRate > 1) {
        iconEl.textContent = '»';
        iconEl.className = 'osd-icon fast';
      } else {
        iconEl.textContent = '«';
        iconEl.className = 'osd-icon slow';
      }

      speedEl.textContent = `${numericRate.toFixed(2)}x`;

      if (options.label) {
        labelEl.textContent = options.label;
        labelEl.classList.remove('hidden');
      } else {
        labelEl.textContent = '';
        labelEl.classList.add('hidden');
      }

      if (uiSettings.osdShowRemaining && activeMedia) {
        const info = computeAdjustedTimeData(activeMedia, numericRate);
        if (info.hasVideo && !info.isLive && info.formattedAdjusted) {
          subEl.textContent = `باقي ${info.formattedAdjusted}`;
          subEl.classList.remove('hidden');
        } else {
          subEl.textContent = '';
          subEl.classList.add('hidden');
        }
      } else {
        subEl.textContent = '';
        subEl.classList.add('hidden');
      }

      positionCard(activeMedia);

      if (!isVisible) {
        isVisible = true;
        requestAnimationFrame(() => {
          if (cardEl && isVisible) {
            positionCard(activeMedia);
            cardEl.classList.add('visible');
          }
        });
      }

      clearTimeout(hideTimer);
      const durationMs = typeof options.duration === 'number' ? options.duration : 1500;
      hideTimer = setTimeout(() => {
        if (cardEl) {
          cardEl.classList.remove('visible');
        }
        isVisible = false;
      }, durationMs);
    }

    function reposition() {
      if (!hostEl) return;
      ensureMounted();
      if (isVisible) {
        positionCard(pickActiveMedia());
      }
    }

    function hideImmediate() {
      clearTimeout(hideTimer);
      isVisible = false;
      if (cardEl) {
        cardEl.classList.remove('visible');
      }
    }

    function destroy() {
      clearTimeout(hideTimer);
      isVisible = false;
      if (hostEl && hostEl.parentElement) {
        hostEl.parentElement.removeChild(hostEl);
      }
      hostEl = null;
      shadow = null;
      cardEl = null;
    }

    return {
      show,
      reposition,
      hideImmediate,
      destroy,
      get lastRate() {
        return lastRateShown;
      }
    };
  })();

  // منع ازدواجية المؤشر بين الإطار الرئيسي وإطارات iframe التي تحتوي الفيديو الفعلي
  const onCrossFrameMessage = (e) => {
    if (e && e.data && e.data.__tvsChildOsdShown === true) {
      lastChildOsdAt = Date.now();
      clearTimeout(topDeferTimer);
    }
  };

  if (window === window.top) {
    window.addEventListener('message', onCrossFrameMessage);
  }

  function triggerSmartOsdInAppropriateFrame(speed, options = {}) {
    if (!uiSettings.osdEnabled) return;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;

    if (fsEl) {
      if (fsEl.tagName === 'IFRAME') return;
      SmartOSD.show(speed, options);
      return;
    }

    const activeMedia = pickActiveMedia();
    const hasVisibleVideo = Boolean(activeMedia && isVideoElement(activeMedia) && getVisibleMetrics(activeMedia).visible);

    if (window !== window.top) {
      if (hasVisibleVideo) {
        try {
          window.top.postMessage({ __tvsChildOsdShown: true }, '*');
        } catch (_) {}
        SmartOSD.show(speed, { ...options, media: activeMedia });
      }
      return;
    }

    // في الإطار الرئيسي: إذا كان الفيديو المرئي هنا، نعرض المؤشر فوراً فوقه
    if (hasVisibleVideo) {
      SmartOSD.show(speed, { ...options, media: activeMedia });
      return;
    }

    // إذا لم يكن الفيديو في الإطار الرئيسي (مثل مشغل كورسات داخل iframe)، ننتظر لحظة قصيرة لنتجنب التكرار
    clearTimeout(topDeferTimer);
    topDeferTimer = setTimeout(() => {
      if (Date.now() - lastChildOsdAt < 120) return;
      SmartOSD.show(speed, options);
    }, 30);
  }

  const onFullscreenChange = () => {
    SmartOSD.reposition();
  };
  document.addEventListener('fullscreenchange', onFullscreenChange, true);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange, true);

  function applySpeedToMediaElement(m, speed) {
    if (!isVideoOrMedia(m) || speed === null) return;
    try {
      m.preservesPitch = true;
      if (Math.abs(m.defaultPlaybackRate - speed) > 0.01) {
        m.defaultPlaybackRate = speed;
      }
      if (Math.abs(m.playbackRate - speed) > 0.01) {
        m.playbackRate = speed;
      }
    } catch (_) {}
  }

  function syncMainWorld(speed) {
    const root = document.documentElement;
    if (!root) return;
    try {
      root.setAttribute('data-tab-video-speed', speed === null ? 'reset' : String(speed));
      document.dispatchEvent(new Event('__tabVideoSpeedSync'));
      root.removeAttribute('data-tab-video-speed');
    } catch (_) {}
  }

  function applySpeedInIsolatedWorld() {
    if (activeSpeed === null) return 0;
    const mediaList = findAllMediaInFrame(document);
    let videoCount = 0;
    for (const m of mediaList) {
      applySpeedToMediaElement(m, activeSpeed);
      if (isVideoElement(m)) {
        videoCount++;
      }
    }
    return videoCount || mediaList.length;
  }

  // مراقبة جميع عناصر video التي تُحمّل أو تُضاف لاحقاً في الصفحة أو داخل Shadow DOM
  const mutationObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (isVideoOrMedia(node)) {
          if (activeSpeed !== null) {
            applySpeedToMediaElement(node, activeSpeed);
          }
        } else if (node && node.nodeType === Node.ELEMENT_NODE) {
          const shadow = getOpenOrClosedShadow(node);
          if (shadow) {
            observeShadowRoot(shadow);
          }
          if (activeSpeed !== null) {
            const nestedMedia = findAllMediaInFrame(node);
            for (const m of nestedMedia) {
              applySpeedToMediaElement(m, activeSpeed);
            }
          }
        }
      }
    }
  });

  function observeShadowRoot(root) {
    if (!root || observedRoots.has(root)) return;
    try {
      mutationObserver.observe(root, { childList: true, subtree: true });
      observedRoots.add(root);
    } catch (_) {}
  }

  observeShadowRoot(document);

  // التقاط أحداث تشغيل وتحميل الفيديوهات المحمّلة لاحقاً وتحديث عداد الوقت المتبقي
  const onMediaLifecycleCapture = (e) => {
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
    let touchedVideo = null;
    for (const node of path) {
      if (isVideoOrMedia(node)) {
        if (activeSpeed !== null) {
          applySpeedToMediaElement(node, activeSpeed);
        }
        if (isVideoElement(node)) {
          touchedVideo = node;
        }
      }
    }

    if (touchedVideo && pendingSiteAutoToast && activeSpeed !== null && Math.abs(activeSpeed - 1) > 0.005) {
      if (touchedVideo.readyState >= 1 || e.type === 'playing' || e.type === 'loadedmetadata') {
        pendingSiteAutoToast = false;
        triggerSmartOsdInAppropriateFrame(activeSpeed, { label: 'سرعة تلقائية للموقع' });
      }
    }

    if (e.type === 'timeupdate') {
      updateYouTubeInPlayerRemaining(false);
    } else if (e.type === 'ratechange' || e.type === 'loadedmetadata' || e.type === 'durationchange') {
      updateYouTubeInPlayerRemaining(true);
    }
  };

  const MEDIA_LIFECYCLE_EVENTS = [
    'loadedmetadata',
    'loadeddata',
    'canplay',
    'play',
    'playing',
    'emptied',
    'timeupdate',
    'ratechange',
    'durationchange'
  ];
  MEDIA_LIFECYCLE_EVENTS.forEach((evtName) => {
    window.addEventListener(evtName, onMediaLifecycleCapture, true);
  });

  function startEnforceLoop() {
    if (enforceTimer) return;
    enforceTimer = setInterval(() => {
      if (activeSpeed !== null) {
        applySpeedInIsolatedWorld();
      }
    }, 350);
  }

  function stopEnforceLoop() {
    if (enforceTimer) {
      clearInterval(enforceTimer);
      enforceTimer = null;
    }
  }

  function getCurrentRate() {
    const active = pickActiveMedia();
    if (active) {
      return Math.round(active.playbackRate * 100) / 100;
    }
    return 1;
  }

  function setSpeed(speed, silent = false, osdOptions = {}) {
    activeSpeed = Math.max(0.25, Math.min(16, Math.round((Number(speed) || 1) * 100) / 100));
    syncMainWorld(activeSpeed);
    const count = applySpeedInIsolatedWorld();
    startEnforceLoop();
    updateYouTubeInPlayerRemaining(true);
    if (!silent) {
      pendingSiteAutoToast = false;
      triggerSmartOsdInAppropriateFrame(activeSpeed, osdOptions);
    }
    return { activeSpeed, videoCount: count, currentRate: activeSpeed };
  }

  function resetSpeed(silent = false, osdOptions = {}) {
    activeSpeed = null;
    pendingSiteAutoToast = false;
    stopEnforceLoop();
    syncMainWorld(null);
    const mediaList = findAllMediaInFrame(document);
    let videoCount = 0;
    for (const m of mediaList) {
      try {
        m.defaultPlaybackRate = 1;
        m.playbackRate = 1;
      } catch (_) {}
      if (isVideoElement(m)) {
        videoCount++;
      }
    }
    updateYouTubeInPlayerRemaining(true);
    if (!silent) {
      triggerSmartOsdInAppropriateFrame(1, { label: 'السرعة الطبيعية', ...osdOptions });
    }
    return { activeSpeed: null, videoCount: videoCount || mediaList.length, currentRate: 1 };
  }

  function getStatus() {
    const mediaList = findAllMediaInFrame(document);
    const videoCount = mediaList.filter(isVideoElement).length;
    return {
      activeSpeed,
      currentRate: activeSpeed !== null ? activeSpeed : getCurrentRate(),
      videoCount: videoCount || mediaList.length,
      ytChannel: extractYouTubeChannel(),
      timeInfo: getVideoTimeInfo()
    };
  }

  // ===================== دعم حفظ سرعة مخصصة لقنوات يوتيوب =====================
  const YT_CHANNELS_KEY = 'ytChannelSpeeds';
  let ytLastAppliedKey = null;
  let ytCheckTimer = null;

  function isYouTubeTopFrame() {
    return window === window.top && /(^|\.)youtube\.com$/i.test(location.hostname);
  }

  function getYouTubeVideoId() {
    if (!isYouTubeTopFrame()) return null;
    try {
      const url = new URL(location.href);
      if (url.pathname === '/watch') {
        return url.searchParams.get('v') || null;
      }
      const shortsMatch = url.pathname.match(/^\/shorts\/([^/?#]+)/i);
      if (shortsMatch) return shortsMatch[1];
      const liveMatch = url.pathname.match(/^\/live\/([^/?#]+)/i);
      if (liveMatch) return liveMatch[1];
    } catch (_) {}
    return null;
  }

  function normalizeYtChannelHref(href) {
    if (!href) return null;
    try {
      const u = new URL(href, location.origin);
      const match = u.pathname.match(/^\/(@[^/?#]+|channel\/[^/?#]+|c\/[^/?#]+|user\/[^/?#]+)/i);
      if (!match) return null;
      return match[1].toLowerCase();
    } catch (_) {
      return null;
    }
  }

  function extractYouTubeChannel() {
    const videoId = getYouTubeVideoId();
    if (!videoId) return null;

    const isShorts = /^\/shorts\//i.test(location.pathname);
    const selectors = isShorts
      ? [
          'ytd-reel-video-renderer[is-active] ytd-channel-name a[href]',
          'ytd-reel-video-renderer[is-active] a[href^="/@"]',
          'ytd-reel-video-renderer[is-active] a[href^="/channel/"]'
        ]
      : [
          'ytd-watch-metadata ytd-video-owner-renderer ytd-channel-name a[href]',
          '#above-the-fold ytd-video-owner-renderer ytd-channel-name a[href]',
          'ytd-video-owner-renderer ytd-channel-name a[href]',
          '#owner ytd-channel-name a[href]',
          'ytd-channel-name a[href]'
        ];

    for (const sel of selectors) {
      let anchors = [];
      try {
        anchors = Array.from(document.querySelectorAll(sel));
      } catch (_) {}
      for (const a of anchors) {
        if (sel === 'ytd-channel-name a[href]' && a.closest('#secondary, #related, ytd-compact-video-renderer')) {
          continue;
        }
        const id = normalizeYtChannelHref(a.getAttribute('href') || a.href);
        if (!id) continue;
        const name = (a.textContent || '').trim() || id;
        return { id, name, videoId };
      }
    }
    return null;
  }

  function applyYouTubeChannelSpeedIfNeeded(force = false) {
    if (!isYouTubeTopFrame()) return;
    const videoId = getYouTubeVideoId();
    if (!videoId) {
      ytLastAppliedKey = null;
      removeYouTubeInPlayerBadge();
      return;
    }

    const channel = extractYouTubeChannel();
    if (!channel) return;

    const key = `${videoId}|${channel.id}`;
    if (!force && key === ytLastAppliedKey) return;
    ytLastAppliedKey = key;

    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.sync) return;

    chrome.storage.sync.get(YT_CHANNELS_KEY, (data) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      const channels = (data && data[YT_CHANNELS_KEY]) || {};
      const entry = channels[channel.id];
      const savedSpeed =
        entry && typeof entry === 'object'
          ? entry.speed
          : typeof entry === 'number'
            ? entry
            : null;

      if (typeof savedSpeed === 'number' && !Number.isNaN(savedSpeed)) {
        setSpeed(savedSpeed, true);
        triggerSmartOsdInAppropriateFrame(savedSpeed, { label: `قناة ${channel.name}` });
        sendRuntimeMessageSafe({
          type: 'YT_AUTO_APPLY_SPEED',
          speed: savedSpeed,
          silent: true
        });
      } else {
        resetSpeed(true);
        sendRuntimeMessageSafe({
          type: 'YT_AUTO_APPLY_SPEED',
          speed: null,
          silent: true
        });
      }
    });
  }

  function scheduleYouTubeChannelCheck(delay = 250) {
    if (!isYouTubeTopFrame()) return;
    clearTimeout(ytCheckTimer);
    ytCheckTimer = setTimeout(() => {
      applyYouTubeChannelSpeedIfNeeded(false);
      updateYouTubeInPlayerRemaining(true);
    }, delay);
  }

  const onYtNavigateFinish = () => {
    ytLastAppliedKey = null;
    scheduleYouTubeChannelCheck(120);
    setTimeout(() => {
      applyYouTubeChannelSpeedIfNeeded(false);
      updateYouTubeInPlayerRemaining(true);
    }, 650);
  };

  let ytChannelObserver = null;
  if (isYouTubeTopFrame()) {
    window.addEventListener('yt-navigate-finish', onYtNavigateFinish);
    window.addEventListener('yt-page-data-updated', onYtNavigateFinish);
    window.addEventListener('popstate', onYtNavigateFinish);

    ytChannelObserver = new MutationObserver(() => {
      if (getYouTubeVideoId()) {
        scheduleYouTubeChannelCheck(200);
      }
    });
    try {
      ytChannelObserver.observe(document, { childList: true, subtree: true });
    } catch (_) {}

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => scheduleYouTubeChannelCheck(200), { once: true });
    } else {
      scheduleYouTubeChannelCheck(200);
    }
  }

  // ===================== التحقق من الحقول النصية والاختصارات + Shift+Wheel =====================
  function isEditableTextElement(el) {
    if (!el || !(el instanceof Element)) return false;

    const tag = el.tagName;
    if (tag === 'TEXTAREA') {
      return !el.disabled && !el.readOnly;
    }

    if (tag === 'INPUT') {
      const nonTextInputTypes = new Set([
        'button', 'checkbox', 'color', 'file', 'hidden',
        'image', 'radio', 'range', 'reset', 'submit'
      ]);
      const type = (el.getAttribute('type') || el.type || 'text').toLowerCase();
      return !nonTextInputTypes.has(type) && !el.disabled && !el.readOnly;
    }

    if (el instanceof HTMLElement && el.isContentEditable) {
      return true;
    }

    if (typeof el.closest === 'function') {
      const editableAncestor = el.closest(
        '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]'
      );
      if (editableAncestor) return true;
    }

    return false;
  }

  function isTypingInTextField(e) {
    if (typeof e.composedPath === 'function') {
      const path = e.composedPath();
      if (path && path.length > 0 && path[0] instanceof Element) {
        if (isEditableTextElement(path[0])) return true;
      }
    }

    if (e.target instanceof Element && isEditableTextElement(e.target)) {
      return true;
    }

    let active = document.activeElement;
    const visited = new Set();
    while (active && !visited.has(active)) {
      visited.add(active);
      const sr = getOpenOrClosedShadow(active);
      if (sr && sr.activeElement && sr.activeElement !== active) {
        active = sr.activeElement;
      } else {
        break;
      }
    }

    if (active && active !== document.body && active !== document.documentElement) {
      if (isEditableTextElement(active)) return true;
    }

    return false;
  }

  // التحكم بالسرعة عبر Shift + عجلة الماوس فوق عنصر الفيديو النشط
  function findHoveredVideoForWheel(e) {
    if (typeof e.composedPath === 'function') {
      const path = e.composedPath();
      for (const node of path) {
        if (isVideoElement(node)) return node;
      }
    }
    const active = pickActiveMedia();
    if (!active || !isVideoElement(active)) return null;
    const { rect, visible } = getVisibleMetrics(active);
    if (!visible || !rect) return null;
    if (
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom
    ) {
      return active;
    }
    return null;
  }

  const onWheelCapture = (e) => {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return;
    if (!uiSettings.shiftWheelSpeed) return;
    if (!e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
    if (isTypingInTextField(e)) return;

    const hoveredVideo = findHoveredVideoForWheel(e);
    if (!hoveredVideo) return;

    const rawDelta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
    if (!rawDelta) return;

    e.preventDefault();
    e.stopPropagation();

    const now = Date.now();
    if (now - lastWheelStepAt < 45) return;
    lastWheelStepAt = now;

    // تمرير للأعلى (delta سالب) = تسريع +0.10x، تمرير للأسفل = تبطيء -0.10x
    const step = rawDelta < 0 ? 0.1 : -0.1;
    const base = activeSpeed !== null ? activeSpeed : Math.round((hoveredVideo.playbackRate || 1) * 100) / 100;
    const nextSpeed = Math.max(0.25, Math.min(16, Math.round((base + step) * 100) / 100));

    if (Math.abs(nextSpeed - 1) < 0.005) {
      sendRuntimeMessageSafe({ type: 'TAB_RESET_SPEED' }, () => resetSpeed(false));
    } else {
      sendRuntimeMessageSafe(
        { type: 'TAB_STEP_SPEED', delta: step, fallbackBase: base },
        () => setSpeed(nextSpeed, false)
      );
    }
  };

  window.addEventListener('wheel', onWheelCapture, { capture: true, passive: false });

  let rightAltPressed = false;

  const onModifierKeyDown = (e) => {
    if (e.code === 'AltRight' || e.key === 'AltGraph') {
      rightAltPressed = true;
    }
  };

  const onModifierKeyUp = (e) => {
    if (e.code === 'AltRight' || e.key === 'AltGraph') {
      rightAltPressed = false;
    }
  };

  const resetModifierState = () => {
    rightAltPressed = false;
  };

  const onVisibilityChange = () => {
    if (document.hidden) rightAltPressed = false;
  };

  window.addEventListener('keydown', onModifierKeyDown, { capture: true });
  window.addEventListener('keyup', onModifierKeyUp, { capture: true });
  window.addEventListener('blur', resetModifierState);
  document.addEventListener('visibilitychange', onVisibilityChange);

  function isMatchingShortcutEvent(e) {
    if (!SHORTCUT_CODES.has(e.code)) return false;
    const isAltGraph = typeof e.getModifierState === 'function' && e.getModifierState('AltGraph');
    if (!e.altKey && !isAltGraph) {
      rightAltPressed = false;
      return false;
    }
    return !e.metaKey && (rightAltPressed || isAltGraph);
  }

  function sendRuntimeMessageSafe(payload, fallbackFn) {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
        chrome.runtime.sendMessage(payload, () => {
          if (chrome.runtime.lastError && typeof fallbackFn === 'function') {
            fallbackFn();
          }
        });
        return;
      }
    } catch (_) {}
    if (typeof fallbackFn === 'function') {
      fallbackFn();
    }
  }

  const onKeyDownCapture = (e) => {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) {
      return;
    }
    if (!isMatchingShortcutEvent(e)) return;
    if (isTypingInTextField(e)) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    if (e.code === 'BracketRight') {
      const base = activeSpeed !== null ? activeSpeed : getCurrentRate();
      const optimisticNext = Math.min(16, Math.round((base + 0.25) * 100) / 100);
      sendRuntimeMessageSafe(
        { type: 'TAB_STEP_SPEED', delta: 0.25, fallbackBase: base },
        () => setSpeed(optimisticNext, false)
      );
    } else if (e.code === 'BracketLeft') {
      const base = activeSpeed !== null ? activeSpeed : getCurrentRate();
      const optimisticNext = Math.max(0.25, Math.round((base - 0.25) * 100) / 100);
      sendRuntimeMessageSafe(
        { type: 'TAB_STEP_SPEED', delta: -0.25, fallbackBase: base },
        () => setSpeed(optimisticNext, false)
      );
    } else if (e.code === 'Backslash' || e.code === 'IntlBackslash') {
      sendRuntimeMessageSafe(
        { type: 'TAB_RESET_SPEED' },
        () => resetSpeed(false)
      );
    }
  };

  const onKeySuppressCapture = (e) => {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) {
      return;
    }
    if (!isMatchingShortcutEvent(e)) return;
    if (isTypingInTextField(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  };

  window.addEventListener('keydown', onKeyDownCapture, { capture: true });
  window.addEventListener('keypress', onKeySuppressCapture, { capture: true });
  window.addEventListener('keyup', onKeySuppressCapture, { capture: true });

  window.__tabVideoSpeedCleanup = () => {
    stopEnforceLoop();
    clearTimeout(topDeferTimer);
    mutationObserver.disconnect();
    if (ytChannelObserver) ytChannelObserver.disconnect();
    clearTimeout(ytCheckTimer);
    SmartOSD.destroy();
    removeYouTubeInPlayerBadge();
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      try {
        chrome.storage.onChanged.removeListener(onStorageChanged);
      } catch (_) {}
    }
    if (window === window.top) {
      window.removeEventListener('message', onCrossFrameMessage);
    }
    document.removeEventListener('fullscreenchange', onFullscreenChange, true);
    document.removeEventListener('webkitfullscreenchange', onFullscreenChange, true);
    MEDIA_LIFECYCLE_EVENTS.forEach((evtName) => {
      window.removeEventListener(evtName, onMediaLifecycleCapture, true);
    });
    window.removeEventListener('wheel', onWheelCapture, { capture: true });
    window.removeEventListener('yt-navigate-finish', onYtNavigateFinish);
    window.removeEventListener('yt-page-data-updated', onYtNavigateFinish);
    window.removeEventListener('popstate', onYtNavigateFinish);
    window.removeEventListener('keydown', onModifierKeyDown, { capture: true });
    window.removeEventListener('keyup', onModifierKeyUp, { capture: true });
    window.removeEventListener('blur', resetModifierState);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('keydown', onKeyDownCapture, { capture: true });
    window.removeEventListener('keypress', onKeySuppressCapture, { capture: true });
    window.removeEventListener('keyup', onKeySuppressCapture, { capture: true });
  };

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || !msg.type) return;
      if (msg.type === 'APPLY_TAB_SPEED') {
        sendResponse(setSpeed(msg.speed, Boolean(msg.silent)));
      } else if (msg.type === 'APPLY_TAB_RESET') {
        sendResponse(resetSpeed(Boolean(msg.silent)));
      } else if (msg.type === 'GET_FRAME_VIDEO_TIME') {
        sendResponse(getVideoTimeInfo());
      }
    });
  }

  window.__tabVideoSpeedController = {
    setSpeed,
    resetSpeed,
    getStatus,
    getVideoTimeInfo
  };

  // عند تحميل أي صفحة أو iframe جديد، يستعلم عن سرعة هذا التبويب ويطبّقها فوراً
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
      chrome.runtime.sendMessage({ type: 'INIT_FRAME' }, (res) => {
        if (chrome.runtime.lastError) return;
        if (res && typeof res.speed === 'number') {
          setSpeed(res.speed, true);
          if (res.source === 'site' && Math.abs(res.speed - 1) > 0.005) {
            const active = pickActiveMedia();
            if (active && isVideoElement(active) && active.readyState >= 1) {
              triggerSmartOsdInAppropriateFrame(res.speed, { label: 'سرعة تلقائية للموقع' });
            } else {
              pendingSiteAutoToast = true;
            }
          }
        }
      });
    }
  } catch (_) {}
})();
