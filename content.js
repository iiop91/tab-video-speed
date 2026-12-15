(() => {
  const CONTROLLER_VERSION = '3.1.1';
  const TEARDOWN_EVENT = '__tvsTeardownOldController';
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
  const HOLD_TO_BOOST_KEY = 'holdToBoost';
  const SITE_RULES_KEY = 'siteRules';
  const AUTO_CONFLICT_GUARD_KEY = 'autoConflictGuardEnabled';
  const VIDEO_BOOKMARKS_KEY = 'videoBookmarks';

  const DEFAULT_UI_SETTINGS = {
    osdEnabled: true,
    osdShowRemaining: true,
    osdPosition: 'top-right', // 'top-right' | 'top-left' | 'center' | 'bottom-center'
    shiftWheelSpeed: true,
    ytInPlayerRemaining: true,
    cornerIndicatorEnabled: false,
    cornerIndicatorPosition: 'top-right' // 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left'
  };

  const DEFAULT_HOLD_TO_BOOST = {
    enabled: true,
    speed: 2.0,
    holdDelayMs: 280,
    triggerMode: 'mouse', // 'mouse' | 'key' | 'both'
    boostKey: 'Space'
  };

  let uiSettings = { ...DEFAULT_UI_SETTINGS };
  // Fail-safe OFF until chrome.storage.sync loads the persisted holdToBoost setting
  let holdToBoost = { ...DEFAULT_HOLD_TO_BOOST, enabled: false };
  let siteRules = {};
  let autoConflictGuardEnabled = true;
  let siteExcluded = false;
  let siteShortcutsDisabled = false;
  let siteForceAllowShortcuts = false;
  let isMounted = false;
  let isBoostMounted = false;
  let hasBootstrappedStorage = false;
  let hasInitializedFrame = false;

  let activeSpeed = null;
  let pendingSiteAutoToast = false;
  let enforceTimer = null;
  let topDeferTimer = null;
  let lastChildOsdAt = 0;
  let lastWheelStepAt = 0;
  const FRAME_TOKEN = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;

  function isExtensionContextAlive() {
    return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
  }

  function selfTeardownIfOrphaned() {
    if (isExtensionContextAlive()) return false;
    if (typeof window.__tabVideoSpeedCleanup === 'function') {
      try {
        window.__tabVideoSpeedCleanup();
      } catch (_) {}
    }
    return true;
  }

  const onTeardownOldController = (e) => {
    if (e && e.detail === FRAME_TOKEN) return;
    if (typeof window.__tabVideoSpeedCleanup === 'function') {
      try {
        window.__tabVideoSpeedCleanup();
      } catch (_) {}
    }
  };

  try {
    document.dispatchEvent(new CustomEvent(TEARDOWN_EVENT, { detail: FRAME_TOKEN }));
    document.addEventListener(TEARDOWN_EVENT, onTeardownOldController);
  } catch (_) {}
  let lastInPlayerUpdateAt = 0;
  let lastCornerUpdateAt = 0;
  let lastPointerProbeAt = 0;
  let lastChildHeartbeatSentAt = 0;
  let mutationRefreshTimer = null;
  let pointerIdleDodgeTimer1 = null;
  let pointerIdleDodgeTimer2 = null;
  let layoutRafId = null;
  let pendingImmediateReposition = false;
  let isSelfMutatingDom = false;
  let badgeRemountRafId = null;
  let badgeTextRafId = null;
  let pendingBadgeWrite = null;
  let lastHandledOsdOpId = null;
  let badgeCircuitCooldownUntil = 0;
  let badgeRemountHistory = [];
  let observedRoots = new WeakSet();
  const observedRootRefs = new Set();
  const activeChildCornerMap = new Map();
  const playerTimeCache = new WeakMap();
  const lastMediaInteractionMap = new WeakMap();
  const knownMediaElements = new Set();
  const REMAINING_BADGE_ATTR = 'data-tvs-remaining-badge';
  const CORNER_HOST_ATTR = 'data-tvs-corner-host';

  const SHORTCUT_CODES = new Set([
    'BracketRight',  // Alt + ] (أو د بالعربي) -> تسريع +0.25x
    'BracketLeft',   // Alt + [ (أو ج بالعربي) -> تبطيء -0.25x
    'Backslash',     // Alt + \ -> إرجاع إلى 1x
    'IntlBackslash'  // Alt + \ على لوحات المفاتيح القياسية ISO
  ]);

  const BUILTIN_CONFLICT_HOSTS = new Set([
    // تطبيقات التصميم والإنتاجية والبرمجة
    'figma.com', 'canva.com', 'miro.com', 'photopea.com',
    'docs.google.com', 'sheets.google.com', 'slides.google.com',
    'notion.so', 'vscode.dev', 'github.dev', 'codepen.io',
    'excalidraw.com', 'framer.com', 'webflow.com', 'lucid.app',
    'tldraw.com', 'app.diagrams.net', 'draw.io', 'whimsical.com',
    'capcut.com', 'clipchamp.com', 'codesandbox.io', 'stackblitz.com',
    'replit.com', 'colab.research.google.com', 'overleaf.com',
    'airtable.com', 'coda.io',
    // منصات البث المباشر
    'twitch.tv', 'kick.com', 'jaco.live', 'rumble.com',
    'trovo.live', 'bigo.tv', 'nimo.tv', 'dlive.tv',
    'sooplive.co.kr', 'afreecatv.com', 'chzzk.naver.com', 'live.bilibili.com',
    'sooplive.com', 'douyu.com', 'huya.com', 'live.douyin.com',
    'twitcasting.tv', 'live.nicovideo.jp', 'openrec.tv', 'showroom-live.com',
    'picarto.tv', 'live.vkvideo.ru', 'loco.gg', 'loco.com',
    'rooter.gg', 'parti.com', 'tango.me',
    // منصات الرياضة والمباريات
    'thmanyah.com', 'shahid.mbc.net', 'tod.tv', 'beinconnect.com',
    'beinsports.com', 'stctv.com', 'starzplay.com', 'dazn.com',
    'espn.com', 'fubo.tv', 'skysports.com', 'discoveryplus.com',
    'viaplay.com', 'alkass.net', 'adsports.ae', 'adtv.ae',
    'dubaisports.ae', 'aloula.sa', 'f1tv.formula1.com', 'tntsports.co.uk',
    'eurosport.com', 'nba.com', 'nfl.com', 'mlb.com',
    'mlb.tv', 'nhl.com', 'ufcfightpass.com', 'foxsports.com',
    'cbssports.com', 'nbcsports.com', 'tsn.ca', 'sportsnet.ca',
    'kayosports.com.au', 'supersport.com', 'willow.tv', 'tv.youtube.com',
    'sling.com'
  ]);

  function isBuiltinConflictHost(host) {
    if (!host || typeof host !== 'string') return false;
    const normalized = host.trim().toLowerCase().replace(/^www\./, '');
    if (!normalized || normalized.startsWith('.')) return false;
    if (BUILTIN_CONFLICT_HOSTS.has(normalized)) return true;
    for (const entry of BUILTIN_CONFLICT_HOSTS) {
      if (normalized === entry || normalized.endsWith(`.${entry}`)) return true;
    }
    return false;
  }

  function normalizeVideoUrl(rawUrl) {
    try {
      const u = new URL(rawUrl);
      if (u.hostname.includes('youtube.com') && u.pathname === '/watch') {
        const v = u.searchParams.get('v');
        return v ? `https://www.youtube.com/watch?v=${v}` : `${u.origin}${u.pathname}`;
      }
      return `${u.origin}${u.pathname}`.replace(/\/+$/, '');
    } catch (_) {
      return rawUrl || '';
    }
  }

  function formatTimestamp(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(r).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function normalizeHost(input) {
    if (!input || typeof input !== 'string') return null;
    let str = input.trim();
    if (!str) return null;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(str)) {
      try {
        const u = new URL(str);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
        const h = u.hostname.toLowerCase().replace(/^www\./, '');
        return h || null;
      } catch (_) {
        return null;
      }
    }
    const bare = str.toLowerCase().replace(/^www\./, '').replace(/\/.*$/, '').replace(/:\d+$/, '');
    return bare || null;
  }

  function sanitizeHoldToBoost(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const numSpeed = Number(src.speed);
    const speed = Number.isFinite(numSpeed)
      ? Math.max(1.25, Math.min(16, Math.round(numSpeed * 100) / 100))
      : DEFAULT_HOLD_TO_BOOST.speed;
    const numDelay = Number(src.holdDelayMs);
    const holdDelayMs = Number.isFinite(numDelay)
      ? Math.max(100, Math.min(1500, Math.round(numDelay)))
      : DEFAULT_HOLD_TO_BOOST.holdDelayMs;
    const triggerMode =
      src.triggerMode === 'mouse' || src.triggerMode === 'key' || src.triggerMode === 'both'
        ? src.triggerMode
        : DEFAULT_HOLD_TO_BOOST.triggerMode;
    const boostKey =
      typeof src.boostKey === 'string' && src.boostKey.trim()
        ? src.boostKey.trim()
        : DEFAULT_HOLD_TO_BOOST.boostKey;
    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_HOLD_TO_BOOST.enabled,
      speed,
      holdDelayMs,
      triggerMode,
      boostKey
    };
  }

  const frameHost = (() => {
    try {
      return normalizeHost(location.hostname);
    } catch (_) {
      return null;
    }
  })();
  let topTabHost = (() => {
    try {
      return window === window.top ? frameHost : normalizeHost(document.referrer);
    } catch (_) {
      return frameHost;
    }
  })();
  let topTabUrl = (() => {
    try {
      return window === window.top ? window.location.href : (document.referrer || '');
    } catch (_) {
      return '';
    }
  })();
  const pendingTopUrlResolvers = [];

  function evaluateSiteRules() {
    const hosts = [];
    if (topTabHost) hosts.push(topTabHost);
    if (frameHost && !hosts.includes(frameHost)) hosts.push(frameHost);

    const rules = siteRules && typeof siteRules === 'object' ? siteRules : {};
    let excluded = false;
    let forceAllowShortcuts = false;
    let manualOrAutoDisabled = false;

    for (const h of hosts) {
      if (!Object.prototype.hasOwnProperty.call(rules, h)) continue;
      const r = rules[h];
      if (r && typeof r === 'object') {
        if (r.disabled === true) excluded = true;
        if (r.forceAllowShortcuts === true) forceAllowShortcuts = true;
        if (r.disableShortcuts === true || r.autoConflict === true) {
          manualOrAutoDisabled = true;
        }
      }
    }

    let disableShortcuts = false;
    if (forceAllowShortcuts) {
      disableShortcuts = false;
    } else if (manualOrAutoDisabled) {
      disableShortcuts = true;
    } else if (autoConflictGuardEnabled && hosts.some(isBuiltinConflictHost)) {
      disableShortcuts = true;
    }

    return { excluded, disableShortcuts, forceAllowShortcuts };
  }

  function requestTopTabHost() {
    if (window === window.top) return;
    try {
      window.top.postMessage({ __tvsReqTopUrl: true }, '*');
    } catch (_) {}
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return;
    try {
      chrome.runtime.sendMessage({ type: 'GET_TOP_TAB_HOST' }, (res) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        const resolved = res && typeof res.host === 'string' ? normalizeHost(res.host) : null;
        if (resolved && resolved !== topTabHost) {
          topTabHost = resolved;
          reconcileSiteRulesState();
        }
      });
    } catch (_) {}
  }

  function resolveTopTabUrlFast(timeoutMs = 45) {
    if (window === window.top) {
      return Promise.resolve(window.location.href);
    }
    return new Promise((resolve) => {
      let settled = false;
      const finish = (url) => {
        if (settled) return;
        settled = true;
        resolve(url || topTabUrl || document.referrer || window.location.href);
      };
      const timer = setTimeout(() => {
        const idx = pendingTopUrlResolvers.indexOf(onUrl);
        if (idx !== -1) pendingTopUrlResolvers.splice(idx, 1);
        finish(topTabUrl);
      }, timeoutMs);
      function onUrl(url) {
        clearTimeout(timer);
        finish(url);
      }
      pendingTopUrlResolvers.push(onUrl);
      try {
        window.top.postMessage({ __tvsReqTopUrl: true }, '*');
      } catch (_) {
        clearTimeout(timer);
        const idx = pendingTopUrlResolvers.indexOf(onUrl);
        if (idx !== -1) pendingTopUrlResolvers.splice(idx, 1);
        finish(topTabUrl);
      }
    });
  }

  const onStorageChanged = (changes, areaName) => {
    if (selfTeardownIfOrphaned()) return;
    if ((areaName !== 'sync' && areaName !== 'local') || !changes) return;

    if (changes[UI_SETTINGS_KEY]) {
      const prevCornerPos = uiSettings.cornerIndicatorPosition;
      const nextVal = changes[UI_SETTINGS_KEY].newValue;
      uiSettings = {
        ...DEFAULT_UI_SETTINGS,
        ...(nextVal && typeof nextVal === 'object' ? nextVal : {})
      };
      if (!siteExcluded) {
        if (!uiSettings.osdEnabled) {
          SmartOSD.hideImmediate();
        } else {
          SmartOSD.reposition();
        }
        getTrackedMediaList(true);
        updateInPlayerRemaining(true);
        CornerIndicator.applySettingsChange({
          positionChanged: prevCornerPos !== uiSettings.cornerIndicatorPosition
        });
      }
    }

    if (changes[HOLD_TO_BOOST_KEY]) {
      const prevSpeed = holdToBoost && holdToBoost.speed;
      holdToBoost = sanitizeHoldToBoost(changes[HOLD_TO_BOOST_KEY].newValue);
      if (!holdToBoost.enabled) {
        forceDisableAndRestoreBoost(prevSpeed);
      }
      reconcileHoldToBoostListeners();
    }

    if (changes[SITE_RULES_KEY]) {
      const nextRules = changes[SITE_RULES_KEY].newValue;
      siteRules = nextRules && typeof nextRules === 'object' ? nextRules : {};
      reconcileSiteRulesState();
    }

    if (changes[AUTO_CONFLICT_GUARD_KEY]) {
      const nextGuard = changes[AUTO_CONFLICT_GUARD_KEY].newValue;
      autoConflictGuardEnabled = typeof nextGuard === 'boolean' ? nextGuard : true;
      reconcileSiteRulesState();
    }
  };

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    try {
      chrome.storage.onChanged.addListener(onStorageChanged);
    } catch (_) {}
  }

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

  function registerKnownMedia(el) {
    if (isVideoOrMedia(el)) {
      knownMediaElements.add(el);
    }
  }

  function markMediaInteracted(el) {
    if (isVideoOrMedia(el)) {
      knownMediaElements.add(el);
      lastMediaInteractionMap.set(el, Date.now());
    }
  }

  // البحث في جميع عناصر video (والوسائط المرتبطة) بما فيها Shadow DOM المفتوح والمغلق
  function findAllMediaInFrame(root = document, visited = new Set(), found = []) {
    if (!root || visited.has(root)) return found;
    visited.add(root);

    if (isVideoOrMedia(root) && !found.includes(root)) {
      found.push(root);
      registerKnownMedia(root);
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
      registerKnownMedia(v);
    }

    let elements = [];
    try {
      elements = root.querySelectorAll ? root.querySelectorAll('*') : [];
    } catch (_) {}

    for (const el of elements) {
      if (isVideoOrMedia(el) && !found.includes(el)) {
        found.push(el);
        registerKnownMedia(el);
      }
      const shadow = getOpenOrClosedShadow(el);
      if (shadow) {
        observeShadowRoot(shadow);
        findAllMediaInFrame(shadow, visited, found);
      }
    }
    return found;
  }

  function getTrackedMediaList(forceFullScan = false) {
    for (const m of Array.from(knownMediaElements)) {
      if (!m || !m.isConnected) {
        knownMediaElements.delete(m);
      }
    }
    if (forceFullScan || knownMediaElements.size === 0) {
      return findAllMediaInFrame(document);
    }
    return Array.from(knownMediaElements);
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

  // اختيار الفيديو النشط بذكاء: قيد التشغيل > غير مكتوم > الأحدث تفاعلاً > المرئي > الأكبر مساحة
  function pickActiveMedia(mediaList = getTrackedMediaList(false)) {
    if (!mediaList || mediaList.length === 0) return null;
    const videos = mediaList.filter(isVideoElement);
    const candidates = videos.length > 0 ? videos : mediaList;
    if (candidates.length === 1) return candidates[0];

    const now = Date.now();
    let best = null;
    let bestScore = -1;
    for (const m of candidates) {
      const { area, visible } = getVisibleMetrics(m);
      const isPlaying = !m.paused && !m.ended && m.readyState > 0;
      const isUnmuted = !m.muted && (typeof m.volume !== 'number' || m.volume > 0.01);
      const hasMeta = m.readyState >= 1;
      const interactedAt = lastMediaInteractionMap.get(m) || 0;
      const recencyMs = interactedAt > 0 ? Math.max(0, 300000 - (now - interactedAt)) : 0;
      const interactionScore = recencyMs > 0 ? 1e11 + Math.round((recencyMs / 300000) * 9e10) : 0;

      const score =
        (isPlaying ? 1e15 : 0) +
        (isUnmuted && hasMeta ? 1e13 : 0) +
        interactionScore +
        (visible ? 1e9 : 0) +
        (hasMeta ? 1e7 : 0) +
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

  function computeTotalTimeSaved(duration, rate) {
    if (!Number.isFinite(duration) || duration <= 0) return 0;
    if (!Number.isFinite(rate) || rate <= 1.001) return 0;
    return Math.max(0, duration - duration / rate);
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
    const timeSaved = computeTotalTimeSaved(duration, rate);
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

  // ===================== حقن الوقت المتبقي داخل شريط التحكم (يوتيوب + Bunny/Media-Chrome + Shadow DOM + أي مشغّل HTML5) =====================
  const trackedInjectedBadges = new Set();
  const SKIP_TIME_SCAN_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'PATH', 'VIDEO',
    'AUDIO', 'CANVAS', 'INPUT', 'TEXTAREA', 'SELECT', 'IFRAME'
  ]);
  const PLAYER_ROOT_TAGS = new Set([
    'MEDIA-CONTROLLER', 'MUX-PLAYER', 'MEDIA-PLAYER', 'MEDIA-THEME', 'VDS-MEDIA'
  ]);
  const PLAYER_ROOT_CLASS_RE = /\b(plyr|video-js|html5-video-player|vds-player|jwplayer|shaka-video-container|wistia_embed|vp-player-layout)\b/i;
  const TIME_COMBINED_RE = /^\d{1,2}:\d{2}(:\d{2})?\s*\/\s*-?\d{1,2}:\d{2}(:\d{2})?$/;
  const TIME_SINGLE_RE = /^-?\d{1,2}:\d{2}(:\d{2})?$/;
  const TIME_HINT_RE = /(time|duration|current|remaining|timer|clock|elapsed|total)/i;

  function isOurInjectedNode(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return false;
    if (
      node.id === '__tvs-smart-osd-host' ||
      node.id === '__tvs-corner-indicator-host' ||
      node.id === '__tvs-yt-remaining'
    ) {
      return true;
    }
    if (
      node.hasAttribute &&
      (node.hasAttribute(REMAINING_BADGE_ATTR) || node.hasAttribute(CORNER_HOST_ATTR))
    ) {
      return true;
    }
    return false;
  }

  function getAliveObservedRoots() {
    const roots = [document];
    for (const ref of Array.from(observedRootRefs)) {
      const r = typeof ref.deref === 'function' ? ref.deref() : ref;
      if (!r || (r !== document && r.host && !r.host.isConnected)) {
        observedRootRefs.delete(ref);
        continue;
      }
      if (r !== document) roots.push(r);
    }
    return roots;
  }

  let guardedBadge = null;
  let guardedRoot = null;
  const badgeGuardObserver = new MutationObserver((mutations) => {
    if (isSelfMutatingDom || document.hidden || !uiSettings.ytInPlayerRemaining) return;

    const badgeLost = Boolean(guardedBadge && !guardedBadge.isConnected);
    let controlAddedWhileUnmounted = false;
    if (!guardedBadge) {
      for (const m of mutations) {
        if (m.addedNodes && m.addedNodes.length > 0) {
          for (const n of m.addedNodes) {
            if (n && n.nodeType === Node.ELEMENT_NODE && !isOurInjectedNode(n)) {
              controlAddedWhileUnmounted = true;
              break;
            }
          }
        }
        if (controlAddedWhileUnmounted) break;
      }
    }

    if (!badgeLost && !controlAddedWhileUnmounted) return;
    if (badgeLost) {
      guardedBadge = null;
    }

    const now = Date.now();
    if (now < badgeCircuitCooldownUntil) return;

    badgeRemountHistory = badgeRemountHistory.filter((t) => now - t < 1000);
    if (badgeRemountHistory.length >= 6) {
      badgeCircuitCooldownUntil = now + 2500;
      badgeRemountHistory = [];
      return;
    }
    badgeRemountHistory.push(now);

    if (badgeRemountRafId !== null) return;
    badgeRemountRafId = requestAnimationFrame(() => {
      badgeRemountRafId = null;
      if (!document.hidden && uiSettings.ytInPlayerRemaining) {
        updateInPlayerRemaining(true);
      }
    });
  });

  function disarmBadgeGuard(resetHistory = true) {
    guardedBadge = null;
    guardedRoot = null;
    try {
      badgeGuardObserver.disconnect();
    } catch (_) {}
    if (badgeRemountRafId !== null) {
      cancelAnimationFrame(badgeRemountRafId);
      badgeRemountRafId = null;
    }
    if (resetHistory) {
      badgeRemountHistory = [];
      badgeCircuitCooldownUntil = 0;
    }
  }

  function armBadgeGuard(badge, containerRoot) {
    if (!containerRoot) return;
    if (guardedBadge === badge && guardedRoot === containerRoot) return;
    if (guardedRoot !== containerRoot) {
      try {
        badgeGuardObserver.disconnect();
      } catch (_) {}
      guardedRoot = containerRoot;
      try {
        badgeGuardObserver.observe(containerRoot, { childList: true, subtree: true });
        const sr = getOpenOrClosedShadow(containerRoot);
        if (sr) {
          badgeGuardObserver.observe(sr, { childList: true, subtree: true });
        }
      } catch (_) {}
    }
    guardedBadge = badge || null;
  }

  function scheduleBadgeTextWrite(badge, nextText, immediate = false) {
    if (!badge || !badge.isConnected) return;
    if (immediate) {
      if (badgeTextRafId !== null) {
        cancelAnimationFrame(badgeTextRafId);
        badgeTextRafId = null;
      }
      pendingBadgeWrite = null;
      if (badge.textContent !== nextText) {
        badge.textContent = nextText;
      }
      return;
    }
    pendingBadgeWrite = { badge, text: nextText };
    if (badgeTextRafId !== null) return;
    badgeTextRafId = requestAnimationFrame(() => {
      badgeTextRafId = null;
      const job = pendingBadgeWrite;
      pendingBadgeWrite = null;
      if (job && job.badge && job.badge.isConnected && job.badge.textContent !== job.text) {
        job.badge.textContent = job.text;
      }
    });
  }

  function dedupeContainerBadges(container, keepBadge) {
    if (!container || typeof container.querySelectorAll !== 'function') return;
    const prevSelf = isSelfMutatingDom;
    isSelfMutatingDom = true;
    try {
      const nodes = container.querySelectorAll(`#__tvs-yt-remaining, [${REMAINING_BADGE_ATTR}]`);
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        if (el !== keepBadge) {
          try {
            el.remove();
          } catch (_) {}
          trackedInjectedBadges.delete(el);
        }
      }
    } catch (_) {
    } finally {
      isSelfMutatingDom = prevSelf;
    }
  }

  function removeAllInPlayerBadges(keepBadge = null, { keepRootWatch = false } = {}) {
    if (!keepBadge) {
      if (badgeTextRafId !== null) {
        cancelAnimationFrame(badgeTextRafId);
        badgeTextRafId = null;
      }
      pendingBadgeWrite = null;
      if (keepRootWatch && guardedRoot && guardedRoot.isConnected) {
        guardedBadge = null;
      } else {
        disarmBadgeGuard(true);
      }
    }
    const prevSelf = isSelfMutatingDom;
    isSelfMutatingDom = true;
    try {
      for (const b of Array.from(trackedInjectedBadges)) {
        if (b === keepBadge) continue;
        try {
          if (b && b.isConnected) b.remove();
        } catch (_) {}
        trackedInjectedBadges.delete(b);
      }
      for (const root of getAliveObservedRoots()) {
        try {
          if (!root.querySelectorAll) continue;
          root
            .querySelectorAll(`#__tvs-yt-remaining, [${REMAINING_BADGE_ATTR}]`)
            .forEach((el) => {
              if (el !== keepBadge) el.remove();
            });
        } catch (_) {}
      }
    } finally {
      isSelfMutatingDom = prevSelf;
    }
  }

  function getParentOrShadowHost(node) {
    if (!node) return null;
    if (node.parentElement) return node.parentElement;
    const root = typeof node.getRootNode === 'function' ? node.getRootNode() : null;
    if (root && typeof ShadowRoot !== 'undefined' && root instanceof ShadowRoot && root.host) {
      return root.host;
    }
    return null;
  }

  function isKnownPlayerBoundary(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (PLAYER_ROOT_TAGS.has(el.tagName)) return true;
    const cls = typeof el.className === 'string' ? el.className : '';
    return Boolean(cls && PLAYER_ROOT_CLASS_RE.test(cls));
  }

  function parseClockToSeconds(clockText) {
    if (!clockText) return null;
    const cleaned = clockText.trim().replace(/^-/, '').trim();
    const parts = cleaned.split(':').map((p) => parseInt(p, 10));
    if (parts.some((n) => Number.isNaN(n) || n < 0)) return null;
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    }
    if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    return null;
  }

  function isScreenReaderTinyNode(el) {
    if (!el || typeof el.getBoundingClientRect !== 'function') return false;
    const cls = typeof el.className === 'string' ? el.className : '';
    if (/\b(vjs-control-text|sr-only|visually-hidden|plyr__sr-only)\b/i.test(cls)) {
      return true;
    }
    const cr = el.getBoundingClientRect();
    return cr.width > 0 && cr.height > 0 && (cr.width <= 2 || cr.height <= 2);
  }

  // استخراج النص النظيف بما يشمل ShadowRoot الداخلي وعناصر <slot> (مثل <media-time-display> في Bunny/Media Chrome)
  function getDeepCleanTimeText(node, depth = 0, seen = new Set()) {
    if (!node || depth > 5 || seen.has(node)) return '';
    seen.add(node);

    let out = '';

    if (node.nodeType === Node.ELEMENT_NODE) {
      if (isOurInjectedNode(node) || SKIP_TIME_SCAN_TAGS.has(node.tagName)) return '';
      if (depth > 0 && isScreenReaderTinyNode(node)) return '';

      if (node.tagName === 'SLOT' && typeof node.assignedNodes === 'function') {
        try {
          const assigned = node.assignedNodes({ flatten: true });
          if (assigned && assigned.length > 0) {
            for (const an of assigned) {
              if (an.nodeType === Node.TEXT_NODE) {
                out += an.nodeValue || '';
              } else if (an.nodeType === Node.ELEMENT_NODE) {
                out += ` ${getDeepCleanTimeText(an, depth + 1, seen)} `;
              }
            }
            return out.replace(/\s+/g, ' ').trim();
          }
        } catch (_) {}
      }

      const sr = getOpenOrClosedShadow(node);
      if (sr) {
        observeShadowRoot(sr);
        out += ` ${getDeepCleanTimeText(sr, depth + 1, seen)} `;
      }
    }

    const childNodes = node.childNodes;
    if (childNodes) {
      for (let i = 0; i < childNodes.length; i++) {
        const child = childNodes[i];
        if (child.nodeType === Node.TEXT_NODE) {
          out += child.nodeValue || '';
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          if (isOurInjectedNode(child) || SKIP_TIME_SCAN_TAGS.has(child.tagName)) continue;
          if (isScreenReaderTinyNode(child)) continue;
          out += ` ${getDeepCleanTimeText(child, depth + 1, seen)} `;
        }
        if (out.length > 96) return '';
      }
    }

    return out.replace(/\s+/g, ' ').trim();
  }

  function getEffectiveNodeRect(node) {
    if (!node) return null;
    if (node.nodeType === Node.ELEMENT_NODE && typeof node.getBoundingClientRect === 'function') {
      const r = node.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return r;
      // دعم عناصر display: contents مثل <slot> أو <media-time-group> عبر Range
      try {
        const range = document.createRange();
        range.selectNodeContents(node);
        const rr = range.getBoundingClientRect();
        if (rr.width > 0 && rr.height > 0) return rr;
      } catch (_) {}
      return r;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      try {
        const range = document.createRange();
        range.selectNode(node);
        return range.getBoundingClientRect();
      } catch (_) {}
    }
    return null;
  }

  function hasTimeSemanticHint(el) {
    let curr = el;
    for (let i = 0; i < 3 && curr && curr.nodeType === Node.ELEMENT_NODE; i++) {
      const tag = curr.tagName || '';
      if (tag === 'MEDIA-TIME-DISPLAY' || tag === 'MEDIA-TIME' || tag === 'MEDIA-TIME-GROUP') {
        return true;
      }
      const cls = typeof curr.className === 'string' ? curr.className : '';
      const id = curr.id || '';
      const aria =
        (curr.getAttribute &&
          (curr.getAttribute('aria-label') ||
            curr.getAttribute('part') ||
            curr.getAttribute('data-plyr') ||
            curr.getAttribute('data-type'))) ||
        '';
      if (TIME_HINT_RE.test(`${tag} ${cls} ${id} ${aria}`)) return true;
      curr = getParentOrShadowHost(curr);
    }
    return false;
  }

  function isRectNearVideoPlayer(rect, videoRect) {
    if (!rect || rect.width < 10 || rect.height < 8 || rect.height > 72) return false;
    if (!videoRect || videoRect.width <= 0 || videoRect.height <= 0) return true;
    return (
      rect.left >= videoRect.left - 56 &&
      rect.right <= videoRect.right + 56 &&
      rect.top >= videoRect.top - 72 &&
      rect.bottom <= videoRect.bottom + 110
    );
  }

  function collectTimeCandidatesInSubtree(root, videoRect, results, state) {
    if (!root || state.visitedCount > 600 || state.seen.has(root)) return;
    state.seen.add(root);

    const shadow = getOpenOrClosedShadow(root);
    if (shadow) {
      observeShadowRoot(shadow);
      collectTimeCandidatesInSubtree(shadow, videoRect, results, state);
    }

    const children = root.children;
    if (!children) return;

    for (let i = 0; i < children.length; i++) {
      if (state.visitedCount > 600) return;
      const el = children[i];
      if (!el || isOurInjectedNode(el) || SKIP_TIME_SCAN_TAGS.has(el.tagName)) continue;
      if (isEditableTextElement(el)) continue;
      state.visitedCount++;

      const childShadow = getOpenOrClosedShadow(el);
      const clean = getDeepCleanTimeText(el);
      let elementItselfMatchedTime = false;

      if (clean && clean.includes(':') && clean.length <= 64) {
        const isComb = TIME_COMBINED_RE.test(clean);
        const isSing = !isComb && TIME_SINGLE_RE.test(clean);
        if (isComb || isSing) {
          elementItselfMatchedTime = true;
          const rect = getEffectiveNodeRect(el);
          if (rect && rect.width <= 280 && isRectNearVideoPlayer(rect, videoRect)) {
            results.push({
              el,
              anchorNode: el,
              isTextNode: false,
              text: clean,
              kind: isComb ? 'combined' : 'single',
              rect
            });
          }
        }
      }

      // التقاط عقد النص المباشرة فقط عندما لا يكون العنصر نفسه عنصر وقت مستقل (مثل شريط تحكم عريض يضم أزراراً ونص وقت خام)
      // هذا يمنع حقن الشارة داخل <span> الوقت نفسه فلا يمسحها المشغّل عند تحديث textContent مع حركة الماوس أو التقدم
      if (!elementItselfMatchedTime && el.childNodes && el.childNodes.length > 0) {
        for (let j = 0; j < el.childNodes.length; j++) {
          const cn = el.childNodes[j];
          if (cn.nodeType !== Node.TEXT_NODE) continue;
          const tVal = (cn.nodeValue || '').replace(/\s+/g, ' ').trim();
          if (!tVal || !tVal.includes(':') || tVal.length > 36) continue;
          if (TIME_COMBINED_RE.test(tVal) || TIME_SINGLE_RE.test(tVal)) {
            const tr = getEffectiveNodeRect(cn);
            if (tr && tr.width <= 260 && isRectNearVideoPlayer(tr, videoRect)) {
              results.push({
                el,
                anchorNode: cn,
                isTextNode: true,
                text: tVal,
                kind: TIME_COMBINED_RE.test(tVal) ? 'combined' : 'single',
                rect: tr
              });
            }
          }
        }
      }

      // إذا كان العنصر نفسه Web Component مخصص للوقت مثل <media-time-display> أو <media-time> لا نحتاج للنزول داخل ShadowRoot الخاص به للحقن خارجه بأمان
      const isAtomicTimeComponent =
        el.tagName === 'MEDIA-TIME-DISPLAY' || el.tagName === 'MEDIA-TIME';

      if (!isAtomicTimeComponent) {
        if (childShadow) {
          observeShadowRoot(childShadow);
          collectTimeCandidatesInSubtree(childShadow, videoRect, results, state);
        }
        if (el.children && el.children.length > 0) {
          collectTimeCandidatesInSubtree(el, videoRect, results, state);
        }
      }
    }
  }

  function scoreTimeCandidate(cand, info) {
    let score = cand.kind === 'combined' ? 1050 : 420;

    score -= Math.min(250, Math.round(cand.rect.width * 0.5));

    if (cand.el && (cand.el.tagName === 'MEDIA-TIME-DISPLAY' || cand.el.tagName === 'MEDIA-TIME')) {
      score += 450;
    } else if (hasTimeSemanticHint(cand.el)) {
      score += 280;
    }

    if (cand.kind === 'combined') {
      const halves = cand.text.split('/');
      const leftSec = parseClockToSeconds(halves[0]);
      const rightSec = parseClockToSeconds(halves[1]);
      if (rightSec !== null && Number.isFinite(info.duration) && Math.abs(rightSec - info.duration) <= 3) {
        score += 1200;
      }
      if (leftSec !== null && Number.isFinite(info.currentTime) && Math.abs(leftSec - info.currentTime) <= 3) {
        score += 800;
      }
    } else {
      const sec = parseClockToSeconds(cand.text);
      if (sec !== null) {
        const matchesDuration = Number.isFinite(info.duration) && Math.abs(sec - info.duration) <= 3;
        const matchesCurrent = Number.isFinite(info.currentTime) && Math.abs(sec - info.currentTime) <= 3;
        const matchesRemaining =
          Number.isFinite(info.rawRemaining) && Math.abs(sec - info.rawRemaining) <= 3;
        if (matchesDuration) {
          score += 1100;
        } else if (matchesCurrent) {
          score += 900;
        } else if (matchesRemaining) {
          score += 850;
        }
      }
    }

    return score;
  }

  function findGenericPlayerTimeTarget(video, info) {
    const videoMetrics = getVisibleMetrics(video);
    const videoRect = videoMetrics.rect;

    const containers = [];
    let curr = getParentOrShadowHost(video);
    for (let level = 1; level <= 5 && curr; level++) {
      if (curr === document.body || curr === document.documentElement) break;

      if (videoRect && videoRect.width > 40 && videoRect.height > 40 && typeof curr.getBoundingClientRect === 'function') {
        const cr = curr.getBoundingClientRect();
        if (cr.width > 0 && cr.height > 0) {
          const tooTall = cr.height > Math.max(videoRect.height * 2.4, videoRect.height + 260);
          const tooWide = cr.width > Math.max(videoRect.width * 1.65, videoRect.width + 320);
          if (tooTall && tooWide) {
            break;
          }
        }
      }

      containers.push(curr);
      if (isKnownPlayerBoundary(curr)) {
        // إذا كان جذر المشغّل داخل غلاف ثيم واحد (مثل <media-controller> داخل <media-theme>) نضيف المستوى المباشر فقط ثم نتوقف
        const parentHost = getParentOrShadowHost(curr);
        if (parentHost && isKnownPlayerBoundary(parentHost)) {
          containers.push(parentHost);
        }
        break;
      }
      curr = getParentOrShadowHost(curr);
    }

    if (containers.length === 0) return null;

    for (const container of containers) {
      const candidates = [];
      collectTimeCandidatesInSubtree(container, videoRect, candidates, {
        visitedCount: 0,
        seen: new Set()
      });
      if (candidates.length === 0) continue;

      // تفضيل العنصر الطرفي (leaf) وعدم اختيار عنصر أب إذا كان أحد أبنائه يطابق نفس نوع الوقت
      const filtered = candidates.filter(
        (c) =>
          !candidates.some(
            (other) =>
              other !== c &&
              other.kind === c.kind &&
              !c.isTextNode &&
              c.el.contains(other.el) &&
              (c.el !== other.el || other.isTextNode)
          )
      );

      let best = null;
      let bestScore = -Infinity;
      for (const cand of filtered) {
        const sc = scoreTimeCandidate(cand, info);
        if (sc > bestScore) {
          bestScore = sc;
          best = cand;
        }
      }

      if (best && bestScore >= 350) {
        const guardRoot = containers[containers.length - 1] || container;
        if (!best.isTextNode && best.kind === 'single' && best.el.parentElement) {
          const siblings = filtered.filter(
            (c) =>
              c !== best &&
              !c.isTextNode &&
              c.kind === 'single' &&
              c.el.parentElement === best.el.parentElement &&
              Math.abs(c.rect.top - best.rect.top) <= 12 &&
              c.rect.left >= best.rect.left &&
              c.rect.left - best.rect.right <= 90
          );
          if (siblings.length > 0) {
            siblings.sort((a, b) => b.rect.right - a.rect.right);
            return { ...siblings[0], guardRoot };
          }
        }
        return { ...best, guardRoot };
      }
    }

    return null;
  }

  function applyGenericBadgeStyle(badge, styleSourceEl) {
    let fontFamily = 'inherit';
    let fontSize = '12px';
    let fontWeight = '500';
    let lineHeight = 'normal';
    let color = 'rgba(255, 255, 255, 0.88)';
    let extraControlStyles = {};

    let sampleEl = styleSourceEl;
    const sr = getOpenOrClosedShadow(styleSourceEl);
    if (sr && sr.querySelector) {
      const innerSpan = sr.querySelector('#container, span, div');
      if (innerSpan) sampleEl = innerSpan;
    }

    try {
      const cs = window.getComputedStyle(sampleEl);
      const hostCs = sampleEl !== styleSourceEl ? window.getComputedStyle(styleSourceEl) : cs;
      if (cs) {
        if (cs.fontFamily) fontFamily = cs.fontFamily;
        if (cs.fontSize && parseFloat(cs.fontSize) >= 9) fontSize = cs.fontSize;
        if (cs.fontWeight) fontWeight = cs.fontWeight;
        if (cs.lineHeight) lineHeight = cs.lineHeight;
        if (cs.color && cs.color !== 'rgba(0, 0, 0, 0)') color = cs.color;
      }

      const parent = styleSourceEl && styleSourceEl.parentElement;
      if (parent && parent.tagName === 'MEDIA-CONTROL-BAR' && hostCs) {
        extraControlStyles = {
          display: 'inline-flex',
          alignItems: 'center',
          height: hostCs.height && hostCs.height !== 'auto' ? hostCs.height : 'auto',
          backgroundColor:
            hostCs.backgroundColor && hostCs.backgroundColor !== 'rgba(0, 0, 0, 0)'
              ? hostCs.backgroundColor
              : 'transparent',
          paddingInline: '6px',
          marginInlineStart: '0px'
        };
      } else if (parent) {
        const pcs = window.getComputedStyle(parent);
        const disp = pcs ? pcs.display || '' : '';
        if (disp === 'flex' || disp === 'inline-flex') {
          const gapPx = parseFloat(pcs.columnGap || pcs.gap || '0');
          if (Number.isFinite(gapPx) && gapPx >= 4) {
            extraControlStyles = { marginInlineStart: '2px' };
          }
        }
      }
    } catch (_) {}

    Object.assign(
      badge.style,
      {
        display: 'inline-block',
        marginInlineStart: '6px',
        fontFamily,
        fontSize,
        fontWeight,
        lineHeight,
        color,
        opacity: '0.86',
        fontVariantNumeric: 'tabular-nums',
        unicodeBidi: 'plaintext',
        whiteSpace: 'nowrap',
        flexShrink: '0',
        pointerEvents: 'none',
        userSelect: 'none',
        verticalAlign: 'baseline'
      },
      extraControlStyles
    );
  }

  function mountGenericBadgeNextToTarget(target) {
    if (!target || !target.anchorNode) return null;

    const prevSelf = isSelfMutatingDom;
    isSelfMutatingDom = true;
    try {
      if (target.isTextNode) {
        const textNode = target.anchorNode;
        const parentEl = textNode.parentElement || target.el;
        if (!parentEl) return null;
        const nextSib = textNode.nextSibling;
        if (
          nextSib &&
          nextSib.nodeType === Node.ELEMENT_NODE &&
          nextSib.hasAttribute &&
          nextSib.hasAttribute(REMAINING_BADGE_ATTR)
        ) {
          trackedInjectedBadges.add(nextSib);
          return nextSib;
        }
        const badge = document.createElement('span');
        badge.setAttribute(REMAINING_BADGE_ATTR, '1');
        applyGenericBadgeStyle(badge, parentEl);
        try {
          parentEl.insertBefore(badge, nextSib);
          trackedInjectedBadges.add(badge);
          return badge;
        } catch (_) {
          return null;
        }
      }

      const anchorEl = target.el;
      if (
        anchorEl.nextElementSibling &&
        anchorEl.nextElementSibling.hasAttribute &&
        anchorEl.nextElementSibling.hasAttribute(REMAINING_BADGE_ATTR)
      ) {
        trackedInjectedBadges.add(anchorEl.nextElementSibling);
        return anchorEl.nextElementSibling;
      }

      const existingInside = anchorEl.querySelector
        ? anchorEl.querySelector(`[${REMAINING_BADGE_ATTR}]`)
        : null;
      if (existingInside) {
        trackedInjectedBadges.add(existingInside);
        return existingInside;
      }

      const badge = document.createElement('span');
      badge.setAttribute(REMAINING_BADGE_ATTR, '1');
      applyGenericBadgeStyle(badge, anchorEl);

      const parent = anchorEl.parentElement;
      let appendInside = false;
      const isShadowTimeComponent =
        anchorEl.tagName === 'MEDIA-TIME-DISPLAY' || anchorEl.tagName === 'MEDIA-TIME';

      if (!isShadowTimeComponent) {
        if (parent) {
          try {
            const pcs = window.getComputedStyle(parent);
            const disp = pcs ? pcs.display || '' : '';
            const isColFlex =
              (disp === 'flex' || disp === 'inline-flex') &&
              Boolean(pcs.flexDirection && pcs.flexDirection.startsWith('column'));
            const isGrid = disp === 'grid' || disp === 'inline-grid';
            if ((isColFlex || isGrid) && anchorEl.childElementCount > 0) {
              appendInside = true;
            }
          } catch (_) {}
        } else {
          appendInside = anchorEl.childElementCount > 0;
        }
      }

      try {
        if (appendInside) {
          anchorEl.appendChild(badge);
        } else {
          anchorEl.insertAdjacentElement('afterend', badge);
        }
        trackedInjectedBadges.add(badge);
        return badge;
      } catch (_) {
        return null;
      }
    } finally {
      isSelfMutatingDom = prevSelf;
    }
  }

  function formatInPlayerBadgeText(info, videoRect) {
    const isCompact = Boolean(videoRect && videoRect.width > 0 && videoRect.width < 360);
    return isCompact ? ` (${info.formattedAdjusted})` : ` • متبقي ${info.formattedAdjusted}`;
  }

  function updateYouTubeFastPath(active, info) {
    const player =
      (active.closest && active.closest('.html5-video-player')) ||
      document.querySelector('.html5-video-player');
    const timeDisplay = player ? player.querySelector('.ytp-time-display') : null;
    if (!timeDisplay) return false;

    let badge = timeDisplay.querySelector('#__tvs-yt-remaining');
    if (!info.hasVideo || info.isLive) {
      if (badge) badge.remove();
      removeAllInPlayerBadges();
      return true;
    }

    removeAllInPlayerBadges(badge);

    if (!badge) {
      badge = document.createElement('span');
      badge.id = '__tvs-yt-remaining';
      badge.setAttribute(REMAINING_BADGE_ATTR, '1');
      Object.assign(badge.style, {
        marginInlineStart: '6px',
        color: 'rgba(255, 255, 255, 0.78)',
        fontSize: '12px',
        fontWeight: '500',
        fontVariantNumeric: 'tabular-nums',
        unicodeBidi: 'plaintext',
        whiteSpace: 'nowrap',
        pointerEvents: 'none',
        userSelect: 'none'
      });
      const contents = timeDisplay.querySelector('.ytp-time-contents') || timeDisplay;
      contents.appendChild(badge);
      trackedInjectedBadges.add(badge);
    }

    const nextText = formatInPlayerBadgeText(info, info.rect);
    if (badge.textContent !== nextText) {
      badge.textContent = nextText;
    }
    return true;
  }

  function updateInPlayerRemaining(force = false) {
    if (document.hidden && !force) return;
    if (!uiSettings.ytInPlayerRemaining) {
      removeAllInPlayerBadges();
      return;
    }

    const now = Date.now();
    if (!force && now - lastInPlayerUpdateAt < 450) return;
    lastInPlayerUpdateAt = now;

    const active = pickActiveMedia();
    if (!active || !isVideoElement(active)) {
      removeAllInPlayerBadges();
      return;
    }

    const info = computeAdjustedTimeData(active);

    // مسار YouTube السريع (كما هو، بما في ذلك يوتيوب المدمج)
    if (/(^|\.)(youtube\.com|youtube-nocookie\.com)$/i.test(location.hostname)) {
      if (updateYouTubeFastPath(active, info)) {
        return;
      }
    }

    if (!info.hasVideo || info.isLive) {
      removeAllInPlayerBadges();
      return;
    }

    const cached = playerTimeCache.get(active);
    let badge = null;

    if (
      cached &&
      cached.anchorNode &&
      cached.anchorNode.isConnected &&
      cached.badge &&
      cached.badge.isConnected
    ) {
      badge = cached.badge;
      if (force) {
        dedupeContainerBadges(cached.guardRoot || badge.parentNode, badge);
      }
      const adjSec = Math.floor(info.adjustedRemaining);
      const compact = Boolean(info.rect && info.rect.width > 0 && info.rect.width < 360);
      // مسار O(1) بدون لمس الـ DOM إذا لم تتغير الثانية المعروضة
      if (
        !force &&
        cached.lastAdjustedSec === adjSec &&
        cached.lastCompact === compact
      ) {
        return;
      }
      const nextText = formatInPlayerBadgeText(info, info.rect);
      scheduleBadgeTextWrite(badge, nextText, force);
      cached.lastAdjustedSec = adjSec;
      cached.lastCompact = compact;
      return;
    }

    // تخفيف إعادة المسح (Exponential Backoff) عند استخدام <video controls> الأصلي بدون واجهة HTML مخصصة
    if (cached && !cached.badge && !force) {
      const failCount = cached.failCount || 1;
      const backoffMs = Math.min(8000, 1200 * Math.pow(2, Math.min(3, failCount - 1)));
      if (now - (cached.lastScanAt || 0) < backoffMs) {
        return;
      }
    }

    const target = findGenericPlayerTimeTarget(active, info);
    if (!target) {
      const prevFails = cached && typeof cached.failCount === 'number' ? cached.failCount : 0;
      const fallbackRoot =
        (cached && cached.guardRoot && cached.guardRoot.isConnected && cached.guardRoot) ||
        getParentOrShadowHost(active);
      if (fallbackRoot && fallbackRoot !== document.body && fallbackRoot !== document.documentElement) {
        if (guardedRoot !== fallbackRoot) {
          armBadgeGuard(null, fallbackRoot);
        }
      }
      playerTimeCache.set(active, {
        anchorNode: null,
        guardRoot: fallbackRoot || null,
        badge: null,
        failCount: prevFails + 1,
        lastScanAt: now
      });
      removeAllInPlayerBadges(null, { keepRootWatch: true });
      return;
    }

    badge = mountGenericBadgeNextToTarget(target);
    if (!badge) return;

    const guardContainer = target.guardRoot || badge.parentNode;
    dedupeContainerBadges(guardContainer, badge);
    removeAllInPlayerBadges(badge);
    armBadgeGuard(badge, guardContainer);

    const nextText = formatInPlayerBadgeText(info, info.rect);
    scheduleBadgeTextWrite(badge, nextText, true);

    playerTimeCache.set(active, {
      anchorNode: target.anchorNode,
      guardRoot: guardContainer,
      badge,
      lastAdjustedSec: Math.floor(info.adjustedRemaining),
      lastCompact: Boolean(info.rect && info.rect.width > 0 && info.rect.width < 360),
      failCount: 0,
      lastScanAt: now
    });
  }

  function getDeepFullscreenElement() {
    let fs = document.fullscreenElement || document.webkitFullscreenElement || null;
    const seen = new Set();
    while (fs && !seen.has(fs)) {
      seen.add(fs);
      const sr = getOpenOrClosedShadow(fs);
      const innerFs = sr && (sr.fullscreenElement || sr.webkitFullscreenElement);
      if (innerFs && innerFs !== fs) {
        fs = innerFs;
      } else {
        break;
      }
    }
    return fs;
  }

  function getFullscreenSafeMountParent() {
    const fsEl = getDeepFullscreenElement();
    if (fsEl && fsEl.tagName !== 'VIDEO' && fsEl.tagName !== 'IFRAME') {
      const sr = getOpenOrClosedShadow(fsEl);
      return sr || fsEl;
    }
    return document.body || document.documentElement;
  }

  function persistUiSettingPatch(patch) {
    uiSettings = { ...uiSettings, ...patch };
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      try {
        chrome.storage.sync.set({ [UI_SETTINGS_KEY]: uiSettings });
      } catch (_) {}
    }
  }

  function hasActiveChildFrameCorner() {
    if (window !== window.top || activeChildCornerMap.size === 0) return false;
    const now = Date.now();
    for (const [token, exp] of Array.from(activeChildCornerMap.entries())) {
      if (exp <= now) {
        activeChildCornerMap.delete(token);
      }
    }
    return activeChildCornerMap.size > 0;
  }

  function sweepStrayCornerHosts(keepHost = null) {
    const prevSelf = isSelfMutatingDom;
    isSelfMutatingDom = true;
    try {
      const roots = getAliveObservedRoots();
      const fsParent = getFullscreenSafeMountParent();
      if (fsParent && !roots.includes(fsParent)) {
        roots.push(fsParent);
      }
      for (const r of roots) {
        try {
          if (!r || !r.querySelectorAll) continue;
          r.querySelectorAll(`#__tvs-corner-indicator-host, [${CORNER_HOST_ATTR}]`).forEach((el) => {
            if (el !== keepHost) {
              el.remove();
            }
          });
        } catch (_) {}
      }
    } finally {
      isSelfMutatingDom = prevSelf;
    }
  }

  // ===================== المؤشر العائم في الزوايا (CornerIndicator) مع Auto-Dodge والتفاعل الذكي =====================
  const CornerIndicator = (() => {
    const CORNER_CYCLE = ['top-right', 'bottom-right', 'bottom-left', 'top-left'];
    const OBSTACLE_CLASS_RE =
      /(control|toolbar|chrome-top|chrome-bottom|title|header|heading|caption|subtitle|menu|settings|progress|scrub|seek|ytp-button)/i;
    const INTERACTIVE_ROLES = new Set(['button', 'slider', 'menuitem', 'switch', 'tab', 'link']);

    let hostEl = null;
    let shadow = null;
    let pillEl = null;
    let textEl = null;
    let currentX = 12;
    let currentY = 12;
    let isCurrentlyDodged = false;
    let undodgeReadyAt = 0;
    let undodgeTimer = null;
    let postLeaveTimers = [];
    let lastDodgedDx = 0;
    let lastDodgedDy = 0;
    let lastPointerOverVideoAt = 0;
    let dragState = null;
    let suppressClickUntil = 0;
    const customDragRatioMap = new WeakMap();

    function clearUndodgeTimers() {
      if (undodgeTimer) {
        clearTimeout(undodgeTimer);
        undodgeTimer = null;
      }
      if (postLeaveTimers.length > 0) {
        postLeaveTimers.forEach((t) => clearTimeout(t));
        postLeaveTimers = [];
      }
    }

    function sendChildHeartbeat(active) {
      if (window === window.top) return;
      const now = Date.now();
      if (active) {
        if (now - lastChildHeartbeatSentAt < 900) return;
        lastChildHeartbeatSentAt = now;
        try {
          window.top.postMessage({ __tvsChildCornerHeartbeat: true, token: FRAME_TOKEN }, '*');
        } catch (_) {}
      } else if (lastChildHeartbeatSentAt > 0) {
        lastChildHeartbeatSentAt = 0;
        try {
          window.top.postMessage({ __tvsChildCornerClear: true, token: FRAME_TOKEN }, '*');
        } catch (_) {}
      }
    }

    function applyTransform(x, y) {
      currentX = Math.round(x);
      currentY = Math.round(y);
      if (pillEl) {
        pillEl.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
      }
    }

    function ensureMounted() {
      const parent = getFullscreenSafeMountParent();
      if (!parent) return false;

      const prevSelf = isSelfMutatingDom;
      isSelfMutatingDom = true;
      try {
        if (!hostEl) {
          hostEl = document.createElement('div');
          hostEl.id = '__tvs-corner-indicator-host';
          hostEl.setAttribute(CORNER_HOST_ATTR, '1');
          Object.assign(hostEl.style, {
            position: 'fixed',
            top: '0',
            left: '0',
            width: '0',
            height: '0',
            overflow: 'visible',
            pointerEvents: 'none',
            userSelect: 'none',
            zIndex: '2147483646'
          });

          shadow = hostEl.attachShadow({ mode: 'open' });
          const style = document.createElement('style');
          style.textContent = `
            :host {
              all: initial;
              pointer-events: none !important;
              user-select: none !important;
              z-index: 2147483646 !important;
            }
            .corner-pill {
              position: fixed;
              top: 0;
              left: 0;
              display: inline-flex;
              align-items: center;
              gap: 5px;
              padding: 4px 9px;
              border-radius: 8px;
              background: rgba(16, 16, 21, 0.74);
              backdrop-filter: blur(8px) saturate(135%);
              -webkit-backdrop-filter: blur(8px) saturate(135%);
              border: 1px solid rgba(255, 255, 255, 0.13);
              box-shadow: 0 4px 14px rgba(0, 0, 0, 0.32);
              color: rgba(244, 244, 246, 0.93);
              font-family: 'Segoe UI', system-ui, -apple-system, Tahoma, Arial, sans-serif;
              font-size: 11.5px;
              font-weight: 600;
              line-height: 1.25;
              font-variant-numeric: tabular-nums;
              white-space: nowrap;
              direction: rtl;
              unicode-bidi: plaintext;
              pointer-events: none;
              user-select: none !important;
              cursor: grab;
              touch-action: none;
              opacity: 0;
              transform: translate3d(12px, 12px, 0);
              transition: transform 180ms cubic-bezier(0.2, 0, 0, 1), opacity 140ms ease, background-color 120ms ease, border-color 120ms ease;
              will-change: transform, opacity;
              box-sizing: border-box;
            }
            .corner-pill.visible {
              opacity: 1;
              pointer-events: auto;
            }
            .corner-pill.visible:hover {
              background: rgba(24, 24, 31, 0.88);
              border-color: rgba(255, 255, 255, 0.25);
            }
            .corner-pill.dragging {
              cursor: grabbing;
              transition: opacity 140ms ease !important;
              background: rgba(28, 28, 36, 0.92);
              border-color: rgba(74, 222, 128, 0.45);
            }
            .corner-pill.no-transition {
              transition: none !important;
            }
          `;

          pillEl = document.createElement('div');
          pillEl.className = 'corner-pill';
          pillEl.title = 'اسحب لتحريك المؤشر • انقر لتبديل الزاوية';

          textEl = document.createElement('span');
          pillEl.appendChild(textEl);

          pillEl.addEventListener('pointerdown', onPillPointerDown);
          pillEl.addEventListener('pointermove', onPillPointerMove);
          pillEl.addEventListener('pointerup', onPillPointerUp);
          pillEl.addEventListener('pointercancel', onPillPointerUp);
          pillEl.addEventListener('click', onPillClick);
          pillEl.addEventListener('dblclick', onPillDblClick);

          shadow.appendChild(style);
          shadow.appendChild(pillEl);
          parent.appendChild(hostEl);
        } else if (hostEl.parentNode !== parent) {
          parent.appendChild(hostEl);
        }
        // ضمان عدم بقاء أي نسخة مكررة أو يتيمة في الصفحة أو داخل ShadowRoots
        sweepStrayCornerHosts(hostEl);
      } finally {
        isSelfMutatingDom = prevSelf;
      }

      return true;
    }

    function computeVideoBounds(rect) {
      const vw = window.innerWidth || document.documentElement.clientWidth || 800;
      const vh = window.innerHeight || document.documentElement.clientHeight || 600;
      const fsEl = getDeepFullscreenElement();
      if (fsEl) {
        return { left: 0, top: 0, right: vw, bottom: vh, width: vw, height: vh, vw, vh, isFs: true };
      }
      const left = Math.max(0, rect.left);
      const top = Math.max(0, rect.top);
      const right = Math.min(vw, rect.right);
      const bottom = Math.min(vh, rect.bottom);
      return {
        left,
        top,
        right,
        bottom,
        width: right - left,
        height: bottom - top,
        vw,
        vh,
        isFs: false
      };
    }

    function getCornerBasePosition(corner, bounds, pw, ph) {
      const pad = 12;
      let x = bounds.right - pw - pad;
      let y = bounds.top + pad;
      if (corner === 'top-left') {
        x = bounds.left + pad;
        y = bounds.top + pad;
      } else if (corner === 'bottom-right') {
        x = bounds.right - pw - pad;
        y = bounds.bottom - ph - pad;
      } else if (corner === 'bottom-left') {
        x = bounds.left + pad;
        y = bounds.bottom - ph - pad;
      }
      return { x, y };
    }

    function collectDeepElementsAtPoint(x, y, stopVideo) {
      const out = [];
      const visitedRoots = new Set();

      function walkRoot(root) {
        if (!root || visitedRoots.has(root) || typeof root.elementsFromPoint !== 'function') return;
        visitedRoots.add(root);
        let list = [];
        try {
          list = root.elementsFromPoint(x, y) || [];
        } catch (_) {
          return;
        }
        for (const el of list) {
          if (!el) continue;
          if (
            el.id === '__tvs-corner-indicator-host' ||
            el.id === '__tvs-smart-osd-host' ||
            (el.hasAttribute && el.hasAttribute(REMAINING_BADGE_ATTR))
          ) {
            continue;
          }
          const sr = getOpenOrClosedShadow(el);
          if (sr) {
            walkRoot(sr);
          }
          if (el === stopVideo) {
            return;
          }
          out.push(el);
        }
      }

      walkRoot(document);
      return out;
    }

    function getEffectiveOpacity(el, stopBoundary) {
      let minOp = 1;
      let curr = el;
      for (let i = 0; i < 4 && curr && curr !== stopBoundary && curr.nodeType === Node.ELEMENT_NODE; i++) {
        try {
          const cs = window.getComputedStyle(curr);
          if (!cs || cs.display === 'none' || cs.visibility === 'hidden') return 0;
          const op = parseFloat(cs.opacity);
          if (Number.isFinite(op)) {
            minOp = Math.min(minOp, op);
          }
        } catch (_) {}
        curr = getParentOrShadowHost(curr);
      }
      return minOp;
    }

    function isInteractiveControlElement(el) {
      if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
      const tag = el.tagName || '';
      if (
        tag === 'BUTTON' ||
        tag === 'A' ||
        tag === 'INPUT' ||
        tag === 'SELECT' ||
        tag === 'SUMMARY'
      ) {
        return true;
      }
      if (tag.startsWith('MEDIA-') && !PLAYER_ROOT_TAGS.has(tag)) {
        return true;
      }
      const role = (el.getAttribute && el.getAttribute('role')) || '';
      if (role && INTERACTIVE_ROLES.has(role.toLowerCase())) return true;
      return false;
    }

    function resolveObstacleBox(el, bounds, video, opacityThreshold) {
      if (!el || el === video || el === document.body || el === document.documentElement) return null;

      let candidate = null;
      let curr = el;
      for (let depth = 0; depth < 3 && curr && curr.nodeType === Node.ELEMENT_NODE; depth++) {
        if (curr === video || curr === document.body || curr === document.documentElement) break;
        const r = curr.getBoundingClientRect();
        if (!r || r.width < 8 || r.height < 8) {
          curr = getParentOrShadowHost(curr);
          continue;
        }
        const coversMostWidth = r.width >= bounds.width * 0.84;
        const coversMostHeight = r.height >= bounds.height * 0.72;
        if (coversMostWidth && coversMostHeight) {
          break;
        }

        const tag = curr.tagName || '';
        const cls = typeof curr.className === 'string' ? curr.className : '';
        const id = curr.id || '';
        const part = (curr.getAttribute && curr.getAttribute('part')) || '';
        const isInteractive = isInteractiveControlElement(curr);
        const isHeadingOrOverlay =
          /^H[1-6]$/.test(tag) || OBSTACLE_CLASS_RE.test(`${cls} ${id} ${part}`);

        let hasDirectVisibleText = false;
        if (!isInteractive && !isHeadingOrOverlay && r.height <= 76 && curr.childNodes) {
          for (let i = 0; i < curr.childNodes.length; i++) {
            const cn = curr.childNodes[i];
            if (cn.nodeType === Node.TEXT_NODE && (cn.nodeValue || '').trim().length >= 2) {
              hasDirectVisibleText = true;
              break;
            }
          }
        }

        if (isInteractive || isHeadingOrOverlay || hasDirectVisibleText) {
          candidate = { el: curr, rect: r };
          const parent = getParentOrShadowHost(curr);
          if (parent && parent.nodeType === Node.ELEMENT_NODE && parent !== video) {
            const pr = parent.getBoundingClientRect();
            const pCls = typeof parent.className === 'string' ? parent.className : '';
            if (
              pr &&
              pr.height <= Math.min(110, bounds.height * 0.36) &&
              (parent.tagName === 'MEDIA-CONTROL-BAR' || OBSTACLE_CLASS_RE.test(pCls))
            ) {
              candidate = { el: parent, rect: pr };
            }
          }
          break;
        }
        curr = getParentOrShadowHost(curr);
      }

      if (!candidate) return null;
      const op = getEffectiveOpacity(candidate.el, video.parentElement);
      if (op < opacityThreshold) return null;
      return candidate.rect;
    }

    function detectObstacleUnionAtRect(probeRect, bounds, video, corner) {
      const opacityThreshold = isCurrentlyDodged ? 0.06 : 0.16;
      const now = Date.now();
      let union = null;

      function mergeRect(r) {
        if (!r) return;
        const left = Math.max(bounds.left, r.left);
        const top = Math.max(bounds.top, r.top);
        const right = Math.min(bounds.right, r.right);
        const bottom = Math.min(bounds.bottom, r.bottom);
        if (right <= left || bottom <= top) return;
        if (
          right < probeRect.left - 4 ||
          left > probeRect.right + 4 ||
          bottom < probeRect.top - 4 ||
          top > probeRect.bottom + 4
        ) {
          return;
        }
        if (!union) {
          union = { left, top, right, bottom };
        } else {
          union.left = Math.min(union.left, left);
          union.top = Math.min(union.top, top);
          union.right = Math.max(union.right, right);
          union.bottom = Math.max(union.bottom, bottom);
        }
      }

      if (video && video.controls && corner.startsWith('bottom')) {
        const nativeControlsVisible = video.paused || now - lastPointerOverVideoAt < 2800;
        if (nativeControlsVisible) {
          mergeRect({
            left: bounds.left,
            top: Math.max(bounds.top, bounds.bottom - 46),
            right: bounds.right,
            bottom: bounds.bottom
          });
        }
      }

      const prevPe = pillEl ? pillEl.style.pointerEvents : '';
      if (pillEl) pillEl.style.pointerEvents = 'none';

      try {
        const pw = probeRect.right - probeRect.left;
        const ph = probeRect.bottom - probeRect.top;
        const points = [
          [probeRect.left + pw * 0.5, probeRect.top + ph * 0.5],
          [probeRect.left + 6, probeRect.top + ph * 0.5],
          [probeRect.right - 6, probeRect.top + ph * 0.5],
          [probeRect.left + pw * 0.5, probeRect.top + 3],
          [probeRect.left + pw * 0.5, probeRect.bottom - 3]
        ];

        const seenEls = new Set();
        for (let i = 0; i < points.length; i++) {
          const px = Math.max(1, Math.min(bounds.vw - 2, Math.round(points[i][0])));
          const py = Math.max(1, Math.min(bounds.vh - 2, Math.round(points[i][1])));
          const hits = collectDeepElementsAtPoint(px, py, video);
          for (const h of hits) {
            if (seenEls.has(h)) continue;
            seenEls.add(h);
            const obsRect = resolveObstacleBox(h, bounds, video, opacityThreshold);
            if (obsRect) {
              mergeRect(obsRect);
            }
          }
        }
      } finally {
        if (pillEl) pillEl.style.pointerEvents = prevPe;
      }

      return union;
    }

    function clampToBounds(x, y, bounds, pw, ph) {
      const minX = Math.max(6, bounds.left + 6);
      const maxX = Math.min(bounds.vw - pw - 6, Math.max(minX, bounds.right - pw - 6));
      const minY = Math.max(6, bounds.top + 6);
      const maxY = Math.min(bounds.vh - ph - 6, Math.max(minY, bounds.bottom - ph - 6));
      return {
        x: Math.max(minX, Math.min(maxX, Math.round(x))),
        y: Math.max(minY, Math.min(maxY, Math.round(y)))
      };
    }

    function positionOnVideo(video, rect, { immediate = false } = {}) {
      if (!pillEl || !rect || dragState) return;
      const bounds = computeVideoBounds(rect);
      if (bounds.vw < 90 || bounds.vh < 65) return;

      if (!bounds.isFs && (bounds.width < 90 || bounds.height < 65)) {
        pillEl.classList.remove('visible');
        return;
      }

      const pillRect = pillEl.getBoundingClientRect();
      const pw = pillRect.width || 98;
      const ph = pillRect.height || 24;

      const customRatio = video ? customDragRatioMap.get(video) : null;
      if (customRatio) {
        const rawX = bounds.left + customRatio.rx * Math.max(1, bounds.width - pw);
        const rawY = bounds.top + customRatio.ry * Math.max(1, bounds.height - ph);
        const clamped = clampToBounds(rawX, rawY, bounds, pw, ph);
        applyTransform(clamped.x, clamped.y);
        return;
      }

      const corner = uiSettings.cornerIndicatorPosition || 'top-right';
      const base = getCornerBasePosition(corner, bounds, pw, ph);
      const clampedBase = clampToBounds(base.x, base.y, bounds, pw, ph);
      const baseRect = {
        left: clampedBase.x,
        top: clampedBase.y,
        right: clampedBase.x + pw,
        bottom: clampedBase.y + ph
      };

      const obs = detectObstacleUnionAtRect(baseRect, bounds, video, corner);
      const now = Date.now();

      if (obs) {
        if (undodgeTimer) {
          clearTimeout(undodgeTimer);
          undodgeTimer = null;
        }
        const gap = 8;
        const vertY = corner.startsWith('bottom') ? obs.top - ph - gap : obs.bottom + gap;
        const horizX = corner.endsWith('right') ? obs.left - pw - gap : obs.right + gap;

        const vertValid =
          vertY >= bounds.top + 6 && vertY + ph <= bounds.bottom - 6;
        const obsIsCompactCorner = obs.right - obs.left < bounds.width * 0.42;
        const horizValid =
          obsIsCompactCorner &&
          horizX >= bounds.left + 6 &&
          horizX + pw <= bounds.right - 6;

        let targetX = clampedBase.x;
        let targetY = clampedBase.y;

        if (vertValid && horizValid) {
          const vertDist = Math.abs(vertY - clampedBase.y);
          const horizDist = Math.abs(horizX - clampedBase.x);
          if (horizDist < vertDist) {
            targetX = horizX;
          } else {
            targetY = vertY;
          }
        } else if (vertValid) {
          targetY = vertY;
        } else if (horizValid) {
          targetX = horizX;
        } else {
          targetY = vertY;
        }

        const dodged = clampToBounds(targetX, targetY, bounds, pw, ph);
        isCurrentlyDodged = true;
        undodgeReadyAt = 0;
        lastDodgedDx = dodged.x - clampedBase.x;
        lastDodgedDy = dodged.y - clampedBase.y;
        applyTransform(dodged.x, dodged.y);
      } else {
        // عودة فورية بدون انتظار عند التمرير (scroll) أو تغيير الأبعاد أو انتهاء مؤقت التلاشي
        if (immediate) {
          if (undodgeTimer) {
            clearTimeout(undodgeTimer);
            undodgeTimer = null;
          }
          isCurrentlyDodged = false;
          undodgeReadyAt = 0;
          lastDodgedDx = 0;
          lastDodgedDy = 0;
          applyTransform(clampedBase.x, clampedBase.y);
          return;
        }

        if (isCurrentlyDodged) {
          if (undodgeReadyAt === 0) {
            undodgeReadyAt = now + 180;
          }
          if (now < undodgeReadyAt) {
            // جدولة مؤقت صريح لضمان عدم تعلّق المؤشر أبداً حتى لو كان الفيديو متوقفاً (paused)
            if (!undodgeTimer) {
              const waitMs = Math.max(20, undodgeReadyAt - now + 15);
              undodgeTimer = setTimeout(() => {
                undodgeTimer = null;
                reposition({ immediate: true });
              }, waitMs);
            }
            const held = clampToBounds(
              clampedBase.x + lastDodgedDx,
              clampedBase.y + lastDodgedDy,
              bounds,
              pw,
              ph
            );
            applyTransform(held.x, held.y);
            return;
          }
          isCurrentlyDodged = false;
          undodgeReadyAt = 0;
          lastDodgedDx = 0;
          lastDodgedDy = 0;
        }
        applyTransform(clampedBase.x, clampedBase.y);
      }
    }

    function findUnderlyingInteractiveControl(clientX, clientY, video) {
      if (!pillEl || !video) return null;
      const prevPe = pillEl.style.pointerEvents;
      pillEl.style.pointerEvents = 'none';
      try {
        const hits = collectDeepElementsAtPoint(clientX, clientY, video);
        for (const h of hits) {
          let curr = h;
          for (let d = 0; d < 3 && curr && curr !== video && curr.nodeType === Node.ELEMENT_NODE; d++) {
            if (isInteractiveControlElement(curr) && getEffectiveOpacity(curr, video.parentElement) >= 0.2) {
              return curr;
            }
            curr = getParentOrShadowHost(curr);
          }
        }
      } finally {
        pillEl.style.pointerEvents = prevPe;
      }
      return null;
    }

    function onPillPointerDown(e) {
      if (e.button !== 0 || !pillEl) return;
      const active = pickActiveMedia();
      if (!active || !isVideoElement(active)) return;

      if (!customDragRatioMap.has(active)) {
        const underlyingBtn = findUnderlyingInteractiveControl(e.clientX, e.clientY, active);
        if (underlyingBtn) {
          e.stopPropagation();
          update(true);
          try {
            underlyingBtn.click();
          } catch (_) {}
          return;
        }
      }

      e.stopPropagation();
      const { rect } = getVisibleMetrics(active);
      if (!rect) return;
      const bounds = computeVideoBounds(rect);
      const pillRect = pillEl.getBoundingClientRect();

      dragState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origX: currentX,
        origY: currentY,
        moved: false,
        bounds,
        pw: pillRect.width || 98,
        ph: pillRect.height || 24,
        video: active
      };

      pillEl.classList.add('dragging');
      try {
        pillEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    }

    function onPillPointerMove(e) {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      if (!dragState.moved && Math.hypot(dx, dy) > 5) {
        dragState.moved = true;
      }
      if (!dragState.moved) return;

      e.preventDefault();
      e.stopPropagation();
      const clamped = clampToBounds(
        dragState.origX + dx,
        dragState.origY + dy,
        dragState.bounds,
        dragState.pw,
        dragState.ph
      );
      applyTransform(clamped.x, clamped.y);
    }

    function onPillPointerUp(e) {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      e.stopPropagation();
      const finished = dragState;
      dragState = null;

      if (pillEl) {
        pillEl.classList.remove('dragging');
        try {
          pillEl.releasePointerCapture(e.pointerId);
        } catch (_) {}
      }

      if (!finished.moved) return;
      suppressClickUntil = Date.now() + 260;

      let nearestCorner = null;
      let nearestDist = Infinity;
      for (const c of CORNER_CYCLE) {
        const bp = getCornerBasePosition(c, finished.bounds, finished.pw, finished.ph);
        const dist = Math.hypot(currentX - bp.x, currentY - bp.y);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestCorner = c;
        }
      }

      if (nearestCorner && nearestDist <= 36) {
        customDragRatioMap.delete(finished.video);
        isCurrentlyDodged = false;
        undodgeReadyAt = 0;
        persistUiSettingPatch({ cornerIndicatorPosition: nearestCorner });
        update(true);
      } else if (finished.video) {
        const spanW = Math.max(1, finished.bounds.width - finished.pw);
        const spanH = Math.max(1, finished.bounds.height - finished.ph);
        customDragRatioMap.set(finished.video, {
          rx: Math.max(0, Math.min(1, (currentX - finished.bounds.left) / spanW)),
          ry: Math.max(0, Math.min(1, (currentY - finished.bounds.top) / spanH))
        });
      }
    }

    function onPillClick(e) {
      e.preventDefault();
      e.stopPropagation();
      if (Date.now() < suppressClickUntil) return;

      const active = pickActiveMedia();
      if (active && customDragRatioMap.has(active)) {
        customDragRatioMap.delete(active);
        isCurrentlyDodged = false;
        undodgeReadyAt = 0;
        update(true);
        return;
      }

      const curCorner = uiSettings.cornerIndicatorPosition || 'top-right';
      const idx = CORNER_CYCLE.indexOf(curCorner);
      const nextCorner = CORNER_CYCLE[(idx + 1) % CORNER_CYCLE.length];
      isCurrentlyDodged = false;
      undodgeReadyAt = 0;
      persistUiSettingPatch({ cornerIndicatorPosition: nextCorner });
      update(true);
    }

    function onPillDblClick(e) {
      e.preventDefault();
      e.stopPropagation();
      const active = pickActiveMedia();
      if (active) {
        customDragRatioMap.delete(active);
      }
      isCurrentlyDodged = false;
      undodgeReadyAt = 0;
      update(true);
    }

    function notifyPointerOverVideo() {
      lastPointerOverVideoAt = Date.now();
    }

    function notifyPointerLeftVideo() {
      lastPointerOverVideoAt = 0;
      if (!uiSettings.cornerIndicatorEnabled || !pillEl || !pillEl.classList.contains('visible')) {
        return;
      }
      if (postLeaveTimers.length > 0) {
        postLeaveTimers.forEach((t) => clearTimeout(t));
        postLeaveTimers = [];
      }
      // فحص متدرج سريع بعد مغادرة الماوس أو التمرير ليعود المؤشر فور تلاشي الشريط ويتوقف الفحص فور عودته
      const delays = [180, 600, 1300, 2200, 3200];
      for (const ms of delays) {
        const tid = setTimeout(() => {
          reposition({ immediate: true });
          if (!isCurrentlyDodged && postLeaveTimers.length > 0) {
            postLeaveTimers.forEach((t) => clearTimeout(t));
            postLeaveTimers = [];
          }
        }, ms);
        postLeaveTimers.push(tid);
      }
    }

    function hide() {
      clearUndodgeTimers();
      isCurrentlyDodged = false;
      undodgeReadyAt = 0;
      sendChildHeartbeat(false);
      if (pillEl) {
        pillEl.classList.remove('visible');
      }
    }

    function update(force = false) {
      if (document.hidden && !force) return;
      if (!uiSettings.cornerIndicatorEnabled) {
        hide();
        return;
      }

      const now = Date.now();
      if (!force && now - lastCornerUpdateAt < 400) return;
      lastCornerUpdateAt = now;

      const fsEl = getDeepFullscreenElement();
      if (fsEl && fsEl.tagName === 'IFRAME') {
        hide();
        return;
      }

      const active = pickActiveMedia();
      if (!active || !isVideoElement(active)) {
        hide();
        return;
      }

      // منع تعدد المؤشر بين الصفحة الرئيسية و iframe الفيديو النشط
      const isPlayingHere = !active.paused && !active.ended && active.readyState > 0;
      if (window === window.top && !isPlayingHere && hasActiveChildFrameCorner()) {
        hide();
        return;
      }

      const info = computeAdjustedTimeData(active);
      if (!info.hasVideo || !info.visible || !info.rect || info.isLive || !info.formattedAdjusted) {
        hide();
        return;
      }

      if (!ensureMounted()) return;

      const rateStr =
        Math.abs(info.playbackRate - 1) > 0.005
          ? `${Number(info.playbackRate.toFixed(2))}x • `
          : '';
      const nextText = `${rateStr}متبقي ${info.formattedAdjusted}`;
      if (textEl.textContent !== nextText) {
        textEl.textContent = nextText;
      }

      const wasVisible = pillEl.classList.contains('visible');
      if (!wasVisible) {
        // منع الانزلاق الوهمي من (12, 12) أو أعلى اليمين عند أول ظهور للمؤشر
        pillEl.classList.add('no-transition');
        positionOnVideo(active, info.rect, { immediate: true });
        pillEl.classList.add('visible');
        requestAnimationFrame(() => {
          if (pillEl) pillEl.classList.remove('no-transition');
        });
      } else {
        positionOnVideo(active, info.rect, { immediate: false });
      }
      sendChildHeartbeat(true);
    }

    function reposition(options = {}) {
      const immediate = Boolean(options && options.immediate);
      if (document.hidden || !uiSettings.cornerIndicatorEnabled || !hostEl || !pillEl) return;
      if (!pillEl.classList.contains('visible')) return;
      ensureMounted();
      const active = pickActiveMedia();
      if (!active || !isVideoElement(active)) {
        hide();
        return;
      }
      const isPlayingHere = !active.paused && !active.ended && active.readyState > 0;
      if (window === window.top && !isPlayingHere && hasActiveChildFrameCorner()) {
        hide();
        return;
      }
      const { rect, visible } = getVisibleMetrics(active);
      if (!visible || !rect) {
        hide();
        return;
      }
      positionOnVideo(active, rect, { immediate });
    }

    function destroy() {
      dragState = null;
      clearUndodgeTimers();
      sendChildHeartbeat(false);
      const prevSelf = isSelfMutatingDom;
      isSelfMutatingDom = true;
      try {
        if (hostEl && hostEl.parentNode) {
          hostEl.parentNode.removeChild(hostEl);
        }
        sweepStrayCornerHosts(null);
      } finally {
        isSelfMutatingDom = prevSelf;
      }
      hostEl = null;
      shadow = null;
      pillEl = null;
      textEl = null;
    }

    function applySettingsChange({ positionChanged = false } = {}) {
      if (!uiSettings.cornerIndicatorEnabled) {
        hide();
        return;
      }
      if (positionChanged) {
        const active = pickActiveMedia();
        if (active) {
          customDragRatioMap.delete(active);
        }
        clearUndodgeTimers();
        isCurrentlyDodged = false;
        undodgeReadyAt = 0;
        lastDodgedDx = 0;
        lastDodgedDy = 0;
      }
      update(true);
      if (positionChanged) {
        reposition({ immediate: true });
      }
    }

    return {
      update,
      reposition,
      applySettingsChange,
      notifyPointerOverVideo,
      notifyPointerLeftVideo,
      isDodged: () => isCurrentlyDodged,
      hide,
      destroy
    };
  })();

  // تنظيف أي نسخة يتيمة عالقة من جلسة سابقة فور تشغيل السكربت
  sweepStrayCornerHosts(null);

  // ===================== وحدة المؤشر العائم غير المزعج (SmartOSD) =====================
  const SmartOSD = (() => {
    let hostEl = null;
    let shadow = null;
    let cardEl = null;
    let mainRowEl = null;
    let iconEl = null;
    let speedEl = null;
    let labelEl = null;
    let subEl = null;
    let noticeEl = null;
    let hideTimer = null;
    let isVisible = false;
    let lastRateShown = 1;

    function getMountParent() {
      return getFullscreenSafeMountParent();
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
          .osd-card.notice-mode {
            max-width: 300px;
            padding: 8px 13px;
          }
          .osd-notice {
            font-size: 12px;
            font-weight: 600;
            color: #f4f4f6;
            line-height: 1.45;
            text-align: center;
            white-space: normal;
            word-break: break-word;
            direction: rtl;
          }
          .hidden {
            display: none !important;
          }
        `;

        cardEl = document.createElement('div');
        cardEl.className = 'osd-card';

        mainRowEl = document.createElement('div');
        mainRowEl.className = 'osd-main';

        iconEl = document.createElement('span');
        iconEl.className = 'osd-icon';

        speedEl = document.createElement('span');
        speedEl.className = 'osd-speed';

        mainRowEl.appendChild(iconEl);
        mainRowEl.appendChild(speedEl);

        labelEl = document.createElement('div');
        labelEl.className = 'osd-label hidden';

        subEl = document.createElement('div');
        subEl.className = 'osd-sub hidden';

        noticeEl = document.createElement('div');
        noticeEl.className = 'osd-notice hidden';

        cardEl.appendChild(mainRowEl);
        cardEl.appendChild(labelEl);
        cardEl.appendChild(subEl);
        cardEl.appendChild(noticeEl);

        shadow.appendChild(style);
        shadow.appendChild(cardEl);
        parent.appendChild(hostEl);
      } else if (hostEl.parentNode !== parent) {
        parent.appendChild(hostEl);
      }

      // تنظيف أي نسخة قديمة عالقة من SmartOSD لمنع وميض مؤشر مكرر في أعلى اليمين
      for (const r of getAliveObservedRoots()) {
        try {
          if (!r || !r.querySelectorAll) continue;
          r.querySelectorAll('#__tvs-smart-osd-host').forEach((el) => {
            if (el !== hostEl) el.remove();
          });
        } catch (_) {}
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

      cardEl.classList.remove('notice-mode');
      if (mainRowEl) mainRowEl.classList.remove('hidden');
      if (noticeEl) {
        noticeEl.textContent = '';
        noticeEl.classList.add('hidden');
      }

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

    function showNotice(message, options = {}) {
      if (!uiSettings.osdEnabled || !message) return;
      if (!ensureMounted()) return;

      const activeMedia = options.media || pickActiveMedia();
      cardEl.classList.add('notice-mode');
      if (mainRowEl) mainRowEl.classList.add('hidden');
      labelEl.textContent = '';
      labelEl.classList.add('hidden');
      subEl.textContent = '';
      subEl.classList.add('hidden');
      noticeEl.textContent = String(message);
      noticeEl.classList.remove('hidden');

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
      const durationMs = typeof options.duration === 'number' ? options.duration : 2200;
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
      if (hostEl && hostEl.parentNode) {
        hostEl.parentNode.removeChild(hostEl);
      }
      hostEl = null;
      shadow = null;
      cardEl = null;
    }

    return {
      show,
      showNotice,
      reposition,
      hideImmediate,
      destroy,
      get lastRate() {
        return lastRateShown;
      }
    };
  })();

  // تنسيق الرسائل عبر الإطارات لمنع ازدواجية المؤشرات وإشعار إطارات الفيديو بالتمرير الخارجي فوراً
  const onCrossFrameMessage = (e) => {
    const data = e && e.data;
    if (!data || typeof data !== 'object') return;
    if (window === window.top) {
      if (data.__tvsReqTopUrl === true) {
        try {
          if (e.source && typeof e.source.postMessage === 'function') {
            e.source.postMessage(
              { __tvsTopUrlRes: true, url: window.location.href, host: frameHost },
              '*'
            );
          }
        } catch (_) {}
        return;
      }
      if (data.__tvsChildOsdShown === true) {
        lastChildOsdAt = Date.now();
        clearTimeout(topDeferTimer);
      } else if (data.__tvsChildCornerHeartbeat === true && typeof data.token === 'string') {
        activeChildCornerMap.set(data.token, Date.now() + 2400);
        CornerIndicator.reposition({ immediate: true });
      } else if (data.__tvsChildCornerClear === true && typeof data.token === 'string') {
        activeChildCornerMap.delete(data.token);
      }
    } else if (data.__tvsTopUrlRes === true && typeof data.url === 'string') {
      topTabUrl = data.url;
      const resolvedHost = normalizeHost(data.url);
      if (resolvedHost && resolvedHost !== topTabHost) {
        topTabHost = resolvedHost;
        reconcileSiteRulesState();
      }
      while (pendingTopUrlResolvers.length > 0) {
        const resolve = pendingTopUrlResolvers.shift();
        try {
          resolve(data.url);
        } catch (_) {}
      }
    } else if (data.__tvsParentScrolled === true) {
      CornerIndicator.reposition({ immediate: true });
      CornerIndicator.notifyPointerLeftVideo();
    }
  };

  const onFramePageHide = () => {
    rightAltPressed = false;
    cancelOrReleaseHoldBoost();
    if (window !== window.top && lastChildHeartbeatSentAt > 0) {
      try {
        window.top.postMessage({ __tvsChildCornerClear: true, token: FRAME_TOKEN }, '*');
      } catch (_) {}
    }
  };

  function triggerSmartOsdInAppropriateFrame(speed, options = {}) {
    if (!uiSettings.osdEnabled) return;
    if (options && typeof options.opId === 'string' && options.opId) {
      if (options.opId === lastHandledOsdOpId) return;
      lastHandledOsdOpId = options.opId;
    }
    const fsEl = getDeepFullscreenElement();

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
    CornerIndicator.update(true);
  };

  function broadcastScrollToChildFrames() {
    if (window !== window.top) return;
    try {
      const count = window.frames ? window.frames.length : 0;
      for (let i = 0; i < count; i++) {
        try {
          window.frames[i].postMessage({ __tvsParentScrolled: true }, '*');
        } catch (_) {}
      }
    } catch (_) {}
  }

  const onViewportLayoutChange = () => {
    pendingImmediateReposition = true;
    if (layoutRafId !== null) return;
    layoutRafId = requestAnimationFrame(() => {
      layoutRafId = null;
      const imm = pendingImmediateReposition;
      pendingImmediateReposition = false;
      broadcastScrollToChildFrames();
      if (uiSettings.cornerIndicatorEnabled) {
        CornerIndicator.reposition({ immediate: imm });
      }
    });
  };
  const onDocumentPointerLeave = () => {
    if (uiSettings.cornerIndicatorEnabled) {
      CornerIndicator.notifyPointerLeftVideo();
    }
  };

  function broadcastScrollToChildFrames() {
    if (window !== window.top) return;
    try {
      const count = window.frames ? window.frames.length : 0;
      for (let i = 0; i < count; i++) {
        try {
          window.frames[i].postMessage({ __tvsParentScrolled: true }, '*');
        } catch (_) {}
      }
    } catch (_) {}
  }

  const onViewportLayoutChange = () => {
    pendingImmediateReposition = true;
    if (layoutRafId !== null) return;
    layoutRafId = requestAnimationFrame(() => {
      layoutRafId = null;
      const imm = pendingImmediateReposition;
      pendingImmediateReposition = false;
      broadcastScrollToChildFrames();
      if (uiSettings.cornerIndicatorEnabled) {
        CornerIndicator.reposition({ immediate: imm });
      }
    });
  };
  window.addEventListener('resize', onViewportLayoutChange, { passive: true });
  document.addEventListener('scroll', onViewportLayoutChange, { capture: true, passive: true });

  const onDocumentPointerLeave = () => {
    if (uiSettings.cornerIndicatorEnabled) {
      CornerIndicator.notifyPointerLeftVideo();
    }
  };
  document.addEventListener('pointerleave', onDocumentPointerLeave, { passive: true });
  document.addEventListener('mouseleave', onDocumentPointerLeave, { passive: true });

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

  function syncMainWorld(speed, restoreRate = null) {
    const root = document.documentElement;
    if (!root) return;
    try {
      const attrVal =
        speed === null
          ? (typeof restoreRate === 'number' && Number.isFinite(restoreRate) && restoreRate > 0
              ? `reset:${restoreRate}`
              : 'reset')
          : String(speed);
      root.setAttribute('data-tab-video-speed', attrVal);
      document.dispatchEvent(new Event('__tabVideoSpeedSync'));
      root.removeAttribute('data-tab-video-speed');
    } catch (_) {}
  }

  function applySpeedInIsolatedWorld(forceFullScan = false) {
    if (activeSpeed === null) return 0;
    const mediaList = getTrackedMediaList(forceFullScan);
    let videoCount = 0;
    for (const m of mediaList) {
      applySpeedToMediaElement(m, activeSpeed);
      if (isVideoElement(m)) {
        videoCount++;
      }
    }
    return videoCount || mediaList.length;
  }

  function scheduleDynamicPlayerRefresh(delay = 180) {
    if (document.hidden || mutationRefreshTimer) return;
    mutationRefreshTimer = setTimeout(() => {
      mutationRefreshTimer = null;
      if (document.hidden) return;
      updateInPlayerRemaining(true);
      CornerIndicator.update(true);
    }, delay);
  }

  // مراقبة ظهور/سكون الماوس فوق الفيديو لالتقاط أشرطة التحكم الكسولة وتحديث Auto-Dodge عند ظهور/اختفاء الأزرار والعناوين
  const onPlayerPointerActivity = (e) => {
    if (document.hidden || knownMediaElements.size === 0) return;
    if (e.type === 'pointerdown') {
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
      for (const node of path) {
        if (isVideoElement(node)) {
          markMediaInteracted(node);
          break;
        }
      }
    }

    const now = Date.now();
    if (now - lastPointerProbeAt < 220) return;
    lastPointerProbeAt = now;

    const active = pickActiveMedia();
    if (!active || !isVideoElement(active)) return;
    const { rect, visible } = getVisibleMetrics(active);
    if (!visible || !rect) return;

    const nearVideo =
      e.clientX >= rect.left - 32 &&
      e.clientX <= rect.right + 32 &&
      e.clientY >= rect.top - 32 &&
      e.clientY <= rect.bottom + 56;
    if (!nearVideo) {
      if (uiSettings.cornerIndicatorEnabled && CornerIndicator.isDodged()) {
        CornerIndicator.notifyPointerLeftVideo();
      }
      return;
    }

    if (e.type === 'pointerdown') {
      markMediaInteracted(active);
    }

    if (uiSettings.ytInPlayerRemaining) {
      const cached = playerTimeCache.get(active);
      if (!cached || !cached.badge || !cached.badge.isConnected) {
        updateInPlayerRemaining(true);
      }
    }

    if (uiSettings.cornerIndicatorEnabled) {
      CornerIndicator.notifyPointerOverVideo();
      CornerIndicator.reposition({ immediate: false });
      clearTimeout(pointerIdleDodgeTimer1);
      clearTimeout(pointerIdleDodgeTimer2);
      pointerIdleDodgeTimer1 = setTimeout(
        () => CornerIndicator.reposition({ immediate: true }),
        2100
      );
      pointerIdleDodgeTimer2 = setTimeout(
        () => CornerIndicator.reposition({ immediate: true }),
        3300
      );
    }
  };

  // مراقبة جميع عناصر video وأشرطة التحكم التي تُحمّل أو يُعاد بناؤها ديناميكياً (SPA / AJAX / Shadow DOM)
  const mutationObserver = new MutationObserver((mutations) => {
    if (isSelfMutatingDom) return;
    let sawRelevantDomChange = false;
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (isOurInjectedNode(node)) continue;
        if (isVideoOrMedia(node)) {
          registerKnownMedia(node);
          sawRelevantDomChange = true;
          if (activeSpeed !== null) {
            applySpeedToMediaElement(node, activeSpeed);
          }
        } else if (node && node.nodeType === Node.ELEMENT_NODE) {
          if (node.closest && node.closest(`[${REMAINING_BADGE_ATTR}]`)) continue;
          sawRelevantDomChange = true;
          const shadow = getOpenOrClosedShadow(node);
          if (shadow) {
            observeShadowRoot(shadow);
          }
          const nestedMedia = findAllMediaInFrame(node);
          if (activeSpeed !== null) {
            for (const m of nestedMedia) {
              applySpeedToMediaElement(m, activeSpeed);
            }
          }
        }
      }
      if (!sawRelevantDomChange && mutation.removedNodes && mutation.removedNodes.length > 0) {
        for (const rNode of mutation.removedNodes) {
          if (rNode && rNode.nodeType === Node.ELEMENT_NODE && isOurInjectedNode(rNode)) {
            sawRelevantDomChange = true;
            break;
          }
        }
      }
    }

    if (sawRelevantDomChange && (uiSettings.ytInPlayerRemaining || uiSettings.cornerIndicatorEnabled)) {
      scheduleDynamicPlayerRefresh(120);
    }
  });

  function observeShadowRoot(root) {
    if (!isMounted || siteExcluded || !root || observedRoots.has(root)) return;
    try {
      mutationObserver.observe(root, { childList: true, subtree: true });
      observedRoots.add(root);
      if (root !== document) {
        observedRootRefs.add(typeof WeakRef === 'function' ? new WeakRef(root) : root);
      }
    } catch (_) {}
  }

  // التقاط أحداث تشغيل وتحميل الفيديوهات المحمّلة لاحقاً وتحديث عداد الوقت المتبقي
  const onMediaLifecycleCapture = (e) => {
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
    let touchedVideo = null;
    for (const node of path) {
      if (isVideoOrMedia(node)) {
        registerKnownMedia(node);
        if (
          e.type === 'play' ||
          e.type === 'playing' ||
          e.type === 'seeking' ||
          e.type === 'volumechange' ||
          e.type === 'ratechange'
        ) {
          markMediaInteracted(node);
        }
        if (activeSpeed !== null && !boostActive) {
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

    if (document.hidden) return;

    if (e.type === 'timeupdate') {
      if (touchedVideo && touchedVideo.paused) return;
      updateInPlayerRemaining(false);
      CornerIndicator.update(false);
    } else if (
      e.type === 'ratechange' ||
      e.type === 'loadedmetadata' ||
      e.type === 'durationchange' ||
      e.type === 'playing' ||
      e.type === 'pause' ||
      e.type === 'seeking' ||
      e.type === 'emptied'
    ) {
      updateInPlayerRemaining(true);
      CornerIndicator.update(true);
    }
  };

  const MEDIA_LIFECYCLE_EVENTS = [
    'loadedmetadata',
    'loadeddata',
    'canplay',
    'play',
    'playing',
    'pause',
    'seeking',
    'volumechange',
    'emptied',
    'timeupdate',
    'ratechange',
    'durationchange'
  ];

  function startEnforceLoop() {
    if (enforceTimer || siteExcluded) return;
    enforceTimer = setInterval(() => {
      if (activeSpeed === null || document.hidden || boostActive) return;
      for (const m of Array.from(knownMediaElements)) {
        if (!m || !m.isConnected) {
          knownMediaElements.delete(m);
          continue;
        }
        if (m.paused && Math.abs((m.playbackRate || 1) - activeSpeed) <= 0.01) {
          continue;
        }
        applySpeedToMediaElement(m, activeSpeed);
      }
    }, 450);
  }

  function stopEnforceLoop() {
    if (enforceTimer) {
      clearInterval(enforceTimer);
      enforceTimer = null;
    }
  }

  function getCurrentRate() {
    if (boostActive) {
      if (activeSpeed !== null) return activeSpeed;
      if (typeof boostPreviousRate === 'number' && Number.isFinite(boostPreviousRate) && boostPreviousRate > 0) {
        return boostPreviousRate;
      }
      return 1;
    }
    const active = pickActiveMedia();
    if (active) {
      return Math.round(active.playbackRate * 100) / 100;
    }
    return 1;
  }

  function setSpeed(speed, silent = false, osdOptions = {}) {
    if (boostActive || boostTimer !== null) {
      cancelOrReleaseHoldBoost();
    }
    invalidatePendingBoostRestore();
    activeSpeed = Math.max(0.25, Math.min(16, Math.round((Number(speed) || 1) * 100) / 100));
    syncMainWorld(activeSpeed);
    const count = applySpeedInIsolatedWorld(true);
    startEnforceLoop();
    updateInPlayerRemaining(true);
    CornerIndicator.update(true);
    if (!silent) {
      pendingSiteAutoToast = false;
      triggerSmartOsdInAppropriateFrame(activeSpeed, osdOptions);
    }
    return { activeSpeed, videoCount: count, currentRate: activeSpeed };
  }

  function resetSpeed(silent = false, osdOptions = {}) {
    if (boostActive || boostTimer !== null) {
      cancelOrReleaseHoldBoost();
    }
    invalidatePendingBoostRestore();
    activeSpeed = null;
    pendingSiteAutoToast = false;
    stopEnforceLoop();
    syncMainWorld(null, 1);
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
    updateInPlayerRemaining(true);
    CornerIndicator.update(true);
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
      removeAllInPlayerBadges();
      CornerIndicator.hide();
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
      updateInPlayerRemaining(true);
      CornerIndicator.update(true);
    }, delay);
  }

  const onYtNavigateFinish = () => {
    ytLastAppliedKey = null;
    scheduleYouTubeChannelCheck(120);
    setTimeout(() => {
      applyYouTubeChannelSpeedIfNeeded(false);
      updateInPlayerRemaining(true);
      CornerIndicator.update(true);
    }, 650);
  };

  let ytChannelObserver = null;
  const onYtDomReady = () => scheduleYouTubeChannelCheck(200);

  function mountYouTubeChannelWatcher() {
    if (!isYouTubeTopFrame()) return;
    window.addEventListener('yt-navigate-finish', onYtNavigateFinish);
    window.addEventListener('yt-page-data-updated', onYtNavigateFinish);
    window.addEventListener('popstate', onYtNavigateFinish);

    if (!ytChannelObserver) {
      ytChannelObserver = new MutationObserver(() => {
        if (getYouTubeVideoId()) {
          scheduleYouTubeChannelCheck(200);
        }
      });
    }
    try {
      ytChannelObserver.observe(document, { childList: true, subtree: true });
    } catch (_) {}

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', onYtDomReady, { once: true });
    } else {
      scheduleYouTubeChannelCheck(200);
    }
  }

  function unmountYouTubeChannelWatcher() {
    if (!isYouTubeTopFrame()) return;
    window.removeEventListener('yt-navigate-finish', onYtNavigateFinish);
    window.removeEventListener('yt-page-data-updated', onYtNavigateFinish);
    window.removeEventListener('popstate', onYtNavigateFinish);
    document.removeEventListener('DOMContentLoaded', onYtDomReady);
    if (ytChannelObserver) {
      ytChannelObserver.disconnect();
    }
    clearTimeout(ytCheckTimer);
  }

  // ===================== التحقق من الحقول النصية والاختصارات + Shift+Wheel =====================
  function isEditableTextElement(el) {
    if (!el || !(el instanceof Element)) return false;

    const tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') {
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

  function isInteractiveWebAppContext() {
    let active = document.activeElement;
    const seen = new Set();
    while (active && !seen.has(active)) {
      seen.add(active);
      const sr = getOpenOrClosedShadow(active);
      if (sr && sr.activeElement && sr.activeElement !== active) {
        active = sr.activeElement;
      } else {
        break;
      }
    }
    if (active) {
      const role = active.getAttribute?.('role');
      if (
        active.isContentEditable ||
        role === 'textbox' ||
        role === 'application' ||
        active.closest?.('.monaco-editor, .CodeMirror, .cm-editor')
      ) {
        return true;
      }
    }
    // Large interactive canvas with no playing video
    const hasPlayingVideo =
      Array.from(document.querySelectorAll('video')).some((v) => !v.paused && !v.ended) ||
      Array.from(knownMediaElements).some((v) => isVideoElement(v) && v.isConnected && !v.paused && !v.ended);
    if (!hasPlayingVideo) {
      const canvases = document.querySelectorAll('canvas');
      for (const c of canvases) {
        const r = c.getBoundingClientRect();
        if (r.width >= window.innerWidth * 0.6 && r.height >= window.innerHeight * 0.5) {
          return true;
        }
      }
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

  // ===================== ميزة التسريع بالضغط المطوّل (Hold-to-Boost) =====================
  const INTERACTIVE_BOOST_SELECTOR =
    'button, a, input, select, textarea, [role="button"], [role="slider"], #__tvs-corner-indicator-host';

  let boostActive = false;
  let hasEngagedBoost = false;
  let boostSource = null; // 'mouse' | 'key' | null
  let boostTimer = null;
  let boostStartX = 0;
  let boostStartY = 0;
  let boostPointerId = null;
  let boostWasPlaying = false;
  let boostPendingKeyVideo = null;
  let boostPreviousRate = null;
  let boostSavedActiveSpeed = undefined;
  let boostSessionId = 0;
  let boostPostReleaseTimer = null;
  let boostRateChangeTarget = null;
  let playbackGuardTimer = null;
  const boostedMediaRates = new WeakMap();
  const boostedMediaSet = new Set();
  let releaseSuppressHandler = null;
  let releaseSuppressTimer = null;

  function clearBoostPostReleaseTimer() {
    if (boostPostReleaseTimer !== null) {
      clearTimeout(boostPostReleaseTimer);
      boostPostReleaseTimer = null;
    }
  }

  function invalidatePendingBoostRestore() {
    boostSessionId++;
    clearBoostPostReleaseTimer();
  }

  const onBoostVideoRateChange = (e) => {
    if (selfTeardownIfOrphaned()) return;
    if (!holdToBoost?.enabled || !boostActive || siteExcluded || siteShortcutsDisabled) return;
    const video = e.currentTarget || boostRateChangeTarget;
    if (!video || !isVideoElement(video)) return;
    const boostRate = holdToBoost.speed;
    if (Math.abs((video.playbackRate || 1) - boostRate) > 0.01) {
      applySpeedToMediaElement(video, boostRate);
    }
  };

  function detachBoostRateChangeListener() {
    if (boostRateChangeTarget) {
      try {
        boostRateChangeTarget.removeEventListener('ratechange', onBoostVideoRateChange);
      } catch (_) {}
      boostRateChangeTarget = null;
    }
  }

  function attachBoostRateChangeListener(video) {
    detachBoostRateChangeListener();
    if (!video || !isVideoElement(video)) return;
    boostRateChangeTarget = video;
    try {
      video.addEventListener('ratechange', onBoostVideoRateChange, { passive: true });
    } catch (_) {}
  }

  function clearPlaybackGuard() {
    if (playbackGuardTimer !== null) {
      clearTimeout(playbackGuardTimer);
      playbackGuardTimer = null;
    }
  }

  function runPlaybackGuard(video, expectedPlaying) {
    clearPlaybackGuard();
    if (!expectedPlaying || !video || !isVideoElement(video)) return;
    const guardPlay = () => {
      if (!video.isConnected || siteExcluded) return;
      if (video.paused && !video.ended) {
        try {
          const p = video.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) {}
      }
    };
    guardPlay();
    playbackGuardTimer = setTimeout(() => {
      playbackGuardTimer = null;
      guardPlay();
    }, 150);
  }

  function clearClickSuppressor() {
    if (releaseSuppressTimer) {
      clearTimeout(releaseSuppressTimer);
      releaseSuppressTimer = null;
    }
    if (releaseSuppressHandler) {
      window.removeEventListener('click', releaseSuppressHandler, { capture: true });
      releaseSuppressHandler = null;
    }
  }

  function isCornerIndicatorEvent(e) {
    if (typeof e.composedPath === 'function') {
      for (const node of e.composedPath()) {
        if (node instanceof Element && node.id === '__tvs-corner-indicator-host') return true;
      }
    }
    return Boolean(e.target instanceof Element && e.target.closest && e.target.closest('#__tvs-corner-indicator-host'));
  }

  function installMouseReleaseSuppressor() {
    clearClickSuppressor();
    releaseSuppressHandler = (ev) => {
      if (isCornerIndicatorEvent(ev)) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
    };
    // Suppress only the trailing click (play/pause toggle), never pointerup/mouseup so YouTube cleans up its own hold state
    window.addEventListener('click', releaseSuppressHandler, { capture: true });
    releaseSuppressTimer = setTimeout(clearClickSuppressor, 300);
  }

  function isInteractiveTargetForBoost(e) {
    if (typeof e.composedPath === 'function') {
      const path = e.composedPath();
      for (const node of path) {
        if (!(node instanceof Element)) continue;
        if (node.matches && node.matches(INTERACTIVE_BOOST_SELECTOR)) return true;
      }
    }
    if (e.target instanceof Element && typeof e.target.closest === 'function') {
      if (e.target.closest(INTERACTIVE_BOOST_SELECTOR)) return true;
    }
    return false;
  }

  function isInputFocusedForBoostKey(e) {
    if (isTypingInTextField(e)) return true;
    const checkEl = (el) => {
      if (!(el instanceof Element)) return false;
      const tag = el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (el instanceof HTMLElement && el.isContentEditable) return true;
      const role = (el.getAttribute('role') || '').toLowerCase();
      if (role === 'textbox' || role === 'searchbox' || role === 'combobox') return true;
      return false;
    };
    if (typeof e.composedPath === 'function') {
      const path = e.composedPath();
      if (path && path.length > 0 && checkEl(path[0])) return true;
    }
    if (checkEl(e.target)) return true;
    let active = document.activeElement;
    const visited = new Set();
    while (active && !visited.has(active)) {
      visited.add(active);
      if (checkEl(active)) return true;
      const sr = getOpenOrClosedShadow(active);
      if (sr && sr.activeElement && sr.activeElement !== active) {
        active = sr.activeElement;
      } else {
        break;
      }
    }
    return false;
  }

  function findTargetVideoForPointer(e) {
    if (typeof e.composedPath === 'function') {
      for (const node of e.composedPath()) {
        if (isVideoElement(node)) return node;
      }
    }
    const mediaList = findAllMediaInFrame(document).filter(isVideoElement);
    let best = null;
    let bestScore = -1;
    for (const v of mediaList) {
      const { rect, area } = getVisibleMetrics(v);
      if (!rect || rect.width <= 0 || rect.height <= 0) continue;
      if (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      ) {
        const isPlaying = !v.paused && !v.ended && v.readyState > 0;
        const score = (isPlaying ? 1e12 : 0) + area;
        if (score > bestScore) {
          bestScore = score;
          best = v;
        }
      }
    }
    return best;
  }

  function captureNormalPreBoostRate(video) {
    if (activeSpeed !== null && Number.isFinite(activeSpeed) && activeSpeed > 0) {
      return activeSpeed;
    }
    const vRate = video && Number.isFinite(video.playbackRate) && video.playbackRate > 0 ? video.playbackRate : 1;
    if (Math.abs(vRate - holdToBoost.speed) <= 0.01) {
      return 1;
    }
    return Math.round(vRate * 100) / 100;
  }

  function engageHoldBoost(source, targetVideo) {
    boostTimer = null;
    if (selfTeardownIfOrphaned()) return;
    if (!holdToBoost?.enabled) return;
    if (boostActive || siteExcluded || siteShortcutsDisabled) return;
    const video = targetVideo && isVideoElement(targetVideo) ? targetVideo : pickActiveMedia();
    if (!video || !isVideoElement(video)) return;

    invalidatePendingBoostRestore();
    if (boostPreviousRate === null) {
      boostPreviousRate = captureNormalPreBoostRate(video);
    }
    if (!boostedMediaRates.has(video)) {
      boostedMediaRates.set(video, boostPreviousRate);
    }
    boostedMediaSet.add(video);
    if (boostSavedActiveSpeed === undefined) {
      boostSavedActiveSpeed = activeSpeed;
    }
    boostActive = true;
    hasEngagedBoost = true;
    boostSource = source;

    const boostRate = holdToBoost.speed;
    attachBoostRateChangeListener(video);
    syncMainWorld(boostRate);
    applySpeedToMediaElement(video, boostRate);
    if (source === 'mouse') {
      runPlaybackGuard(video, boostWasPlaying);
    }
    SmartOSD.show(boostRate, { media: video, label: 'تسريع مؤقت', duration: 900 });
  }

  function endBoost(showOsd = true) {
    if (boostTimer !== null) {
      clearTimeout(boostTimer);
      boostTimer = null;
    }
    boostPointerId = null;
    boostPendingKeyVideo = null;
    if (!boostActive) {
      boostPreviousRate = null;
      boostSavedActiveSpeed = undefined;
      return;
    }

    const wasMouseBoost = boostSource === 'mouse';
    const shouldKeepPlaying = wasMouseBoost && boostWasPlaying;
    const savedPreviousRate = boostPreviousRate;
    const savedActive = boostSavedActiveSpeed;

    // Clear active state & detach ratechange lock BEFORE restoring speed
    boostWasPlaying = false;
    boostActive = false;
    boostSource = null;
    boostPreviousRate = null;
    boostSavedActiveSpeed = undefined;
    detachBoostRateChangeListener();

    const fallbackPrevious =
      typeof savedPreviousRate === 'number' && Number.isFinite(savedPreviousRate) && savedPreviousRate > 0
        ? savedPreviousRate
        : 1;
    const mainRestoreTarget = activeSpeed !== null ? activeSpeed : (savedActive !== undefined ? savedActive : null);
    syncMainWorld(mainRestoreTarget, mainRestoreTarget === null ? fallbackPrevious : null);

    let lastRestoredRate = activeSpeed !== null ? activeSpeed : fallbackPrevious;
    let lastMedia = null;
    const restoreBatch = [];
    for (const m of boostedMediaSet) {
      const prevRate = boostedMediaRates.get(m);
      const restoreTo =
        activeSpeed !== null
          ? activeSpeed
          : typeof prevRate === 'number' && Number.isFinite(prevRate) && prevRate > 0
            ? prevRate
            : fallbackPrevious;
      lastRestoredRate = restoreTo;
      lastMedia = m;
      restoreBatch.push({ media: m, rate: restoreTo });
      try {
        m.defaultPlaybackRate = restoreTo;
        m.playbackRate = restoreTo;
      } catch (_) {}
      boostedMediaRates.delete(m);
    }
    boostedMediaSet.clear();

    if (shouldKeepPlaying && lastMedia) {
      runPlaybackGuard(lastMedia, true);
    }

    const releasedSession = ++boostSessionId;
    clearBoostPostReleaseTimer();
    if (restoreBatch.length > 0) {
      boostPostReleaseTimer = setTimeout(() => {
        boostPostReleaseTimer = null;
        if (boostSessionId !== releasedSession || boostActive || siteExcluded) return;
        syncMainWorld(mainRestoreTarget, mainRestoreTarget === null ? fallbackPrevious : null);
        for (const item of restoreBatch) {
          const m = item.media;
          if (!m || !m.isConnected) continue;
          try {
            if (Math.abs((m.playbackRate || 1) - item.rate) > 0.01) {
              m.defaultPlaybackRate = item.rate;
              m.playbackRate = item.rate;
            }
          } catch (_) {}
        }
      }, 50);
    }

    if (showOsd && !siteExcluded) {
      SmartOSD.show(lastRestoredRate, { media: lastMedia || undefined, duration: 700 });
    }
  }

  function releaseHoldBoost(showOsd = true) {
    endBoost(showOsd);
  }

  function cancelOrReleaseHoldBoost() {
    if (boostTimer !== null) {
      clearTimeout(boostTimer);
      boostTimer = null;
    }
    boostPointerId = null;
    boostPendingKeyVideo = null;
    boostWasPlaying = false;
    clearPlaybackGuard();
    if (boostActive) {
      endBoost(false);
    } else {
      detachBoostRateChangeListener();
      boostPreviousRate = null;
      boostSavedActiveSpeed = undefined;
    }
  }

  function forceDisableAndRestoreBoost(previousBoostSpeed) {
    const wasActive = boostActive;
    hasEngagedBoost = false;
    endBoost(false);
    clearPlaybackGuard();
    detachBoostRateChangeListener();
    // Always sync MAIN world back to normal activeSpeed (clears any stale forcedSpeed in page-hook.js)
    const targetRate = activeSpeed !== null ? activeSpeed : 1;
    syncMainWorld(activeSpeed, activeSpeed === null ? 1 : null);
    if (!wasActive && !siteExcluded) {
      const staleRate = Number.isFinite(previousBoostSpeed) ? previousBoostSpeed : holdToBoost.speed;
      for (const m of getTrackedMediaList(false)) {
        if (!m || !m.isConnected) continue;
        try {
          if (
            activeSpeed !== null
              ? Math.abs((m.playbackRate || 1) - activeSpeed) > 0.01
              : Math.abs((m.playbackRate || 1) - staleRate) <= 0.01 && Math.abs(staleRate - 1) > 0.01
          ) {
            m.defaultPlaybackRate = targetRate;
            m.playbackRate = targetRate;
          }
        } catch (_) {}
      }
    }
  }

  const onBoostPointerDown = (e) => {
    if (selfTeardownIfOrphaned()) return;
    if (!holdToBoost?.enabled) return;
    if (siteExcluded || siteShortcutsDisabled) return;
    if (holdToBoost.triggerMode !== 'mouse' && holdToBoost.triggerMode !== 'both') return;
    if (e.button !== 0 || e.isPrimary === false) return;
    if (boostActive || boostTimer !== null) return;
    if (isInteractiveTargetForBoost(e)) return;

    const targetVideo = findTargetVideoForPointer(e);
    if (!targetVideo) return;

    boostStartX = e.clientX;
    boostStartY = e.clientY;
    boostPointerId = e.pointerId;
    boostWasPlaying = !targetVideo.paused && !targetVideo.ended;
    boostPreviousRate = captureNormalPreBoostRate(targetVideo);
    boostSavedActiveSpeed = activeSpeed;
    boostTimer = setTimeout(() => {
      boostTimer = null;
      if (selfTeardownIfOrphaned() || !holdToBoost?.enabled || siteExcluded || siteShortcutsDisabled) return;
      engageHoldBoost('mouse', targetVideo);
    }, holdToBoost.holdDelayMs);
  };

  const onBoostPointerMove = (e) => {
    if (boostActive && boostSource === 'mouse') {
      if (typeof e.buttons === 'number' && (e.buttons & 1) === 0) {
        endBoost(true);
      }
      return;
    }
    if (boostTimer === null) return;
    if (typeof e.buttons === 'number' && (e.buttons & 1) === 0) {
      cancelOrReleaseHoldBoost();
      return;
    }
    if (boostPointerId !== null && e.pointerId !== boostPointerId) return;
    const dist = Math.hypot(e.clientX - boostStartX, e.clientY - boostStartY);
    if (dist > 10) {
      cancelOrReleaseHoldBoost();
    }
  };

  const onBoostPointerUp = (e) => {
    if (boostPointerId !== null && e.pointerId !== boostPointerId && !boostActive) return;
    if (boostTimer !== null) {
      clearTimeout(boostTimer);
      boostTimer = null;
      boostPointerId = null;
      boostWasPlaying = false;
      boostPreviousRate = null;
      boostSavedActiveSpeed = undefined;
    }
    if (boostActive && boostSource === 'mouse') {
      installMouseReleaseSuppressor();
      endBoost(true);
    }
  };

  const onBoostMouseUp = (e) => {
    if (e.button !== 0 && !boostActive) return;
    if (boostTimer !== null) {
      clearTimeout(boostTimer);
      boostTimer = null;
      boostPointerId = null;
      boostWasPlaying = false;
      boostPreviousRate = null;
      boostSavedActiveSpeed = undefined;
    }
    if (boostActive && boostSource === 'mouse') {
      installMouseReleaseSuppressor();
      endBoost(true);
    }
  };

  const onBoostPointerCancel = () => {
    if (boostActive && boostSource === 'mouse') {
      endBoost(false);
    } else if (boostTimer !== null) {
      cancelOrReleaseHoldBoost();
    }
  };

  const onBoostInterrupt = () => {
    if (boostActive || boostTimer !== null) {
      cancelOrReleaseHoldBoost();
    }
  };

  const onBoostKeyDown = (e) => {
    if (selfTeardownIfOrphaned()) return;
    if (!holdToBoost?.enabled) return;
    if (siteExcluded || siteShortcutsDisabled) return;
    if (holdToBoost.triggerMode !== 'key' && holdToBoost.triggerMode !== 'both') return;
    if (e.code !== holdToBoost.boostKey) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (isInputFocusedForBoostKey(e)) return;
    if (autoConflictGuardEnabled && !siteForceAllowShortcuts && isInteractiveWebAppContext()) return;

    const targetVideo = pickActiveMedia();
    if (!targetVideo || !isVideoElement(targetVideo)) return;

    e.preventDefault();
    e.stopImmediatePropagation();

    if (e.repeat || boostActive || boostTimer !== null) {
      return;
    }

    boostPendingKeyVideo = targetVideo;
    boostPreviousRate = captureNormalPreBoostRate(targetVideo);
    boostSavedActiveSpeed = activeSpeed;
    boostTimer = setTimeout(() => {
      boostTimer = null;
      const v = boostPendingKeyVideo;
      boostPendingKeyVideo = null;
      if (selfTeardownIfOrphaned() || !holdToBoost?.enabled || siteExcluded || siteShortcutsDisabled) return;
      engageHoldBoost('key', v);
    }, holdToBoost.holdDelayMs);
  };

  const onBoostKeyPress = (e) => {
    if (selfTeardownIfOrphaned()) return;
    if (!holdToBoost?.enabled) return;
    if (siteExcluded || siteShortcutsDisabled) return;
    if (holdToBoost.triggerMode !== 'key' && holdToBoost.triggerMode !== 'both') return;
    if (e.code !== holdToBoost.boostKey) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (isInputFocusedForBoostKey(e)) return;
    if (autoConflictGuardEnabled && !siteForceAllowShortcuts && isInteractiveWebAppContext()) return;
    if (!boostActive && boostTimer === null) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  const onBoostKeyUp = (e) => {
    if (e.code !== holdToBoost.boostKey) return;
    if (boostActive && boostSource === 'key') {
      e.preventDefault();
      e.stopImmediatePropagation();
      releaseHoldBoost(true);
      return;
    }
    if (boostTimer !== null) {
      clearTimeout(boostTimer);
      boostTimer = null;
      const tappedVideo = boostPendingKeyVideo || pickActiveMedia();
      boostPendingKeyVideo = null;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (holdToBoost.boostKey === 'Space' && tappedVideo && isVideoElement(tappedVideo)) {
        try {
          if (tappedVideo.paused) {
            const p = tappedVideo.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } else {
            tappedVideo.pause();
          }
        } catch (_) {}
      }
    }
  };

  const onWheelCapture = (e) => {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return;
    if (siteExcluded || !uiSettings.shiftWheelSpeed) return;
    if (!e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
    if (isTypingInTextField(e)) return;

    const hoveredVideo = findHoveredVideoForWheel(e);
    if (!hoveredVideo) return;
    markMediaInteracted(hoveredVideo);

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
    cancelOrReleaseHoldBoost();
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      rightAltPressed = false;
      cancelOrReleaseHoldBoost();
    } else if (!siteExcluded) {
      if (activeSpeed !== null) {
        applySpeedInIsolatedWorld(false);
      }
      updateInPlayerRemaining(true);
      CornerIndicator.update(true);
    }
  };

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

  let lastHandledShortcutCode = null;

  function persistAutoConflictForCurrentHost() {
    const host = topTabHost || frameHost;
    if (!host) return;
    const currentObj = siteRules && typeof siteRules === 'object' ? siteRules : {};
    const existing = currentObj[host] && typeof currentObj[host] === 'object' ? { ...currentObj[host] } : {};
    if (existing.forceAllowShortcuts === true || existing.autoConflict === true) return;

    existing.autoConflict = true;
    siteRules = { ...currentObj, [host]: existing };
    reconcileSiteRulesState();

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      try {
        chrome.storage.sync.get(SITE_RULES_KEY, (data) => {
          if (chrome.runtime && chrome.runtime.lastError) return;
          const allRules =
            data && data[SITE_RULES_KEY] && typeof data[SITE_RULES_KEY] === 'object'
              ? { ...data[SITE_RULES_KEY] }
              : {};
          const hostRule =
            allRules[host] && typeof allRules[host] === 'object' ? { ...allRules[host] } : {};
          if (hostRule.forceAllowShortcuts === true) return;
          hostRule.autoConflict = true;
          allRules[host] = hostRule;
          chrome.storage.sync.set({ [SITE_RULES_KEY]: allRules });
        });
      } catch (_) {}
    }
  }

  async function saveManualBookmarkFromShortcut(video) {
    if (!video || typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    const time = Math.max(0, Math.floor(video.currentTime || 0));
    const resolvedUrl = await resolveTopTabUrlFast(45);
    const urlKey = normalizeVideoUrl(resolvedUrl || window.location.href);
    if (!urlKey) return;

    try {
      chrome.storage.local.get(VIDEO_BOOKMARKS_KEY, (data) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        const map =
          data && data[VIDEO_BOOKMARKS_KEY] && typeof data[VIDEO_BOOKMARKS_KEY] === 'object' && !Array.isArray(data[VIDEO_BOOKMARKS_KEY])
            ? { ...data[VIDEO_BOOKMARKS_KEY] }
            : {};
        const list = Array.isArray(map[urlKey]) ? [...map[urlKey]] : [];
        let id = Date.now().toString(36);
        if (list.some((item) => item && item.id === id)) {
          id = `${id}_${Math.random().toString(36).slice(2, 5)}`;
        }
        const label = formatTimestamp(time);
        list.push({
          id,
          time,
          label,
          note: '',
          createdAt: Date.now()
        });
        list.sort((a, b) => (a.time || 0) - (b.time || 0));
        map[urlKey] = list;
        chrome.storage.local.set({ [VIDEO_BOOKMARKS_KEY]: map }, () => {
          if (chrome.runtime && chrome.runtime.lastError) return;
          SmartOSD.showNotice(`🔖 تم حفظ ${label}`, {
            media: video,
            duration: 1800
          });
        });
      });
    } catch (_) {}
  }

  const onShortcutKeyDown = (e) => {
    lastHandledShortcutCode = null;
    if (siteExcluded || siteShortcutsDisabled) return;
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) {
      return;
    }

    // Manual Bookmark Shortcut: Alt + B
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyB') {
      if (isTypingInTextField(e)) return;
      if (autoConflictGuardEnabled && !siteForceAllowShortcuts && isInteractiveWebAppContext()) return;
      if (e.repeat || e.defaultPrevented) return;
      const active = pickActiveMedia();
      const video = active && isVideoElement(active) ? active : null;
      if (!video) return;
      e.preventDefault();
      lastHandledShortcutCode = e.code;
      saveManualBookmarkFromShortcut(video);
      return;
    }

    if (!isMatchingShortcutEvent(e)) return;
    if (isTypingInTextField(e)) return;

    // Layer B: Interactive Web-App Heuristics (transient, never persisted)
    if (autoConflictGuardEnabled && !siteForceAllowShortcuts && isInteractiveWebAppContext()) {
      return;
    }

    // Layer C: Live e.defaultPrevented Conflict Detection (runs in bubble phase after page listeners)
    if (autoConflictGuardEnabled && !siteForceAllowShortcuts && e.isTrusted && e.defaultPrevented) {
      persistAutoConflictForCurrentHost();
      SmartOSD.showNotice('تم اكتشاف تعارض اختصارات — تم استثناء الاختصارات تلقائياً لهذا الموقع', {
        duration: 2800
      });
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    lastHandledShortcutCode = e.code;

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

  const onKeySuppressBubble = (e) => {
    if (siteExcluded || siteShortcutsDisabled) return;
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) {
      return;
    }
    if (!lastHandledShortcutCode || e.code !== lastHandledShortcutCode) return;
    if (isTypingInTextField(e)) return;
    if (e.type === 'keyup') {
      lastHandledShortcutCode = null;
    }
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  };

  function requestInitFrame() {
    if (siteExcluded || hasInitializedFrame) return;
    hasInitializedFrame = true;
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
        chrome.runtime.sendMessage({ type: 'INIT_FRAME' }, (res) => {
          if (chrome.runtime.lastError || siteExcluded) return;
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
  }

  function mountHoldToBoostListeners() {
    if (isBoostMounted) return;
    isBoostMounted = true;
    window.addEventListener('pointerdown', onBoostPointerDown, { capture: true });
    window.addEventListener('pointermove', onBoostPointerMove, { capture: true });
    window.addEventListener('pointerup', onBoostPointerUp, { capture: true });
    window.addEventListener('pointercancel', onBoostPointerCancel, { capture: true });
    window.addEventListener('mouseup', onBoostMouseUp, { capture: true });
    window.addEventListener('contextmenu', onBoostInterrupt, { capture: true });
    window.addEventListener('dragstart', onBoostInterrupt, { capture: true });
    window.addEventListener('keydown', onBoostKeyDown, { capture: true });
    window.addEventListener('keypress', onBoostKeyPress, { capture: true });
    window.addEventListener('keyup', onBoostKeyUp, { capture: true });
  }

  function unmountHoldToBoostListeners() {
    if (!isBoostMounted) return;
    isBoostMounted = false;
    window.removeEventListener('pointerdown', onBoostPointerDown, { capture: true });
    window.removeEventListener('pointermove', onBoostPointerMove, { capture: true });
    window.removeEventListener('pointerup', onBoostPointerUp, { capture: true });
    window.removeEventListener('pointercancel', onBoostPointerCancel, { capture: true });
    window.removeEventListener('mouseup', onBoostMouseUp, { capture: true });
    window.removeEventListener('contextmenu', onBoostInterrupt, { capture: true });
    window.removeEventListener('dragstart', onBoostInterrupt, { capture: true });
    window.removeEventListener('keydown', onBoostKeyDown, { capture: true });
    window.removeEventListener('keypress', onBoostKeyPress, { capture: true });
    window.removeEventListener('keyup', onBoostKeyUp, { capture: true });
  }

  function reconcileHoldToBoostListeners() {
    if (isMounted && !siteExcluded && !siteShortcutsDisabled && holdToBoost?.enabled === true) {
      mountHoldToBoostListeners();
    } else {
      unmountHoldToBoostListeners();
    }
  }

  function mountFeatures() {
    if (isMounted || siteExcluded) return;
    isMounted = true;
    window.addEventListener('message', onCrossFrameMessage);
    window.addEventListener('pagehide', onFramePageHide);
    document.addEventListener('fullscreenchange', onFullscreenChange, true);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange, true);
    window.addEventListener('resize', onViewportLayoutChange, { passive: true });
    document.addEventListener('scroll', onViewportLayoutChange, { capture: true, passive: true });
    document.addEventListener('pointerleave', onDocumentPointerLeave, { passive: true });
    document.addEventListener('mouseleave', onDocumentPointerLeave, { passive: true });
    window.addEventListener('pointermove', onPlayerPointerActivity, { capture: true, passive: true });
    window.addEventListener('pointerdown', onPlayerPointerActivity, { capture: true, passive: true });
    observeShadowRoot(document);
    MEDIA_LIFECYCLE_EVENTS.forEach((evtName) => {
      window.addEventListener(evtName, onMediaLifecycleCapture, true);
    });
    mountYouTubeChannelWatcher();
    window.addEventListener('wheel', onWheelCapture, { capture: true, passive: false });
    reconcileHoldToBoostListeners();
    window.addEventListener('keydown', onModifierKeyDown, { capture: true });
    window.addEventListener('keyup', onModifierKeyUp, { capture: true });
    window.addEventListener('blur', resetModifierState, { capture: true });
    window.addEventListener('visibilitychange', onVisibilityChange, { capture: true });
    document.addEventListener('visibilitychange', onVisibilityChange, { capture: true });
    window.addEventListener('keydown', onShortcutKeyDown, false);
    window.addEventListener('keypress', onKeySuppressBubble, false);
    window.addEventListener('keyup', onKeySuppressBubble, false);
    getTrackedMediaList(true);
    updateInPlayerRemaining(true);
    CornerIndicator.update(true);
    requestInitFrame();
  }

  function unmountFeatures() {
    if (!isMounted) return;
    isMounted = false;
    hasInitializedFrame = false;
    cancelOrReleaseHoldBoost();
    invalidatePendingBoostRestore();
    detachBoostRateChangeListener();
    clearClickSuppressor();
    stopEnforceLoop();
    clearTimeout(topDeferTimer);
    clearTimeout(mutationRefreshTimer);
    clearTimeout(pointerIdleDodgeTimer1);
    clearTimeout(pointerIdleDodgeTimer2);
    if (layoutRafId !== null) {
      cancelAnimationFrame(layoutRafId);
      layoutRafId = null;
    }
    if (badgeTextRafId !== null) {
      cancelAnimationFrame(badgeTextRafId);
      badgeTextRafId = null;
    }
    pendingBadgeWrite = null;
    mutationObserver.disconnect();
    observedRoots = new WeakSet();
    disarmBadgeGuard(true);
    unmountYouTubeChannelWatcher();
    SmartOSD.destroy();
    CornerIndicator.destroy();
    removeAllInPlayerBadges();
    window.removeEventListener('message', onCrossFrameMessage);
    window.removeEventListener('pagehide', onFramePageHide);
    document.removeEventListener('fullscreenchange', onFullscreenChange, true);
    document.removeEventListener('webkitfullscreenchange', onFullscreenChange, true);
    window.removeEventListener('resize', onViewportLayoutChange);
    document.removeEventListener('scroll', onViewportLayoutChange, { capture: true });
    document.removeEventListener('pointerleave', onDocumentPointerLeave);
    document.removeEventListener('mouseleave', onDocumentPointerLeave);
    window.removeEventListener('pointermove', onPlayerPointerActivity, { capture: true });
    window.removeEventListener('pointerdown', onPlayerPointerActivity, { capture: true });
    MEDIA_LIFECYCLE_EVENTS.forEach((evtName) => {
      window.removeEventListener(evtName, onMediaLifecycleCapture, true);
    });
    window.removeEventListener('wheel', onWheelCapture, { capture: true });
    unmountHoldToBoostListeners();
    window.removeEventListener('keydown', onModifierKeyDown, { capture: true });
    window.removeEventListener('keyup', onModifierKeyUp, { capture: true });
    window.removeEventListener('blur', resetModifierState, { capture: true });
    window.removeEventListener('visibilitychange', onVisibilityChange, { capture: true });
    document.removeEventListener('visibilitychange', onVisibilityChange, { capture: true });
    window.removeEventListener('keydown', onShortcutKeyDown, false);
    window.removeEventListener('keypress', onKeySuppressBubble, false);
    window.removeEventListener('keyup', onKeySuppressBubble, false);
  }

  function reconcileSiteRulesState() {
    if (!hasBootstrappedStorage) return;
    const wasExcluded = siteExcluded;
    const { excluded, disableShortcuts, forceAllowShortcuts } = evaluateSiteRules();
    siteExcluded = excluded;
    siteShortcutsDisabled = disableShortcuts;
    siteForceAllowShortcuts = Boolean(forceAllowShortcuts);
    if (siteExcluded || siteShortcutsDisabled) {
      if (boostActive || boostTimer !== null || hasEngagedBoost) {
        forceDisableAndRestoreBoost(holdToBoost && holdToBoost.speed);
      } else {
        cancelOrReleaseHoldBoost();
      }
    }
    if (siteExcluded) {
      if (activeSpeed !== null) {
        resetSpeed(true);
      }
      unmountFeatures();
    } else {
      if (wasExcluded) {
        ytLastAppliedKey = null;
      }
      mountFeatures();
      reconcileHoldToBoostListeners();
    }
  }

  const onRuntimeMessage = (msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return;
    if (msg.type === 'APPLY_TAB_SPEED') {
      if (siteExcluded) {
        sendResponse({ activeSpeed: null, videoCount: 0, currentRate: 1, excluded: true });
        return;
      }
      sendResponse(setSpeed(msg.speed, Boolean(msg.silent), { opId: msg.opId }));
    } else if (msg.type === 'APPLY_TAB_RESET') {
      sendResponse(resetSpeed(Boolean(msg.silent), { opId: msg.opId }));
    } else if (msg.type === 'GET_FRAME_VIDEO_TIME') {
      sendResponse(siteExcluded ? { hasVideo: false } : getVideoTimeInfo());
    } else if (msg.type === 'TVS_GET_VIDEO_TIME') {
      if (siteExcluded) {
        if (window === window.top) {
          sendResponse({ ok: false, hasVideo: false });
        }
        return;
      }
      const active = pickActiveMedia(getTrackedMediaList(true));
      const video = active && isVideoElement(active) ? active : null;
      if (video) {
        const currentTime = Number.isFinite(video.currentTime) ? Math.max(0, video.currentTime) : 0;
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
        sendResponse({
          ok: true,
          time: currentTime,
          duration,
          hasVideo: true
        });
        return;
      }
      if (window === window.top) {
        setTimeout(() => {
          sendResponse({ ok: false, hasVideo: false });
        }, 60);
        return true;
      }
    } else if (msg.type === 'TVS_HOLD_TO_BOOST_UPDATED') {
      const prevSpeed = holdToBoost && holdToBoost.speed;
      holdToBoost = sanitizeHoldToBoost(msg.holdToBoost);
      if (!holdToBoost.enabled) {
        forceDisableAndRestoreBoost(prevSpeed);
      }
      reconcileHoldToBoostListeners();
    } else if (msg.type === 'TVS_SEEK_TO_TIME') {
      if (siteExcluded) {
        if (window === window.top) {
          sendResponse({ ok: false });
        }
        return;
      }
      const reqTime = Number(msg.time);
      if (!Number.isFinite(reqTime) || reqTime < 0) {
        if (window === window.top) {
          sendResponse({ ok: false });
        }
        return;
      }
      const active = pickActiveMedia(getTrackedMediaList(true));
      const video = active && isVideoElement(active) ? active : null;
      if (video) {
        const maxDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : reqTime;
        const clampedTime = Math.max(0, Math.min(reqTime, maxDur));
        try {
          video.currentTime = clampedTime;
        } catch (_) {}
        markMediaInteracted(video);
        updateInPlayerRemaining(true);
        CornerIndicator.update(true);
        SmartOSD.showNotice(`🔖 ${formatTimestamp(clampedTime)}`, {
          media: video,
          duration: 1600
        });
        sendResponse({ ok: true, time: clampedTime });
        return;
      }
      if (window === window.top) {
        setTimeout(() => {
          sendResponse({ ok: false });
        }, 60);
        return true;
      }
    }
  };

  window.__tabVideoSpeedCleanup = () => {
    unmountFeatures();
    unmountHoldToBoostListeners();
    try {
      document.removeEventListener(TEARDOWN_EVENT, onTeardownOldController);
    } catch (_) {}
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      try {
        chrome.storage.onChanged.removeListener(onStorageChanged);
      } catch (_) {}
    }
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      try {
        chrome.runtime.onMessage.removeListener(onRuntimeMessage);
      } catch (_) {}
    }
  };

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(onRuntimeMessage);
  }

  window.__tabVideoSpeedController = {
    setSpeed,
    resetSpeed,
    getStatus,
    getVideoTimeInfo
  };

  // تحميل الإعدادات وقواعد المواقع في طلب واحد ثم تفعيل الإضافة أو الخروج المبكر
  function bootstrap() {
    requestTopTabHost();
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      try {
        chrome.storage.sync.get(
          [UI_SETTINGS_KEY, HOLD_TO_BOOST_KEY, SITE_RULES_KEY, AUTO_CONFLICT_GUARD_KEY],
          (data) => {
            hasBootstrappedStorage = true;
            if (chrome.runtime && chrome.runtime.lastError) {
              reconcileSiteRulesState();
              return;
            }
            const savedUi = data && data[UI_SETTINGS_KEY];
            if (savedUi && typeof savedUi === 'object') {
              uiSettings = { ...DEFAULT_UI_SETTINGS, ...savedUi };
            }
            holdToBoost = sanitizeHoldToBoost(data && data[HOLD_TO_BOOST_KEY]);
            siteRules =
              data && data[SITE_RULES_KEY] && typeof data[SITE_RULES_KEY] === 'object'
                ? data[SITE_RULES_KEY]
                : {};
            autoConflictGuardEnabled =
              data && typeof data[AUTO_CONFLICT_GUARD_KEY] === 'boolean'
                ? data[AUTO_CONFLICT_GUARD_KEY]
                : true;
            reconcileSiteRulesState();
          }
        );
        return;
      } catch (_) {}
    }
    hasBootstrappedStorage = true;
    reconcileSiteRulesState();
  }

  bootstrap();
})();
