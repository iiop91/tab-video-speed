const mainViewEl = document.getElementById('mainView');
const settingsViewEl = document.getElementById('settingsView');
const openSettingsBtn = document.getElementById('openSettingsBtn');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');

const updateBannerEl = document.getElementById('updateBanner');
const updateBannerTextEl = document.getElementById('updateBannerText');
const updateDownloadBtn = document.getElementById('updateDownloadBtn');
const updateDismissBtn = document.getElementById('updateDismissBtn');

const speedValueEl = document.getElementById('speedValue');
const speedDisplayEl = document.getElementById('speedDisplay');
const readoutWrapEl = document.getElementById('readoutWrap');
const customSpeedInput = document.getElementById('customSpeedInput');
const speedSliderEl = document.getElementById('speedSlider');
const statusPillEl = document.getElementById('statusPill');
const infoDotEl = document.getElementById('infoDot');
const infoTextEl = document.getElementById('infoText');
const minusBtn = document.getElementById('minusBtn');
const plusBtn = document.getElementById('plusBtn');
const fineMinusBtn = document.getElementById('fineMinusBtn');
const finePlusBtn = document.getElementById('finePlusBtn');
const resetBtn = document.getElementById('resetBtn');
const presetBtns = document.querySelectorAll('.preset-btn');

const quickSaveBar = document.getElementById('quickSaveBar');
const quickSaveBadge = document.getElementById('quickSaveBadge');
const quickSaveTarget = document.getElementById('quickSaveTarget');
const quickSaveBtn = document.getElementById('quickSaveBtn');
const quickRemoveBtn = document.getElementById('quickRemoveBtn');

const savedSitesLabel = document.getElementById('savedSitesLabel');
const sitesListEl = document.getElementById('sitesList');
const addSiteForm = document.getElementById('addSiteForm');
const newSiteHostInput = document.getElementById('newSiteHost');
const newSiteSpeedInput = document.getElementById('newSiteSpeed');

const savedYtChannelsLabel = document.getElementById('savedYtChannelsLabel');
const ytChannelsListEl = document.getElementById('ytChannelsList');

const timeRemainingCard = document.getElementById('timeRemainingCard');
const adjustedRemainingVal = document.getElementById('adjustedRemainingVal');
const timeCardSubRow = document.getElementById('timeCardSubRow');
const timeSavedText = document.getElementById('timeSavedText');
const timeEtaText = document.getElementById('timeEtaText');

const optOsdEnabled = document.getElementById('optOsdEnabled');
const optOsdShowRemaining = document.getElementById('optOsdShowRemaining');
const osdShowRemainingRow = document.getElementById('osdShowRemainingRow');
const osdPositionRow = document.getElementById('osdPositionRow');
const optShiftWheel = document.getElementById('optShiftWheel');
const optYtInPlayer = document.getElementById('optYtInPlayer');
const optCornerIndicator = document.getElementById('optCornerIndicator');
const cornerPositionRow = document.getElementById('cornerPositionRow');
const posBtns = document.querySelectorAll('#osdPositionGroup .pos-btn');
const cornerPosBtns = document.querySelectorAll('#cornerPositionGroup .pos-btn');

const UI_SETTINGS_KEY = 'tvsUiSettings';
const DEFAULT_UI_SETTINGS = {
  osdEnabled: true,
  osdShowRemaining: true,
  osdPosition: 'top-right',
  shiftWheelSpeed: true,
  ytInPlayerRemaining: true,
  cornerIndicatorEnabled: false,
  cornerIndicatorPosition: 'top-right'
};

let currentTabId = null;
let currentSpeed = 1;
let speedRequestSeq = 0;
let suppressCustomBlurCommit = false;
let currentHost = null;
let currentSiteDefault = null;
let allSiteDefaults = {};
let currentYtChannel = null;
let allYtChannels = {};
let cachedTimeInfo = null;
let timePollInterval = null;
let uiSettings = { ...DEFAULT_UI_SETTINGS };
let pendingUpdateVersion = null;
let pendingUpdateUrl = null;

function renderUpdateBanner(hasUpdate, latestVersion, downloadUrl) {
  if (hasUpdate && latestVersion && downloadUrl) {
    pendingUpdateVersion = latestVersion;
    pendingUpdateUrl = downloadUrl;
    updateBannerTextEl.textContent = `يتوفر تحديث v${latestVersion}`;
    updateBannerEl.classList.remove('hidden');
  } else {
    pendingUpdateVersion = null;
    pendingUpdateUrl = null;
    updateBannerEl.classList.add('hidden');
  }
}

