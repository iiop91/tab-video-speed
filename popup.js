const mainViewEl = document.getElementById('mainView');
const settingsViewEl = document.getElementById('settingsView');
const bookmarksViewEl = document.getElementById('bookmarksView');
const openSettingsBtn = document.getElementById('openSettingsBtn');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
const bookmarksViewBtn = document.getElementById('bookmarksViewBtn');
const bookmarksCountBadge = document.getElementById('bookmarksCountBadge');
const bookmarksBackBtn = document.getElementById('bookmarksBackBtn');
const bookmarkCurrentTimeEl = document.getElementById('bookmarkCurrentTime');
const bookmarkNoteInput = document.getElementById('bookmarkNoteInput');
const saveBookmarkBtn = document.getElementById('saveBookmarkBtn');
const bookmarksListEl = document.getElementById('bookmarksList');
const bookmarksEmptyStateEl = document.getElementById('bookmarksEmptyState');
const openControlRoomBtn = document.getElementById('openControlRoomBtn');
const openControlRoomSettingsBtn = document.getElementById('openControlRoomSettingsBtn');
const mainSpeedPanelEl = document.getElementById('mainSpeedPanel');
const presetsGroupEl = document.getElementById('presetsGroup');
const fineControlsGroupEl = document.getElementById('fineControlsGroup');
const settingsScrollEl = document.getElementById('settingsScroll');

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

const optBoostEnabled = document.getElementById('optBoostEnabled');
const boostControlsWrap = document.getElementById('boostControlsWrap');
const optBoostSpeed = document.getElementById('optBoostSpeed');
const optBoostDelay = document.getElementById('optBoostDelay');
const boostTriggerBtns = document.querySelectorAll('#boostTriggerGroup .pos-btn');
const boostKeyRow = document.getElementById('boostKeyRow');
const optBoostKey = document.getElementById('optBoostKey');

const autoConflictGuardToggle = document.getElementById('autoConflictGuardToggle');
const autoConflictBanner = document.getElementById('autoConflictBanner');
const forceAllowShortcutsBtn = document.getElementById('forceAllowShortcutsBtn');
const siteRulesCurrentHostEl = document.getElementById('siteRulesCurrentHost');
const siteRulePrimaryRow = document.getElementById('siteRulePrimaryRow');
const siteRulePrimaryLabel = document.getElementById('siteRulePrimaryLabel');
const optSiteRulePrimary = document.getElementById('optSiteRulePrimary');
const siteRuleShortcutsRow = document.getElementById('siteRuleShortcutsRow');
const optSiteRuleNoShortcuts = document.getElementById('optSiteRuleNoShortcuts');
const savedSiteRulesLabel = document.getElementById('savedSiteRulesLabel');
const siteRulesListEl = document.getElementById('siteRulesList');
const accordionTriggers = document.querySelectorAll('.accordion-trigger');
const accordionToggles = document.querySelectorAll('.accordion-toggle');

const exportSettingsBtn = document.getElementById('exportSettingsBtn');
const importSettingsBtn = document.getElementById('importSettingsBtn');
const importSettingsFile = document.getElementById('importSettingsFile');
const backupStatusMsg = document.getElementById('backupStatusMsg');

const UI_SETTINGS_KEY = 'tvsUiSettings';
const UI_LAYOUT_KEY = 'uiLayout';
const HOLD_TO_BOOST_KEY = 'holdToBoost';
const SITE_RULES_KEY = 'siteRules';
const AUTO_CONFLICT_GUARD_KEY = 'autoConflictGuardEnabled';
const SITE_DEFAULTS_KEY = 'siteDefaults';
const VIDEO_BOOKMARKS_KEY = 'videoBookmarks';
const YT_CHANNELS_KEY = 'ytChannelSpeeds';
const MAX_IMPORT_BYTES = 512 * 1024;
const MAX_BOOKMARK_NOTE_LEN = 120;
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
const MAX_UI_LABEL_LEN = 60;
const VALID_OSD_POSITIONS = new Set(['top-right', 'top-left', 'center', 'bottom-center']);
const VALID_CORNER_POSITIONS = new Set(['top-right', 'top-left', 'bottom-right', 'bottom-left']);
const VALID_TRIGGER_MODES = new Set(['mouse', 'key', 'both']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const DEFAULT_SECTION_ORDER = [
  'main.speedReadout',
  'main.slider',
  'main.presets',
  'main.fineControls',
  'main.timeCard',
  'main.quickSave',
  'main.shortcutsHint',
  'settings.osd',
  'settings.corner',
  'settings.boost',
  'settings.blockedSites',
  'settings.ytChannels',
  'settings.savedSites',
  'settings.backup'
];

const DEFAULT_BUTTON_ORDER = [
  'btn.preset.1',
  'btn.preset.1.25',
  'btn.preset.1.5',
  'btn.preset.2',
  'btn.preset.3',
  'btn.fineMinus',
  'btn.reset',
  'btn.finePlus'
];

const DEFAULT_UI_LABELS = {
  'main.timeCard': 'الوقت المتبقي الفعلي',
  'settings.osd': 'المؤشر العائم الذكي والوقت المتبقي',
  'settings.corner': 'المؤشر العائم في الزاوية',
  'settings.boost': 'التسريع بالضغط المطوّل (Hold-to-Boost)',
  'settings.blockedSites': 'المواقع المحظورة',
  'settings.ytChannels': 'قنوات يوتيوب المحفوظة',
  'settings.savedSites': 'المواقع المحفوظة',
  'settings.backup': 'النسخ الاحتياطي للإعدادات (JSON)',
  'btn.preset.1': '1x',
  'btn.preset.1.25': '1.25x',
  'btn.preset.1.5': '1.5x',
  'btn.preset.2': '2x',
  'btn.preset.3': '3x',
  'btn.fineMinus': '-0.1x',
  'btn.reset': 'إرجاع 1x',
  'btn.finePlus': '+0.1x'
};

const VALID_SECTION_IDS = new Set(DEFAULT_SECTION_ORDER);
const VALID_BUTTON_IDS = new Set(DEFAULT_BUTTON_ORDER);
const ALL_UI_IDS = new Set([...DEFAULT_SECTION_ORDER, ...DEFAULT_BUTTON_ORDER]);

const DEFAULT_UI_SETTINGS = {
  osdEnabled: true,
  osdShowRemaining: true,
  osdPosition: 'top-right',
  shiftWheelSpeed: true,
  ytInPlayerRemaining: true,
  cornerIndicatorEnabled: false,
  cornerIndicatorPosition: 'top-right'
};

const DEFAULT_HOLD_TO_BOOST = {
  enabled: true,
  speed: 2.0,
  holdDelayMs: 280,
  triggerMode: 'mouse',
  boostKey: 'Space'
};

let currentTabId = null;
let currentTabUrl = '';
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
let uiLayout = {
  sectionOrder: [...DEFAULT_SECTION_ORDER],
  buttonOrder: [...DEFAULT_BUTTON_ORDER],
  labels: {},
  hidden: {}
};
let holdToBoost = { ...DEFAULT_HOLD_TO_BOOST };
let siteRules = {};
let autoConflictGuardEnabled = true;
let allVideoBookmarks = {};
let currentBookmarkVideoTime = null;
let hasActiveBookmarkVideo = false;
let pendingUpdateVersion = null;
let pendingUpdateUrl = null;
let backupStatusTimer = null;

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
  bookmarksViewEl.classList.add('hidden');
  settingsViewEl.classList.remove('hidden');
}

function closeSettingsView() {
  settingsViewEl.classList.add('hidden');
  bookmarksViewEl.classList.add('hidden');
  mainViewEl.classList.remove('hidden');
}

