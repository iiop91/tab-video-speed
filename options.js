const UI_LAYOUT_KEY = 'uiLayout';
const MAX_UI_LABEL_LEN = 60;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const GROUPS = [
  {
    key: 'mainPanel',
    title: 'أقسام الشاشة الرئيسية',
    hint: 'اسحب لإعادة الترتيب أو استخدم أزرار ↑ ↓',
    orderField: 'sectionOrder',
    reorderable: true,
    items: [
      { id: 'main.speedReadout', defaultName: 'عداد السرعة وأزرار +/−', renameable: false },
      { id: 'main.slider', defaultName: 'شريط تمرير السرعة', renameable: false },
      { id: 'main.presets', defaultName: 'صف أزرار السرعات الجاهزة', renameable: false },
      { id: 'main.fineControls', defaultName: 'صف الضبط الدقيق وإرجاع 1x', renameable: false },
      { id: 'main.timeCard', defaultName: 'الوقت المتبقي الفعلي', renameable: true }
    ]
  },
  {
    key: 'mainExtras',
    title: 'عناصر إضافية في الشاشة الرئيسية',
    hint: 'إظهار أو إخفاء العناصر الإضافية',
    orderField: 'sectionOrder',
    reorderable: false,
    items: [
      { id: 'main.quickSave', defaultName: 'شريط الحفظ السريع (الموقع / القناة)', renameable: false },
      { id: 'main.shortcutsHint', defaultName: 'تلميح اختصارات لوحة المفاتيح', renameable: false }
    ]
  },
  {
    key: 'presetButtons',
    title: 'أزرار السرعات الجاهزة',
    hint: 'رتّب الأزرار أو خصّص تسمياتها وأخفِ غير المستخدم منها',
    orderField: 'buttonOrder',
    reorderable: true,
    items: [
      { id: 'btn.preset.1', defaultName: '1x', renameable: true },
      { id: 'btn.preset.1.25', defaultName: '1.25x', renameable: true },
      { id: 'btn.preset.1.5', defaultName: '1.5x', renameable: true },
      { id: 'btn.preset.2', defaultName: '2x', renameable: true },
      { id: 'btn.preset.3', defaultName: '3x', renameable: true }
    ]
  },
  {
    key: 'fineButtons',
    title: 'أزرار الضبط الدقيق وإرجاع السرعة',
    hint: 'رتّب أو سمِّ أو أخفِ أزرار الضبط السفلي',
    orderField: 'buttonOrder',
    reorderable: true,
    items: [
      { id: 'btn.fineMinus', defaultName: '-0.1x', renameable: true },
      { id: 'btn.reset', defaultName: 'إرجاع 1x', renameable: true },
      { id: 'btn.finePlus', defaultName: '+0.1x', renameable: true }
    ]
  },
  {
    key: 'settingsCards',
    title: 'أقسام شاشة الإعدادات',
    hint: 'اسحب لترتيب البطاقات أو غيّر عناوينها أو أخفِها',
    orderField: 'sectionOrder',
    reorderable: true,
    items: [
      { id: 'settings.osd', defaultName: 'المؤشر العائم الذكي والوقت المتبقي', renameable: true },
      { id: 'settings.corner', defaultName: 'المؤشر العائم في الزاوية', renameable: true },
      { id: 'settings.boost', defaultName: 'التسريع بالضغط المطوّل (Hold-to-Boost)', renameable: true },
      { id: 'settings.blockedSites', defaultName: 'المواقع المحظورة', renameable: true },
      { id: 'settings.ytChannels', defaultName: 'قنوات يوتيوب المحفوظة', renameable: true },
      { id: 'settings.savedSites', defaultName: 'المواقع المحفوظة', renameable: true },
      { id: 'settings.backup', defaultName: 'النسخ الاحتياطي للإعدادات (JSON)', renameable: true }
    ]
  }
];

const DEFAULT_SECTION_ORDER = GROUPS
  .filter((g) => g.orderField === 'sectionOrder')
  .flatMap((g) => g.items.map((i) => i.id));

const DEFAULT_BUTTON_ORDER = GROUPS
  .filter((g) => g.orderField === 'buttonOrder')
  .flatMap((g) => g.items.map((i) => i.id));

const VALID_SECTION_IDS = new Set(DEFAULT_SECTION_ORDER);
const VALID_BUTTON_IDS = new Set(DEFAULT_BUTTON_ORDER);
const ALL_UI_IDS = new Set([...DEFAULT_SECTION_ORDER, ...DEFAULT_BUTTON_ORDER]);

const groupsContainer = document.getElementById('groupsContainer');
const saveBadgeEl = document.getElementById('saveBadge');
const resetLayoutBtn = document.getElementById('resetLayoutBtn');

