// إدارة السرعة: معزولة لكل تبويب + دعم سرعة افتراضية محفوظة لكل موقع + دعم اختصارات متزامنة عبر جميع الإطارات

const SITE_DEFAULTS_KEY = 'siteDefaults';
const YT_CHANNELS_KEY = 'ytChannelSpeeds';
const GITHUB_REPO = 'iiop91/tab-video-speed';
const UPDATE_CACHE_KEY = 'githubUpdateCache';
const UPDATE_DISMISSED_KEY = 'dismissedUpdateVersion';
const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const UPDATE_FAIL_RETRY_MS = 15 * 60 * 1000;
const tabQueues = new Map();

function normalizeVersion(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/^v/i, '').split('-')[0].trim();
}

function compareVersions(a, b) {
  const pa = normalizeVersion(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

async function checkForGitHubUpdate() {
  const emptyResult = { hasUpdate: false, latestVersion: null, downloadUrl: null };
  try {
    const currentVersion = normalizeVersion(chrome.runtime.getManifest().version || '0.0.0');
    const stored = await chrome.storage.local.get([UPDATE_CACHE_KEY, UPDATE_DISMISSED_KEY]);
    const cache = stored && stored[UPDATE_CACHE_KEY] && typeof stored[UPDATE_CACHE_KEY] === 'object'
      ? stored[UPDATE_CACHE_KEY]
      : {};
    const dismissedVersion = normalizeVersion(stored && stored[UPDATE_DISMISSED_KEY]);

    const now = Date.now();
    const isCacheFresh = typeof cache.checkedAt === 'number' && (now - cache.checkedAt) < UPDATE_CHECK_INTERVAL_MS;
    const isRecentFail = typeof cache.lastFailedAt === 'number' && (now - cache.lastFailedAt) < UPDATE_FAIL_RETRY_MS;

    let latestVersion = normalizeVersion(cache.latestVersion);
    let downloadUrl = typeof cache.downloadUrl === 'string' ? cache.downloadUrl : null;

    if (!isCacheFresh && !isRecentFail) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      try {
        const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
          method: 'GET',
          headers: { Accept: 'application/vnd.github+json' },
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          const fetchedVer = normalizeVersion(data && data.tag_name);
          const fetchedUrl =
            (data && typeof data.html_url === 'string' && data.html_url) ||
            `https://github.com/${GITHUB_REPO}/releases/latest`;
          if (fetchedVer) {
            latestVersion = fetchedVer;
            downloadUrl = fetchedUrl;
            await chrome.storage.local.set({
              [UPDATE_CACHE_KEY]: {
                checkedAt: now,
                latestVersion,
                downloadUrl
              }
            });
          }
        } else {
          await chrome.storage.local.set({
            [UPDATE_CACHE_KEY]: { ...cache, lastFailedAt: now }
          });
        }
      } catch (_) {
        clearTimeout(timeoutId);
        await chrome.storage.local.set({
          [UPDATE_CACHE_KEY]: { ...cache, lastFailedAt: now }
        }).catch(() => {});
      }
    }

    if (!latestVersion) return emptyResult;
    const isNewer = compareVersions(latestVersion, currentVersion) > 0;
    const isDismissed = Boolean(dismissedVersion && dismissedVersion === latestVersion);
    return {
      hasUpdate: isNewer && !isDismissed,
      latestVersion,
      downloadUrl: downloadUrl || `https://github.com/${GITHUB_REPO}/releases/latest`
    };
  } catch (_) {
    return emptyResult;
  }
}

function withTimeout(promise, ms, fallbackValue = null) {
  let timerId = null;
  const timeoutPromise = new Promise((resolve) => {
    timerId = setTimeout(() => resolve(fallbackValue), ms);
  });
  return Promise.race([
    Promise.resolve(promise)
      .catch(() => fallbackValue)
      .finally(() => {
        if (timerId !== null) clearTimeout(timerId);
      }),
    timeoutPromise
  ]);
}