function isSettingsOpen() {
  return !settingsViewEl.classList.contains('hidden');
}

function isBookmarksOpen() {
  return Boolean(bookmarksViewEl && !bookmarksViewEl.classList.contains('hidden'));
}

async function openBookmarksView() {
  mainViewEl.classList.add('hidden');
  settingsViewEl.classList.add('hidden');
  bookmarksViewEl.classList.remove('hidden');
  renderBookmarksList();
  await queryActiveTabVideoTime();
}

function closeBookmarksView() {
  bookmarksViewEl.classList.add('hidden');
  settingsViewEl.classList.add('hidden');
  mainViewEl.classList.remove('hidden');
}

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

function sendRuntimeMessageWithTimeout(payload, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('MESSAGE_TIMEOUT'));
    }, timeoutMs);

    chrome.runtime
      .sendMessage(payload)
      .then((res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      });
  });
}

function formatSpeed(val) {
  const n = Number(val) || 1;
  if (Math.abs(n - Math.round(n)) < 0.001) return n.toFixed(1);
  if (Math.abs(n * 10 - Math.round(n * 10)) < 0.001) return n.toFixed(1);
  return n.toFixed(2);
}

const SLIDER_STOPS = [0.25, 1, 2, 4, 6, 8];

function speedToSliderPos(speed) {
  const s = Math.max(0.25, Math.min(8, Number(speed) || 1));
  const segCount = SLIDER_STOPS.length - 1;
  const segPct = 100 / segCount;
  for (let i = 0; i < segCount; i++) {
    const low = SLIDER_STOPS[i];
    const high = SLIDER_STOPS[i + 1];
    if (s <= high || i === segCount - 1) {
      const t = (s - low) / (high - low);
      return Math.round((i * segPct + t * segPct) * 100) / 100;
    }
  }
  return 20;
}

function sliderPosToSpeed(pos) {
  const p = Math.max(0, Math.min(100, Number(pos) || 0));
  const segCount = SLIDER_STOPS.length - 1;
  const segPct = 100 / segCount;
  for (let i = 0; i <= segCount; i++) {
    if (Math.abs(p - i * segPct) < 1e-6) {
      return SLIDER_STOPS[i];
    }
  }
  const idx = Math.min(segCount - 1, Math.floor(p / segPct));
  const t = (p - idx * segPct) / segPct;
  const raw = SLIDER_STOPS[idx] + t * (SLIDER_STOPS[idx + 1] - SLIDER_STOPS[idx]);
  const step = raw > 2 ? 0.1 : 0.05;
  const rounded = Math.round(raw / step) * step;
  return Number(Math.max(0.25, Math.min(8, rounded)).toFixed(2));
}

