(() => {
  const CONTROLLER_VERSION = '2.4.0';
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

  let activeSpeed = null;
  let indicatorTimer = null;
  let enforceTimer = null;
  const observedRoots = new WeakSet();

  const SHORTCUT_CODES = new Set([
    'BracketRight',  // Alt + ] (أو د بالعربي) -> تسريع +0.25x
    'BracketLeft',   // Alt + [ (أو ج بالعربي) -> تبطيء -0.25x
    'Backslash',     // Alt + \ -> إرجاع إلى 1x
    'IntlBackslash'  // Alt + \ على لوحات المفاتيح القياسية ISO
  ]);

  function isVideoOrMedia(el) {
    return Boolean(
      el &&
      (el instanceof HTMLVideoElement ||
        el instanceof HTMLMediaElement ||
        el.tagName === 'VIDEO' ||
        el.tagName === 'AUDIO')
    );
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
      if (m instanceof HTMLVideoElement || m.tagName === 'VIDEO') {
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

  // التقاط أحداث تشغيل وتحميل الفيديوهات المحمّلة لاحقاً بشكل فوري في وضع الالتقاط
  ['loadedmetadata', 'loadeddata', 'canplay', 'play', 'playing', 'emptied'].forEach((evtName) => {
    window.addEventListener(
      evtName,
      (e) => {
        if (activeSpeed === null) return;
        const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
        for (const node of path) {
          if (isVideoOrMedia(node)) {
            applySpeedToMediaElement(node, activeSpeed);
          }
        }
      },
      true
    );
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

  function shouldShowIndicatorInThisFrame() {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (window === window.top) {
      // إذا كان عنصر iframe بملء الشاشة، سيظهر الإشعار داخل الـ iframe نفسه حتى يكون مرئياً
      if (fsEl && fsEl.tagName === 'IFRAME') return false;
      return true;
    }
    return Boolean(fsEl);
  }

  function getIndicatorContainer() {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl && fsEl.tagName !== 'VIDEO' && fsEl.tagName !== 'IFRAME') {
      return fsEl;
    }
    return document.body || document.documentElement;
  }

  function flashIndicator(text) {
    if (!shouldShowIndicatorInThisFrame()) return;
    const parent = getIndicatorContainer();
    if (!parent) return;

    let badge = document.getElementById('__tab-video-speed-badge');
    if (!badge) {
      badge = document.createElement('div');
      badge.id = '__tab-video-speed-badge';
      Object.assign(badge.style, {
        position: 'fixed',
        top: '18px',
        right: '18px',
        zIndex: '2147483647',
        display: 'flex',
        alignItems: 'center',
        gap: '7px',
        background: 'rgba(20, 20, 23, 0.92)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        color: '#ececef',
        padding: '7px 13px',
        borderRadius: '8px',
        fontFamily: 'Segoe UI, system-ui, Tahoma, sans-serif',
        fontSize: '12.5px',
        fontWeight: '600',
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(255, 255, 255, 0.1)',
        pointerEvents: 'none',
        transition: 'opacity 0.18s ease, transform 0.18s ease',
        transform: 'translateY(-4px)',
        opacity: '0',
        direction: 'rtl'
      });
      const iconSpan = document.createElement('span');
      iconSpan.textContent = '»';
      iconSpan.style.color = '#a1a1aa';
      iconSpan.style.fontSize = '14px';
      iconSpan.style.lineHeight = '1';

      const textSpan = document.createElement('span');
      textSpan.id = '__tab-video-speed-badge-text';

      badge.appendChild(iconSpan);
      badge.appendChild(textSpan);
      parent.appendChild(badge);
    } else if (badge.parentElement !== parent) {
      parent.appendChild(badge);
    }

    const labelEl = badge.querySelector('#__tab-video-speed-badge-text');
    if (labelEl) {
      labelEl.textContent = text;
    }
    requestAnimationFrame(() => {
      badge.style.opacity = '1';
      badge.style.transform = 'translateY(0)';
    });

    clearTimeout(indicatorTimer);
    indicatorTimer = setTimeout(() => {
      if (badge) {
        badge.style.opacity = '0';
        badge.style.transform = 'translateY(-4px)';
      }
    }, 1500);
  }

  function getCurrentRate() {
    const mediaList = findAllMediaInFrame(document);
    const preferred = mediaList.find((m) => m instanceof HTMLVideoElement || m.tagName === 'VIDEO') || mediaList[0];
    if (preferred) {
      return Math.round(preferred.playbackRate * 100) / 100;
    }
    return 1;
  }

  function setSpeed(speed, silent = false) {
    activeSpeed = Math.max(0.25, Math.min(16, Math.round((Number(speed) || 1) * 100) / 100));
    syncMainWorld(activeSpeed);
    const count = applySpeedInIsolatedWorld();
    startEnforceLoop();
    if (!silent) {
      flashIndicator(`سرعة هذه الصفحة: ${activeSpeed}x`);
    }
    return { activeSpeed, videoCount: count, currentRate: activeSpeed };
  }

  function resetSpeed(silent = false) {
    activeSpeed = null;
    stopEnforceLoop();
    syncMainWorld(null);
    const mediaList = findAllMediaInFrame(document);
    let videoCount = 0;
    for (const m of mediaList) {
      try {
        m.defaultPlaybackRate = 1;
        m.playbackRate = 1;
      } catch (_) {}
      if (m instanceof HTMLVideoElement || m.tagName === 'VIDEO') {
        videoCount++;
      }
    }
    if (!silent) {
      flashIndicator('تم إرجاع السرعة الطبيعية (1x)');
    }
    return { activeSpeed: null, videoCount: videoCount || mediaList.length, currentRate: 1 };
  }

  function getStatus() {
    const mediaList = findAllMediaInFrame(document);
    const videoCount = mediaList.filter((m) => m instanceof HTMLVideoElement || m.tagName === 'VIDEO').length;
    return {
      activeSpeed,
      currentRate: activeSpeed !== null ? activeSpeed : getCurrentRate(),
      videoCount: videoCount || mediaList.length,
      ytChannel: extractYouTubeChannel()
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
        // تجاهل الروابط الموجودة في الفيديوهات المقترحة الجانبية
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
        flashIndicator(`قناة ${channel.name}: ${savedSpeed}x`);
        sendRuntimeMessageSafe({
          type: 'YT_AUTO_APPLY_SPEED',
          speed: savedSpeed,
          silent: true
        });
      } else {
        // إذا لم تكن القناة محفوظة، نعيد السرعة للوضع الطبيعي 1.0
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
    }, delay);
  }

  const onYtNavigateFinish = () => {
    ytLastAppliedKey = null;
    scheduleYouTubeChannelCheck(120);
    // محاولة إضافية في حال تأخر تحميل عنصر اسم القناة في SPA
    setTimeout(() => applyYouTubeChannelSpeedIfNeeded(false), 650);
  };

  let ytChannelObserver = null;
  if (isYouTubeTopFrame()) {
    window.addEventListener('yt-navigate-finish', onYtNavigateFinish);
    window.addEventListener('yt-page-data-updated', onYtNavigateFinish);
    window.addEventListener('popstate', onYtNavigateFinish);

    // مراقب احتياطي لالتقاط ظهور أو تغير عنصر القناة عند التنقل بين الفيديوهات
    ytChannelObserver = new MutationObserver(() => {
      if (getYouTubeVideoId()) {
        scheduleYouTubeChannelCheck(200);
      }
    });
    try {
      ytChannelObserver.observe(document, { childList: true, subtree: true });
    } catch (_) {}

    // التحقق عند التحميل الأولي للصفحة
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => scheduleYouTubeChannelCheck(200), { once: true });
    } else {
      scheduleYouTubeChannelCheck(200);
    }
  }

  /**
   * التحقق مما إذا كان العنصر حقلاً نصياً حقيقياً يكتب المستخدم داخله
   * (INPUT نصي، TEXTAREA، أو contentEditable) مع استثناء أشرطة التمرير والأزرار مثل شريط الصوت
   */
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
    // يعمل فقط مع زر Alt الأيمن (AltRight / AltGraph) ولا يعمل مع Alt الأيسر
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

  // اختصارات لوحة المفاتيح عبر event.code على window مع capture: true و stopImmediatePropagation
  // للتغلب على اختصارات مشغل الفيديو (مثل يوتيوب) ودعم العربية والإنجليزية وجميع إطارات iframe
  const onKeyDownCapture = (e) => {
    // إذا تم إعادة تحميل الإضافة وأصبح هذا السكربت قديماً، نتوقف ولا نبتلع الحدث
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
    mutationObserver.disconnect();
    if (ytChannelObserver) ytChannelObserver.disconnect();
    clearTimeout(ytCheckTimer);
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
      }
    });
  }

  window.__tabVideoSpeedController = {
    setSpeed,
    resetSpeed,
    getStatus
  };

  // عند تحميل أي صفحة أو iframe جديد، يستعلم عن سرعة هذا التبويب ويطبّقها فوراً
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
      chrome.runtime.sendMessage({ type: 'INIT_FRAME' }, (res) => {
        if (chrome.runtime.lastError) return;
        if (res && typeof res.speed === 'number') {
          setSpeed(res.speed, true);
        }
      });
    }
  } catch (_) {}
})();