function enqueueTabOperation(tabId, operation) {
  const prev = tabQueues.get(tabId) || Promise.resolve();
  const guardedOp = () => withTimeout(Promise.resolve().then(operation), 6000, null);
  const next = prev.then(guardedOp, guardedOp);
  tabQueues.set(tabId, next);
  next.finally(() => {
    if (tabQueues.get(tabId) === next) {
      tabQueues.delete(tabId);
    }
  });
  return next;
}

function tabKey(tabId) {
  return `tab_state_${tabId}`;
}

function normalizeHost(input) {
  if (!input || typeof input !== 'string') return null;
  let str = input.trim();
  if (!str) return null;
  if (!/^https?:\/\//i.test(str)) {
    str = `https://${str}`;
  }
  try {
    const u = new URL(str);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    return host && (host.includes('.') || host === 'localhost' || host.startsWith('[')) ? host : null;
  } catch (_) {
    return null;
  }
}

async function getSiteDefaults() {
  try {
    const data = await chrome.storage.local.get(SITE_DEFAULTS_KEY);
    return data[SITE_DEFAULTS_KEY] && typeof data[SITE_DEFAULTS_KEY] === 'object'
      ? data[SITE_DEFAULTS_KEY]
      : {};
  } catch (_) {
    return {};
  }
}

async function setSiteDefault(host, speed) {
  const cleanHost = normalizeHost(host);
  if (!cleanHost) return null;
  const cleanSpeed = Math.max(0.25, Math.min(16, Math.round((Number(speed) || 1) * 100) / 100));
  const defaults = await getSiteDefaults();
  defaults[cleanHost] = cleanSpeed;
  await chrome.storage.local.set({ [SITE_DEFAULTS_KEY]: defaults });
  return { host: cleanHost, speed: cleanSpeed, siteDefaults: defaults };
}

async function removeSiteDefault(host) {
  const cleanHost = normalizeHost(host);
  if (!cleanHost) return null;
  const defaults = await getSiteDefaults();
  delete defaults[cleanHost];
  await chrome.storage.local.set({ [SITE_DEFAULTS_KEY]: defaults });
  return { host: cleanHost, siteDefaults: defaults };
}