function updateSliderFill(speed) {
  const pos = speedToSliderPos(speed);
  speedSliderEl.value = String(pos);
  speedSliderEl.style.setProperty('--progress', `${pos}%`);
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

function getUiLabel(id, fallback) {
  const custom = uiLayout && uiLayout.labels && uiLayout.labels[id];
  return typeof custom === 'string' && custom.trim() ? custom.trim() : fallback;
}

function renderSavedSitesList() {
  const entries = Object.entries(allSiteDefaults || {}).sort((a, b) => a[0].localeCompare(b[0]));
  savedSitesLabel.textContent = `${getUiLabel('settings.savedSites', DEFAULT_UI_LABELS['settings.savedSites'])} (${entries.length})`;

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

  savedYtChannelsLabel.textContent = `${getUiLabel('settings.ytChannels', DEFAULT_UI_LABELS['settings.ytChannels'])} (${entries.length})`;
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
      if (
        isBookmarksOpen() &&
        document.activeElement !== bookmarkNoteInput &&
        !(bookmarkNoteInput && bookmarkNoteInput.value.trim())
      ) {
        if (info.hasVideo && Number.isFinite(info.currentTime)) {
          hasActiveBookmarkVideo = true;
          currentBookmarkVideoTime = Math.max(0, Math.floor(info.currentTime));
          bookmarkCurrentTimeEl.textContent = formatTimestamp(currentBookmarkVideoTime);
          saveBookmarkBtn.disabled = false;
        }
      }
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

function createDefaultUiLayout() {
  return {
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    buttonOrder: [...DEFAULT_BUTTON_ORDER],
    labels: {},
    hidden: {}
  };
}

function mergeOrderList(rawOrder, defaults, validSet) {
  const result = [];
  const seen = new Set();
  if (Array.isArray(rawOrder)) {
    for (const id of rawOrder) {
      if (typeof id === 'string' && validSet.has(id) && !seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    }
  }
  for (const id of defaults) {
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

function sanitizeUiLayout(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultUiLayout();
  }
  const sectionOrder = mergeOrderList(raw.sectionOrder, DEFAULT_SECTION_ORDER, VALID_SECTION_IDS);
  const buttonOrder = mergeOrderList(raw.buttonOrder, DEFAULT_BUTTON_ORDER, VALID_BUTTON_IDS);
  const labels = {};
  if (raw.labels && typeof raw.labels === 'object' && !Array.isArray(raw.labels)) {
    for (const [k, v] of Object.entries(raw.labels)) {
      if (FORBIDDEN_KEYS.has(k) || !ALL_UI_IDS.has(k)) continue;
      if (typeof v === 'string') {
        const trimmed = v.trim().slice(0, MAX_UI_LABEL_LEN);
        if (trimmed) labels[k] = trimmed;
      }
    }
  }
  const hidden = {};
  if (raw.hidden && typeof raw.hidden === 'object' && !Array.isArray(raw.hidden)) {
    for (const [k, v] of Object.entries(raw.hidden)) {
      if (FORBIDDEN_KEYS.has(k) || !ALL_UI_IDS.has(k)) continue;
      if (v === true) hidden[k] = true;
    }
  }
  return { sectionOrder, buttonOrder, labels, hidden };
}

function reorderContainerChildren(container, orderIds) {
  if (!container) return;
  for (const id of orderIds) {
    const child = container.querySelector(`:scope > [data-ui-id="${id}"]`);
    if (child && child.parentElement === container) {
      container.appendChild(child);
    }
  }
}

function applyUiLayout(layout) {
  uiLayout = sanitizeUiLayout(layout);

  // Reorder existing DOM nodes inside their containers (preserves all event listeners)
  reorderContainerChildren(mainSpeedPanelEl, uiLayout.sectionOrder);
  reorderContainerChildren(settingsScrollEl, uiLayout.sectionOrder);
  reorderContainerChildren(presetsGroupEl, uiLayout.buttonOrder);
  reorderContainerChildren(fineControlsGroupEl, uiLayout.buttonOrder);

  // Apply custom labels (leaf text targets only, falling back to defaults)
  document.querySelectorAll('[data-ui-label]').forEach((el) => {
    const id = el.getAttribute('data-ui-label');
    if (!id) return;
    const defaultText = DEFAULT_UI_LABELS[id] || '';
    const customText = uiLayout.labels[id];
    el.textContent = customText ? customText : defaultText;
  });

  // Apply visibility via dedicated .ui-hidden class (independent from dynamic .hidden)
  document.querySelectorAll('[data-ui-id]').forEach((el) => {
    const id = el.getAttribute('data-ui-id');
    if (!id) return;
    el.classList.toggle('ui-hidden', Boolean(uiLayout.hidden[id]));
  });

  // Collapse button rows cleanly if every child button inside is hidden
  [presetsGroupEl, fineControlsGroupEl].forEach((groupEl) => {
    if (!groupEl) return;
    const buttons = Array.from(groupEl.querySelectorAll(':scope > [data-ui-id]'));
    const allHidden = buttons.length > 0 && buttons.every((b) => b.classList.contains('ui-hidden'));
    groupEl.classList.toggle('ui-empty-group', allHidden);
  });

  // Keep dynamic count headings synced with custom base labels
  renderSavedSitesList();
  renderSavedYtChannelsList();
}

async function loadPopupUiSettings() {
  try {
    const [data, localData] = await Promise.all([
      chrome.storage.sync.get([
        UI_SETTINGS_KEY,
        UI_LAYOUT_KEY,
        HOLD_TO_BOOST_KEY,
        SITE_RULES_KEY,
        AUTO_CONFLICT_GUARD_KEY
      ]),
      chrome.storage.local.get(VIDEO_BOOKMARKS_KEY)
    ]);
    if (data && data[UI_SETTINGS_KEY] && typeof data[UI_SETTINGS_KEY] === 'object') {
      uiSettings = { ...DEFAULT_UI_SETTINGS, ...data[UI_SETTINGS_KEY] };
    }
    uiLayout = sanitizeUiLayout(data && data[UI_LAYOUT_KEY]);
    holdToBoost = sanitizeHoldToBoost(data && data[HOLD_TO_BOOST_KEY]);
    siteRules = sanitizeSiteRulesMap(data && data[SITE_RULES_KEY]);
    autoConflictGuardEnabled =
      data && typeof data[AUTO_CONFLICT_GUARD_KEY] === 'boolean'
        ? data[AUTO_CONFLICT_GUARD_KEY]
        : true;
    allVideoBookmarks = sanitizeVideoBookmarksMap(localData && localData[VIDEO_BOOKMARKS_KEY]);
  } catch (_) {}
  renderUiSettings();
  renderHoldToBoostSettings();
  renderSiteRulesUI();
  updateBookmarksCountBadge();
  applyUiLayout(uiLayout);
}

async function savePopupUiSettings(partial) {
  uiSettings = { ...uiSettings, ...partial };
  renderUiSettings();
  try {
    await chrome.storage.sync.set({ [UI_SETTINGS_KEY]: uiSettings });
  } catch (_) {}
}

function normalizeHostName(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let str = raw.trim();
  if (!str) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(str)) {
    try {
      const u = new URL(str);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      const h = u.hostname.toLowerCase().replace(/^www\./, '');
      return h && (h.includes('.') || h === 'localhost' || h.startsWith('[')) ? h : null;
    } catch (_) {
      return null;
    }
  }
  const bare = str.toLowerCase().replace(/^www\./, '').replace(/\/.*$/, '').replace(/:\d+$/, '');
  return bare && !FORBIDDEN_KEYS.has(bare) && (bare.includes('.') || bare === 'localhost' || bare.startsWith('['))
    ? bare
    : null;
}

function isInternalBrowserUrl(url) {
  if (!url || typeof url !== 'string') return true;
  return /^(chrome|edge|about|chrome-extension|view-source|devtools|brave|opera|vivaldi):/i.test(url.trim());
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
  const triggerMode = VALID_TRIGGER_MODES.has(src.triggerMode)
    ? src.triggerMode
    : DEFAULT_HOLD_TO_BOOST.triggerMode;
  const boostKey =
    typeof src.boostKey === 'string' && src.boostKey.trim() && src.boostKey.trim().length <= 32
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

function sanitizeSiteRulesMap(raw) {
  const clean = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
  for (const [k, v] of Object.entries(raw)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    const host = normalizeHostName(k);
    if (!host || !v || typeof v !== 'object' || Array.isArray(v)) continue;
    const entry = {};
    if (v.disabled === true) entry.disabled = true;
    if (v.disableShortcuts === true) entry.disableShortcuts = true;
    if (v.autoConflict === true) entry.autoConflict = true;
    if (v.forceAllowShortcuts === true) entry.forceAllowShortcuts = true;
    if (Object.keys(entry).length > 0) {
      clean[host] = entry;
    }
  }
  return clean;
}

function sanitizeVideoBookmarksMap(raw) {
  const clean = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
  for (const [k, list] of Object.entries(raw)) {
    if (FORBIDDEN_KEYS.has(k) || typeof k !== 'string' || !k.trim()) continue;
    const urlKey = normalizeVideoUrl(k.trim());
    if (!urlKey || FORBIDDEN_KEYS.has(urlKey) || !Array.isArray(list)) continue;
    const items = Array.isArray(clean[urlKey]) ? clean[urlKey] : [];
    for (const item of list) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const timeNum = Number(item.time);
      if (!Number.isFinite(timeNum) || timeNum < 0) continue;
      const time = Math.floor(timeNum);
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 64)
          : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const note = typeof item.note === 'string' ? item.note.trim().slice(0, MAX_BOOKMARK_NOTE_LEN) : '';
      const label =
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim().slice(0, 32)
          : formatTimestamp(time);
      const createdNum = Number(item.createdAt);
      const createdAt = Number.isFinite(createdNum) && createdNum >= 0 ? Math.floor(createdNum) : Date.now();
      items.push({ id, time, label, note, createdAt });
    }
    if (items.length > 0) {
      items.sort((a, b) => a.time - b.time);
      clean[urlKey] = items;
    }
  }
  return clean;
}

function getCurrentNormalizedVideoUrl() {
  if (!currentTabUrl || isInternalBrowserUrl(currentTabUrl)) return '';
  return normalizeVideoUrl(currentTabUrl);
}

function updateBookmarksCountBadge() {
  if (!bookmarksCountBadge) return;
  const urlKey = getCurrentNormalizedVideoUrl();
  const count = urlKey && Array.isArray(allVideoBookmarks[urlKey]) ? allVideoBookmarks[urlKey].length : 0;
  if (count > 0) {
    bookmarksCountBadge.textContent = String(count);
    bookmarksCountBadge.classList.remove('hidden');
  } else {
    bookmarksCountBadge.textContent = '0';
    bookmarksCountBadge.classList.add('hidden');
  }
}

async function queryActiveTabVideoTime() {
  if (!currentTabId || isInternalBrowserUrl(currentTabUrl)) {
    hasActiveBookmarkVideo = false;
    currentBookmarkVideoTime = null;
    if (bookmarkCurrentTimeEl) bookmarkCurrentTimeEl.textContent = '--:--';
    if (saveBookmarkBtn) saveBookmarkBtn.disabled = true;
    return null;
  }

  try {
    const res = await chrome.tabs.sendMessage(currentTabId, { type: 'TVS_GET_VIDEO_TIME' });
    if (res && res.ok && res.hasVideo && Number.isFinite(res.time)) {
      hasActiveBookmarkVideo = true;
      currentBookmarkVideoTime = Math.max(0, Math.floor(res.time));
      bookmarkCurrentTimeEl.textContent = formatTimestamp(currentBookmarkVideoTime);
      saveBookmarkBtn.disabled = false;
      return res;
    }
  } catch (_) {}

  if (cachedTimeInfo && cachedTimeInfo.hasVideo && Number.isFinite(cachedTimeInfo.currentTime)) {
    hasActiveBookmarkVideo = true;
    currentBookmarkVideoTime = Math.max(0, Math.floor(cachedTimeInfo.currentTime));
    bookmarkCurrentTimeEl.textContent = formatTimestamp(currentBookmarkVideoTime);
    saveBookmarkBtn.disabled = false;
    return {
      ok: true,
      hasVideo: true,
      time: cachedTimeInfo.currentTime,
      duration: cachedTimeInfo.duration
    };
  }

  hasActiveBookmarkVideo = false;
  currentBookmarkVideoTime = null;
  bookmarkCurrentTimeEl.textContent = '--:--';
  saveBookmarkBtn.disabled = true;
  return null;
}

function renderBookmarksList() {
  if (!bookmarksListEl || !bookmarksEmptyStateEl) return;
  const urlKey = getCurrentNormalizedVideoUrl();
  const list =
    urlKey && Array.isArray(allVideoBookmarks[urlKey])
      ? [...allVideoBookmarks[urlKey]].sort((a, b) => a.time - b.time)
      : [];

  bookmarksListEl.innerHTML = '';
  if (list.length === 0) {
    bookmarksListEl.classList.add('hidden');
    bookmarksEmptyStateEl.classList.remove('hidden');
    return;
  }

  bookmarksEmptyStateEl.classList.add('hidden');
  bookmarksListEl.classList.remove('hidden');

  for (const item of list) {
    const row = document.createElement('div');
    row.className = 'bookmark-item';

    const jumpBtn = document.createElement('button');
    jumpBtn.className = 'bookmark-jump-pill';
    jumpBtn.type = 'button';
    jumpBtn.dataset.time = String(item.time);
    jumpBtn.textContent = item.label || formatTimestamp(item.time);
    jumpBtn.addEventListener('click', () => handleJumpToBookmark(item.time));

    const noteSpan = document.createElement('span');
    noteSpan.className = 'bookmark-note-text';
    if (item.note) {
      noteSpan.textContent = item.note;
    } else {
      noteSpan.textContent = 'بدون ملاحظة';
      noteSpan.classList.add('is-empty');
    }

    const delBtn = document.createElement('button');
    delBtn.className = 'bookmark-del-btn';
    delBtn.type = 'button';
    delBtn.title = 'حذف';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => handleDeleteBookmark(item.id));

    row.appendChild(jumpBtn);
    row.appendChild(noteSpan);
    row.appendChild(delBtn);
    bookmarksListEl.appendChild(row);
  }
}

async function handleSaveBookmarkFromPopup() {
  const urlKey = getCurrentNormalizedVideoUrl();
  if (!urlKey) return;

  if (!hasActiveBookmarkVideo || currentBookmarkVideoTime === null) {
    const live = await queryActiveTabVideoTime();
    if (!live || !live.hasVideo) return;
  }

  const time = Math.max(0, Math.floor(currentBookmarkVideoTime || 0));
  const note = ((bookmarkNoteInput && bookmarkNoteInput.value) || '').trim().slice(0, MAX_BOOKMARK_NOTE_LEN);

  try {
    const stored = await chrome.storage.local.get(VIDEO_BOOKMARKS_KEY);
    const map = sanitizeVideoBookmarksMap(stored && stored[VIDEO_BOOKMARKS_KEY]);
    const list = Array.isArray(map[urlKey]) ? [...map[urlKey]] : [];
    let id = Date.now().toString(36);
    if (list.some((b) => b.id === id)) {
      id = `${id}_${Math.random().toString(36).slice(2, 5)}`;
    }
    list.push({
      id,
      time,
      label: formatTimestamp(time),
      note,
      createdAt: Date.now()
    });
    list.sort((a, b) => a.time - b.time);
    map[urlKey] = list;
    allVideoBookmarks = map;
    await chrome.storage.local.set({ [VIDEO_BOOKMARKS_KEY]: map });
    if (bookmarkNoteInput) bookmarkNoteInput.value = '';
    updateBookmarksCountBadge();
    renderBookmarksList();
    queryActiveTabVideoTime();
  } catch (_) {}
}

async function handleJumpToBookmark(time) {
  if (!currentTabId || !Number.isFinite(time) || time < 0) return;
  const targetSec = Math.max(0, Math.floor(time));
  currentBookmarkVideoTime = targetSec;
  if (bookmarkCurrentTimeEl) {
    bookmarkCurrentTimeEl.textContent = formatTimestamp(targetSec);
  }
  try {
    await chrome.tabs.sendMessage(currentTabId, {
      type: 'TVS_SEEK_TO_TIME',
      time: targetSec
    });
  } catch (_) {}
}

async function handleDeleteBookmark(bookmarkId) {
  const urlKey = getCurrentNormalizedVideoUrl();
  if (!urlKey || !bookmarkId) return;
  try {
    const stored = await chrome.storage.local.get(VIDEO_BOOKMARKS_KEY);
    const map = sanitizeVideoBookmarksMap(stored && stored[VIDEO_BOOKMARKS_KEY]);
    const list = Array.isArray(map[urlKey]) ? map[urlKey].filter((item) => item.id !== bookmarkId) : [];
    if (list.length > 0) {
      map[urlKey] = list;
    } else {
      delete map[urlKey];
    }
    allVideoBookmarks = map;
    await chrome.storage.local.set({ [VIDEO_BOOKMARKS_KEY]: map });
    updateBookmarksCountBadge();
    renderBookmarksList();
  } catch (_) {}
}

function renderHoldToBoostSettings() {
  const on = Boolean(holdToBoost.enabled);
  optBoostEnabled.checked = on;
  boostControlsWrap.classList.toggle('is-disabled', !on);
  optBoostSpeed.value = String(holdToBoost.speed);
  optBoostDelay.value = String(holdToBoost.holdDelayMs);
  optBoostSpeed.disabled = !on;
  optBoostDelay.disabled = !on;

  boostTriggerBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.trigger === holdToBoost.triggerMode);
    btn.disabled = !on;
  });

  const keyNeeded = on && (holdToBoost.triggerMode === 'key' || holdToBoost.triggerMode === 'both');
  optBoostKey.disabled = !keyNeeded;
  boostKeyRow.classList.toggle('is-disabled', !keyNeeded);
  const hasOption = Array.from(optBoostKey.options).some((o) => o.value === holdToBoost.boostKey);
  if (!hasOption && holdToBoost.boostKey) {
    const opt = document.createElement('option');
    opt.value = holdToBoost.boostKey;
    opt.textContent = holdToBoost.boostKey;
    optBoostKey.appendChild(opt);
  }
  optBoostKey.value = holdToBoost.boostKey;
}