function openSettingsView() {
  mainViewEl.classList.add('hidden');
  settingsViewEl.classList.remove('hidden');
}

function closeSettingsView() {
  settingsViewEl.classList.add('hidden');
  mainViewEl.classList.remove('hidden');
}

function isSettingsOpen() {
  return !settingsViewEl.classList.contains('hidden');
}

function isTextInputFocused(target) {
  const el = target instanceof Element ? target : document.activeElement;
  if (!(el instanceof Element)) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || (el instanceof HTMLElement && el.isContentEditable)) {
    return true;
  }
  if (tag === 'INPUT') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    return type !== 'range' && type !== 'button' && type !== 'checkbox' && type !== 'submit';
  }
  return false;
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function formatSpeed(val) {
  const n = Number(val) || 1;
  if (Math.abs(n - Math.round(n)) < 0.001) return n.toFixed(1);
  if (Math.abs(n * 10 - Math.round(n * 10)) < 0.001) return n.toFixed(1);
  return n.toFixed(2);
}

function updateSliderFill(speed) {
  const min = Number(speedSliderEl.min);
  const max = Number(speedSliderEl.max);
  const clamped = Math.min(max, Math.max(min, speed));
  const pct = ((clamped - min) / (max - min)) * 100;
  speedSliderEl.value = clamped;
  speedSliderEl.style.setProperty('--progress', `${pct}%`);
}

function getSavedYtChannelSpeed(channelId) {
  if (!channelId) return null;
  const entry = allYtChannels && allYtChannels[channelId];
  if (entry && typeof entry === 'object' && typeof entry.speed === 'number') {
    return entry.speed;
  }
  return typeof entry === 'number' ? entry : null;
}

function renderQuickSaveBar() {
  const hasYtChannel = Boolean(currentYtChannel && currentYtChannel.id);

  if (hasYtChannel) {
    quickSaveBar.classList.remove('hidden');
    quickSaveBar.classList.add('yt-mode');
    quickSaveBadge.textContent = 'قناة';
    quickSaveBtn.classList.add('yt-save-btn');
    quickSaveBtn.disabled = false;

    const savedSpeed = getSavedYtChannelSpeed(currentYtChannel.id);
    if (typeof savedSpeed === 'number') {
      quickSaveTarget.textContent = `${currentYtChannel.name} (${formatSpeed(savedSpeed)}x)`;
      quickSaveTarget.title = currentYtChannel.name;
      const sameAsCurrent = Math.abs(savedSpeed - currentSpeed) < 0.001;
      quickSaveBtn.textContent = sameAsCurrent ? 'محفوظ ✓' : `تحديث ${formatSpeed(currentSpeed)}x`;
      quickRemoveBtn.classList.remove('hidden');
    } else {
      quickSaveTarget.textContent = currentYtChannel.name;
      quickSaveTarget.title = currentYtChannel.name;
      quickSaveBtn.textContent = `حفظ ${formatSpeed(currentSpeed)}x`;
      quickRemoveBtn.classList.add('hidden');
    }
    return;
  }

  if (currentHost) {
    quickSaveBar.classList.remove('hidden');
    quickSaveBar.classList.remove('yt-mode');
    quickSaveBadge.textContent = 'الموقع';
    quickSaveBtn.classList.remove('yt-save-btn');
    quickSaveBtn.disabled = false;

    if (typeof currentSiteDefault === 'number') {
      quickSaveTarget.textContent = `${currentHost} (${formatSpeed(currentSiteDefault)}x)`;
      quickSaveTarget.title = currentHost;
      const sameAsCurrent = Math.abs(currentSiteDefault - currentSpeed) < 0.001;
      quickSaveBtn.textContent = sameAsCurrent ? 'محفوظ ✓' : `تحديث ${formatSpeed(currentSpeed)}x`;
      quickRemoveBtn.classList.remove('hidden');
    } else {
      quickSaveTarget.textContent = currentHost;
      quickSaveTarget.title = currentHost;
      quickSaveBtn.textContent = `حفظ ${formatSpeed(currentSpeed)}x`;
      quickRemoveBtn.classList.add('hidden');
    }
    return;
  }

  quickSaveBar.classList.add('hidden');
}