let layoutState = createDefaultUiLayout();
let saveTimer = null;
let badgeHideTimer = null;
let isSelfSaving = false;
let dragState = null;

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

function showSaveBadge(text, isError = false) {
  clearTimeout(badgeHideTimer);
  saveBadgeEl.textContent = text;
  saveBadgeEl.classList.toggle('error', isError);
  saveBadgeEl.classList.add('visible');
  badgeHideTimer = setTimeout(() => {
    saveBadgeEl.classList.remove('visible');
  }, 1800);
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const clean = sanitizeUiLayout(layoutState);
    layoutState = clean;
    isSelfSaving = true;
    try {
      await chrome.storage.sync.set({ [UI_LAYOUT_KEY]: clean });
      showSaveBadge('تم الحفظ');
    } catch (err) {
      showSaveBadge(`تعذّر الحفظ: ${(err && err.message) || 'خطأ'}`, true);
    } finally {
      setTimeout(() => {
        isSelfSaving = false;
      }, 120);
    }
  }, 200);
}

function getOrderedItemsForGroup(group) {
  const orderArr = layoutState[group.orderField] || [];
  const itemMap = new Map(group.items.map((item) => [item.id, item]));
  const ordered = [];
  for (const id of orderArr) {
    if (itemMap.has(id)) {
      ordered.push(itemMap.get(id));
    }
  }
  for (const item of group.items) {
    if (!ordered.includes(item)) {
      ordered.push(item);
    }
  }
  return ordered;
}

function applyGroupOrder(group, newGroupIds) {
  const field = group.orderField;
  const groupIdSet = new Set(group.items.map((i) => i.id));
  const current = [...layoutState[field]];
  const next = [];
  let cursor = 0;
  for (const id of current) {
    if (groupIdSet.has(id)) {
      next.push(newGroupIds[cursor++]);
    } else {
      next.push(id);
    }
  }
  layoutState[field] = next;
}

function moveItemInGroup(group, fromIdx, toIdx) {
  const ordered = getOrderedItemsForGroup(group).map((i) => i.id);
  if (fromIdx < 0 || toIdx < 0 || fromIdx >= ordered.length || toIdx >= ordered.length || fromIdx === toIdx) {
    return;
  }
  const [moved] = ordered.splice(fromIdx, 1);
  ordered.splice(toIdx, 0, moved);
  applyGroupOrder(group, ordered);
  renderAllGroups();
  scheduleSave();
}