async function saveHoldToBoost(partial) {
  holdToBoost = sanitizeHoldToBoost({ ...holdToBoost, ...partial });
  renderHoldToBoostSettings();
  try {
    await chrome.storage.sync.set({ [HOLD_TO_BOOST_KEY]: holdToBoost });
  } catch (_) {}
  if (currentTabId && !isInternalBrowserUrl(currentTabUrl)) {
    chrome.tabs.sendMessage(currentTabId, {
      type: 'TVS_HOLD_TO_BOOST_UPDATED',
      holdToBoost
    }).catch(() => {});
  }
}

function renderSiteRulesUI() {
  if (autoConflictGuardToggle) {
    autoConflictGuardToggle.checked = Boolean(autoConflictGuardEnabled);
  }
  siteRulePrimaryLabel.textContent = 'تعطيل الإضافة في هذا الموقع';

  const host = (currentHost && normalizeHostName(currentHost)) || normalizeHostName(currentTabUrl);
  const internalPage = isInternalBrowserUrl(currentTabUrl) || !host;

  if (internalPage) {
    siteRulesCurrentHostEl.textContent = 'صفحة داخلية للمتصفح';
    siteRulesCurrentHostEl.classList.add('internal');
    optSiteRulePrimary.checked = false;
    optSiteRuleNoShortcuts.checked = false;
    optSiteRulePrimary.disabled = true;
    optSiteRuleNoShortcuts.disabled = true;
    siteRulePrimaryRow.classList.add('is-disabled');
    siteRuleShortcutsRow.classList.add('is-disabled');
    if (autoConflictBanner) autoConflictBanner.classList.add('hidden');
  } else {
    siteRulesCurrentHostEl.textContent = host;
    siteRulesCurrentHostEl.classList.remove('internal');
    const rule = (siteRules && siteRules[host]) || {};
    optSiteRulePrimary.disabled = false;
    optSiteRuleNoShortcuts.disabled = false;
    siteRulePrimaryRow.classList.remove('is-disabled');
    siteRuleShortcutsRow.classList.remove('is-disabled');
    optSiteRulePrimary.checked = Boolean(rule.disabled);
    optSiteRuleNoShortcuts.checked = Boolean(rule.disableShortcuts);

    const isAutoExcluded =
      rule.forceAllowShortcuts !== true &&
      (rule.autoConflict === true || (autoConflictGuardEnabled && isBuiltinConflictHost(host)));
    if (autoConflictBanner) {
      autoConflictBanner.classList.toggle('hidden', !isAutoExcluded);
    }
  }

  const displayEntries = Object.entries(siteRules || {}).map(([ruleHost, rule]) => ({
    host: ruleHost,
    rule: rule || {},
    isBuiltinOnly: false
  }));

  const hasCurrentBuiltinAuto =
    !internalPage &&
    Boolean(host) &&
    Boolean(autoConflictGuardEnabled) &&
    isBuiltinConflictHost(host) &&
    !Object.prototype.hasOwnProperty.call(siteRules || {}, host);

  if (hasCurrentBuiltinAuto) {
    displayEntries.push({
      host,
      rule: { autoConflict: true },
      isBuiltinOnly: true
    });
  }

  displayEntries.sort((a, b) => a.host.localeCompare(b.host));
  savedSiteRulesLabel.textContent = `المواقع المحظورة (${displayEntries.length})`;
  siteRulesListEl.innerHTML = '';

  if (displayEntries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'sites-empty';
    empty.textContent = 'لا توجد مواقع محظورة';
    siteRulesListEl.appendChild(empty);
    return;
  }

  for (const { host: ruleHost, rule, isBuiltinOnly } of displayEntries) {
    const row = document.createElement('div');
    row.className = 'site-item';

    const hostSpan = document.createElement('span');
    hostSpan.className = 'site-item-host';
    hostSpan.textContent = ruleHost;

    const right = document.createElement('div');
    right.className = 'site-item-right';

    const tags = document.createElement('div');
    tags.className = 'rule-tags';

    if (rule.disabled) {
      const t = document.createElement('span');
      t.className = 'rule-tag disabled';
      t.textContent = 'معطّل';
      tags.appendChild(t);
    }
    if (rule.disableShortcuts) {
      const t = document.createElement('span');
      t.className = 'rule-tag';
      t.textContent = 'بلا اختصارات';
      tags.appendChild(t);
    }
    const showAutoTag =
      !rule.forceAllowShortcuts &&
      (Boolean(rule.autoConflict) || (Boolean(autoConflictGuardEnabled) && isBuiltinConflictHost(ruleHost)));
    if (showAutoTag) {
      const t = document.createElement('span');
      t.className = 'rule-tag auto';
      t.textContent = '(تلقائي)';
      tags.appendChild(t);
    }
    if (rule.forceAllowShortcuts) {
      const t = document.createElement('span');
      t.className = 'rule-tag force-allow';
      t.textContent = 'مُفعّل إجبارياً';
      tags.appendChild(t);
    }

    const delBtn = document.createElement('button');
    delBtn.className = 'site-del-btn';
    delBtn.type = 'button';
    delBtn.title = isBuiltinOnly
      ? 'إلغاء الحظر التلقائي لهذا الموقع'
      : rule.forceAllowShortcuts && autoConflictGuardEnabled && isBuiltinConflictHost(ruleHost)
        ? 'إزالة الاستثناء والعودة للحظر التلقائي'
        : 'إزالة الموقع';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => removeSiteRuleHost(ruleHost));

    right.appendChild(tags);
    right.appendChild(delBtn);
    row.appendChild(hostSpan);
    row.appendChild(right);
    siteRulesListEl.appendChild(row);
  }
}