function normalizeYtChannelId(rawId) {
  if (!rawId || typeof rawId !== 'string') return null;
  let id = rawId.trim();
  if (!id) return null;
  try {
    if (/^https?:\/\//i.test(id)) {
      const u = new URL(id);
      id = u.pathname;
    }
  } catch (_) {}
  id = id.replace(/^\/+/, '').replace(/\/+$/, '');
  const match = id.match(/^(@[^/?#]+|channel\/[^/?#]+|c\/[^/?#]+|user\/[^/?#]+)/i);
  if (!match) return null;
  return match[1].toLowerCase();
}

async function getYtChannels() {
  try {
    const data = await chrome.storage.sync.get(YT_CHANNELS_KEY);
    return data[YT_CHANNELS_KEY] && typeof data[YT_CHANNELS_KEY] === 'object'
      ? data[YT_CHANNELS_KEY]
      : {};
  } catch (_) {
    return {};
  }
}

async function setYtChannelSpeed(channelId, channelName, speed) {
  const cleanId = normalizeYtChannelId(channelId);
  if (!cleanId) return null;
  const cleanSpeed = Math.max(0.25, Math.min(16, Math.round((Number(speed) || 1) * 100) / 100));
  const cleanName = (channelName && String(channelName).trim()) || cleanId;
  const channels = await getYtChannels();
  channels[cleanId] = {
    id: cleanId,
    name: cleanName,
    speed: cleanSpeed
  };
  await chrome.storage.sync.set({ [YT_CHANNELS_KEY]: channels });
  return { id: cleanId, name: cleanName, speed: cleanSpeed, ytChannels: channels };
}

async function removeYtChannelSpeed(channelId) {
  const cleanId = normalizeYtChannelId(channelId);
  if (!cleanId) return null;
  const channels = await getYtChannels();
  delete channels[cleanId];
  await chrome.storage.sync.set({ [YT_CHANNELS_KEY]: channels });
  return { id: cleanId, ytChannels: channels };
}

async function getTabState(tabId) {
  if (!tabId) return null;
  try {
    const data = await chrome.storage.session.get(tabKey(tabId));
    return data[tabKey(tabId)] || null;
  } catch (_) {
    return null;
  }
}

async function saveTabState(tabId, state) {
  if (!tabId) return;
  try {
    if (!state) {
      await chrome.storage.session.remove(tabKey(tabId));
    } else {
      await chrome.storage.session.set({ [tabKey(tabId)]: state });
    }
  } catch (_) {}
}

async function resolveEffectiveSpeedForTab(tabId, tabUrl) {
  const host = normalizeHost(tabUrl);
  const tabState = await getTabState(tabId);
  const defaults = await getSiteDefaults();
  const siteDefault = host && typeof defaults[host] === 'number' ? defaults[host] : null;

  // إذا تغيّر الموقع في نفس التبويب نلغي حالة الموقع السابق
  if (tabState && host && tabState.host && tabState.host !== host) {
    await saveTabState(tabId, null);
    return {
      speed: siteDefault,
      source: siteDefault !== null ? 'site' : 'none',
      host,
      siteDefault,
      siteDefaults: defaults
    };
  }

  if (tabState) {
    return {
      speed: typeof tabState.speed === 'number' ? tabState.speed : null,
      source: tabState.manual ? 'tab' : 'site',
      host,
      siteDefault,
      siteDefaults: defaults
    };
  }

  return {
    speed: siteDefault,
    source: siteDefault !== null ? 'site' : 'none',
    host,
    siteDefault,
    siteDefaults: defaults
  };
}

async function updateTabBadge(tabId, speed, isActive) {
  if (!tabId) return;
  try {
    if (!isActive || !speed || Math.abs(speed - 1) < 0.001) {
      await chrome.action.setBadgeText({ tabId, text: '' });
    } else {
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#27272a' });
      await chrome.action.setBadgeTextColor?.({ tabId, color: '#f4f4f5' }).catch?.(() => {});
      await chrome.action.setBadgeText({ tabId, text: `${speed}x` });
    }
  } catch (_) {}
}

async function ensureScriptsInTab(tabId) {
  await Promise.all([
    withTimeout(
      chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        world: 'MAIN',
        files: ['page-hook.js']
      }),
      700,
      null
    ),
    withTimeout(
      chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        files: ['content.js']
      }),
      700,
      null
    )
  ]);
}

// حقن السكربتات تلقائياً في التبويبات المفتوحة مسبقاً فور تثبيت أو تحديث الإضافة حتى تعمل الاختصارات مباشرة دون تحديث الصفحة
async function injectIntoExistingTabs() {
  try {
    const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
    for (const tab of tabs) {
      if (tab && tab.id) {
        ensureScriptsInTab(tab.id);
      }
    }
  } catch (_) {}
}

chrome.runtime.onInstalled.addListener(() => {
  injectIntoExistingTabs();
});

chrome.runtime.onStartup.addListener(() => {
  injectIntoExistingTabs();
});