function renderSavedSitesList() {
  const entries = Object.entries(allSiteDefaults || {}).sort((a, b) => a[0].localeCompare(b[0]));
  savedSitesLabel.textContent = `المواقع المحفوظة (${entries.length})`;

  sitesListEl.innerHTML = '';
  if (entries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'sites-empty';
    empty.textContent = 'لا توجد مواقع محفوظة بعد';
    sitesListEl.appendChild(empty);
    return;
  }

  for (const [host, spd] of entries) {
    const row = document.createElement('div');
    row.className = 'site-item';

    const hostSpan = document.createElement('span');
    hostSpan.className = 'site-item-host';
    hostSpan.textContent = host;

    const right = document.createElement('div');
    right.className = 'site-item-right';

    const spdSpan = document.createElement('span');
    spdSpan.className = 'site-item-speed';
    spdSpan.textContent = `${formatSpeed(spd)}x`;

    const delBtn = document.createElement('button');
    delBtn.className = 'site-del-btn';
    delBtn.type = 'button';
    delBtn.title = 'حذف';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => handleRemoveSiteDefault(host));

    right.appendChild(spdSpan);
    right.appendChild(delBtn);
    row.appendChild(hostSpan);
    row.appendChild(right);
    sitesListEl.appendChild(row);
  }
}

function renderSavedYtChannelsList() {
  const entries = Object.entries(allYtChannels || {})
    .map(([id, val]) => {
      if (val && typeof val === 'object') {
        return { id, name: val.name || id, speed: Number(val.speed) || 1 };
      }
      return { id, name: id, speed: Number(val) || 1 };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'ar'));

  savedYtChannelsLabel.textContent = `قنوات يوتيوب المحفوظة (${entries.length})`;
  ytChannelsListEl.innerHTML = '';

  if (entries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'sites-empty';
    empty.textContent = 'لا توجد قنوات محفوظة بعد';
    ytChannelsListEl.appendChild(empty);
    return;
  }

  for (const ch of entries) {
    const row = document.createElement('div');
    row.className = 'site-item';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'yt-item-name';
    nameSpan.textContent = ch.name;
    nameSpan.title = ch.id;

    const right = document.createElement('div');
    right.className = 'site-item-right';

    const spdSpan = document.createElement('span');
    spdSpan.className = 'site-item-speed';
    spdSpan.textContent = `${formatSpeed(ch.speed)}x`;

    const delBtn = document.createElement('button');
    delBtn.className = 'site-del-btn';
    delBtn.type = 'button';
    delBtn.title = 'حذف القناة';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => handleRemoveYtChannel(ch.id));

    right.appendChild(spdSpan);
    right.appendChild(delBtn);
    row.appendChild(nameSpan);
    row.appendChild(right);
    ytChannelsListEl.appendChild(row);
  }
}

function updateUI(speed, isActive, videoCount) {
  currentSpeed = Number(speed) || 1;
  const formatted = formatSpeed(currentSpeed);
  speedValueEl.textContent = formatted;
  updateSliderFill(currentSpeed);

  statusPillEl.textContent = `${formatted}x`;
  statusPillEl.className = isActive ? 'pill on' : 'pill off';

  presetBtns.forEach((btn) => {
    const s = Number(btn.dataset.speed);
    btn.classList.toggle('active', Math.abs(s - currentSpeed) < 0.001 && (isActive || s === 1));
  });

  if (typeof videoCount === 'number') {
    if (videoCount > 0) {
      infoDotEl.classList.add('detected');
      infoTextEl.textContent = `تم رصد ${videoCount} مشغّل فيديو في هذه الصفحة`;
    } else {
      infoDotEl.classList.remove('detected');
      infoTextEl.textContent = 'جاهز للتسريع فور تشغيل الفيديو';
    }
  }

  renderQuickSaveBar();
  renderSavedSitesList();
  renderSavedYtChannelsList();
  renderTimeRemainingCard(currentSpeed);
}