async function saveSiteRulesState() {
  siteRules = sanitizeSiteRulesMap(siteRules);
  renderSiteRulesUI();
  try {
    await chrome.storage.sync.set({
      [SITE_RULES_KEY]: siteRules
    });
  } catch (_) {}
}

async function updateSiteRuleForHost(rawHost, patch) {
  const host = normalizeHostName(rawHost);
  if (!host) return;
  const existing = { ...(siteRules[host] || {}) };
  Object.assign(existing, patch);
  if (!existing.disabled) delete existing.disabled;
  if (!existing.disableShortcuts) delete existing.disableShortcuts;
  if (!existing.autoConflict) delete existing.autoConflict;
  if (!existing.forceAllowShortcuts) delete existing.forceAllowShortcuts;

  if (Object.keys(existing).length === 0) {
    delete siteRules[host];
  } else {
    siteRules[host] = existing;
  }
  await saveSiteRulesState();
}

async function updateCurrentSiteRule(patch) {
  const host = (currentHost && normalizeHostName(currentHost)) || normalizeHostName(currentTabUrl);
  if (!host || isInternalBrowserUrl(currentTabUrl)) return;
  await updateSiteRuleForHost(host, patch);
}

async function removeSiteRuleHost(host) {
  const cleanHost = normalizeHostName(host);
  if (!cleanHost) return;
  if (siteRules[cleanHost]) {
    delete siteRules[cleanHost];
    await saveSiteRulesState();
    return;
  }
  if (autoConflictGuardEnabled && isBuiltinConflictHost(cleanHost)) {
    await updateSiteRuleForHost(cleanHost, {
      forceAllowShortcuts: true,
      autoConflict: false,
      disableShortcuts: false
    });
  }
}

function showBackupStatus(message, isError = false) {
  clearTimeout(backupStatusTimer);
  backupStatusMsg.textContent = message;
  backupStatusMsg.classList.remove('hidden', 'ok', 'err');
  backupStatusMsg.classList.add(isError ? 'err' : 'ok');
  backupStatusTimer = setTimeout(() => {
    backupStatusMsg.classList.add('hidden');
  }, 4500);
}

