(() => {
  if (window.__tabVideoSpeedMainHooked) return;
  window.__tabVideoSpeedMainHooked = true;

  let forcedSpeed = null; // null = غير مفعّل على هذه الصفحة
  const trackedMedia = new Set();
  const shadowRoots = new Set();

  const nativeRateDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'playbackRate');
  const nativeDefaultRateDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'defaultPlaybackRate');
  const nativePlay = HTMLMediaElement.prototype.play;
  const nativeLoad = HTMLMediaElement.prototype.load;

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

  // اعتراض خاصية playbackRate لمنع مشغلات الكورسات المحمية (مثل Shaka / VdoCipher / Plyr / Video.js) من إرجاع السرعة إلى 1x
  if (nativeRateDesc && nativeRateDesc.get && nativeRateDesc.set) {
    try {
      Object.defineProperty(HTMLMediaElement.prototype, 'playbackRate', {
        configurable: true,
        enumerable: true,
        get() {
          trackedMedia.add(this);
          if (forcedSpeed !== null) {
            // إرجاع السرعة التي يتوقعها الموقع حتى لا يكتشف التغيير أو يعيد ضبط المشغل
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

  if (nativeDefaultRateDesc && nativeDefaultRateDesc.get && nativeDefaultRateDesc.set) {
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

  // التقاط أي Shadow DOM حتى لو كان مغلقاً (mode: 'closed')
  const origAttachShadow = Element.prototype.attachShadow;
  if (origAttachShadow) {
    Element.prototype.attachShadow = function (init) {
      const sr = origAttachShadow.call(this, init);
      if (sr) shadowRoots.add(sr);
      return sr;
    };
  }

  // التقاط أي عنصر فيديو أو صوت لحظة التشغيل حتى لو كان مفصولاً عن الصفحة
  if (nativePlay) {
    HTMLMediaElement.prototype.play = function (...args) {
      trackedMedia.add(this);
      if (forcedSpeed !== null) {
        setRealRate(this, forcedSpeed);
      }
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
      if (e.target instanceof HTMLMediaElement) {
        trackedMedia.add(e.target);
      }
      if (forcedSpeed !== null) {
        if (e.target instanceof HTMLMediaElement && nativeRateDesc && nativeRateDesc.get) {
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

  ['play', 'playing', 'loadedmetadata', 'canplay', 'timeupdate'].forEach((evtName) => {
    window.addEventListener(
      evtName,
      (e) => {
        const path = e.composedPath ? e.composedPath() : [e.target];
        for (const node of path) {
          if (node instanceof HTMLMediaElement) {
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
  });

  function collectAllMedia(root, visited = new Set()) {
    if (!root || visited.has(root)) return;
    visited.add(root);

    let all = [];
    try {
      all = root.querySelectorAll ? root.querySelectorAll('*') : [];
    } catch (_) {}

    for (const el of all) {
      if (el instanceof HTMLMediaElement) {
        trackedMedia.add(el);
      }
      if (el.shadowRoot) {
        shadowRoots.add(el.shadowRoot);
        collectAllMedia(el.shadowRoot, visited);
      }
    }
  }

  function scanEverything() {
    collectAllMedia(document);
    for (const sr of shadowRoots) {
      collectAllMedia(sr);
    }
  }

  window.__tabSpeedMainControl = {
    setSpeed(speed) {
      forcedSpeed = Math.max(0.25, Math.min(16, Math.round((Number(speed) || 1) * 100) / 100));
      scanEverything();
      let count = 0;
      for (const m of trackedMedia) {
        setRealRate(m, forcedSpeed);
        count++;
      }
      return { count, forcedSpeed };
    },
    resetSpeed() {
      forcedSpeed = null;
      scanEverything();
      let count = 0;
      for (const m of trackedMedia) {
        const restore = typeof m.__siteExpectedRate === 'number' ? m.__siteExpectedRate : 1;
        setRealRate(m, restore);
        count++;
      }
      return { count, forcedSpeed: null };
    },
    getStatus() {
      scanEverything();
      let currentRate = 1;
      for (const m of trackedMedia) {
        if (nativeRateDesc && nativeRateDesc.get) {
          currentRate = Math.round(nativeRateDesc.get.call(m) * 100) / 100;
          break;
        }
      }
      return {
        count: trackedMedia.size,
        activeSpeed: forcedSpeed,
        currentRate
      };
    }
  };
})();