function formatDurationClock(totalSeconds) {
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

function formatEtaTime(timestampMs) {
  try {
    return new Date(timestampMs).toLocaleTimeString('ar-SA', {
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (_) {
    const d = new Date(timestampMs);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

function computeTotalTimeSaved(duration, rate) {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  if (!Number.isFinite(rate) || rate <= 1.001) return 0;
  return Math.max(0, duration - duration / rate);
}

function renderTimeRemainingCard(overrideSpeed) {
  if (!cachedTimeInfo || !cachedTimeInfo.hasVideo) {
    timeRemainingCard.classList.add('hidden');
    return;
  }

  timeRemainingCard.classList.remove('hidden');

  if (cachedTimeInfo.isLive || !Number.isFinite(cachedTimeInfo.duration) || cachedTimeInfo.duration <= 0) {
    adjustedRemainingVal.textContent = 'بث مباشر / Live';
    adjustedRemainingVal.classList.add('live-pill');
    timeCardSubRow.classList.add('hidden');
    return;
  }

  adjustedRemainingVal.classList.remove('live-pill');
  timeCardSubRow.classList.remove('hidden');

  const duration = cachedTimeInfo.duration;
  const rawRate = Number(overrideSpeed) || currentSpeed || cachedTimeInfo.playbackRate || 1;
  const rate = Number.isFinite(rawRate) && rawRate > 0 ? Math.max(0.25, Math.min(16, rawRate)) : 1;
  const safeCurrent = Number.isFinite(cachedTimeInfo.currentTime) ? Math.max(0, cachedTimeInfo.currentTime) : 0;
  const rawRemaining = Math.max(0, duration - safeCurrent);
  const adjustedRemaining = rawRemaining / rate;
  const timeSaved = computeTotalTimeSaved(duration, rate);
  const etaMs = Date.now() + adjustedRemaining * 1000;

  adjustedRemainingVal.textContent = formatDurationClock(adjustedRemaining);

  if (timeSaved >= 1) {
    timeSavedText.textContent = `وفّرت ${formatDurationClock(timeSaved)}`;
    timeSavedText.classList.remove('hidden');
  } else {
    timeSavedText.textContent = '';
    timeSavedText.classList.add('hidden');
  }

  timeEtaText.textContent = `ينتهي ${formatEtaTime(etaMs)}`;
}

async function pollVideoTimeInfo() {
  if (!currentTabId) return;
  try {
    const info = await chrome.runtime.sendMessage({
      type: 'TAB_GET_TIME_INFO',
      tabId: currentTabId
    });
    if (info) {
      cachedTimeInfo = info;
      renderTimeRemainingCard(currentSpeed);
    }
  } catch (_) {}
}

function startTimePolling() {
  stopTimePolling();
  timePollInterval = setInterval(pollVideoTimeInfo, 500);
}

function stopTimePolling() {
  if (timePollInterval) {
    clearInterval(timePollInterval);
    timePollInterval = null;
  }
}

window.addEventListener('pagehide', stopTimePolling);
window.addEventListener('unload', stopTimePolling);

function renderUiSettings() {
  const osdOn = Boolean(uiSettings.osdEnabled);
  optOsdEnabled.checked = osdOn;
  optOsdShowRemaining.checked = Boolean(uiSettings.osdShowRemaining);
  optOsdShowRemaining.disabled = !osdOn;
  osdShowRemainingRow.classList.toggle('is-disabled', !osdOn);
  osdPositionRow.classList.toggle('is-disabled', !osdOn);
  optShiftWheel.checked = Boolean(uiSettings.shiftWheelSpeed);
  optYtInPlayer.checked = Boolean(uiSettings.ytInPlayerRemaining);

  const cornerOn = Boolean(uiSettings.cornerIndicatorEnabled);
  optCornerIndicator.checked = cornerOn;
  cornerPositionRow.classList.toggle('is-disabled', !cornerOn);

  posBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.pos === uiSettings.osdPosition);
    btn.disabled = !osdOn;
  });

  const activeCorner = uiSettings.cornerIndicatorPosition || 'top-right';
  cornerPosBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.corner === activeCorner);
    btn.disabled = !cornerOn;
  });
}

async function loadPopupUiSettings() {
  try {
    const data = await chrome.storage.sync.get(UI_SETTINGS_KEY);
    if (data && data[UI_SETTINGS_KEY] && typeof data[UI_SETTINGS_KEY] === 'object') {
      uiSettings = { ...DEFAULT_UI_SETTINGS, ...data[UI_SETTINGS_KEY] };
    }
  } catch (_) {}
  renderUiSettings();
}

async function savePopupUiSettings(partial) {
  uiSettings = { ...uiSettings, ...partial };
  renderUiSettings();
  try {
    await chrome.storage.sync.set({ [UI_SETTINGS_KEY]: uiSettings });
  } catch (_) {}
}