async function handleExportSettings() {
  try {
    const [syncData, localData] = await Promise.all([
      chrome.storage.sync.get([
        UI_SETTINGS_KEY,
        UI_LAYOUT_KEY,
        HOLD_TO_BOOST_KEY,
        SITE_RULES_KEY,
        AUTO_CONFLICT_GUARD_KEY,
        YT_CHANNELS_KEY
      ]),
      chrome.storage.local.get([SITE_DEFAULTS_KEY, VIDEO_BOOKMARKS_KEY])
    ]);

    const payload = {
      app: 'TabVideoSpeed',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      settings: {
        tvsUiSettings: {
          ...DEFAULT_UI_SETTINGS,
          ...(syncData && syncData[UI_SETTINGS_KEY] && typeof syncData[UI_SETTINGS_KEY] === 'object'
            ? syncData[UI_SETTINGS_KEY]
            : {})
        },
        uiLayout: sanitizeUiLayout(syncData && syncData[UI_LAYOUT_KEY]),
        holdToBoost: sanitizeHoldToBoost(syncData && syncData[HOLD_TO_BOOST_KEY]),
        autoConflictGuardEnabled:
          syncData && typeof syncData[AUTO_CONFLICT_GUARD_KEY] === 'boolean'
            ? syncData[AUTO_CONFLICT_GUARD_KEY]
            : true,
        siteRules: sanitizeSiteRulesMap(syncData && syncData[SITE_RULES_KEY]),
        siteDefaults:
          localData && localData[SITE_DEFAULTS_KEY] && typeof localData[SITE_DEFAULTS_KEY] === 'object'
            ? localData[SITE_DEFAULTS_KEY]
            : {},
        ytChannelSpeeds:
          syncData && syncData[YT_CHANNELS_KEY] && typeof syncData[YT_CHANNELS_KEY] === 'object'
            ? syncData[YT_CHANNELS_KEY]
            : {},
        videoBookmarks: sanitizeVideoBookmarksMap(localData && localData[VIDEO_BOOKMARKS_KEY])
      }
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tabvideospeed-settings.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showBackupStatus('تم تصدير الإعدادات بنجاح.');
  } catch (err) {
    showBackupStatus(`فشل التصدير: ${(err && err.message) || 'خطأ غير متوقع'}`, true);
  }
}

function validateAndSanitizeImport(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { error: 'ملف JSON غير صالح.' };
  }
  if (parsed.app !== 'TabVideoSpeed' || parsed.schemaVersion !== 1) {
    return { error: 'صيغة الملف غير متوافقة مع TabVideoSpeed.' };
  }
  const s = parsed.settings;
  if (!s || typeof s !== 'object' || Array.isArray(s)) {
    return { error: 'قسم settings مفقود أو غير صالح.' };
  }

  const syncWrite = {};
  let localSiteDefaults = null;
  let localVideoBookmarks = null;

  if (s.tvsUiSettings !== undefined) {
    if (!s.tvsUiSettings || typeof s.tvsUiSettings !== 'object' || Array.isArray(s.tvsUiSettings)) {
      return { error: 'قيمة tvsUiSettings غير صالحة.' };
    }
    const rawUi = s.tvsUiSettings;
    if (rawUi.osdPosition !== undefined && !VALID_OSD_POSITIONS.has(rawUi.osdPosition)) {
      return { error: 'موضع المؤشر (osdPosition) غير صالح.' };
    }
    if (
      rawUi.cornerIndicatorPosition !== undefined &&
      !VALID_CORNER_POSITIONS.has(rawUi.cornerIndicatorPosition)
    ) {
      return { error: 'زاوية المؤشر العائم (cornerIndicatorPosition) غير صالحة.' };
    }
    syncWrite[UI_SETTINGS_KEY] = {
      osdEnabled: typeof rawUi.osdEnabled === 'boolean' ? rawUi.osdEnabled : DEFAULT_UI_SETTINGS.osdEnabled,
      osdShowRemaining:
        typeof rawUi.osdShowRemaining === 'boolean'
          ? rawUi.osdShowRemaining
          : DEFAULT_UI_SETTINGS.osdShowRemaining,
      osdPosition: VALID_OSD_POSITIONS.has(rawUi.osdPosition)
        ? rawUi.osdPosition
        : DEFAULT_UI_SETTINGS.osdPosition,
      shiftWheelSpeed:
        typeof rawUi.shiftWheelSpeed === 'boolean'
          ? rawUi.shiftWheelSpeed
          : DEFAULT_UI_SETTINGS.shiftWheelSpeed,
      ytInPlayerRemaining:
        typeof rawUi.ytInPlayerRemaining === 'boolean'
          ? rawUi.ytInPlayerRemaining
          : DEFAULT_UI_SETTINGS.ytInPlayerRemaining,
      cornerIndicatorEnabled:
        typeof rawUi.cornerIndicatorEnabled === 'boolean'
          ? rawUi.cornerIndicatorEnabled
          : DEFAULT_UI_SETTINGS.cornerIndicatorEnabled,
      cornerIndicatorPosition: VALID_CORNER_POSITIONS.has(rawUi.cornerIndicatorPosition)
        ? rawUi.cornerIndicatorPosition
        : DEFAULT_UI_SETTINGS.cornerIndicatorPosition
    };
  }

  if (s.uiLayout !== undefined) {
    if (!s.uiLayout || typeof s.uiLayout !== 'object' || Array.isArray(s.uiLayout)) {
      return { error: 'قيمة uiLayout غير صالحة.' };
    }
    const ul = s.uiLayout;
    if (ul.sectionOrder !== undefined && !Array.isArray(ul.sectionOrder)) {
      return { error: 'قيمة uiLayout.sectionOrder غير صالحة.' };
    }
    if (ul.buttonOrder !== undefined && !Array.isArray(ul.buttonOrder)) {
      return { error: 'قيمة uiLayout.buttonOrder غير صالحة.' };
    }
    if (ul.labels !== undefined && (!ul.labels || typeof ul.labels !== 'object' || Array.isArray(ul.labels))) {
      return { error: 'قيمة uiLayout.labels غير صالحة.' };
    }
    if (ul.hidden !== undefined && (!ul.hidden || typeof ul.hidden !== 'object' || Array.isArray(ul.hidden))) {
      return { error: 'قيمة uiLayout.hidden غير صالحة.' };
    }
    syncWrite[UI_LAYOUT_KEY] = sanitizeUiLayout(ul);
  }

  if (s.holdToBoost !== undefined) {
    if (!s.holdToBoost || typeof s.holdToBoost !== 'object' || Array.isArray(s.holdToBoost)) {
      return { error: 'قيمة holdToBoost غير صالحة.' };
    }
    const hb = s.holdToBoost;
    if (hb.speed !== undefined) {
      const sp = Number(hb.speed);
      if (!Number.isFinite(sp) || sp < 1.25 || sp > 16) {
        return { error: 'سرعة الضغط المطوّل يجب أن تكون بين 1.25 و 16.' };
      }
    }
    if (hb.holdDelayMs !== undefined) {
      const dl = Number(hb.holdDelayMs);
      if (!Number.isFinite(dl) || dl < 100 || dl > 1500) {
        return { error: 'مهلة الضغط المطوّل يجب أن تكون بين 100 و 1500 مللي ثانية.' };
      }
    }
    if (hb.triggerMode !== undefined && !VALID_TRIGGER_MODES.has(hb.triggerMode)) {
      return { error: 'وضع تفعيل الضغط المطوّل غير صالح.' };
    }
    syncWrite[HOLD_TO_BOOST_KEY] = sanitizeHoldToBoost(hb);
  }

  if (s.autoConflictGuardEnabled !== undefined) {
    if (typeof s.autoConflictGuardEnabled !== 'boolean') {
      return { error: 'قيمة autoConflictGuardEnabled غير صالحة.' };
    }
    syncWrite[AUTO_CONFLICT_GUARD_KEY] = s.autoConflictGuardEnabled;
  }

  if (s.siteRules !== undefined) {
    if (!s.siteRules || typeof s.siteRules !== 'object' || Array.isArray(s.siteRules)) {
      return { error: 'قيمة siteRules غير صالحة.' };
    }
    syncWrite[SITE_RULES_KEY] = sanitizeSiteRulesMap(s.siteRules);
  }

  if (s.siteDefaults !== undefined) {
    if (!s.siteDefaults || typeof s.siteDefaults !== 'object' || Array.isArray(s.siteDefaults)) {
      return { error: 'قيمة siteDefaults غير صالحة.' };
    }
    const cleanDefaults = {};
    for (const [k, v] of Object.entries(s.siteDefaults)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      const host = normalizeHostName(k);
      const sp = Number(v);
      if (!host || !Number.isFinite(sp) || sp < 0.25 || sp > 16) continue;
      cleanDefaults[host] = Math.round(sp * 100) / 100;
    }
    localSiteDefaults = cleanDefaults;
  }

  if (s.ytChannelSpeeds !== undefined) {
    if (!s.ytChannelSpeeds || typeof s.ytChannelSpeeds !== 'object' || Array.isArray(s.ytChannelSpeeds)) {
      return { error: 'قيمة ytChannelSpeeds غير صالحة.' };
    }
    const cleanChannels = {};
    for (const [k, v] of Object.entries(s.ytChannelSpeeds)) {
      if (FORBIDDEN_KEYS.has(k) || !k.trim()) continue;
      const cleanId = k.trim().toLowerCase();
      const rawSpeed = v && typeof v === 'object' ? Number(v.speed) : Number(v);
      if (!Number.isFinite(rawSpeed) || rawSpeed < 0.25 || rawSpeed > 16) continue;
      const name =
        v && typeof v === 'object' && typeof v.name === 'string' && v.name.trim()
          ? v.name.trim().slice(0, 120)
          : cleanId;
      cleanChannels[cleanId] = {
        id: cleanId,
        name,
        speed: Math.round(rawSpeed * 100) / 100
      };
    }
    syncWrite[YT_CHANNELS_KEY] = cleanChannels;
  }

  if (s.videoBookmarks !== undefined) {
    if (!s.videoBookmarks || typeof s.videoBookmarks !== 'object' || Array.isArray(s.videoBookmarks)) {
      return { error: 'قيمة videoBookmarks غير صالحة.' };
    }
    const cleanBookmarks = {};
    for (const [rawUrl, list] of Object.entries(s.videoBookmarks)) {
      if (FORBIDDEN_KEYS.has(rawUrl)) continue;
      if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
        return { error: 'رابط الفيديو داخل videoBookmarks غير صالح.' };
      }
      if (!Array.isArray(list)) {
        return { error: 'قائمة نقاط التوقف داخل videoBookmarks غير صالحة.' };
      }
      const urlKey = normalizeVideoUrl(rawUrl.trim());
      if (!urlKey || FORBIDDEN_KEYS.has(urlKey)) {
        return { error: 'رابط الفيديو داخل videoBookmarks غير صالح.' };
      }
      const validatedList = Array.isArray(cleanBookmarks[urlKey]) ? cleanBookmarks[urlKey] : [];
      for (const item of list) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          return { error: 'عنصر نقطة توقف غير صالح داخل videoBookmarks.' };
        }
        if (typeof item.id !== 'string' || !item.id.trim()) {
          return { error: 'معرّف نقطة التوقف (id) غير صالح.' };
        }
        if (typeof item.time !== 'number' || !Number.isFinite(item.time) || item.time < 0) {
          return { error: 'قيمة الوقت (time) في videoBookmarks غير صالحة.' };
        }
        if (typeof item.label !== 'string') {
          return { error: 'تسمية الوقت (label) في videoBookmarks غير صالحة.' };
        }
        if (typeof item.note !== 'string' || item.note.length > MAX_BOOKMARK_NOTE_LEN) {
          return { error: 'الملاحظة (note) في videoBookmarks غير صالحة أو تتجاوز 120 حرفاً.' };
        }
        if (typeof item.createdAt !== 'number' || !Number.isFinite(item.createdAt) || item.createdAt < 0) {
          return { error: 'تاريخ الإنشاء (createdAt) في videoBookmarks غير صالح.' };
        }
        const cleanTime = Math.floor(item.time);
        validatedList.push({
          id: item.id.trim().slice(0, 64),
          time: cleanTime,
          label: item.label.trim().slice(0, 32) || formatTimestamp(cleanTime),
          note: item.note.trim().slice(0, MAX_BOOKMARK_NOTE_LEN),
          createdAt: Math.floor(item.createdAt)
        });
      }
      if (validatedList.length > 0) {
        validatedList.sort((a, b) => a.time - b.time);
        cleanBookmarks[urlKey] = validatedList;
      }
    }
    localVideoBookmarks = cleanBookmarks;
  }

  return { syncWrite, localSiteDefaults, localVideoBookmarks };
}

