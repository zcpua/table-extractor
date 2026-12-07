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
    overlay: false,
    bar: null,
    overBar: false,
    activeIndex: -1,
    hideTimer: 0,
    dirtyTimer: 0,
    toastTimer: 0,
    silenceUntil: 0
  };

  function silence(ms) {
    state.silenceUntil = Date.now() + (ms || 80);
  }

  function ensureStyle() {
    if (document.getElementById('__tp-style')) return;
    silence(200);
    var style = document.createElement('style');
    style.id = '__tp-style';
    style.textContent = [
      '#__tp-bar, #__tp-toast {',
      '  font-family: "Segoe UI", "PingFang SC", "Noto Sans SC", "WenQuanYi Micro Hei", "Microsoft YaHei", sans-serif !important;',
      '  z-index: 2147483647 !important;',
      '}',
      '#__tp-bar {',
      '  position: fixed !important;',
      '  display: flex !important;',
      '  gap: 2px !important;',
      '  padding: 3px !important;',
      '  background: #1f1a14 !important;',
      '  color: #fff !important;',
      '  border-radius: 999px !important;',
      '  box-shadow: 0 8px 24px rgba(31, 26, 20, .28) !important;',
      '}',
      '#__tp-bar[hidden], #__tp-toast[hidden] { display: none !important; }',
      '#__tp-bar button {',
      '  appearance: none !important;',
      '  border: 0 !important;',
      '  background: transparent !important;',
      '  color: #fff !important;',
      '  font: 12px/1.2 inherit !important;',
      '  padding: 5px 9px !important;',
      '  border-radius: 999px !important;',
      '  cursor: pointer !important;',
      '}',
      '#__tp-bar button:hover { background: #b4381a !important; }',
      '#__tp-toast {',
      '  position: fixed !important;',
      '  left: 50% !important;',
      '  bottom: 18px !important;',
      '  transform: translateX(-50%) !important;',
      '  background: #1f1a14 !important;',
      '  color: #fff !important;',
      '  padding: 8px 14px !important;',
      '  border-radius: 999px !important;',
      '  font-size: 13px !important;',
      '}'
    ].join('\n');
    (document.documentElement || document.head).appendChild(style);
  }

  function toast(message) {
    silence(200);
    var el = document.getElementById('__tp-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = '__tp-toast';
      el.setAttribute('role', 'status');
      (document.documentElement || document.body).appendChild(el);
    }
    el.textContent = message;
    el.hidden = false;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el.hidden = true; }, 1600);
  }

  function clearHighlight() {
    if (!state.marked) return;
    state.marked.classList.remove('__tp-mark');
    state.marked.style.removeProperty('outline');
    state.marked.style.removeProperty('outline-offset');
    state.marked.style.removeProperty('scroll-margin');
    state.marked = null;
  }

  function highlight(localId) {
    clearHighlight();
    var entry = state.entries[localId];
    if (!entry || !entry.el || !entry.el.isConnected) return;
    state.marked = entry.el;
    entry.el.classList.add('__tp-mark');
    entry.el.style.setProperty('outline', '3px solid #b4381a', 'important');
    entry.el.style.setProperty('outline-offset', '3px', 'important');
    entry.el.style.setProperty('scroll-margin', '72px', 'important');
    try {
      entry.el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
    } catch (err) {
      entry.el.scrollIntoView();
    }
  }

  function downloadBlob(filename, blob) {
    silence(200);
    var anchor = document.createElement('a');
    var url = URL.createObjectURL(blob);
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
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
      /* fall through to execCommand */
    }
    try {
      silence(200);
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.documentElement.appendChild(area);
      area.focus();
      area.select();
      var ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch (err) {
      return false;
    }
  }

  function workbookBlob(tables) {
    var bytes = TE.toWorkbookArray(tables, globalThis.XLSX);
    return new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
  }

  async function runAction(action, index) {
    var entry = state.entries[index];
    if (!entry) return;
    var model = entry.model;
    var base = TE.fileBase(model, index);
    try {
      if (action === 'tsv' || action === 'md') {
        var text = action === 'md' ? TE.toMarkdown(model.rows) : TE.toTSV(model.rows);
        var ok = await copyText(text);
        toast(ok ? (action === 'md' ? '已复制 Markdown' : '已复制，可粘贴到 Excel') : '复制失败');
        return;
      }
      if (action === 'csv') {
        downloadBlob(base + '.csv', new Blob([TE.toCSV(model.rows)], { type: 'text/csv;charset=utf-8' }));
        toast('已开始下载 CSV');
        return;
      }
      if (action === 'xlsx') {
        if (!globalThis.XLSX) {
          toast('Excel 组件未加载');
          return;
        }
        downloadBlob(base + '.xlsx', workbookBlob([Object.assign({}, model, {
          caption: model.caption || base
        })]));
        toast('已开始下载 Excel');
      }
    } catch (err) {
      console.error('[表采]', err);
      toast('操作失败');
    }
  }

  function ensureBar() {
    if (state.bar) return;
    silence(200);
    ensureStyle();
    var bar = document.createElement('div');
    bar.id = '__tp-bar';
    bar.hidden = true;
    [
      ['tsv', '复制'],
      ['csv', 'CSV'],
      ['xlsx', 'Excel']
    ].forEach(function (pair) {
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = pair[1];
      button.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        if (state.activeIndex < 0) return;
        runAction(pair[0], state.activeIndex);
      });
      bar.appendChild(button);
    });
    bar.addEventListener('mouseenter', function () { state.overBar = true; });
    bar.addEventListener('mouseleave', function () {
      state.overBar = false;
      hideSoon();
    });
    document.documentElement.appendChild(bar);
    state.bar = bar;
  }

  function positionBar(el) {
    if (!state.bar) return;
    var rect = el.getBoundingClientRect();
    if (!rect.width && !rect.height) {
      state.bar.hidden = true;
      return;
    }
    state.bar.hidden = false;
    var barRect = state.bar.getBoundingClientRect();
    var top = rect.top - barRect.height - 6;
    if (top < 8) top = Math.min(rect.top + 8, Math.max(8, window.innerHeight - barRect.height - 8));
    var left = rect.right - barRect.width;
    left = Math.min(Math.max(8, left), Math.max(8, window.innerWidth - barRect.width - 8));
    state.bar.style.top = top + 'px';
    state.bar.style.left = left + 'px';
  }

  function hideSoon() {
    clearTimeout(state.hideTimer);
    state.hideTimer = setTimeout(function () {
      if (state.overBar || !state.bar) return;
      state.bar.hidden = true;
    }, 220);
  }

  function showBar(index) {
    if (!state.overlay) return;
    var entry = state.entries[index];
    if (!entry) return;
    ensureBar();
    clearTimeout(state.hideTimer);
    state.activeIndex = index;
    positionBar(entry.el);
  }

  function tableIndexFromTarget(target) {
    if (!target || !target.closest) return -1;
    var best = -1;
    var bestDepth = -1;
    state.entries.forEach(function (entry, index) {
      if (!entry.el || !entry.el.isConnected) return;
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

  function parentNode(node) {
    return node.parentElement || (node.parentNode && node.parentNode.host) || null;
  }

  function setOverlay(on) {
    state.overlay = !!on;
    ensureStyle();
    if (state.overlay) ensureBar();
    else if (state.bar) state.bar.hidden = true;
  }

  function scan() {
    try {
      clearHighlight();
      var items = TE.collect(document);
      state.entries = items.map(function (item, index) {
        var element = item.element;
        var model = Object.assign({}, item);
        delete model.element;
        return { el: element, model: model, localId: index };
      });
      if (state.overlay) ensureBar();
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
    if (node.closest && node.closest('#__tp-bar, #__tp-toast, #__tp-style')) return false;
    var role = (node.getAttribute('role') || '').toLowerCase();
    if (node.tagName === 'TABLE' || node.tagName === 'TR' || node.tagName === 'TD' || node.tagName === 'TH') return true;
    if (role === 'table' || role === 'grid' || role === 'row' || role === 'cell' || role === 'gridcell' || role === 'columnheader') return true;
    return !!(node.querySelector && node.querySelector('table, tr, [role="table"], [role="grid"], [role="row"]'));
  }

  function watch() {
    if (!document.documentElement || typeof MutationObserver !== 'function') return;
    var observer = new MutationObserver(function (records) {
      if (Date.now() < state.silenceUntil) return;
      var changed = records.some(function (record) {
        var nodes = Array.prototype.slice.call(record.addedNodes).concat(Array.prototype.slice.call(record.removedNodes));
        return nodes.some(nodeMatters);
      });
      if (!changed) return;
      clearTimeout(state.dirtyTimer);
      state.dirtyTimer = setTimeout(function () {
        try {
          chrome.runtime.sendMessage({ type: 'tp-dirty' }).catch(function () {});
        } catch (err) {
          /* popup may be closed */
        }
      }, 400);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  document.addEventListener('mouseover', function (event) {
    if (!state.overlay) return;
    if (state.bar && (event.target === state.bar || state.bar.contains(event.target))) {
      state.overBar = true;
      return;
    }
    var index = tableIndexFromTarget(event.target);
    if (index < 0) {
      hideSoon();
      return;
    }
    showBar(index);
  }, true);

  window.addEventListener('scroll', function () {
    if (!state.overlay || state.activeIndex < 0 || !state.bar || state.bar.hidden) return;
    var entry = state.entries[state.activeIndex];
    if (entry && entry.el) positionBar(entry.el);
  }, true);

  ensureStyle();
  watch();

  globalThis.__tablePicker = {
    scan: scan,
    highlight: highlight,
    clearHighlight: clearHighlight,
    setOverlay: setOverlay,
    runAction: runAction
  };
})();