if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'sync' || !changes || !changes[UI_SETTINGS_KEY]) return;
    const nextVal = changes[UI_SETTINGS_KEY].newValue;
    if (!nextVal || typeof nextVal !== 'object') return;
    uiSettings = { ...DEFAULT_UI_SETTINGS, ...nextVal };
    renderUiSettings();
  });
}

async function handleSaveYtChannel(channelId, channelName, speed) {
  const res = await chrome.runtime.sendMessage({
    type: 'SET_YT_CHANNEL_SPEED',
    channelId,
    channelName,
    speed,
    tabId: currentTabId,
    applyToTab: true
  });
  if (res && res.ok) {
    allYtChannels = res.ytChannels || {};
    updateUI(res.speed, Math.abs(res.speed - 1) > 0.001, undefined);
  }
}

async function handleRemoveYtChannel(channelId) {
  const res = await chrome.runtime.sendMessage({
    type: 'REMOVE_YT_CHANNEL_SPEED',
    channelId,
    tabId: currentTabId,
    currentChannelId: currentYtChannel ? currentYtChannel.id : null
  });
  if (res && res.ok) {
    allYtChannels = res.ytChannels || {};
    if (currentYtChannel && currentYtChannel.id === res.id) {
      updateUI(1, false, undefined);
    } else {
      renderSavedYtChannelsList();
      renderQuickSaveBar();
    }
  }
}

function cancelCustomSpeedEdit() {
  suppressCustomBlurCommit = false;
  if (!customSpeedInput.classList.contains('hidden')) {
    customSpeedInput.classList.add('hidden');
    speedDisplayEl.classList.remove('hidden');
  }
}

async function applySpeed(speed) {
  if (!currentTabId) return;
  cancelCustomSpeedEdit();
  const parsed = Number(speed);
  const safeSpeed = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  const cleanSpeed = Math.max(0.25, Math.min(16, Math.round(safeSpeed * 100) / 100));
  const reqId = ++speedRequestSeq;

  // تحديث فوري متفائل للسرعة والواجهة (بما في ذلك أزرار السرعة الجاهزة عند النزول من سرعات أعلى من 8x)
  updateUI(cleanSpeed, Math.abs(cleanSpeed - 1) > 0.001, undefined);

  try {
    const res = await chrome.runtime.sendMessage({
      type: 'TAB_SET_SPEED',
      tabId: currentTabId,
      speed: cleanSpeed
    });
    if (reqId !== speedRequestSeq) return;
    updateUI(cleanSpeed, Math.abs(cleanSpeed - 1) > 0.001, (res && res.videoCount) || 0);
  } catch (_) {
    if (reqId !== speedRequestSeq) return;
    infoDotEl.classList.remove('detected');
    infoTextEl.textContent = 'هذه الصفحة لا تدعم الإضافات';
  }
}

async function resetSpeed() {
  if (!currentTabId) return;
  cancelCustomSpeedEdit();
  const reqId = ++speedRequestSeq;
  updateUI(1, false, undefined);
  try {
    const res = await chrome.runtime.sendMessage({
      type: 'TAB_RESET_SPEED',
      tabId: currentTabId
    });
    if (reqId !== speedRequestSeq) return;
    updateUI(1, false, (res && res.videoCount) || 0);
  } catch (_) {}
}

async function handleSaveSiteDefault(host, speed, applyToTab) {
  const res = await chrome.runtime.sendMessage({
    type: 'SET_SITE_DEFAULT',
    host,
    speed,
    tabId: currentTabId,
    applyToTab
  });
  if (res && res.ok) {
    allSiteDefaults = res.siteDefaults || {};
    if (currentHost && res.host === currentHost) {
      currentSiteDefault = res.speed;
      if (applyToTab) {
        updateUI(res.speed, Math.abs(res.speed - 1) > 0.001, undefined);
        return;
      }
    }
    renderSavedSitesList();
    renderQuickSaveBar();
  }
}

async function handleRemoveSiteDefault(host) {
  const res = await chrome.runtime.sendMessage({
    type: 'REMOVE_SITE_DEFAULT',
    host,
    tabId: currentTabId,
    currentHost
  });
  if (res && res.ok) {
    allSiteDefaults = res.siteDefaults || {};
    if (currentHost && res.host === currentHost) {
      currentSiteDefault = null;
    }
    renderSavedSitesList();
    renderQuickSaveBar();
  }
}