function renderAllGroups() {
  groupsContainer.innerHTML = '';

  for (const group of GROUPS) {
    const card = document.createElement('section');
    card.className = 'group-card';

    const header = document.createElement('div');
    header.className = 'group-header';

    const title = document.createElement('h2');
    title.className = 'group-title';
    title.textContent = group.title;

    const hint = document.createElement('span');
    hint.className = 'group-hint';
    hint.textContent = group.hint;

    header.appendChild(title);
    header.appendChild(hint);

    const list = document.createElement('div');
    list.className = 'items-list';

    const orderedItems = getOrderedItemsForGroup(group);

    orderedItems.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'ui-item';
      const isHidden = Boolean(layoutState.hidden[item.id]);
      if (isHidden) row.classList.add('is-hidden-item');

      if (group.reorderable) {
        row.draggable = true;

        row.addEventListener('dragstart', (e) => {
          dragState = { groupKey: group.key, fromIndex: index };
          row.classList.add('dragging');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', item.id);
          }
        });

        row.addEventListener('dragend', () => {
          dragState = null;
          row.classList.remove('dragging');
          list.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
        });

        row.addEventListener('dragover', (e) => {
          if (!dragState || dragState.groupKey !== group.key || dragState.fromIndex === index) return;
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
          row.classList.add('drag-over');
        });

        row.addEventListener('dragleave', () => {
          row.classList.remove('drag-over');
        });

        row.addEventListener('drop', (e) => {
          e.preventDefault();
          row.classList.remove('drag-over');
          if (!dragState || dragState.groupKey !== group.key) return;
          const fromIdx = dragState.fromIndex;
          dragState = null;
          moveItemInGroup(group, fromIdx, index);
        });

        const handle = document.createElement('span');
        handle.className = 'drag-handle';
        handle.title = 'اسحب لإعادة الترتيب';
        handle.textContent = '⋮⋮';
        row.appendChild(handle);

        const orderBtns = document.createElement('div');
        orderBtns.className = 'order-btns';

        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'order-btn';
        upBtn.textContent = '↑';
        upBtn.title = 'تحريك للأعلى';
        upBtn.setAttribute('aria-label', `تحريك ${item.defaultName} للأعلى`);
        upBtn.disabled = index === 0;
        upBtn.addEventListener('click', () => moveItemInGroup(group, index, index - 1));

        const downBtn = document.createElement('button');
        downBtn.type = 'button';
        downBtn.className = 'order-btn';
        downBtn.textContent = '↓';
        downBtn.title = 'تحريك للأسفل';
        downBtn.setAttribute('aria-label', `تحريك ${item.defaultName} للأسفل`);
        downBtn.disabled = index === orderedItems.length - 1;
        downBtn.addEventListener('click', () => moveItemInGroup(group, index, index + 1));

        orderBtns.appendChild(upBtn);
        orderBtns.appendChild(downBtn);
        row.appendChild(orderBtns);
      }

      const main = document.createElement('div');
      main.className = 'item-main';

      const meta = document.createElement('div');
      meta.className = 'item-meta';

      const defaultNameEl = document.createElement('span');
      defaultNameEl.className = 'item-default-name';
      defaultNameEl.textContent = item.defaultName;

      const idCodeEl = document.createElement('span');
      idCodeEl.className = 'item-id-code';
      idCodeEl.textContent = item.id;

      meta.appendChild(defaultNameEl);
      meta.appendChild(idCodeEl);
      main.appendChild(meta);

      if (item.renameable) {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'label-input';
        input.maxLength = MAX_UI_LABEL_LEN;
        input.placeholder = item.defaultName;
        input.value = layoutState.labels[item.id] || '';
        input.setAttribute('aria-label', `تسمية مخصصة لـ ${item.defaultName}`);

        // Prevent text selection dragging from triggering row DnD
        input.addEventListener('mousedown', () => {
          if (group.reorderable) row.draggable = false;
        });
        input.addEventListener('mouseup', () => {
          if (group.reorderable) row.draggable = true;
        });
        input.addEventListener('blur', () => {
          if (group.reorderable) row.draggable = true;
        });

        input.addEventListener('input', () => {
          const val = input.value.trim().slice(0, MAX_UI_LABEL_LEN);
          if (val) {
            layoutState.labels[item.id] = val;
          } else {
            delete layoutState.labels[item.id];
          }
          scheduleSave();
        });

        main.appendChild(input);
      } else {
        const noRename = document.createElement('span');
        noRename.className = 'label-input-disabled';
        noRename.textContent = 'ترتيب وإظهار فقط';
        main.appendChild(noRename);
      }

      row.appendChild(main);

      const visWrap = document.createElement('label');
      visWrap.className = 'vis-wrap';

      const visText = document.createElement('span');
      visText.className = 'vis-text';
      visText.textContent = isHidden ? 'مخفي' : 'ظاهر';

      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.className = 'toggle-input';
      toggle.checked = !isHidden;
      toggle.setAttribute('aria-label', `إظهار أو إخفاء ${item.defaultName}`);
      toggle.addEventListener('change', () => {
        const nextHidden = !toggle.checked;
        if (nextHidden) {
          layoutState.hidden[item.id] = true;
        } else {
          delete layoutState.hidden[item.id];
        }
        row.classList.toggle('is-hidden-item', nextHidden);
        visText.textContent = nextHidden ? 'مخفي' : 'ظاهر';
        scheduleSave();
      });

      visWrap.appendChild(visText);
      visWrap.appendChild(toggle);
      row.appendChild(visWrap);

      list.appendChild(row);
    });

    card.appendChild(header);
    card.appendChild(list);
    groupsContainer.appendChild(card);
  }
}

resetLayoutBtn.addEventListener('click', async () => {
  const ok = window.confirm('هل تريد استعادة الترتيب والتسميات وإظهار جميع العناصر إلى الوضع الافتراضي؟');
  if (!ok) return;
  clearTimeout(saveTimer);
  layoutState = createDefaultUiLayout();
  renderAllGroups();
  isSelfSaving = true;
  try {
    await chrome.storage.sync.remove(UI_LAYOUT_KEY);
    showSaveBadge('تمت استعادة الافتراضي');
  } catch (err) {
    showSaveBadge(`تعذّر الاستعادة: ${(err && err.message) || 'خطأ'}`, true);
  } finally {
    setTimeout(() => {
      isSelfSaving = false;
    }, 120);
  }
});

if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'sync' || !changes || !changes[UI_LAYOUT_KEY] || isSelfSaving) return;
    layoutState = sanitizeUiLayout(changes[UI_LAYOUT_KEY].newValue);
    renderAllGroups();
  });
}

(async function init() {
  try {
    const data = await chrome.storage.sync.get(UI_LAYOUT_KEY);
    layoutState = sanitizeUiLayout(data && data[UI_LAYOUT_KEY]);
  } catch (_) {
    layoutState = createDefaultUiLayout();
  }
  renderAllGroups();
})();
