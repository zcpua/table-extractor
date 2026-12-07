(function () {
  'use strict';

  if (globalThis.__tablePicker) return;
  var TE = globalThis.TableExtract;
  if (!TE) {
    console.error('[表采] 提取模块未加载');
    return;
  }

  var state = {
    entries: [],
    marked: null,
    hoverEnabled: true,
    disabledHosts: {},
    lastFormat: 'tsv',
    activeIndex: -1,
    contextEl: null,
    contextReported: null,
    scanning: false,
    pointerX: 0,
    pointerY: 0,
    icon: null,
    menu: null,
    menuOpen: false,
    overUi: false,
    hideTimer: 0,
    dirtyTimer: 0,
    rescanTimer: 0,
    toastTimer: 0,
    toastSerial: 0,
    silenceUntil: 0
  };

  function silence(ms) {
    state.silenceUntil = Date.now() + (ms || 80);
  }

  function hostName() {
    try { return location.hostname || ''; } catch (err) { return ''; }
  }

  function hoverActive() {
    if (state.hoverEnabled === false) return false;
    var host = hostName();
    return !(host && state.disabledHosts && state.disabledHosts[host]);
  }

  function ensureStyle() {
    if (document.getElementById('__tp-style')) return;
    silence(120);
    var style = document.createElement('style');
    style.id = '__tp-style';
    style.textContent = [
      '#__tp-icon, #__tp-menu, #__tp-toast {',
      '  font-family: "Segoe UI", "PingFang SC", "Noto Sans SC", "WenQuanYi Micro Hei", "Microsoft YaHei", sans-serif !important;',
      '  z-index: 2147483646 !important;',
      '  box-sizing: border-box !important;',
      '}',
      '#__tp-icon {',
      '  position: fixed !important;',
      '  width: 30px !important; height: 30px !important;',
      '  padding: 0 !important; margin: 0 !important;',
      '  border: 1.5px solid #111 !important; border-radius: 3px 8px 3px 7px !important;',
      '  background: #fff !important; color: #111 !important;',
      '  box-shadow: none !important;',
      '  cursor: pointer !important; display: grid !important; place-items: center !important;',
      '}',
      '#__tp-icon:focus-visible { outline: 2px solid #111 !important; outline-offset: 2px !important; }',
      '#__tp-icon[hidden], #__tp-menu[hidden], #__tp-toast[hidden] { display: none !important; }',
      '#__tp-icon svg { display: block !important; width: 16px !important; height: 16px !important; }',
      '#__tp-menu {',
      '  position: fixed !important; width: 248px !important; max-height: 360px !important;',
      '  overflow: auto !important; padding: 6px !important; margin: 0 !important;',
      '  background: #fff !important; color: #111 !important;',
      '  border: 1.5px solid #111 !important; border-radius: 2px 12px 3px 10px !important;',
      '  box-shadow: none !important;',
      '}',
      '#__tp-menu button {',
      '  font: 13px/1.2 inherit !important; cursor: pointer !important;',
      '  border: 0 !important; background: transparent !important; color: #111 !important;',
      '}',
      '#__tp-menu button:focus-visible { outline: 2px solid #111 !important; outline-offset: 1px !important; }',
      '#__tp-quick {',
      '  display: block !important; width: 100% !important; text-align: left !important;',
      '  background: #fff !important; color: #111 !important;',
      '  border: 1.5px solid #111 !important; border-radius: 2px 8px 2px 7px !important;',
      '  padding: 8px 10px !important; margin: 0 0 6px !important;',
      '}',
      '#__tp-quick:hover { background: #111 !important; color: #fff !important; }',
      '#__tp-menu .row {',
      '  display: flex !important; align-items: center !important; gap: 4px !important;',
      '  border-top: 1px solid #111 !important;',
      '}',
      '#__tp-menu .name {',
      '  flex: 1 !important; text-align: left !important; padding: 6px 8px !important; border-radius: 2px !important;',
      '  min-width: 0 !important;',
      '}',
      '#__tp-menu .icon-btn {',
      '  flex: none !important; width: 26px !important; height: 26px !important; padding: 0 !important;',
      '  border: 1.5px solid transparent !important; border-radius: 2px !important; color: #111 !important;',
      '  display: grid !important; place-items: center !important;',
      '}',
      '#__tp-menu .name:hover, #__tp-menu .icon-btn:hover { background: transparent !important; border-color: #111 !important; }',
      '#__tp-menu svg { width: 15px !important; height: 15px !important; display: block !important; }',
      '#__tp-toast {',
      '  position: fixed !important; left: 50% !important; bottom: 18px !important;',
      '  transform: translateX(-50%) !important; z-index: 2147483647 !important;',
      '  background: #fff !important; color: #111 !important;',
      '  border: 1.5px solid #111 !important;',
      '  padding: 8px 14px !important; border-radius: 2px 999px 2px 999px !important; font-size: 13px !important;',
      '}'
    ].join('\n');
    (document.documentElement || document.head).appendChild(style);
  }

  function toast(message) {
    silence(160);
    ensureStyle();
    var el = document.getElementById('__tp-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = '__tp-toast';
      el.setAttribute('role', 'status');
      document.documentElement.appendChild(el);
    }
    el.textContent = message;
    el.dataset.serial = String(++state.toastSerial);
    el.hidden = false;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el.hidden = true; }, 1400);
  }

  function clearHighlight() {
    if (!state.marked) return;
    state.marked.classList.remove('__tp-mark');
    state.marked.style.removeProperty('outline');
    state.marked.style.removeProperty('outline-offset');
    state.marked.style.removeProperty('box-shadow');
    state.marked.style.removeProperty('scroll-margin');
    state.marked = null;
  }

  function markElement(el, scroll) {
    clearHighlight();
    if (!el || !el.isConnected) return;
    state.marked = el;
    el.classList.add('__tp-mark');
    el.style.setProperty('outline', '1.5px solid #111', 'important');
    el.style.setProperty('outline-offset', '3px', 'important');
    el.style.setProperty('box-shadow', '0 0 0 1px #fff', 'important');
    if (!scroll) return;
    el.style.setProperty('scroll-margin', '72px', 'important');
    try {
      el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
    } catch (err) {
      el.scrollIntoView();
    }
  }

  function highlight(localId) {
    var entry = state.entries[localId];
    if (!entry) return;
    markElement(entry.el, true);
  }

  function downloadBlob(filename, blob) {
    silence(200);
    var anchor = document.createElement('a');
    var url = URL.createObjectURL(blob);
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    anchor.dataset.tpDownload = '1';
    document.documentElement.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2500);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) {
      /* use the selection fallback */
    }
    try {
      silence(160);
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.documentElement.appendChild(area);
      area.focus({ preventScroll: true });
      area.select();
      var ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch (err) {
      return false;
    }
  }

  function copyHtml(html) {
    silence(160);
    var holder = document.createElement('div');
    holder.setAttribute('contenteditable', 'true');
    holder.style.cssText = 'position:fixed;left:-9999px;top:0';
    holder.innerHTML = html;
    document.documentElement.appendChild(holder);
    var range = document.createRange();
    range.selectNodeContents(holder);
    var selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    selection.removeAllRanges();
    holder.remove();
    return ok;
  }

  function remember(id) {
    state.lastFormat = id;
    try {
      chrome.storage.local.set({ lastFormat: id });
    } catch (err) {
      /* storage may be unavailable on restricted pages */
    }
  }

  function activeEntry() {
    return state.entries[state.activeIndex] || null;
  }

  async function copyFormat(id) {
    var entry = activeEntry();
    if (!entry) return;
    var format = TE.formatById(id);
    try {
      if (format.id === 'xlsx') {
        var ok = copyHtml(TE.toHTML(entry.model.rows));
        remember(format.id);
        toast(ok ? '已复制' : '复制失败');
        return;
      }
      var text = TE.renderFormat(format.id, entry.model.rows, { caption: entry.model.caption || TE.fileBase(entry.model, state.activeIndex) });
      var copied = await copyText(text);
      remember(format.id);
      toast(copied ? '已复制' : '复制失败');
      refreshQuickLabel();
    } catch (err) {
      console.error('[表采]', err);
      toast('复制失败');
    }
  }

  function downloadFormat(id) {
    var entry = activeEntry();
    if (!entry) return;
    var format = TE.formatById(id);
    var base = TE.fileBase(entry.model, state.activeIndex);
    try {
      if (format.id === 'xlsx') {
        if (!globalThis.XLSX) {
          toast('Excel 组件未加载');
          return;
        }
        var bytes = TE.toWorkbookArray([Object.assign({}, entry.model, { caption: entry.model.caption || base })], globalThis.XLSX);
        downloadBlob(base + '.xlsx', new Blob([bytes], { type: format.mime }));
      } else {
        var text = TE.renderFormat(format.id, entry.model.rows, { caption: entry.model.caption || base });
        downloadBlob(base + '.' + format.ext, new Blob([text], { type: format.mime }));
      }
      remember(format.id);
      toast('已开始下载');
      refreshQuickLabel();
    } catch (err) {
      console.error('[表采]', err);
      toast('下载失败');
    }
  }

  function refreshQuickLabel() {
    var button = document.getElementById('__tp-quick');
    if (!button) return;
    var format = TE.formatById(state.lastFormat || 'tsv');
    button.textContent = '一键复制 · ' + format.label;
  }

  function ensureIcon() {
    if (state.icon) return;
    silence(80);
    ensureStyle();
    var button = document.createElement('button');
    button.id = '__tp-icon';
    button.type = 'button';
    button.hidden = true;
    button.setAttribute('aria-label', '提取这个表格');
    button.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M1.5 6.2h13M6.2 6.2v7.3M10.4 6.2v7.3" stroke="currentColor" stroke-width="1.2"/></svg>';
    button.addEventListener('mouseenter', function () { state.overUi = true; });
    button.addEventListener('mouseleave', function () { state.overUi = false; hideSoon(); });
    button.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (state.menuOpen) closeMenu();
      else openMenu();
    });
    document.documentElement.appendChild(button);
    state.icon = button;
  }

  function iconButton(kind, format) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'icon-btn';
    button.innerHTML = TE.ICONS[kind];
    if (kind === 'copy') {
      button.title = '复制';
      button.setAttribute('aria-label', '复制 ' + format.label);
      button.setAttribute('data-copy', format.id);
      button.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        copyFormat(format.id);
      });
    } else {
      button.title = '下载';
      button.setAttribute('aria-label', '下载 ' + format.label);
      button.setAttribute('data-save', format.id);
      button.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        downloadFormat(format.id);
      });
    }
    return button;
  }

  function openMenu() {
    ensureStyle();
    closeMenu();
    silence(80);
    var menu = document.createElement('div');
    menu.id = '__tp-menu';
    menu.setAttribute('role', 'menu');
    var quick = document.createElement('button');
    quick.id = '__tp-quick';
    quick.type = 'button';
    quick.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      copyFormat(state.lastFormat || 'tsv');
    });
    menu.appendChild(quick);
    TE.FORMATS.forEach(function (format) {
      var row = document.createElement('div');
      row.className = 'row';
      var name = document.createElement('button');
      name.type = 'button';
      name.className = 'name';
      name.textContent = format.label;
      name.setAttribute('data-copy', format.id);
      name.setAttribute('aria-label', '复制 ' + format.label);
      name.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        copyFormat(format.id);
      });
      row.appendChild(name);
      row.appendChild(iconButton('copy', format));
      row.appendChild(iconButton('download', format));
      menu.appendChild(row);
    });
    menu.addEventListener('mouseenter', function () { state.overUi = true; });
    menu.addEventListener('mouseleave', function () { state.overUi = false; hideSoon(); });
    document.documentElement.appendChild(menu);
    state.menu = menu;
    state.menuOpen = true;
    refreshQuickLabel();
    positionUi();
  }

  function closeMenu() {
    if (state.menu) state.menu.remove();
    state.menu = null;
    state.menuOpen = false;
  }

  function positionUi() {
    var entry = activeEntry();
    if (!entry || !entry.el || !entry.el.isConnected || !state.icon) return;
    var rect = entry.el.getBoundingClientRect();
    var offscreen = rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth;
    if ((!rect.width && !rect.height) || (offscreen && !state.menuOpen)) {
      state.icon.hidden = true;
      if (!state.menuOpen) return;
    }
    state.icon.hidden = false;
    var top = Math.min(Math.max(8, rect.top + 8), Math.max(8, window.innerHeight - 36));
    var left = Math.min(Math.max(8, rect.right - 36), Math.max(8, window.innerWidth - 36));
    state.icon.style.top = top + 'px';
    state.icon.style.left = left + 'px';
    if (!state.menu) return;
    var available = Math.max(180, window.innerHeight - 16);
    state.menu.style.maxHeight = Math.min(360, available) + 'px';
    var menuHeight = state.menu.getBoundingClientRect().height || Math.min(360, available);
    var menuTop = top + 34;
    if (menuTop + menuHeight > window.innerHeight - 8) menuTop = Math.max(8, window.innerHeight - menuHeight - 8);
    var menuLeft = Math.min(Math.max(8, left - 210), Math.max(8, window.innerWidth - 256));
    state.menu.style.top = menuTop + 'px';
    state.menu.style.left = menuLeft + 'px';
  }

  function hideSoon() {
    clearTimeout(state.hideTimer);
    state.hideTimer = setTimeout(function () {
      if (state.overUi || state.menuOpen) return;
      if (state.icon) state.icon.hidden = true;
      clearHighlight();
      state.activeIndex = -1;
    }, 280);
  }

  function showIcon(index) {
    if (!hoverActive()) return;
    var entry = state.entries[index];
    if (!entry || !entry.el || !entry.el.isConnected) return;
    if (entry.model && entry.model.hidden) return;
    ensureIcon();
    clearTimeout(state.hideTimer);
    var changed = state.activeIndex !== index;
    state.activeIndex = index;
    if (changed && state.menuOpen) closeMenu();
    markElement(entry.el, false);
    positionUi();
  }

  function hideAll() {
    closeMenu();
    if (state.icon) state.icon.hidden = true;
    clearHighlight();
    state.activeIndex = -1;
  }

  function parentNode(node) {
    return node.parentElement || (node.parentNode && node.parentNode.host) || null;
  }

  function tableIndexFromTarget(target) {
    if (!target || !target.closest) return -1;
    var best = -1;
    var bestDepth = -1;
    state.entries.forEach(function (entry, index) {
      if (!entry.el || !entry.el.isConnected) return;
      if (entry.model && entry.model.hidden) return;
      if (entry.el !== target && !entry.el.contains(target)) return;
      var depth = 0;
      var node = entry.el;
      while (node) {
        depth += 1;
        node = parentNode(node);
      }
      if (depth >= bestDepth) {
        bestDepth = depth;
        best = index;
      }
    });
    return best;
  }

  function reportInside(inside) {
    if (state.contextReported === inside) return;
    state.contextReported = inside;
    try {
      chrome.runtime.sendMessage({ type: 'tp-context-target', inside: inside }).catch(function () {});
    } catch (err) {
      /* the service worker may be restarting */
    }
  }

  function rememberContextTarget(target) {
    if (state.icon && target && (target === state.icon || state.icon.contains(target))) return;
    if (state.menu && target && (target === state.menu || state.menu.contains(target))) return;
    var index = tableIndexFromTarget(target);
    state.contextEl = index >= 0 ? state.entries[index].el : null;
    reportInside(index >= 0);
  }

  function contextEntryIndex() {
    if (!state.contextEl || !state.contextEl.isConnected) return -1;
    for (var i = 0; i < state.entries.length; i++) {
      if (state.entries[i].el === state.contextEl) return i;
    }
    return -1;
  }

  function runContextAction(action) {
    var index = contextEntryIndex();
    if (index < 0) return;
    state.activeIndex = index;
    if (action === 'tp-xlsx') downloadFormat('xlsx');
  }

  function setHover(on) {
    state.hoverEnabled = !!on;
    if (!hoverActive()) hideAll();
  }

  function scan() {
    try {
      if (!state.menuOpen) clearHighlight();
      var items = TE.collect(document);
      state.entries = items.map(function (item, index) {
        var element = item.element;
        var model = Object.assign({}, item);
        delete model.element;
        return { el: element, model: model, localId: index };
      });
      return state.entries.map(function (entry) {
        return Object.assign({ localId: entry.localId }, entry.model);
      });
    } catch (err) {
      console.error('[表采]', err);
      return [];
    }
  }

  function nodeMatters(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.id && String(node.id).indexOf('__tp') === 0) return false;
    if (node.closest && node.closest('#__tp-icon, #__tp-menu, #__tp-toast, #__tp-style')) return false;
    var tag = node.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK' || tag === 'META' || tag === 'BR') return false;
    return true;
  }

  function scheduleRescan() {
    clearTimeout(state.rescanTimer);
    state.rescanTimer = setTimeout(function () {
      if (state.scanning) return;
      state.scanning = true;
      var current = activeEntry();
      var currentEl = current && current.el;
      scan();
      if (currentEl && currentEl.isConnected) {
        var next = -1;
        state.entries.forEach(function (entry, index) {
          if (entry.el === currentEl) next = index;
        });
        if (next >= 0) state.activeIndex = next;
        else closeMenu();
      }
      showUnderPointer();
      try {
        chrome.runtime.sendMessage({ type: 'tp-dirty' }).catch(function () {});
      } catch (err) {
        /* popup is closed */
      }
      state.scanning = false;
    }, 400);
  }

  function watch() {
    if (!document.documentElement || typeof MutationObserver !== 'function') return;
    var observer = new MutationObserver(function (records) {
      if (Date.now() < state.silenceUntil) return;
      var changed = records.some(function (record) {
        var nodes = Array.prototype.slice.call(record.addedNodes).concat(Array.prototype.slice.call(record.removedNodes));
        return nodes.some(nodeMatters);
      });
      if (changed) scheduleRescan();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  function showUnderPointer() {
    if (!hoverActive()) return;
    var hit = document.elementFromPoint(state.pointerX, state.pointerY);
    if (!hit || (state.icon && (hit === state.icon || state.icon.contains(hit)))) return;
    if (state.menu && (hit === state.menu || state.menu.contains(hit))) return;
    var index = tableIndexFromTarget(hit);
    if (index >= 0) showIcon(index);
  }

  function onPointer(event) {
    if (typeof event.clientX === 'number') {
      state.pointerX = event.clientX;
      state.pointerY = event.clientY;
    }
    if (!hoverActive()) return;
    var target = event.target;
    if (state.icon && (target === state.icon || state.icon.contains(target))) {
      state.overUi = true;
      return;
    }
    if (state.menu && (target === state.menu || state.menu.contains(target))) {
      state.overUi = true;
      return;
    }
    state.overUi = false;
    var index = tableIndexFromTarget(target);
    if (index < 0) {
      hideSoon();
      return;
    }
    showIcon(index);
  }

  document.addEventListener('mouseover', function (event) {
    rememberContextTarget(event.target);
    onPointer(event);
  }, true);
  document.addEventListener('contextmenu', function (event) {
    rememberContextTarget(event.target);
  }, true);
  document.addEventListener('mouseout', function (event) {
    if (event.relatedTarget) return;
    reportInside(false);
  }, true);
  document.addEventListener('click', function (event) {
    if (!state.menuOpen) return;
    var target = event.target;
    if (state.icon && (target === state.icon || state.icon.contains(target))) return;
    if (state.menu && (target === state.menu || state.menu.contains(target))) return;
    if (target && target.dataset && target.dataset.tpDownload) return;
    closeMenu();
  }, true);
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeMenu();
  });
  window.addEventListener('scroll', function () {
    if (state.activeIndex < 0 || !state.icon) return;
    positionUi();
  }, true);

  try {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== 'local') return;
      if (changes.hoverEnabled) state.hoverEnabled = changes.hoverEnabled.newValue !== false;
      if (changes.hoverDisabledHosts) state.disabledHosts = changes.hoverDisabledHosts.newValue || {};
      if (changes.lastFormat && changes.lastFormat.newValue) state.lastFormat = changes.lastFormat.newValue;
      if (!hoverActive()) hideAll();
      refreshQuickLabel();
    });
  } catch (err) {
    /* ignore */
  }

  try {
    chrome.runtime.onMessage.addListener(function (message) {
      if (message && message.type === 'tp-context-action') runContextAction(message.action);
    });
  } catch (err) {
    /* ignore */
  }

  ensureStyle();
  watch();
  scan();
  try {
    chrome.storage.local.get({ hoverEnabled: true, hoverDisabledHosts: {}, lastFormat: 'tsv' }, function (data) {
      state.hoverEnabled = !data || data.hoverEnabled !== false;
      state.disabledHosts = (data && data.hoverDisabledHosts) || {};
      state.lastFormat = (data && data.lastFormat) || 'tsv';
      scan();
    });
  } catch (err) {
    scan();
  }

  globalThis.__tablePicker = {
    scan: scan,
    highlight: highlight,
    clearHighlight: clearHighlight,
    setOverlay: setHover,
    setHover: setHover,
    runAction: function (action) { return copyFormat(action === 'md' ? 'md' : action); }
  };
})();