// التبديل بين الشاشة الرئيسية وشاشة الإعدادات
openSettingsBtn.addEventListener('click', openSettingsView);
closeSettingsBtn.addEventListener('click', closeSettingsView);

// شريط التحديث التلقائي
updateDownloadBtn.addEventListener('click', () => {
  if (!pendingUpdateUrl) return;
  try {
    chrome.tabs.create({ url: pendingUpdateUrl });
  } catch (_) {}
});

updateDismissBtn.addEventListener('click', () => {
  const ver = pendingUpdateVersion;
  renderUpdateBanner(false, null, null);
  if (!ver) return;
  chrome.runtime.sendMessage({ type: 'DISMISS_UPDATE_NOTICE', version: ver }).catch(() => {});
});

// تعديل السرعة بالضغط المباشر على الرقم
readoutWrapEl.addEventListener('click', () => {
  if (!customSpeedInput.classList.contains('hidden')) return;
  customSpeedInput.value = formatSpeed(currentSpeed);
  speedDisplayEl.classList.add('hidden');
  customSpeedInput.classList.remove('hidden');
  customSpeedInput.focus();
  customSpeedInput.select();
});

function commitCustomSpeed() {
  if (suppressCustomBlurCommit) {
    suppressCustomBlurCommit = false;
    return;
  }
  const val = parseFloat(customSpeedInput.value);
  customSpeedInput.classList.add('hidden');
  speedDisplayEl.classList.remove('hidden');
  if (Number.isFinite(val) && val >= 0.25 && val <= 16) {
    if (Math.abs(val - 1) < 0.001) {
      resetSpeed();
    } else {
      applySpeed(val);
    }
  }
}

customSpeedInput.addEventListener('blur', commitCustomSpeed);
customSpeedInput.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' || e.code === 'NumpadEnter') {
    e.preventDefault();
    customSpeedInput.blur();
  } else if (e.code === 'Escape') {
    e.preventDefault();
    cancelCustomSpeedEdit();
  }
});

// دعم اختصارات Right Alt وزر Escape للرجوع من شاشة الإعدادات
let popupRightAltPressed = false;

window.addEventListener(
  'keydown',
  (e) => {
    if (e.code === 'AltRight' || e.key === 'AltGraph') {
      popupRightAltPressed = true;
    }
  },
  { capture: true }
);

window.addEventListener(
  'keyup',
  (e) => {
    if (e.code === 'AltRight' || e.key === 'AltGraph') {
      popupRightAltPressed = false;
    }
  },
  { capture: true }
);

window.addEventListener('blur', () => {
  popupRightAltPressed = false;
});

window.addEventListener(
  'keydown',
  (e) => {
    if (e.code === 'Escape' && isSettingsOpen() && !isTextInputFocused(e.target)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeSettingsView();
      return;
    }

    if (isTextInputFocused(e.target)) return;

    const isAltGraph = typeof e.getModifierState === 'function' && e.getModifierState('AltGraph');
    if (!e.altKey && !isAltGraph) {
      popupRightAltPressed = false;
      return;
    }

    if (!e.metaKey && (popupRightAltPressed || isAltGraph)) {
      if (e.code === 'BracketRight') {
        e.preventDefault();
        e.stopImmediatePropagation();
        applySpeed(currentSpeed + 0.25);
      } else if (e.code === 'BracketLeft') {
        e.preventDefault();
        e.stopImmediatePropagation();
        applySpeed(currentSpeed - 0.25);
      } else if (e.code === 'Backslash' || e.code === 'IntlBackslash') {
        e.preventDefault();
        e.stopImmediatePropagation();
        resetSpeed();
      }
    }
  },
  { capture: true }
);

// منع blur الخاص بحقل السرعة المخصصة من إلغاء أو إزاحة نقرات أزرار السرعة الجاهزة وأزرار +/-
const speedActionButtons = [minusBtn, plusBtn, fineMinusBtn, finePlusBtn, resetBtn, ...presetBtns];
speedActionButtons.forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    if (!customSpeedInput.classList.contains('hidden')) {
      suppressCustomBlurCommit = true;
      e.preventDefault();
    }
  });
});

