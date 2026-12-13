(function () {
  'use strict';

  var TE = globalThis.TableExtract;
  var list = document.getElementById('list');
  var status = document.getElementById('status');
  var count = document.getElementById('count');
  var prefs = TE.defaultFormatPrefs();
  var dragId = '';

  var ICONS = {
    grip: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.6 4.7h2.3M10.1 4.7h2.3M3.6 8h2.3M10.1 8h2.3M3.6 11.3h2.3M10.1 11.3h2.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    up: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 12.3V3.8M4.7 7.1 8 3.8l3.3 3.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    down: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.7v8.5M4.7 8.9 8 12.2l3.3-3.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  function say(message) {
    status.textContent = message || '';
  }

  function paintCount() {
    if (!count) return;
    var enabled = prefs.filter(function (item) { return item.enabled; }).length;
    count.textContent = enabled === prefs.length
      ? '全部显示'
      : '已显示 ' + enabled + ' / ' + prefs.length;
  }

  function save(note) {
    prefs = TE.normalizeFormatPrefs(prefs);
    say(note || '已保存。');
    chrome.storage.local.set({ formatPrefs: prefs }).catch(function (err) {
      console.error(err);
      say('没有保存成功。请再试一次。');
    });
  }

  function move(id, delta) {
    var index = -1;
    prefs.forEach(function (item, i) { if (item.id === id) index = i; });
    var next = index + delta;
    if (index < 0 || next < 0 || next >= prefs.length) return;
    var item = prefs.splice(index, 1)[0];
    prefs.splice(next, 0, item);
    save();
    render(id, delta < 0 ? 'up' : 'down');
  }

  function moveBefore(id, beforeId) {
    if (!id || id === beforeId) return;
    var item = null;
    prefs = prefs.filter(function (entry) {
      if (entry.id === id) {
        item = entry;
        return false;
      }
      return true;
    });
    if (!item) return;
    var index = prefs.length;
    prefs.forEach(function (entry, i) { if (entry.id === beforeId) index = i; });
    prefs.splice(index, 0, item);
    save();
    render();
  }

  function setEnabled(id, enabled) {
    var enabledCount = prefs.filter(function (item) { return item.enabled && item.id !== id; }).length;
    if (!enabled && enabledCount === 0) {
      say('至少保留一种格式。');
      render(id, 'check');
      return;
    }
    prefs.forEach(function (item) {
      if (item.id === id) item.enabled = enabled;
    });
    var row = list.querySelector('li[data-id="' + id + '"]');
    if (row) row.classList.toggle('off', !enabled);
    paintCount();
    save();
  }

  function render(focusId, focusKind) {
    list.replaceChildren();
    prefs.forEach(function (item, index) {
      var format = TE.formatById(item.id);
      var row = document.createElement('li');
      row.dataset.id = item.id;
      if (!item.enabled) row.classList.add('off');

      var handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'handle';
      handle.draggable = true;
      handle.innerHTML = ICONS.grip;
      handle.setAttribute('aria-label', '拖动 ' + format.label);
      handle.title = '拖动排序';

      var label = document.createElement('label');
      var box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = item.enabled;
      box.setAttribute('aria-label', '显示 ' + format.label);
      var name = document.createElement('span');
      name.className = 'name';
      name.textContent = format.label;
      label.append(box, name);

      var up = document.createElement('button');
      up.type = 'button';
      up.className = 'move';
      up.dataset.move = 'up';
      up.innerHTML = ICONS.up;
      up.disabled = index === 0;
      up.setAttribute('aria-label', '上移 ' + format.label);
      up.title = '上移';

      var down = document.createElement('button');
      down.type = 'button';
      down.className = 'move';
      down.dataset.move = 'down';
      down.innerHTML = ICONS.down;
      down.disabled = index === prefs.length - 1;
      down.setAttribute('aria-label', '下移 ' + format.label);
      down.title = '下移';

      var moves = document.createElement('div');
      moves.className = 'moves';
      moves.setAttribute('role', 'group');
      moves.setAttribute('aria-label', '调整 ' + format.label + ' 的顺序');
      moves.append(up, down);

      box.addEventListener('change', function () { setEnabled(item.id, box.checked); });
      up.addEventListener('click', function () { move(item.id, -1); });
      down.addEventListener('click', function () { move(item.id, 1); });

      handle.addEventListener('dragstart', function (event) {
        dragId = item.id;
        row.classList.add('dragging');
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', item.id);
      });
      row.addEventListener('dragend', function () {
        dragId = '';
        row.classList.remove('dragging');
        var marked = list.querySelectorAll('.over');
        for (var i = 0; i < marked.length; i++) marked[i].classList.remove('over');
      });
      row.addEventListener('dragover', function (event) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        row.classList.toggle('over', dragId && dragId !== item.id);
      });
      row.addEventListener('dragleave', function (event) {
        var next = event.relatedTarget;
        if (next && row.contains(next)) return;
        row.classList.remove('over');
      });
      row.addEventListener('drop', function (event) {
        event.preventDefault();
        row.classList.remove('over');
        var id = event.dataTransfer.getData('text/plain') || dragId;
        moveBefore(id, item.id);
      });

      row.append(handle, label, moves);
      list.appendChild(row);
    });
    paintCount();
    if (focusId) {
      var selector = focusKind === 'check'
        ? 'li[data-id="' + focusId + '"] input'
        : 'li[data-id="' + focusId + '"] [data-move="' + focusKind + '"]';
      var node = list.querySelector(selector);
      if (node) node.focus();
    }
  }

  document.getElementById('reset').addEventListener('click', function () {
    prefs = TE.defaultFormatPrefs();
    save('已恢复默认顺序。');
    render();
  });

  chrome.storage.local.get({ formatPrefs: null }, function (data) {
    prefs = TE.normalizeFormatPrefs(data && data.formatPrefs);
    render();
  });
})();
