(function () {
  'use strict';

  var TE = globalThis.TableExtract;
  var HOVER_KEY = 'hoverEnabled';
  var HOSTS_KEY = 'hoverDisabledHosts';
  var state = { tab: null, tables: [], allFrames: true, scanning: false, formatPrefs: TE.defaultFormatPrefs() };
  var scanToken = 0;
  var toastTimer = 0;
  var highlightTimer = 0;
  var clearTimer = 0;

  var meta = document.getElementById('page-meta');
  var list = document.getElementById('list');
  var downloadAll = document.getElementById('download-all');
  var hoverGlobal = document.getElementById('hover-global');
  var hoverSite = document.getElementById('hover-site');
  var dirty = document.getElementById('dirty');
  var toastEl = document.getElementById('toast');

  function toast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 1600);
  }

  function hostOf(url) {
    try {
      var parsed = new URL(url);
      return parsed.hostname || parsed.host || url;
    } catch (err) {
      return '';
    }
  }

  function pageProblem(url) {
    if (!url) return '找不到当前标签页。';
    if (/^(chrome|edge|about|devtools|view-source|chrome-extension|chrome-untrusted):/i.test(url)) {
      return '无法在浏览器内部页面使用。请打开普通网页后再点表格助手。';
    }
    if (/chromewebstore\.google\.com|microsoftedge\.microsoft\.com\/addons/i.test(url)) {
      return '应用商店页面不允许扩展读取内容。';
    }
    if (!/^(https?|file|ftp):/i.test(url)) return '此页面类型不受支持。';
    return '';
  }

  function explain(err) {
    var message = String((err && err.message) || err || '');
    if (/cannot access|restricted|gallery/i.test(message)) return '浏览器不允许在此页面运行扩展。';
    if (/file:\/\//i.test(message) || /Cannot access contents of url/i.test(message)) {
      return '读取本地文件被拒绝。请在扩展管理页开启「允许访问文件网址」，或用 http 打开页面。';
    }
    return '无法读取此页面。请刷新网页后重新打开表格助手。';
  }

  function keyOf(table) {
    return String(table.frameId) + ':' + String(table.localId);
  }

  function titleOf(table, index) {
    return table.caption || ('表格 ' + (index + 1));
  }

  function shorten(text, max) {
    var value = String(text || '');
    return value.length > max ? value.slice(0, max) + '…' : value;
  }

  function copyHtml(html) {
    var holder = document.createElement('div');
    holder.setAttribute('contenteditable', 'true');
    holder.style.cssText = 'position:fixed;left:-9999px;top:0';
    holder.innerHTML = html;
    document.body.appendChild(holder);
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

  function rememberFormat(id) {
    chrome.storage.local.set({ lastFormat: id }).catch(function () {});
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      try {
        var area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.cssText = 'position:fixed;left:-9999px;top:0';
        document.body.appendChild(area);
        area.select();
        var ok = document.execCommand('copy');
        area.remove();
        return ok;
      } catch (error) {
        return false;
      }
    }
  }

  function downloadBlob(filename, blob) {
    var anchor = document.createElement('a');
    var url = URL.createObjectURL(blob);
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2500);
  }

  function workbookBlob(tables) {
    var bytes = TE.toWorkbookArray(tables.map(function (table, index) {
      return Object.assign({}, table, { caption: table.caption || TE.fileBase(table, index) });
    }));
    return new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
  }

  function renderEmpty(message) {
    list.replaceChildren();
    var p = document.createElement('p');
    p.className = 'empty';
    p.textContent = message;
    list.appendChild(p);
    downloadAll.disabled = true;
  }

  function badge(text, className) {
    var span = document.createElement('span');
    span.className = 'badge' + (className ? ' ' + className : '');
    span.textContent = text;
    return span;
  }

  function render() {
    var tables = state.tables;
    var dataCount = tables.filter(function (table) { return !table.layout; }).length;
    var host = state.tab ? hostOf(state.tab.url) : '';
    var where = host || '当前页';
    var layoutCount = tables.length - dataCount;
    meta.textContent = where + '，' + dataCount + ' 个数据表' + (layoutCount ? '，' + layoutCount + ' 个布局表在末尾' : '');
    downloadAll.disabled = tables.length === 0;
    list.replaceChildren();
    if (!tables.length) {
      renderEmpty('未发现表格。若页面还在加载，点「重新扫描」。');
      downloadAll.disabled = true;
      return;
    }
    var seenLayout = false;
    tables.forEach(function (table, index) {
      if (table.layout && !seenLayout) {
        seenLayout = true;
        var section = document.createElement('div');
        section.className = 'section';
        section.textContent = '布局表格';
        list.appendChild(section);
      }
      var card = document.createElement('article');
      card.className = 'card' + (table.layout ? ' layout' : '');
      card.dataset.key = keyOf(table);
      card.tabIndex = 0;

      var titleRow = document.createElement('div');
      titleRow.className = 'title-row';
      var heading = document.createElement('h2');
      heading.textContent = titleOf(table, index);
      var indexEl = document.createElement('span');
      indexEl.className = 'index';
      indexEl.textContent = String(index + 1);
      titleRow.append(heading, indexEl);

      var info = document.createElement('p');
      info.className = 'meta';
      info.textContent = table.rowCount + ' 行 × ' + table.colCount + ' 列';

      var badges = document.createElement('div');
      badges.className = 'badges';
      var kindName = table.kind === 'aria' ? 'ARIA' : (table.kind === 'div' ? '网格' : 'HTML');
      badges.appendChild(badge(kindName, table.kind === 'html' ? '' : 'aria'));
      if (table.inFrame) badges.appendChild(badge('框架'));
      if (table.hidden) badges.appendChild(badge('隐藏'));
      if (table.truncated) badges.appendChild(badge('已截断', 'warn'));
      if (table.layout) badges.appendChild(badge('布局'));

      var preview = document.createElement('p');
      preview.className = 'preview';
      var line = TE.previewLine(table.rows);
      preview.textContent = line || '（空表）';
      preview.title = line;

      var actions = document.createElement('div');
      actions.className = 'actions';
      TE.visibleFormats(state.formatPrefs).forEach(function (format) {
        var row = document.createElement('div');
        row.className = 'row';
        var name = document.createElement('button');
        name.type = 'button';
        name.className = 'name';
        name.textContent = format.label;
        name.dataset.copy = format.id;
        name.setAttribute('aria-label', '复制 ' + format.label);
        var copy = document.createElement('button');
        copy.type = 'button';
        copy.className = 'icon-btn';
        copy.innerHTML = TE.ICONS.copy;
        copy.title = '复制';
        copy.dataset.copy = format.id;
        copy.setAttribute('aria-label', '复制 ' + format.label);
        var save = document.createElement('button');
        save.type = 'button';
        save.className = 'icon-btn';
        save.innerHTML = TE.ICONS.download;
        save.title = '下载';
        save.dataset.save = format.id;
        save.setAttribute('aria-label', '下载 ' + format.label);
        row.append(name, copy, save);
        actions.appendChild(row);
      });

      card.append(titleRow, info, badges, preview, actions);
      list.appendChild(card);
    });
    var count = dataCount || tables.length;
    if (state.tab) {
      chrome.action.setBadgeText({ tabId: state.tab.id, text: count ? String(Math.min(count, 99)) : '' }).catch(function () {});
      chrome.action.setBadgeBackgroundColor({ tabId: state.tab.id, color: '#111111' }).catch(function () {});
    }
  }

  async function inject(tabId) {
    var files = ['lib/xlsx.mini.min.js', 'src/extract.js', 'src/content.js'];
    try {
      await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, files: files });
      state.allFrames = true;
    } catch (err) {
      await chrome.scripting.executeScript({ target: { tabId: tabId }, files: files });
      state.allFrames = false;
    }
  }

  async function runInPage(func, args) {
    var target = state.allFrames ? { tabId: state.tab.id, allFrames: true } : { tabId: state.tab.id };
    return chrome.scripting.executeScript({ target: target, func: func, args: args || [] });
  }

  async function readSettings() {
    return chrome.storage.local.get({ hoverEnabled: true, hoverDisabledHosts: {}, formatPrefs: null });
  }

  async function scan() {
    var token = ++scanToken;
    state.scanning = true;
    dirty.hidden = true;
    meta.textContent = '正在扫描…';
    downloadAll.disabled = true;
    try {
      var tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      var tab = tabs[0];
      if (token !== scanToken) return;
      state.tab = tab || null;
      var problem = pageProblem(tab && tab.url);
      if (problem) {
        meta.textContent = hostOf(tab && tab.url) || '无法使用';
        renderEmpty(problem);
        return;
      }
      var settings = await readSettings();
      var host = hostOf(tab.url);
      state.formatPrefs = TE.normalizeFormatPrefs(settings.formatPrefs);
      hoverGlobal.checked = settings.hoverEnabled !== false;
      hoverSite.checked = !!(host && settings.hoverDisabledHosts && settings.hoverDisabledHosts[host]);
      hoverSite.disabled = !host;
      await inject(tab.id);
      if (token !== scanToken) return;
      var frames = await runInPage(function () {
        var api = globalThis.__tablePicker;
        if (!api) return [];
        return api.scan();
      });
      if (token !== scanToken) return;
      state.tables = TE.presentFrames((frames || []).map(function (frame) {
        return { frameId: frame.frameId, tables: Array.isArray(frame.result) ? frame.result : [] };
      }));
      render();
    } catch (err) {
      if (token !== scanToken) return;
      console.error(err);
      renderEmpty(explain(err));
      meta.textContent = '扫描失败';
    } finally {
      if (token === scanToken) state.scanning = false;
    }
  }

  async function callFrame(table, method, arg) {
    if (!state.tab || table.frameId == null) return;
    await chrome.scripting.executeScript({
      target: { tabId: state.tab.id, frameIds: [table.frameId] },
      func: function (name, value) {
        var api = globalThis.__tablePicker;
        if (api && typeof api[name] === 'function') api[name](value);
      },
      args: [method, arg]
    });
  }

  function scheduleHighlight(table) {
    clearTimeout(clearTimer);
    clearTimeout(highlightTimer);
    highlightTimer = setTimeout(function () {
      callFrame(table, 'highlight', table.localId).catch(function () {});
      var card = list.querySelector('[data-key="' + keyOf(table) + '"]');
      list.querySelectorAll('.card.active').forEach(function (node) { node.classList.remove('active'); });
      if (card) card.classList.add('active');
    }, 40);
  }

  function scheduleClear() {
    clearTimeout(highlightTimer);
    clearTimeout(clearTimer);
    clearTimer = setTimeout(function () {
      if (!state.tab) return;
      runInPage(function () {
        if (globalThis.__tablePicker) globalThis.__tablePicker.clearHighlight();
      }).catch(function () {});
      list.querySelectorAll('.card.active').forEach(function (node) { node.classList.remove('active'); });
    }, 120);
  }

  async function onAction(kind, formatId, table, index) {
    var format = TE.formatById(formatId);
    var base = TE.fileBase(table, index);
    var caption = table.caption || base;
    try {
      if (kind === 'save') {
        if (format.id === 'xlsx') {
          downloadBlob(base + '.xlsx', workbookBlob([table]));
        } else {
          var fileText = TE.renderFormat(format.id, table.rows, { caption: caption });
          downloadBlob(base + '.' + format.ext, new Blob([fileText], { type: format.mime }));
        }
        rememberFormat(format.id);
        toast('已开始下载');
        return;
      }
      var ok = false;
      if (format.id === 'xlsx') ok = copyHtml(TE.toHTML(table.rows));
      else ok = await copyText(TE.renderFormat(format.id, table.rows, { caption: caption }));
      rememberFormat(format.id);
      toast(ok ? '已复制' : '复制失败');
    } catch (err) {
      console.error(err);
      toast('操作失败');
    }
  }

  document.getElementById('rescan').addEventListener('click', function () { scan(); });
  dirty.addEventListener('click', function () { scan(); });
  downloadAll.addEventListener('click', function () {
    if (!state.tables.length) return;
    try {
      var host = hostOf(state.tab && state.tab.url).replace(/[\\/:*?"<>|]+/g, '') || '页面';
      downloadBlob(host + '-表格.xlsx', workbookBlob(state.tables));
      toast('已开始下载全部表格');
    } catch (err) {
      console.error(err);
      toast('下载失败');
    }
  });

  async function saveHover() {
    var settings = await readSettings();
    var hosts = Object.assign({}, settings.hoverDisabledHosts || {});
    var host = state.tab ? hostOf(state.tab.url) : '';
    if (host) {
      if (hoverSite.checked) hosts[host] = true;
      else delete hosts[host];
    }
    await chrome.storage.local.set({ hoverEnabled: hoverGlobal.checked, hoverDisabledHosts: hosts });
    hoverSite.disabled = !host;
  }

  document.getElementById('formats').addEventListener('click', function (event) {
    event.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'local' || !changes.formatPrefs) return;
    state.formatPrefs = TE.normalizeFormatPrefs(changes.formatPrefs.newValue);
    if (state.tables.length) render();
  });

  hoverGlobal.addEventListener('change', function () { saveHover().catch(function (err) { console.error(err); }); });
  hoverSite.addEventListener('change', function () { saveHover().catch(function (err) { console.error(err); }); });

  list.addEventListener('click', function (event) {
    var button = event.target.closest('button[data-copy], button[data-save]');
    var card = event.target.closest('[data-key]');
    if (!card) return;
    var table = state.tables.find(function (item) { return keyOf(item) === card.dataset.key; });
    if (!table) return;
    if (button) {
      event.preventDefault();
      var formatId = button.dataset.copy || button.dataset.save;
      onAction(button.dataset.save ? 'save' : 'copy', formatId, table, state.tables.indexOf(table));
      return;
    }
    scheduleHighlight(table);
  });

  list.addEventListener('mouseover', function (event) {
    var card = event.target.closest('[data-key]');
    if (!card) return;
    var table = state.tables.find(function (item) { return keyOf(item) === card.dataset.key; });
    if (table) scheduleHighlight(table);
  });
  list.addEventListener('mouseleave', scheduleClear);
  list.addEventListener('focusin', function (event) {
    var card = event.target.closest('[data-key]');
    if (!card || event.target.closest('button')) return;
    var table = state.tables.find(function (item) { return keyOf(item) === card.dataset.key; });
    if (table) scheduleHighlight(table);
  });

  chrome.runtime.onMessage.addListener(function (message) {
    if (message && message.type === 'tp-dirty' && !state.scanning) dirty.hidden = false;
  });

  scan();
})();