async function handleImportFileSelected(e) {
  const file = e.target && e.target.files && e.target.files[0];
  if (!file) return;

  try {
    if (file.size > MAX_IMPORT_BYTES) {
      showBackupStatus('حجم الملف يتجاوز الحد المسموح (512KB).', true);
      return;
    }

    const rawText = await file.text();
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (_) {
      showBackupStatus('تعذّر قراءة ملف JSON (تنسيق غير صالح).', true);
      return;
    }

    const validated = validateAndSanitizeImport(parsed);
    if (validated.error) {
      showBackupStatus(validated.error, true);
      return;
    }

    if (Object.keys(validated.syncWrite).length > 0) {
      await chrome.storage.sync.set(validated.syncWrite);
    }
    const localWrite = {};
    if (validated.localSiteDefaults !== null) {
      localWrite[SITE_DEFAULTS_KEY] = validated.localSiteDefaults;
    }
    if (validated.localVideoBookmarks !== null) {
      localWrite[VIDEO_BOOKMARKS_KEY] = validated.localVideoBookmarks;
    }
    if (Object.keys(localWrite).length > 0) {
      await chrome.storage.local.set(localWrite);
    }

    if (validated.syncWrite[UI_SETTINGS_KEY]) {
      uiSettings = { ...DEFAULT_UI_SETTINGS, ...validated.syncWrite[UI_SETTINGS_KEY] };
    }
    if (validated.syncWrite[UI_LAYOUT_KEY]) {
      uiLayout = sanitizeUiLayout(validated.syncWrite[UI_LAYOUT_KEY]);
    }
    if (validated.syncWrite[HOLD_TO_BOOST_KEY]) {
      holdToBoost = sanitizeHoldToBoost(validated.syncWrite[HOLD_TO_BOOST_KEY]);
    }
    if (typeof validated.syncWrite[AUTO_CONFLICT_GUARD_KEY] === 'boolean') {
      autoConflictGuardEnabled = validated.syncWrite[AUTO_CONFLICT_GUARD_KEY];
    }
    if (validated.syncWrite[SITE_RULES_KEY]) {
      siteRules = sanitizeSiteRulesMap(validated.syncWrite[SITE_RULES_KEY]);
    }
    if (validated.syncWrite[YT_CHANNELS_KEY]) {
      allYtChannels = validated.syncWrite[YT_CHANNELS_KEY];
    }
    if (validated.localSiteDefaults !== null) {
      allSiteDefaults = validated.localSiteDefaults;
      currentSiteDefault =
        currentHost && typeof allSiteDefaults[currentHost] === 'number'
          ? allSiteDefaults[currentHost]
          : null;
    }
    if (validated.localVideoBookmarks !== null) {
      allVideoBookmarks = validated.localVideoBookmarks;
    }

    renderUiSettings();
    renderHoldToBoostSettings();
    renderSiteRulesUI();
    updateBookmarksCountBadge();
    if (isBookmarksOpen()) {
      renderBookmarksList();
    }
    applyUiLayout(uiLayout);
    renderQuickSaveBar();
    showBackupStatus('تم استيراد الإعدادات وتطبيقها بنجاح.');
  } catch (err) {
    showBackupStatus(`فشل الاستيراد: ${(err && err.message) || 'خطأ في التخزين'}`, true);
  } finally {
    importSettingsFile.value = '';
  }
}

