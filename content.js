(() => {
  if (window.__tabVideoSpeedController) return;

  let activeSpeed = null;
  let indicatorTimer = null;
  let enforceTimer = null;

  // البحث في جميع العناصر بما فيها Shadow DOM المفتوح والمغلق (عبر chrome.dom.openOrClosedShadowRoot)
  function findAllMediaInFrame(root = document, visited = new Set(), found = []) {
    if (!root || visited.has(root)) return found;
    visited.add(root);

    let elements = [];
    try {
      elements = root.querySelectorAll ? root.querySelectorAll('*') : [];
    } catch (_) {}

    for (const el of elements) {
      if (el instanceof HTMLMediaElement) {
        found.push(el);
      }
      let shadow = el.shadowRoot;
      if (!shadow && typeof chrome !== 'undefined' && chrome.dom && chrome.dom.openOrClosedShadowRoot) {
        try {
          shadow = chrome.dom.openOrClosedShadowRoot(el);
        } catch (_) {}
      }
      if (shadow) {
        findAllMediaInFrame(shadow, visited, found);
      }
    }
    return found;
  }

  function applySpeedInIsolatedWorld() {
    if (activeSpeed === null) return 0;
    const mediaList = findAllMediaInFrame(document);
    for (const m of mediaList) {
      try {
        m.preservesPitch = true;
        if (Math.abs(m.defaultPlaybackRate - activeSpeed) > 0.01) {
          m.defaultPlaybackRate = activeSpeed;
        }
        if (Math.abs(m.playbackRate - activeSpeed) > 0.01) {
          m.playbackRate = activeSpeed;
        }
      } catch (_) {}
    }
    return mediaList.length;
  }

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

  function flashIndicator(text) {
    if (window !== window.top) return;
    const parent = document.body || document.documentElement;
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
    if (mediaList.length > 0) {
      return Math.round(mediaList[0].playbackRate * 100) / 100;
    }
    return 1;
  }

  function setSpeed(speed, silent = false) {
    activeSpeed = Math.max(0.25, Math.min(16, Math.round((Number(speed) || 1) * 100) / 100));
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
    const mediaList = findAllMediaInFrame(document);
    for (const m of mediaList) {
      try {
        m.defaultPlaybackRate = 1;
        m.playbackRate = 1;
      } catch (_) {}
    }
    if (!silent) {
      flashIndicator('تم إرجاع السرعة الطبيعية (1x)');
    }
    return { activeSpeed: null, videoCount: mediaList.length, currentRate: 1 };
  }

  function getStatus() {
    const mediaList = findAllMediaInFrame(document);
    return {
      activeSpeed,
      currentRate: activeSpeed !== null ? activeSpeed : getCurrentRate(),
      videoCount: mediaList.length
    };
  }

  // اختصارات لوحة المفاتيح للصفحة النشطة فقط:
  // Alt + ] للتسريع | Alt + [ للتبطيء | Alt + \ للإرجاع إلى 1x
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) {
      return;
    }

    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      if (e.code === 'BracketRight') {
        e.preventDefault();
        const base = activeSpeed !== null ? activeSpeed : getCurrentRate();
        const next = Math.min(16, Math.round((base + 0.25) * 100) / 100);
        chrome.runtime.sendMessage({ type: 'TAB_SET_SPEED', speed: next }).catch(() => {});
      } else if (e.code === 'BracketLeft') {
        e.preventDefault();
        const base = activeSpeed !== null ? activeSpeed : getCurrentRate();
        const next = Math.max(0.25, Math.round((base - 0.25) * 100) / 100);
        chrome.runtime.sendMessage({ type: 'TAB_SET_SPEED', speed: next }).catch(() => {});
      } else if (e.code === 'Backslash') {
        e.preventDefault();
        chrome.runtime.sendMessage({ type: 'TAB_RESET_SPEED' }).catch(() => {});
      }
    }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || !msg.type) return;
    if (msg.type === 'APPLY_TAB_SPEED') {
      setSpeed(msg.speed, Boolean(msg.silent));
    } else if (msg.type === 'APPLY_TAB_RESET') {
      resetSpeed(Boolean(msg.silent));
    }
  });

  window.__tabVideoSpeedController = {
    setSpeed,
    resetSpeed,
    getStatus
  };

  // عند تحميل أي iframe جديد داخل التبويب (مثل مشغل الفيديو الذي يظهر بعد الضغط على تشغيل)، يسأل عن سرعة هذا التبويب فقط
  chrome.runtime.sendMessage({ type: 'INIT_FRAME' }, (res) => {
    if (chrome.runtime.lastError) return;
    if (res && typeof res.speed === 'number') {
      setSpeed(res.speed, true);
    }
  });
})();