function createSpeedOpId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function applySpeedAcrossTab(tabId, speed, { host = null, manual = true, silent = false } = {}) {
  const cleanSpeed = Math.max(0.25, Math.min(16, Math.round((Number(speed) || 1) * 100) / 100));
  const opId = createSpeedOpId();
  let resolvedHost = host;
  if (!resolvedHost) {
    try {
      const tab = await chrome.tabs.get(tabId);
      resolvedHost = normalizeHost(tab && tab.url);
    } catch (_) {}
  }

  await saveTabState(tabId, { speed: cleanSpeed, host: resolvedHost, manual });
  await updateTabBadge(tabId, cleanSpeed, true);

  // إرسال فوري لجميع الإطارات النشطة في التبويب (يشمل iframes و about:blank) مع معرّف عملية لمنع تكرار المؤشر
  const msgRes = await withTimeout(
    chrome.tabs.sendMessage(tabId, {
      type: 'APPLY_TAB_SPEED',
      speed: cleanSpeed,
      silent,
      opId
    }),
    350,
    null
  );

  if (msgRes && typeof msgRes === 'object') {
    return {
      activeSpeed: cleanSpeed,
      videoCount: typeof msgRes.videoCount === 'number' ? msgRes.videoCount : 0
    };
  }

  // مسار احتياطي فقط إذا لم يكن سكربت المحتوى محقوناً بعد في التبويب
  await ensureScriptsInTab(tabId);

  const [mainResults, isoResults] = await Promise.all([
    withTimeout(
      chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        world: 'MAIN',
        func: (spd) => {
          if (window.__tabSpeedMainControl) {
            return window.__tabSpeedMainControl.setSpeed(spd);
          }
          return null;
        },
        args: [cleanSpeed]
      }),
      700,
      []
    ),
    withTimeout(
      chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: (spd, isSilent, id) => {
          if (window.__tabVideoSpeedController) {
            return window.__tabVideoSpeedController.setSpeed(spd, isSilent, { opId: id });
          }
          return null;
        },
        args: [cleanSpeed, silent, opId]
      }),
      700,
      []
    )
  ]);

  const countMain = Array.isArray(mainResults)
    ? mainResults.reduce((s, r) => s + ((r && r.result && r.result.count) || 0), 0)
    : 0;
  const countIso = Array.isArray(isoResults)
    ? isoResults.reduce((s, r) => s + ((r && r.result && r.result.videoCount) || 0), 0)
    : 0;

  return { activeSpeed: cleanSpeed, videoCount: Math.max(countMain, countIso) };
}

async function resetSpeedAcrossTab(tabId, { host = null, manual = true, silent = false } = {}) {
  const opId = createSpeedOpId();
  let resolvedHost = host;
  if (!resolvedHost) {
    try {
      const tab = await chrome.tabs.get(tabId);
      resolvedHost = normalizeHost(tab && tab.url);
    } catch (_) {}
  }

  // حفظ override يدوي لـ 1x لهذا التبويب فقط حتى لو كان للموقع سرعة افتراضية
  await saveTabState(tabId, { speed: null, host: resolvedHost, manual });
  await updateTabBadge(tabId, 1, false);

  const msgRes = await withTimeout(
    chrome.tabs.sendMessage(tabId, {
      type: 'APPLY_TAB_RESET',
      silent,
      opId
    }),
    350,
    null
  );

  if (msgRes && typeof msgRes === 'object') {
    return {
      activeSpeed: null,
      videoCount: typeof msgRes.videoCount === 'number' ? msgRes.videoCount : 0
    };
  }

  const [, isoResults] = await Promise.all([
    withTimeout(
      chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        world: 'MAIN',
        func: () => {
          if (window.__tabSpeedMainControl) {
            return window.__tabSpeedMainControl.resetSpeed();
          }
          return null;
        }
      }),
      700,
      []
    ),
    withTimeout(
      chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: (isSilent, id) => {
          if (window.__tabVideoSpeedController) {
            return window.__tabVideoSpeedController.resetSpeed(isSilent, { opId: id });
          }
          return null;
        },
        args: [silent, opId]
      }),
      700,
      []
    )
  ]);

  const totalVideos = Array.isArray(isoResults)
    ? isoResults.reduce((s, r) => s + ((r && r.result && r.result.videoCount) || 0), 0)
    : 0;

  return { activeSpeed: null, videoCount: totalVideos };
}