minusBtn.addEventListener('click', () => applySpeed(currentSpeed - 0.25));
plusBtn.addEventListener('click', () => applySpeed(currentSpeed + 0.25));
fineMinusBtn.addEventListener('click', () => applySpeed(currentSpeed - 0.1));
finePlusBtn.addEventListener('click', () => applySpeed(currentSpeed + 0.1));
speedSliderEl.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  applySpeed(val);
});
resetBtn.addEventListener('click', resetSpeed);

presetBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const s = Number(btn.dataset.speed);
    if (Math.abs(s - 1) < 0.001) {
      resetSpeed();
    } else {
      applySpeed(s);
    }
  });
});

// شريط الحفظ السريع الذكي (قناة يوتيوب أو الموقع الحالي)
quickSaveBtn.addEventListener('click', () => {
  if (currentYtChannel && currentYtChannel.id) {
    handleSaveYtChannel(currentYtChannel.id, currentYtChannel.name, currentSpeed);
  } else if (currentHost) {
    handleSaveSiteDefault(currentHost, currentSpeed, true);
  }
});

quickRemoveBtn.addEventListener('click', () => {
  if (currentYtChannel && currentYtChannel.id) {
    handleRemoveYtChannel(currentYtChannel.id);
  } else if (currentHost) {
    handleRemoveSiteDefault(currentHost);
  }
});

// إعدادات Smart OSD والوقت المتبقي
optOsdEnabled.addEventListener('change', () => {
  savePopupUiSettings({ osdEnabled: optOsdEnabled.checked });
});

optOsdShowRemaining.addEventListener('change', () => {
  savePopupUiSettings({ osdShowRemaining: optOsdShowRemaining.checked });
});

optShiftWheel.addEventListener('change', () => {
  savePopupUiSettings({ shiftWheelSpeed: optShiftWheel.checked });
});

optYtInPlayer.addEventListener('change', () => {
  savePopupUiSettings({ ytInPlayerRemaining: optYtInPlayer.checked });
});

optCornerIndicator.addEventListener('change', () => {
  savePopupUiSettings({ cornerIndicatorEnabled: optCornerIndicator.checked });
});

posBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const pos = btn.dataset.pos;
    if (pos) {
      savePopupUiSettings({ osdPosition: pos });
    }
  });
});

cornerPosBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const corner = btn.dataset.corner;
    if (corner) {
      savePopupUiSettings({ cornerIndicatorPosition: corner });
    }
  });
});

addSiteForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const hostVal = newSiteHostInput.value.trim();
  const speedVal = parseFloat(newSiteSpeedInput.value);
  if (!hostVal || Number.isNaN(speedVal)) return;
  const applyNow = currentHost && hostVal.toLowerCase().includes(currentHost);
  await handleSaveSiteDefault(hostVal, speedVal, Boolean(applyNow));
  newSiteHostInput.value = '';
});

(async function init() {
  updateSliderFill(1);
  await loadPopupUiSettings();
  const tab = await getActiveTab();
  if (!tab || !tab.id) return;
  currentTabId = tab.id;

  const initSeq = speedRequestSeq;
  try {
    const status = await chrome.runtime.sendMessage({
      type: 'TAB_GET_STATUS',
      tabId: currentTabId
    });
    if (status) {
      currentHost = status.host || null;
      currentSiteDefault = typeof status.siteDefault === 'number' ? status.siteDefault : null;
      allSiteDefaults = status.siteDefaults || {};
      currentYtChannel = status.ytChannel || null;
      allYtChannels = status.ytChannels || {};
      cachedTimeInfo = status.timeInfo || null;
      renderUpdateBanner(status.hasUpdate, status.latestVersion, status.downloadUrl);
      if (speedRequestSeq === initSeq) {
        const isActive = status.activeSpeed !== null && status.activeSpeed !== undefined;
        const speed = isActive ? status.activeSpeed : status.currentRate || 1;
        updateUI(speed, isActive, status.videoCount || 0);
      } else {
        renderQuickSaveBar();
        renderSavedSitesList();
        renderSavedYtChannelsList();
        renderTimeRemainingCard(currentSpeed);
      }
      startTimePolling();
    }
  } catch (_) {
    infoDotEl.classList.remove('detected');
    infoTextEl.textContent = 'افتح صفحة فيديو لتعديل السرعة';
    renderQuickSaveBar();
    renderSavedSitesList();
    renderSavedYtChannelsList();
  }
})();
