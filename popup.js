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

const currentHostText = document.getElementById('currentHostText');
const saveSiteBtn = document.getElementById('saveSiteBtn');
const removeSiteBtn = document.getElementById('removeSiteBtn');
const toggleSitesBtn = document.getElementById('toggleSitesBtn');
const savedSitesLabel = document.getElementById('savedSitesLabel');
const drawerArrow = document.getElementById('drawerArrow');
const sitesDrawer = document.getElementById('sitesDrawer');
const sitesListEl = document.getElementById('sitesList');
const addSiteForm = document.getElementById('addSiteForm');
const newSiteHostInput = document.getElementById('newSiteHost');
const newSiteSpeedInput = document.getElementById('newSiteSpeed');

const ytChannelPanel = document.getElementById('ytChannelPanel');
const ytCurrentRow = document.getElementById('ytCurrentRow');
const ytChannelNameText = document.getElementById('ytChannelNameText');
const saveYtChannelBtn = document.getElementById('saveYtChannelBtn');
const removeYtChannelBtn = document.getElementById('removeYtChannelBtn');
const toggleYtChannelsBtn = document.getElementById('toggleYtChannelsBtn');
const savedYtChannelsLabel = document.getElementById('savedYtChannelsLabel');
const ytDrawerArrow = document.getElementById('ytDrawerArrow');
const ytChannelsDrawer = document.getElementById('ytChannelsDrawer');
const ytChannelsListEl = document.getElementById('ytChannelsList');

let currentTabId = null;
let currentSpeed = 1;
let currentHost = null;
let currentSiteDefault = null;
let allSiteDefaults = {};
let currentYtChannel = null;
let allYtChannels = {};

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

function renderSiteSection() {
  if (!currentHost) {
    currentHostText.textContent = 'غير متاح لهذه الصفحة';
    saveSiteBtn.disabled = true;
    removeSiteBtn.classList.add('hidden');
  } else {
    saveSiteBtn.disabled = false;
    if (typeof currentSiteDefault === 'number') {
      currentHostText.textContent = `${currentHost} (${formatSpeed(currentSiteDefault)}x)`;
      const sameAsCurrent = Math.abs(currentSiteDefault - currentSpeed) < 0.001;
      saveSiteBtn.textContent = sameAsCurrent ? 'محفوظ ✓' : `تحديث إلى ${formatSpeed(currentSpeed)}x`;
      removeSiteBtn.classList.remove('hidden');
    } else {
      currentHostText.textContent = currentHost;
      saveSiteBtn.textContent = `حفظ ${formatSpeed(currentSpeed)}x`;
      removeSiteBtn.classList.add('hidden');
    }
  }

  const entries = Object.entries(allSiteDefaults).sort((a, b) => a[0].localeCompare(b[0]));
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

  renderSiteSection();
  renderYtChannelsSection();
}

function renderYtChannelsSection() {
  const entries = Object.entries(allYtChannels || {})
    .map(([id, val]) => {
      if (val && typeof val === 'object') {
        return { id, name: val.name || id, speed: Number(val.speed) || 1 };
      }
      return { id, name: id, speed: Number(val) || 1 };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'ar'));

  const hasCurrentChannel = Boolean(currentYtChannel && currentYtChannel.id);
  if (!hasCurrentChannel && entries.length === 0) {
    ytChannelPanel.classList.add('hidden');
    return;
  }

  ytChannelPanel.classList.remove('hidden');

  if (hasCurrentChannel) {
    ytCurrentRow.classList.remove('hidden');
    const savedEntry = allYtChannels[currentYtChannel.id];
    const savedSpeed =
      savedEntry && typeof savedEntry === 'object'
        ? savedEntry.speed
        : typeof savedEntry === 'number'
          ? savedEntry
          : null;

    if (typeof savedSpeed === 'number') {
      ytChannelNameText.textContent = `${currentYtChannel.name} (${formatSpeed(savedSpeed)}x)`;
      const sameAsCurrent = Math.abs(savedSpeed - currentSpeed) < 0.001;
      saveYtChannelBtn.textContent = sameAsCurrent ? 'محفوظ ✓' : `تحديث إلى ${formatSpeed(currentSpeed)}x`;
      removeYtChannelBtn.classList.remove('hidden');
    } else {
      ytChannelNameText.textContent = currentYtChannel.name;
      saveYtChannelBtn.textContent = `حفظ ${formatSpeed(currentSpeed)}x`;
      removeYtChannelBtn.classList.add('hidden');
    }
  } else {
    ytCurrentRow.classList.add('hidden');
  }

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
      renderYtChannelsSection();
    }
  }
}

