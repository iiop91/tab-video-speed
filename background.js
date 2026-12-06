// إدارة السرعة: معزولة لكل تبويب + دعم سرعة افتراضية محفوظة لكل موقع + دعم اختصارات متزامنة عبر جميع الإطارات

const SITE_DEFAULTS_KEY = 'siteDefaults';
const YT_CHANNELS_KEY = 'ytChannelSpeeds';
const tabQueues = new Map();

function enqueueTabOperation(tabId, operation) {
  const prev = tabQueues.get(tabId) || Promise.resolve();
  const next = prev.then(operation, operation);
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
    return host.includes('.') ? host : null;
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
  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    world: 'MAIN',
    files: ['page-hook.js']
  }).catch(() => {});

  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: ['content.js']
  }).catch(() => {});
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

async function applySpeedAcrossTab(tabId, speed, { host = null, manual = true, silent = false } = {}) {
  const cleanSpeed = Math.max(0.25, Math.min(16, Math.round((Number(speed) || 1) * 100) / 100));
  let resolvedHost = host;
  if (!resolvedHost) {
    try {
      const tab = await chrome.tabs.get(tabId);
      resolvedHost = normalizeHost(tab && tab.url);
    } catch (_) {}
  }

  await saveTabState(tabId, { speed: cleanSpeed, host: resolvedHost, manual });
  await updateTabBadge(tabId, cleanSpeed, true);

  // إرسال فوري لجميع الإطارات النشطة في التبويب (يشمل iframes و about:blank)
  await chrome.tabs.sendMessage(tabId, {
    type: 'APPLY_TAB_SPEED',
    speed: cleanSpeed,
    silent
  }).catch(() => {});

  await ensureScriptsInTab(tabId);

  const mainResults = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    world: 'MAIN',
    func: (spd) => {
      if (window.__tabSpeedMainControl) {
        return window.__tabSpeedMainControl.setSpeed(spd);
      }
      return null;
    },
    args: [cleanSpeed]
  }).catch(() => []);

  const isoResults = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: (spd, isSilent) => {
      if (window.__tabVideoSpeedController) {
        return window.__tabVideoSpeedController.setSpeed(spd, isSilent);
      }
      return null;
    },
    args: [cleanSpeed, silent]
  }).catch(() => []);

  const countMain = Array.isArray(mainResults)
    ? mainResults.reduce((s, r) => s + ((r && r.result && r.result.count) || 0), 0)
    : 0;
  const countIso = Array.isArray(isoResults)
    ? isoResults.reduce((s, r) => s + ((r && r.result && r.result.videoCount) || 0), 0)
    : 0;

  return { activeSpeed: cleanSpeed, videoCount: Math.max(countMain, countIso) };
}

async function resetSpeedAcrossTab(tabId, { host = null, manual = true, silent = false } = {}) {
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

  await chrome.tabs.sendMessage(tabId, {
    type: 'APPLY_TAB_RESET',
    silent
  }).catch(() => {});

  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    world: 'MAIN',
    func: () => {
      if (window.__tabSpeedMainControl) {
        return window.__tabSpeedMainControl.resetSpeed();
      }
      return null;
    }
  }).catch(() => []);

  const isoResults = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: (isSilent) => {
      if (window.__tabVideoSpeedController) {
        return window.__tabVideoSpeedController.resetSpeed(isSilent);
      }
      return null;
    },
    args: [silent]
  }).catch(() => []);

  const totalVideos = Array.isArray(isoResults)
    ? isoResults.reduce((s, r) => s + ((r && r.result && r.result.videoCount) || 0), 0)
    : 0;

  return { activeSpeed: null, videoCount: totalVideos };
}

chrome.tabs.onRemoved.addListener((tabId) => {
  saveTabState(tabId, null);
  tabQueues.delete(tabId);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (!changeInfo.url) return;
  const newHost = normalizeHost(changeInfo.url);
  const existing = await getTabState(tabId);
  if (existing && existing.host && newHost && existing.host !== newHost) {
    await saveTabState(tabId, null);
    const resolved = await resolveEffectiveSpeedForTab(tabId, changeInfo.url);
    if (typeof resolved.speed === 'number') {
      await updateTabBadge(tabId, resolved.speed, true);
    } else {
      await updateTabBadge(tabId, 1, false);
    }
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;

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
          await chrome.scripting.executeScript({
            target: { tabId, frameIds: [frameId] },
            world: 'MAIN',
            func: (spd) => {
              if (window.__tabSpeedMainControl) {
                window.__tabSpeedMainControl.setSpeed(spd);
              }
            },
            args: [resolved.speed]
          }).catch(() => {});
        }
      } else {
        await updateTabBadge(tabId, 1, false);
      }
      sendResponse({ speed: resolved.speed, source: resolved.source });
    });
    return true;
  }

  if (msg.type === 'TAB_GET_TIME_INFO') {
    const tabId = msg.tabId || (sender.tab && sender.tab.id);
    if (!tabId) {
      sendResponse({ hasVideo: false });
      return;
    }
    chrome.scripting
      .executeScript({
        target: { tabId, allFrames: true },
        func: () =>
          window.__tabVideoSpeedController &&
          typeof window.__tabVideoSpeedController.getVideoTimeInfo === 'function'
            ? window.__tabVideoSpeedController.getVideoTimeInfo()
            : null
      })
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
          tabUrl = (tab && tab.url) || '';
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

  if (msg.type === 'TAB_GET_STATUS') {
    const tabId = msg.tabId;
    if (!tabId) return;
    (async () => {
      let tabUrl = '';
      try {
        const tab = await chrome.tabs.get(tabId);
        tabUrl = (tab && tab.url) || '';
      } catch (_) {}

      const resolved = await resolveEffectiveSpeedForTab(tabId, tabUrl);
      await ensureScriptsInTab(tabId);

      if (typeof resolved.speed === 'number' && resolved.source === 'site') {
        await applySpeedAcrossTab(tabId, resolved.speed, {
          host: resolved.host,
          manual: false,
          silent: true
        });
      }

      const mainResults = await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        world: 'MAIN',
        func: () => (window.__tabSpeedMainControl ? window.__tabSpeedMainControl.getStatus() : null)
      }).catch(() => []);

      const isoResults = await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: () => (window.__tabVideoSpeedController ? window.__tabVideoSpeedController.getStatus() : null)
      }).catch(() => []);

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
        timeInfo: bestTimeInfo || { hasVideo: false }
      });
    })();
    return true;
  }
});