chrome.tabs.onRemoved.addListener((tabId) => {
  saveTabState(tabId, null);
  tabQueues.delete(tabId);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  const targetUrl = changeInfo.url || (changeInfo.status === 'loading' && tab && (tab.url || tab.pendingUrl)) || '';
  if (!targetUrl) return;
  const newHost = normalizeHost(targetUrl);
  const existing = await getTabState(tabId);
  if (!existing) return;

  const hostChanged = Boolean(existing.host && newHost && existing.host !== newHost);
  const isReloadClearingTempReset = changeInfo.status === 'loading' && existing.speed === null;
  if (hostChanged || isReloadClearingTempReset) {
    await saveTabState(tabId, null);
    const resolved = await resolveEffectiveSpeedForTab(tabId, targetUrl);
    if (typeof resolved.speed === 'number') {
      await updateTabBadge(tabId, resolved.speed, true);
    } else {
      await updateTabBadge(tabId, 1, false);
    }
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;

  if (msg.type === 'GET_TOP_TAB_HOST') {
    const topUrl = sender && sender.tab && typeof sender.tab.url === 'string' ? sender.tab.url : '';
    sendResponse({ host: normalizeHost(topUrl) });
    return;
  }

  if (msg.type === 'INIT_FRAME') {
    const tabId = sender.tab && sender.tab.id;
    const tabUrl = sender.tab && sender.tab.url;
    const frameId = sender.frameId;
    if (!tabId) {
      sendResponse({ speed: null });
      return;
    }
    resolveEffectiveSpeedForTab(tabId, tabUrl).then(async (resolved) => {
      if (typeof resolved.speed === 'number') {
        await updateTabBadge(tabId, resolved.speed, true);
        if (typeof frameId === 'number') {
          await withTimeout(
            chrome.scripting.executeScript({
              target: { tabId, frameIds: [frameId] },
              world: 'MAIN',
              func: (spd) => {
                if (window.__tabSpeedMainControl) {
                  window.__tabSpeedMainControl.setSpeed(spd);
                }
              },
              args: [resolved.speed]
            }),
            1200,
            null
          );
        }
      } else {
        await updateTabBadge(tabId, 1, false);
      }
      sendResponse({ speed: resolved.speed, source: resolved.source });
    }).catch(() => {
      sendResponse({ speed: null, source: 'none' });
    });
    return true;
  }

  if (msg.type === 'TAB_GET_TIME_INFO') {
    const tabId = msg.tabId || (sender.tab && sender.tab.id);
    if (!tabId) {
      sendResponse({ hasVideo: false });
      return;
    }
    withTimeout(
      chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: () =>
          window.__tabVideoSpeedController &&
          typeof window.__tabVideoSpeedController.getVideoTimeInfo === 'function'
            ? window.__tabVideoSpeedController.getVideoTimeInfo()
            : null
      }),
      400,
      []
    )
      .then((results) => {
        let best = null;
        for (const r of results || []) {
          const info = r && r.result;
          if (!info || !info.hasVideo) continue;
          if (!best) {
            best = info;
            continue;
          }
          if (!info.paused && best.paused) {
            best = info;
          } else if (info.paused === best.paused && (info.area || 0) > (best.area || 0)) {
            best = info;
          }
        }
        sendResponse(best || { hasVideo: false });
      })
      .catch(() => sendResponse({ hasVideo: false }));
    return true;
  }

  if (msg.type === 'TAB_STEP_SPEED') {
    const tabId = msg.tabId || (sender.tab && sender.tab.id);
    if (!tabId) return;
    const delta = Number(msg.delta) || 0;
    enqueueTabOperation(tabId, async () => {
      let tabUrl = (sender.tab && sender.tab.url) || '';
      if (!tabUrl) {
        try {
          const tab = await chrome.tabs.get(tabId);
          tabUrl = (tab && (tab.url || tab.pendingUrl)) || '';
        } catch (_) {}
      }
      const resolved = await resolveEffectiveSpeedForTab(tabId, tabUrl);
      const base =
        typeof resolved.speed === 'number'
          ? resolved.speed
          : typeof msg.fallbackBase === 'number' && msg.fallbackBase > 0
            ? msg.fallbackBase
            : 1;
      const nextSpeed = Math.max(0.25, Math.min(16, Math.round((base + delta) * 100) / 100));
      return applySpeedAcrossTab(tabId, nextSpeed, {
        host: resolved.host,
        manual: true,
        silent: false
      });
    }).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'TAB_SET_SPEED') {
    const tabId = msg.tabId || (sender.tab && sender.tab.id);
    if (!tabId) return;
    enqueueTabOperation(tabId, () =>
      applySpeedAcrossTab(tabId, msg.speed, { manual: true, silent: false })
    ).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'TAB_RESET_SPEED') {
    const tabId = msg.tabId || (sender.tab && sender.tab.id);
    if (!tabId) return;
    enqueueTabOperation(tabId, () =>
      resetSpeedAcrossTab(tabId, { manual: true })
    ).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'YT_AUTO_APPLY_SPEED') {
    const tabId = msg.tabId || (sender.tab && sender.tab.id);
    if (!tabId) return;
    enqueueTabOperation(tabId, async () => {
      if (typeof msg.speed === 'number') {
        return applySpeedAcrossTab(tabId, msg.speed, {
          host: 'youtube.com',
          manual: false,
          silent: Boolean(msg.silent)
        });
      }
      return resetSpeedAcrossTab(tabId, { host: 'youtube.com', manual: false, silent: Boolean(msg.silent) });
    }).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'SET_YT_CHANNEL_SPEED') {
    (async () => {
      const saved = await setYtChannelSpeed(msg.channelId, msg.channelName, msg.speed);
      if (!saved) {
        sendResponse({ ok: false, error: 'معرّف القناة غير صالح' });
        return;
      }
      if (msg.tabId && msg.applyToTab) {
        await enqueueTabOperation(msg.tabId, () =>
          applySpeedAcrossTab(msg.tabId, saved.speed, {
            host: 'youtube.com',
            manual: false,
            silent: false
          })
        );
      }
      sendResponse({ ok: true, ...saved });
    })();
    return true;
  }

  if (msg.type === 'REMOVE_YT_CHANNEL_SPEED') {
    (async () => {
      const removed = await removeYtChannelSpeed(msg.channelId);
      if (!removed) {
        sendResponse({ ok: false });
        return;
      }
      if (msg.tabId && msg.currentChannelId && normalizeYtChannelId(msg.currentChannelId) === removed.id) {
        await enqueueTabOperation(msg.tabId, () =>
          resetSpeedAcrossTab(msg.tabId, { host: 'youtube.com', manual: false })
        );
      }
      sendResponse({ ok: true, ...removed });
    })();
    return true;
  }

  if (msg.type === 'SET_SITE_DEFAULT') {
    (async () => {
      const saved = await setSiteDefault(msg.host, msg.speed);
      if (!saved) {
        sendResponse({ ok: false, error: 'رابط الموقع غير صالح' });
        return;
      }
      if (msg.tabId && msg.applyToTab) {
        await enqueueTabOperation(msg.tabId, () =>
          applySpeedAcrossTab(msg.tabId, saved.speed, {
            host: saved.host,
            manual: false,
            silent: false
          })
        );
      }
      sendResponse({ ok: true, ...saved });
    })();
    return true;
  }

  if (msg.type === 'REMOVE_SITE_DEFAULT') {
    (async () => {
      const removed = await removeSiteDefault(msg.host);
      if (!removed) {
        sendResponse({ ok: false });
        return;
      }
      if (msg.tabId && msg.currentHost === removed.host) {
        const st = await getTabState(msg.tabId);
        if (!st || !st.manual) {
          await enqueueTabOperation(msg.tabId, async () => {
            await resetSpeedAcrossTab(msg.tabId, { host: removed.host, manual: false });
            await saveTabState(msg.tabId, null);
          });
        }
      }
      sendResponse({ ok: true, ...removed });
    })();
    return true;
  }

  if (msg.type === 'DISMISS_UPDATE_NOTICE') {
    const cleanVer = normalizeVersion(msg.version);
    if (!cleanVer) {
      sendResponse({ ok: false });
      return;
    }
    chrome.storage.local
      .set({ [UPDATE_DISMISSED_KEY]: cleanVer })
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg.type === 'TAB_GET_STATUS') {
    const tabId = msg.tabId;
    if (!tabId) return;
    (async () => {
      try {
        const updatePromise = checkForGitHubUpdate();
        let tabUrl = '';
        try {
          const tab = await chrome.tabs.get(tabId);
          tabUrl = (tab && (tab.url || tab.pendingUrl)) || '';
        } catch (_) {}

        const resolved = await resolveEffectiveSpeedForTab(tabId, tabUrl);

        if (typeof resolved.speed === 'number' && resolved.source === 'site') {
          await enqueueTabOperation(tabId, () =>
            applySpeedAcrossTab(tabId, resolved.speed, {
              host: resolved.host,
              manual: false,
              silent: true
            })
          );
        }

        let [mainResults, isoResults] = await Promise.all([
          withTimeout(
            chrome.scripting.executeScript({
              target: { tabId, allFrames: true },
              world: 'MAIN',
              func: () => (window.__tabSpeedMainControl ? window.__tabSpeedMainControl.getStatus() : null)
            }),
            400,
            []
          ),
          withTimeout(
            chrome.scripting.executeScript({
              target: { tabId, allFrames: true },
              func: () => (window.__tabVideoSpeedController ? window.__tabVideoSpeedController.getStatus() : null)
            }),
            400,
            []
          )
        ]);

        const hasAnyController = Array.isArray(isoResults) && isoResults.some((r) => r && r.result);
        if (!hasAnyController) {
          await ensureScriptsInTab(tabId);
          [mainResults, isoResults] = await Promise.all([
            withTimeout(
              chrome.scripting.executeScript({
                target: { tabId, allFrames: true },
                world: 'MAIN',
                func: () => (window.__tabSpeedMainControl ? window.__tabSpeedMainControl.getStatus() : null)
              }),
              400,
              []
            ),
            withTimeout(
              chrome.scripting.executeScript({
                target: { tabId, allFrames: true },
                func: () => (window.__tabVideoSpeedController ? window.__tabVideoSpeedController.getStatus() : null)
              }),
              400,
              []
            )
          ]);
        }

        const countMain = Array.isArray(mainResults)
          ? mainResults.reduce((s, r) => s + ((r && r.result && r.result.count) || 0), 0)
          : 0;
        const countIso = Array.isArray(isoResults)
          ? isoResults.reduce((s, r) => s + ((r && r.result && r.result.videoCount) || 0), 0)
          : 0;

        let currentRate = 1;
        let ytChannel = null;
        let bestTimeInfo = null;
        for (const r of isoResults || []) {
          if (r && r.result) {
            if (r.result.videoCount > 0 && r.result.currentRate && currentRate === 1) {
              currentRate = r.result.currentRate;
            }
            if (r.result.ytChannel && !ytChannel) {
              ytChannel = r.result.ytChannel;
            }
            const ti = r.result.timeInfo;
            if (ti && ti.hasVideo) {
              if (
                !bestTimeInfo ||
                (!ti.paused && bestTimeInfo.paused) ||
                (ti.paused === bestTimeInfo.paused && (ti.area || 0) > (bestTimeInfo.area || 0))
              ) {
                bestTimeInfo = ti;
              }
            }
          }
        }

        const ytChannels = await getYtChannels();
        const updateInfo = await withTimeout(updatePromise, 150, {
          hasUpdate: false,
          latestVersion: null,
          downloadUrl: null
        });

        sendResponse({
          activeSpeed: resolved.speed,
          source: resolved.source,
          currentRate: resolved.speed !== null ? resolved.speed : currentRate,
          videoCount: Math.max(countMain, countIso),
          host: resolved.host,
          siteDefault: resolved.siteDefault,
          siteDefaults: resolved.siteDefaults,
          ytChannel,
          ytChannels,
          timeInfo: bestTimeInfo || { hasVideo: false },
          hasUpdate: Boolean(updateInfo && updateInfo.hasUpdate),
          latestVersion: (updateInfo && updateInfo.latestVersion) || null,
          downloadUrl: (updateInfo && updateInfo.downloadUrl) || null
        });
      } catch (_) {
        sendResponse({
          activeSpeed: null,
          source: 'none',
          currentRate: 1,
          videoCount: 0,
          host: null,
          siteDefault: null,
          siteDefaults: {},
          ytChannel: null,
          ytChannels: {},
          timeInfo: { hasVideo: false },
          hasUpdate: false,
          latestVersion: null,
          downloadUrl: null
        });
      }
    })();
    return true;
  }
});