if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (!changes) return;
    if (areaName === 'sync') {
      if (changes[UI_SETTINGS_KEY]) {
        const nextVal = changes[UI_SETTINGS_KEY].newValue;
        if (nextVal && typeof nextVal === 'object') {
          uiSettings = { ...DEFAULT_UI_SETTINGS, ...nextVal };
          renderUiSettings();
        }
      }
      if (changes[SITE_RULES_KEY]) {
        siteRules = sanitizeSiteRulesMap(changes[SITE_RULES_KEY].newValue);
        renderSiteRulesUI();
      }
      if (changes[HOLD_TO_BOOST_KEY]) {
        holdToBoost = sanitizeHoldToBoost(changes[HOLD_TO_BOOST_KEY].newValue);
        renderHoldToBoostSettings();
      }
      if (changes[AUTO_CONFLICT_GUARD_KEY]) {
        const nextGuard = changes[AUTO_CONFLICT_GUARD_KEY].newValue;
        autoConflictGuardEnabled = typeof nextGuard === 'boolean' ? nextGuard : true;
        renderSiteRulesUI();
      }
    } else if (areaName === 'local' && changes[VIDEO_BOOKMARKS_KEY]) {
      allVideoBookmarks = sanitizeVideoBookmarksMap(changes[VIDEO_BOOKMARKS_KEY].newValue);
      updateBookmarksCountBadge();
      if (isBookmarksOpen()) {
        renderBookmarksList();
      }
    }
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
    const res = await sendRuntimeMessageWithTimeout({
      type: 'TAB_SET_SPEED',
      tabId: currentTabId,
      speed: cleanSpeed
    }, 4500);
    if (reqId !== speedRequestSeq) return;
    updateUI(cleanSpeed, Math.abs(cleanSpeed - 1) > 0.001, (res && res.videoCount) || 0);
  } catch (err) {
    if (reqId !== speedRequestSeq) return;
    if (err && err.message === 'MESSAGE_TIMEOUT') {
      infoDotEl.classList.remove('detected');
      infoTextEl.textContent = 'جاهز للتسريع فور تشغيل الفيديو';
      return;
    }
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
    const res = await sendRuntimeMessageWithTimeout({
      type: 'TAB_RESET_SPEED',
      tabId: currentTabId
    }, 4500);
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

// التبديل بين الشاشة الرئيسية وشاشة الإعدادات ونقاط التوقف وفتح غرفة التحكم بالواجهة
openSettingsBtn.addEventListener('click', openSettingsView);
closeSettingsBtn.addEventListener('click', closeSettingsView);
if (bookmarksViewBtn) {
  bookmarksViewBtn.addEventListener('click', openBookmarksView);
}
if (bookmarksBackBtn) {
  bookmarksBackBtn.addEventListener('click', closeBookmarksView);
}
if (saveBookmarkBtn) {
  saveBookmarkBtn.addEventListener('click', handleSaveBookmarkFromPopup);
}
if (bookmarkNoteInput) {
  bookmarkNoteInput.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      handleSaveBookmarkFromPopup();
    }
  });
}
function openControlRoom() {
  if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.openOptionsPage === 'function') {
    chrome.runtime.openOptionsPage();
  }
}
if (openControlRoomBtn) openControlRoomBtn.addEventListener('click', openControlRoom);
if (openControlRoomSettingsBtn) openControlRoomSettingsBtn.addEventListener('click', openControlRoom);

if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'sync' || !changes) return;
    if (changes[UI_LAYOUT_KEY]) {
      applyUiLayout(changes[UI_LAYOUT_KEY].newValue);
    }
  });
}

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
    if (e.code === 'Escape' && (isSettingsOpen() || isBookmarksOpen()) && !isTextInputFocused(e.target)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (isBookmarksOpen()) {
        closeBookmarksView();
      } else {
        closeSettingsView();
      }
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
  const val = sliderPosToSpeed(Number(e.target.value));
  if (Math.abs(val - currentSpeed) > 0.001) {
    applySpeed(val);
  }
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

// إعدادات Hold-to-Boost
optBoostEnabled.addEventListener('change', () => {
  saveHoldToBoost({ enabled: optBoostEnabled.checked });
});

optBoostSpeed.addEventListener('change', () => {
  const val = parseFloat(optBoostSpeed.value);
  if (!Number.isNaN(val)) {
    saveHoldToBoost({ speed: val });
  } else {
    renderHoldToBoostSettings();
  }
});

optBoostDelay.addEventListener('change', () => {
  const val = parseInt(optBoostDelay.value, 10);
  if (!Number.isNaN(val)) {
    saveHoldToBoost({ holdDelayMs: val });
  } else {
    renderHoldToBoostSettings();
  }
});

boostTriggerBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const trigger = btn.dataset.trigger;
    if (trigger && VALID_TRIGGER_MODES.has(trigger)) {
      saveHoldToBoost({ triggerMode: trigger });
    }
  });
});

optBoostKey.addEventListener('change', () => {
  if (optBoostKey.value) {
    saveHoldToBoost({ boostKey: optBoostKey.value });
  }
});

// إعدادات المواقع المحظورة وكشف تعارض الاختصارات
if (autoConflictGuardToggle) {
  autoConflictGuardToggle.addEventListener('change', async () => {
    autoConflictGuardEnabled = autoConflictGuardToggle.checked;
    renderSiteRulesUI();
    try {
      await chrome.storage.sync.set({ [AUTO_CONFLICT_GUARD_KEY]: autoConflictGuardEnabled });
    } catch (_) {}
  });
}

if (forceAllowShortcutsBtn) {
  forceAllowShortcutsBtn.addEventListener('click', () => {
    updateCurrentSiteRule({
      forceAllowShortcuts: true,
      autoConflict: false,
      disableShortcuts: false
    });
  });
}

optSiteRulePrimary.addEventListener('change', () => {
  updateCurrentSiteRule({ disabled: optSiteRulePrimary.checked });
});

optSiteRuleNoShortcuts.addEventListener('change', () => {
  updateCurrentSiteRule(
    optSiteRuleNoShortcuts.checked
      ? { disableShortcuts: true, forceAllowShortcuts: false }
      : { disableShortcuts: false }
  );
});

// بطاقات الإعدادات القابلة للطي (Accordions)
accordionTriggers.forEach((trigger) => {
  trigger.addEventListener('click', () => {
    const card = trigger.closest('.accordion-card');
    if (!card) return;
    const isOpen = card.classList.toggle('is-open');
    trigger.setAttribute('aria-expanded', String(isOpen));
  });
});

accordionToggles.forEach((toggle) => {
  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
  });
});

// تصدير واستيراد الإعدادات JSON
exportSettingsBtn.addEventListener('click', handleExportSettings);
importSettingsBtn.addEventListener('click', () => {
  importSettingsFile.click();
});
importSettingsFile.addEventListener('change', handleImportFileSelected);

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
  const tab = await getActiveTab();
  currentTabUrl = (tab && tab.url) || '';
  await loadPopupUiSettings();
  if (!tab || !tab.id) return;
  currentTabId = tab.id;

  const initSeq = speedRequestSeq;
  try {
    const status = await sendRuntimeMessageWithTimeout({
      type: 'TAB_GET_STATUS',
      tabId: currentTabId
    }, 4000);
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
      renderSiteRulesUI();
      startTimePolling();
    } else {
      infoDotEl.classList.remove('detected');
      infoTextEl.textContent = 'افتح صفحة فيديو لتعديل السرعة';
    }
  } catch (_) {
    infoDotEl.classList.remove('detected');
    infoTextEl.textContent = 'افتح صفحة فيديو لتعديل السرعة';
    renderQuickSaveBar();
    renderSavedSitesList();
    renderSavedYtChannelsList();
    renderSiteRulesUI();
  }
})();