async function applySpeed(speed) {
  if (!currentTabId) return;
  const cleanSpeed = Math.max(0.25, Math.min(16, Math.round(speed * 100) / 100));

  try {
    const res = await chrome.runtime.sendMessage({
      type: 'TAB_SET_SPEED',
      tabId: currentTabId,
      speed: cleanSpeed
    });
    updateUI(cleanSpeed, true, (res && res.videoCount) || 0);
  } catch (_) {
    infoDotEl.classList.remove('detected');
    infoTextEl.textContent = 'هذه الصفحة لا تدعم الإضافات';
  }
}

async function resetSpeed() {
  if (!currentTabId) return;
  try {
    const res = await chrome.runtime.sendMessage({
      type: 'TAB_RESET_SPEED',
      tabId: currentTabId
    });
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
    renderSiteSection();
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
    renderSiteSection();
  }
}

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
  const val = parseFloat(customSpeedInput.value);
  customSpeedInput.classList.add('hidden');
  speedDisplayEl.classList.remove('hidden');
  if (!Number.isNaN(val) && val >= 0.25 && val <= 16) {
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
    customSpeedInput.classList.add('hidden');
    speedDisplayEl.classList.remove('hidden');
  }
});

// دعم نفس اختصارات لوحة المفاتيح عبر event.code (بزر Alt الأيمن فقط) حتى لو كانت نافذة الإضافة مفتوحة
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
    const target = e.target;
    if (target instanceof Element) {
      const tag = target.tagName;
      if (tag === 'TEXTAREA' || (target instanceof HTMLElement && target.isContentEditable)) {
        return;
      }
      if (tag === 'INPUT') {
        const type = (target.getAttribute('type') || 'text').toLowerCase();
        if (type !== 'range' && type !== 'button' && type !== 'checkbox' && type !== 'submit') {
          return;
        }
      }
    }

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

minusBtn.addEventListener('click', () => applySpeed(currentSpeed - 0.25));
plusBtn.addEventListener('click', () => applySpeed(currentSpeed + 0.25));
fineMinusBtn.addEventListener('click', () => applySpeed(currentSpeed - 0.1));
finePlusBtn.addEventListener('click', () => applySpeed(currentSpeed + 0.1));
speedSliderEl.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  updateSliderFill(val);
  applySpeed(val);
});
resetBtn.addEventListener('click', resetSpeed);

presetBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const s = Number(btn.dataset.speed);
    if (s === 1) {
      resetSpeed();
    } else {
      applySpeed(s);
    }
  });
});

saveSiteBtn.addEventListener('click', () => {
  if (!currentHost) return;
  handleSaveSiteDefault(currentHost, currentSpeed, true);
});

removeSiteBtn.addEventListener('click', () => {
  if (!currentHost) return;
  handleRemoveSiteDefault(currentHost);
});

toggleSitesBtn.addEventListener('click', () => {
  const isHidden = sitesDrawer.classList.toggle('hidden');
  drawerArrow.classList.toggle('open', !isHidden);
});

saveYtChannelBtn.addEventListener('click', () => {
  if (!currentYtChannel || !currentYtChannel.id) return;
  handleSaveYtChannel(currentYtChannel.id, currentYtChannel.name, currentSpeed);
});

removeYtChannelBtn.addEventListener('click', () => {
  if (!currentYtChannel || !currentYtChannel.id) return;
  handleRemoveYtChannel(currentYtChannel.id);
});

toggleYtChannelsBtn.addEventListener('click', () => {
  const isHidden = ytChannelsDrawer.classList.toggle('hidden');
  ytDrawerArrow.classList.toggle('open', !isHidden);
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
  const tab = await getActiveTab();
  if (!tab || !tab.id) return;
  currentTabId = tab.id;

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
      const isActive = status.activeSpeed !== null && status.activeSpeed !== undefined;
      const speed = isActive ? status.activeSpeed : status.currentRate || 1;
      updateUI(speed, isActive, status.videoCount || 0);
    }
  } catch (_) {
    infoDotEl.classList.remove('detected');
    infoTextEl.textContent = 'افتح صفحة فيديو لتعديل السرعة';
    renderSiteSection();
  }
})();
