(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TableExtract = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_ROWS = 5000;
  var MAX_COLS = 200;
  var MAX_CELL = 20000;
  var MAX_COLSPAN = 100;

  function parentEl(node) {
    if (!node) return null;
    if (node.parentElement) return node.parentElement;
    var parent = node.parentNode;
    if (parent && parent.host) return parent.host;
    return null;
  }

  function isHidden(el) {
    var node = el;
    while (node && node.nodeType === 1) {
      if (node.hasAttribute('hidden')) return true;
      if ((node.getAttribute('aria-hidden') || '') === 'true') return true;
      var view = node.ownerDocument && node.ownerDocument.defaultView;
      if (view && view.getComputedStyle) {
        var style = view.getComputedStyle(node);
        if (style && (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse')) {
          return true;
        }
      }
      node = parentEl(node);
    }
    return false;
  }

  function inFrame(doc) {
    try {
      return !!(doc.defaultView && doc.defaultView.top !== doc.defaultView);
    } catch (err) {
      return true;
    }
  }

  function cleanText(value) {
    var text = String(value || '').replace(/\u00a0/g, ' ');
    text = text.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n');
    text = text.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    if (text.length > MAX_CELL) text = text.slice(0, MAX_CELL);
    return text;
  }

  function hasNestedTable(node) {
    return !!(node.querySelector && node.querySelector('table, [role="table"], [role="grid"]'));
  }

  function cellText(cell) {
    var parts = [];
    function walk(node) {
      if (!node) return;
      if (node.nodeType === 3) {
        parts.push(node.nodeValue || '');
        return;
      }
      if (node.nodeType !== 1) return;
      var tag = node.tagName;
      if (tag === 'TABLE') return;
      var role = (node.getAttribute('role') || '').toLowerCase();
      if (role === 'table' || role === 'grid') return;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return;
      if (tag === 'BR') {
        parts.push('\n');
        return;
      }
      if (tag === 'IMG' || tag === 'svg') {
        parts.push(node.getAttribute('alt') || node.getAttribute('aria-label') || '');
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        parts.push(node.value || node.getAttribute('value') || '');
        return;
      }
      if (tag === 'SELECT') {
        var opt = node.options && node.selectedIndex >= 0 ? node.options[node.selectedIndex] : null;
        parts.push(opt ? opt.text || '' : '');
        return;
      }
      var children = node.childNodes;
      for (var i = 0; i < children.length; i++) walk(children[i]);
      if (tag === 'P' || tag === 'DIV' || tag === 'LI' || tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'TR') {
        parts.push('\n');
      }
    }
    walk(cell);
    var text = cleanText(parts.join(''));
    if (!text && hasNestedTable(cell)) return '（嵌套表格）';
    return text;
  }

  function textOf(node) {
    if (!node) return '';
    return cleanText(node.textContent || '');
  }

  function captionOf(el) {
    if (el.tagName === 'TABLE' && el.caption) {
      var cap = textOf(el.caption);
      if (cap) return cap;
    }
    var label = el.getAttribute('aria-label');
    if (label && label.trim()) return label.trim();
    var labelledby = el.getAttribute('aria-labelledby');
    if (labelledby && el.ownerDocument) {
      var parts = [];
      labelledby.split(/\s+/).forEach(function (id) {
        var node = el.ownerDocument.getElementById(id);
        if (node) parts.push(textOf(node));
      });
      var joined = parts.join(' ').trim();
      if (joined) return joined;
    }
    var summary = el.getAttribute('summary');
    if (summary && summary.trim()) return summary.trim();
    return '';
  }

  function spanCount(value) {
    var n = Number(value);
    if (!isFinite(n) || n < 1) return 1;
    return Math.floor(n);
  }

  function findElements(doc) {
    var found = [];
    var seen = new Set();
    function consider(node) {
      var roles = (node.getAttribute('role') || '').toLowerCase().split(/\s+/).filter(Boolean);
      if (roles.indexOf('presentation') !== -1 || roles.indexOf('none') !== -1) return;
      var ariaTable = roles.indexOf('table') !== -1 || roles.indexOf('grid') !== -1;
      if (node.tagName !== 'TABLE' && !ariaTable) return;
      if (seen.has(node)) return;
      seen.add(node);
      found.push(node);
    }
    function walk(node) {
      if (!node) return;
      if (node.nodeType !== 1) {
        if (node.nodeType === 11 || node.nodeType === 9) {
          var roots = node.children || [];
          for (var r = 0; r < roots.length; r++) walk(roots[r]);
        }
        return;
      }
      consider(node);
      if (node.shadowRoot) walk(node.shadowRoot);
      var kids = node.children;
      for (var i = 0; i < kids.length; i++) walk(kids[i]);
    }
    if (doc && doc.documentElement) walk(doc.documentElement);
    return found;
  }

  function nativeRows(table) {
    var out = [];
    var rows = table.rows ? Array.prototype.filter.call(table.rows, function (tr) {
      return tr.closest('table') === table;
    }) : [];
    rows.forEach(function (tr) {
      var inHead = !!(tr.closest && tr.closest('thead'));
      var cells = [];
      Array.prototype.forEach.call(tr.cells || [], function (cell) {
        cells.push({
          text: cellText(cell),
          rowSpan: cell.rowSpan || 1,
          colSpan: cell.colSpan || 1,
          header: inHead || cell.tagName === 'TH'
        });
      });
      out.push(cells);
    });
    return out;
  }

  function ariaRows(table) {
    var rowEls = Array.prototype.filter.call(
      table.querySelectorAll('[role="row"]'),
      function (row) {
        var owner = row.closest('[role="table"], [role="grid"]');
        return owner === table;
      }
    );
    return rowEls.map(function (row) {
      var cellEls = Array.prototype.filter.call(
        row.querySelectorAll('[role="cell"], [role="gridcell"], [role="columnheader"], [role="rowheader"]'),
        function (cell) {
          return cell.closest('[role="row"]') === row;
        }
      );
      return Array.prototype.map.call(cellEls, function (cell) {
        var role = (cell.getAttribute('role') || '').toLowerCase();
        var colIndex = spanCount(cell.getAttribute('aria-colindex'));
        var explicitIndex = cell.hasAttribute('aria-colindex') ? colIndex : 0;
        return {
          text: cellText(cell),
          rowSpan: spanCount(cell.getAttribute('aria-rowspan')),
          colSpan: spanCount(cell.getAttribute('aria-colspan')),
          colIndex: explicitIndex,
          header: role === 'columnheader' || role === 'rowheader'
        };
      });
    });
  }

  function matrixFromRows(rowModels) {
    var total = rowModels.length;
    var grid = [];
    var occupied = [];
    var truncated = false;
    rowModels.forEach(function (cells, r) {
      if (r >= MAX_ROWS) {
        truncated = true;
        return;
      }
      grid[r] = grid[r] || [];
      var c = 0;
      cells.forEach(function (cell) {
        if (c >= MAX_COLS) {
          truncated = true;
          return;
        }
        while (occupied[r] && occupied[r][c]) c += 1;
        if (cell.colIndex && cell.colIndex > 0) {
          c = Math.max(c, cell.colIndex - 1);
          while (occupied[r] && occupied[r][c]) c += 1;
        }
        var rs = Math.min(spanCount(cell.rowSpan), Math.max(1, total - r), MAX_ROWS - r);
        var cs = Math.min(spanCount(cell.colSpan), MAX_COLSPAN, MAX_COLS - c);
        if (cs < 1) return;
        for (var dr = 0; dr < rs; dr++) {
          for (var dc = 0; dc < cs; dc++) {
            var rr = r + dr;
            var cc = c + dc;
            if (rr >= MAX_ROWS || cc >= MAX_COLS) {
              truncated = true;
              continue;
            }
            if (!grid[rr]) grid[rr] = [];
            if (!occupied[rr]) occupied[rr] = [];
            occupied[rr][cc] = true;
            if (grid[rr][cc] == null) grid[rr][cc] = '';
            if (dr === 0 && dc === 0) grid[rr][cc] = cell.text;
          }
        }
        c += cs;
      });
    });
    if (grid.length > MAX_ROWS) {
      grid.length = MAX_ROWS;
      truncated = true;
    }
    var width = 0;
    grid.forEach(function (row) {
      width = Math.max(width, row.length);
    });
    if (width > MAX_COLS) {
      width = MAX_COLS;
      truncated = true;
    }
    for (var r = 0; r < grid.length; r++) {
      if (!grid[r]) grid[r] = [];
      for (var col = 0; col < width; col++) {
        if (grid[r][col] == null) grid[r][col] = '';
      }
      if (grid[r].length > width) grid[r].length = width;
    }
    return { rows: grid, truncated: truncated };
  }

  function countHeaderRows(rowModels) {
    var count = 0;
    for (var i = 0; i < rowModels.length; i++) {
      var cells = rowModels[i];
      if (!cells.length || !cells.every(function (cell) { return cell.header; })) break;
      count += 1;
    }
    return count;
  }

  function isLayout(rows, headerRowCount) {
    var rowCount = rows.length;
    var colCount = rows[0] ? rows[0].length : 0;
    if (!rowCount || !colCount) return true;
    if (headerRowCount > 0) return false;
    if (rowCount < 2 || colCount < 2) return true;
    return false;
  }

  function buildModel(el) {
    var rowModels = el.tagName === 'TABLE' ? nativeRows(el) : ariaRows(el);
    if (!rowModels.length) return null;
    var matrix = matrixFromRows(rowModels);
    var rows = matrix.rows;
    if (!rows.length || !rows[0] || !rows[0].length) return null;
    var blank = rows.every(function (row) {
      return row.every(function (value) { return !String(value).trim(); });
    });
    if (blank) return null;
    var headerRowCount = countHeaderRows(rowModels);
    return {
      kind: el.tagName === 'TABLE' ? 'html' : 'aria',
      caption: captionOf(el),
      rows: rows,
      rowCount: rows.length,
      colCount: rows[0].length,
      headerRowCount: headerRowCount,
      layout: isLayout(rows, headerRowCount),
      hidden: isHidden(el),
      inFrame: inFrame(el.ownerDocument),
      truncated: matrix.truncated
    };
  }

  function collect(doc) {
    return findElements(doc).map(function (el) {
      var model = buildModel(el);
      if (!model) return null;
      return Object.assign({ element: el }, model);
    }).filter(Boolean);
  }

  function csvField(value) {
    var text = value == null ? '' : String(value);
    if (/[",\r\n]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function tsvField(value) {
    var text = value == null ? '' : String(value);
    if (/["\t\r\n]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function toCSV(rows) {
    var body = (rows || []).map(function (row) {
      return row.map(csvField).join(',');
    }).join('\r\n');
    return '\uFEFF' + body;
  }

  function toTSV(rows) {
    return (rows || []).map(function (row) {
      return row.map(tsvField).join('\t');
    }).join('\r\n');
  }

  function mdField(value) {
    return String(value == null ? '' : value).replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
  }

  function toMarkdown(rows) {
    if (!rows || !rows.length) return '';
    var width = 0;
    rows.forEach(function (row) { width = Math.max(width, row.length); });
    var norm = rows.map(function (row) {
      var copy = row.map(mdField);
      while (copy.length < width) copy.push('');
      return copy;
    });
    var lines = [norm[0], norm[0].map(function () { return '---'; })].concat(norm.slice(1));
    return lines.map(function (row) { return '| ' + row.join(' | ') + ' |'; }).join('\n');
  }

  function inferCell(value) {
    var text = value == null ? '' : String(value);
    if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(text)) {
      var digits = text.replace('-', '').replace('.', '');
      if (digits.length <= 15) return { t: 'n', v: Number(text) };
    }
    return { t: 's', v: text };
  }

  function displayWidth(value) {
    var width = 0;
    var text = String(value == null ? '' : value);
    for (var i = 0; i < text.length; i++) width += text.charCodeAt(i) > 255 ? 2 : 1;
    return Math.min(40, Math.max(8, width + 2));
  }

  function uniqueSheetName(caption, index, used) {
    var fallback = '表格' + (index + 1);
    var base = String(caption || fallback).replace(/[\\/*?:\[\]]/g, ' ').replace(/\s+/g, ' ').trim() || fallback;
    var chars = Array.from(base).slice(0, 31);
    base = chars.join('');
    var name = base;
    var n = 2;
    while (used.has(name.toLowerCase())) {
      var suffix = ' ' + n++;
      name = Array.from(base).slice(0, 31 - Array.from(suffix).length).join('') + suffix;
    }
    used.add(name.toLowerCase());
    return name;
  }

  function toWorkbookArray(tables, XLSX) {
    var lib = XLSX || (typeof globalThis !== 'undefined' ? globalThis.XLSX : null);
    if (!lib || !lib.utils) throw new Error('缺少 Excel 组件');
    var wb = lib.utils.book_new();
    var used = new Set();
    (tables || []).forEach(function (table, index) {
      var rows = table.rows && table.rows.length ? table.rows : [['']];
      var sheet = {};
      var maxC = 0;
      var widths = [];
      rows.forEach(function (row, r) {
        maxC = Math.max(maxC, row.length);
        row.forEach(function (value, c) {
          sheet[lib.utils.encode_cell({ r: r, c: c })] = inferCell(value);
          widths[c] = Math.max(widths[c] || 8, displayWidth(value));
        });
      });
      sheet['!ref'] = lib.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: Math.max(0, rows.length - 1), c: Math.max(0, maxC - 1) }
      });
      sheet['!cols'] = widths.map(function (wch) { return { wch: wch }; });
      lib.utils.book_append_sheet(wb, sheet, uniqueSheetName(table.caption, index, used));
    });
    return lib.write(wb, { bookType: 'xlsx', type: 'array' });
  }

  function fileBase(table, index) {
    var raw = (table && table.caption) || ('表格' + (index + 1));
    var clean = String(raw).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();
    return (clean || ('表格' + (index + 1))).slice(0, 40);
  }

  function orderTables(items) {
    return (items || []).map(function (item, index) {
      return Object.assign({}, item, {
        order: Number.isFinite(item.order) ? item.order : index
      });
    }).sort(function (a, b) {
      return Number(!!a.layout) - Number(!!b.layout) || a.order - b.order;
    });
  }

  function presentFrames(frameResults) {
    var items = [];
    var order = 0;
    (frameResults || []).forEach(function (frame) {
      var tables = Array.isArray(frame.tables) ? frame.tables : [];
      tables.forEach(function (table) {
        items.push(Object.assign({}, table, { frameId: frame.frameId, order: order++ }));
      });
    });
    return orderTables(items);
  }

  function previewLine(rows) {
    var row = (rows || []).filter(function (line) {
      return line.some(function (value) { return String(value).trim(); });
    })[0] || [];
    return row.map(function (value) { return String(value).trim(); }).filter(Boolean).join(' · ');
  }

  return {
    collect: collect,
    toCSV: toCSV,
    toTSV: toTSV,
    toMarkdown: toMarkdown,
    toWorkbookArray: toWorkbookArray,
    inferCell: inferCell,
    fileBase: fileBase,
    orderTables: orderTables,
    presentFrames: presentFrames,
    previewLine: previewLine
  };
});
