(() => {
  const HOOK_VERSION = '2.3.1';
  if (window.__tabVideoSpeedMainHookVersion === HOOK_VERSION) return;
  if (window.__tabVideoSpeedMainHooked && window.__tabSpeedMainControl) {
    window.__tabVideoSpeedMainHookVersion = HOOK_VERSION;
    if (typeof window.__tabVideoSpeedSyncHandler === 'function') {
      document.removeEventListener('__tabVideoSpeedSync', window.__tabVideoSpeedSyncHandler);
    }
    window.__tabVideoSpeedSyncHandler = () => {
      const root = document.documentElement;
      if (!root || !root.hasAttribute('data-tab-video-speed')) return;
      const raw = root.getAttribute('data-tab-video-speed');
      if (!raw || raw === 'reset' || raw.startsWith('reset:')) {
        const explicitRate = raw && raw.startsWith('reset:') ? parseFloat(raw.slice(6)) : null;
        window.__tabSpeedMainControl.resetSpeed(
          typeof explicitRate === 'number' && Number.isFinite(explicitRate) && explicitRate > 0 ? explicitRate : null
        );
      } else {
        const parsed = parseFloat(raw);
        if (!Number.isNaN(parsed)) {
          window.__tabSpeedMainControl.setSpeed(parsed);
        }
      }
    };
    document.addEventListener('__tabVideoSpeedSync', window.__tabVideoSpeedSyncHandler);
    return;
  }
  const alreadyHookedPrototype = false;
  window.__tabVideoSpeedMainHooked = true;
  window.__tabVideoSpeedMainHookVersion = HOOK_VERSION;

  let forcedSpeed = null; // null = غير مفعّل على هذه الصفحة
  const trackedMedia = new Set();
  const shadowRoots = new Set();
  const observedRoots = new WeakSet();

  const nativeRateDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'playbackRate');
  const nativeDefaultRateDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'defaultPlaybackRate');
  const nativePlay = HTMLMediaElement.prototype.play;
  const nativeLoad = HTMLMediaElement.prototype.load;
  const origCreateElement = Document.prototype.createElement;
  const origCreateElementNS = Document.prototype.createElementNS;

  function isMediaElement(node) {
    return Boolean(
      node &&
      (node instanceof HTMLVideoElement ||
        node instanceof HTMLMediaElement ||
        node.tagName === 'VIDEO' ||
        node.tagName === 'AUDIO')
    );
  }

  function setRealRate(media, rate) {
    if (!media || !nativeRateDesc || !nativeRateDesc.set) return;
    try {
      if (Object.prototype.hasOwnProperty.call(media, 'playbackRate')) {
        delete media.playbackRate;
      }
    } catch (_) {}
    try {
      media.preservesPitch = true;
      media.mozPreservesPitch = true;
      media.webkitPreservesPitch = true;
    } catch (_) {}
    try {
      if (nativeDefaultRateDesc && nativeDefaultRateDesc.set) {
        nativeDefaultRateDesc.set.call(media, rate);
      }
      nativeRateDesc.set.call(media, rate);
    } catch (_) {}
  }

  function registerMedia(media) {
    if (!isMediaElement(media)) return;
    trackedMedia.add(media);
    if (forcedSpeed !== null) {
      setRealRate(media, forcedSpeed);
    }
  }

  // اعتراض خاصية playbackRate لمنع مشغلات الكورسات المحمية ويوتيوب من إرجاع السرعة إلى 1x
  if (!alreadyHookedPrototype && nativeRateDesc && nativeRateDesc.get && nativeRateDesc.set) {
    try {
      Object.defineProperty(HTMLMediaElement.prototype, 'playbackRate', {
        configurable: true,
        enumerable: true,
        get() {
          trackedMedia.add(this);
          if (forcedSpeed !== null) {
            return typeof this.__siteExpectedRate === 'number' ? this.__siteExpectedRate : 1;
          }
          return nativeRateDesc.get.call(this);
        },
        set(val) {
          trackedMedia.add(this);
          const numericVal = Number(val) || 1;
          this.__siteExpectedRate = numericVal;
          if (forcedSpeed !== null) {
            nativeRateDesc.set.call(this, forcedSpeed);
          } else {
            nativeRateDesc.set.call(this, numericVal);
          }
        }
      });
    } catch (_) {}
  }

  if (!alreadyHookedPrototype && nativeDefaultRateDesc && nativeDefaultRateDesc.get && nativeDefaultRateDesc.set) {
    try {
      Object.defineProperty(HTMLMediaElement.prototype, 'defaultPlaybackRate', {
        configurable: true,
        enumerable: true,
        get() {
          trackedMedia.add(this);
          if (forcedSpeed !== null) {
            return typeof this.__siteExpectedDefaultRate === 'number' ? this.__siteExpectedDefaultRate : 1;
          }
          return nativeDefaultRateDesc.get.call(this);
        },
        set(val) {
          trackedMedia.add(this);
          const numericVal = Number(val) || 1;
          this.__siteExpectedDefaultRate = numericVal;
          if (forcedSpeed !== null) {
            nativeDefaultRateDesc.set.call(this, forcedSpeed);
          } else {
            nativeDefaultRateDesc.set.call(this, numericVal);
          }
        }
      });
    } catch (_) {}
  }

  // التقاط عناصر video التي تُنشأ برمجياً عبر createElement حتى قبل إضافتها إلى DOM
  if (origCreateElement) {
    Document.prototype.createElement = function (tagName, options) {
      const el = origCreateElement.call(this, tagName, options);
      if (typeof tagName === 'string') {
        const lower = tagName.toLowerCase();
        if (lower === 'video' || lower === 'audio') {
          registerMedia(el);
        }
      }
      return el;
    };
  }

  if (origCreateElementNS) {
    Document.prototype.createElementNS = function (ns, qualifiedName, options) {
      const el = origCreateElementNS.call(this, ns, qualifiedName, options);
      if (isMediaElement(el)) {
        registerMedia(el);
      }
      return el;
    };
  }

  // مراقبة أي عناصر video تُضاف لاحقاً في الصفحة أو داخل Shadow DOM
  const domObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (isMediaElement(node)) {
          registerMedia(node);
        } else if (node && node.nodeType === Node.ELEMENT_NODE) {
          collectAllMedia(node);
        }
      }
    }
  });

  function observeRoot(root) {
    if (!root || observedRoots.has(root)) return;
    try {
      domObserver.observe(root, { childList: true, subtree: true });
      observedRoots.add(root);
    } catch (_) {}
  }

  // التقاط أي Shadow DOM حتى لو كان مغلقاً (mode: 'closed') ومراقبته فوراً
  const origAttachShadow = Element.prototype.attachShadow;
  if (origAttachShadow) {
    Element.prototype.attachShadow = function (init) {
      const sr = origAttachShadow.call(this, init);
      if (sr) {
        shadowRoots.add(sr);
        observeRoot(sr);
      }
      return sr;
    };
  }

  // التقاط أي عنصر فيديو أو صوت لحظة التشغيل أو التحميل
  if (nativePlay) {
    HTMLMediaElement.prototype.play = function (...args) {
      registerMedia(this);
      return nativePlay.apply(this, args);
    };
  }

  if (nativeLoad) {
    HTMLMediaElement.prototype.load = function (...args) {
      trackedMedia.add(this);
      const res = nativeLoad.apply(this, args);
      if (forcedSpeed !== null) {
        setRealRate(this, forcedSpeed);
      }
      return res;
    };
  }

  // كتم حدث ratechange عن سكربتات الحماية أثناء تفعيل التسريع حتى لا تعيد السرعة إلى 1x
  window.addEventListener(
    'ratechange',
    (e) => {
      if (isMediaElement(e.target)) {
        trackedMedia.add(e.target);
      }
      if (forcedSpeed !== null) {
        if (isMediaElement(e.target) && nativeRateDesc && nativeRateDesc.get) {
          const actual = nativeRateDesc.get.call(e.target);
          if (Math.abs(actual - forcedSpeed) > 0.01) {
            setRealRate(e.target, forcedSpeed);
          }
        }
        e.stopImmediatePropagation();
      }
    },
    true
  );

  ['play', 'playing', 'loadedmetadata', 'loadeddata', 'canplay', 'durationchange', 'emptied', 'timeupdate'].forEach(
    (evtName) => {
      window.addEventListener(
        evtName,
        (e) => {
          const path = e.composedPath ? e.composedPath() : [e.target];
          for (const node of path) {
            if (isMediaElement(node)) {
              trackedMedia.add(node);
              if (forcedSpeed !== null && nativeRateDesc && nativeRateDesc.get) {
                const actual = nativeRateDesc.get.call(node);
                if (Math.abs(actual - forcedSpeed) > 0.01) {
                  setRealRate(node, forcedSpeed);
                }
              }
            }
          }
        },
        true
      );
    }
  );

  function collectAllMedia(root, visited = new Set()) {
    if (!root || visited.has(root)) return;
    visited.add(root);

    if (isMediaElement(root)) {
      registerMedia(root);
    }

    if (root.shadowRoot) {
      shadowRoots.add(root.shadowRoot);
      observeRoot(root.shadowRoot);
      collectAllMedia(root.shadowRoot, visited);
    }

    let videos = [];
    try {
      videos = root.querySelectorAll ? root.querySelectorAll('video, audio') : [];
    } catch (_) {}
    for (const v of videos) {
      registerMedia(v);
    }

    let all = [];
    try {
      all = root.querySelectorAll ? root.querySelectorAll('*') : [];
    } catch (_) {}

    for (const el of all) {
      if (isMediaElement(el)) {
        registerMedia(el);
      }
      if (el.shadowRoot) {
        shadowRoots.add(el.shadowRoot);
        observeRoot(el.shadowRoot);
        collectAllMedia(el.shadowRoot, visited);
      }
    }
  }

  function scanEverything() {
    collectAllMedia(document);
    for (const sr of shadowRoots) {
      observeRoot(sr);
      collectAllMedia(sr);
    }
  }

  observeRoot(document);
  scanEverything();

  function applyMainSpeed(speed) {
    forcedSpeed = Math.max(0.25, Math.min(16, Math.round((Number(speed) || 1) * 100) / 100));
    scanEverything();
    let videoCount = 0;
    for (const m of trackedMedia) {
      setRealRate(m, forcedSpeed);
      if (m instanceof HTMLVideoElement || m.tagName === 'VIDEO') {
        videoCount++;
      }
    }
    return { count: videoCount || trackedMedia.size, forcedSpeed };
  }

  function clearMainSpeed(explicitRestoreRate = null) {
    forcedSpeed = null;
    scanEverything();
    const hasExplicit =
      typeof explicitRestoreRate === 'number' && Number.isFinite(explicitRestoreRate) && explicitRestoreRate > 0;
    let videoCount = 0;
    for (const m of trackedMedia) {
      const restore = hasExplicit
        ? Math.max(0.25, Math.min(16, Math.round(explicitRestoreRate * 100) / 100))
        : (typeof m.__siteExpectedRate === 'number' ? m.__siteExpectedRate : 1);
      if (hasExplicit) {
        m.__siteExpectedRate = restore;
        m.__siteExpectedDefaultRate = restore;
      }
      setRealRate(m, restore);
      if (m instanceof HTMLVideoElement || m.tagName === 'VIDEO') {
        videoCount++;
      }
    }
    return { count: videoCount || trackedMedia.size, forcedSpeed: null };
  }

  // جسر مزامنة فوري مع content.js داخل نفس الإطار (بما في ذلك iframes المعزولة وabout:blank)
  if (typeof window.__tabVideoSpeedSyncHandler === 'function') {
    document.removeEventListener('__tabVideoSpeedSync', window.__tabVideoSpeedSyncHandler);
  }
  window.__tabVideoSpeedSyncHandler = () => {
    const root = document.documentElement;
    if (!root || !root.hasAttribute('data-tab-video-speed')) return;
    const raw = root.getAttribute('data-tab-video-speed');
    if (!raw || raw === 'reset' || raw.startsWith('reset:')) {
      const explicitRate = raw && raw.startsWith('reset:') ? parseFloat(raw.slice(6)) : null;
      clearMainSpeed(
        typeof explicitRate === 'number' && Number.isFinite(explicitRate) && explicitRate > 0 ? explicitRate : null
      );
    } else {
      const parsed = parseFloat(raw);
      if (!Number.isNaN(parsed)) {
        applyMainSpeed(parsed);
      }
    }
  };
  document.addEventListener('__tabVideoSpeedSync', window.__tabVideoSpeedSyncHandler);

  window.__tabSpeedMainControl = {
    setSpeed: applyMainSpeed,
    resetSpeed: clearMainSpeed,
    getStatus() {
      scanEverything();
      let currentRate = 1;
      let videoCount = 0;
      for (const m of trackedMedia) {
        if (m instanceof HTMLVideoElement || m.tagName === 'VIDEO') {
          videoCount++;
        }
        if (nativeRateDesc && nativeRateDesc.get && currentRate === 1) {
          currentRate = Math.round(nativeRateDesc.get.call(m) * 100) / 100;
        }
      }
      return {
        count: videoCount || trackedMedia.size,
        activeSpeed: forcedSpeed,
        currentRate
      };
    }
  };
})();
