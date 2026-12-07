(function () {
  'use strict';

  var TE = globalThis.TableExtract;
  var list = document.getElementById('list');
  var status = document.getElementById('status');
  var prefs = TE.defaultFormatPrefs();
  var dragId = '';

  function say(message) {
    status.textContent = message || '';
  }

  function save() {
    prefs = TE.normalizeFormatPrefs(prefs);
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
    say('');
    save();
  }

  function render(focusId, focusKind) {
    list.replaceChildren();
    prefs.forEach(function (item, index) {
      var format = TE.formatById(item.id);
      var row = document.createElement('li');
      row.dataset.id = item.id;

      var handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'handle';
      handle.draggable = true;
      handle.textContent = '拖';
      handle.setAttribute('aria-label', '拖动 ' + format.label);
      handle.title = '拖动排序';

      var label = document.createElement('label');
      var box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = item.enabled;
      box.setAttribute('aria-label', '显示 ' + format.label);
      var name = document.createElement('span');
      name.textContent = format.label;
      label.append(box, name);

      var up = document.createElement('button');
      up.type = 'button';
      up.className = 'move';
      up.dataset.move = 'up';
      up.textContent = '上';
      up.disabled = index === 0;
      up.setAttribute('aria-label', '上移 ' + format.label);

      var down = document.createElement('button');
      down.type = 'button';
      down.className = 'move';
      down.dataset.move = 'down';
      down.textContent = '下';
      down.disabled = index === prefs.length - 1;
      down.setAttribute('aria-label', '下移 ' + format.label);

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
      });
      row.addEventListener('dragover', function (event) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      });
      row.addEventListener('drop', function (event) {
        event.preventDefault();
        var id = event.dataTransfer.getData('text/plain') || dragId;
        moveBefore(id, item.id);
      });

      row.append(handle, label, up, down);
      list.appendChild(row);
    });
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
    say('已恢复默认顺序。');
    save();
    render();
  });

  chrome.storage.local.get({ formatPrefs: null }, function (data) {
    prefs = TE.normalizeFormatPrefs(data && data.formatPrefs);
    render();
  });
})();
