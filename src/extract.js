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

  function elementChildren(el) {
    if (!el || !el.children) return [];
    return Array.prototype.filter.call(el.children, function (child) {
      return child.nodeType === 1 && !(child.id && String(child.id).indexOf('__tp') === 0);
    });
  }

  function insideRealTable(el) {
    var node = el;
    while (node && node.nodeType === 1) {
      if (node.tagName === 'TABLE') return true;
      var role = (node.getAttribute('role') || '').toLowerCase();
      if (role === 'table' || role === 'grid') return true;
      node = parentEl(node);
    }
    return false;
  }

  function mostCommonCount(nums) {
    var counts = {};
    var best = 0;
    var bestN = 0;
    nums.forEach(function (n) {
      counts[n] = (counts[n] || 0) + 1;
      if (counts[n] > bestN) {
        bestN = counts[n];
        best = n;
      }
    });
    return { value: Number(best), count: bestN };
  }

  function isLinkFarm(rows, width) {
    var linkish = 0;
    var total = 0;
    rows.forEach(function (row) {
      elementChildren(row).slice(0, width).forEach(function (cell) {
        total += 1;
        var kids = elementChildren(cell);
        var link = cell.tagName === 'A' ? cell : (kids.length === 1 && kids[0].tagName === 'A' ? kids[0] : null);
        if (link && cleanText(cell.textContent) === cleanText(link.textContent)) linkish += 1;
      });
    });
    return total > 0 && linkish / total >= 0.75;
  }

  function gridFromContainer(el) {
    if (!el || el.nodeType !== 1 || insideRealTable(el)) return null;
    var role = (el.getAttribute('role') || '').toLowerCase();
    if (role === 'menu' || role === 'menubar' || role === 'tablist' || role === 'navigation' || role === 'toolbar' || role === 'presentation' || role === 'none') return null;
    var tagName = el.tagName;
    if (tagName === 'NAV' || tagName === 'TABLE' || tagName === 'SCRIPT' || tagName === 'STYLE' || tagName === 'SVG' || tagName === 'SELECT' || tagName === 'FORM') return null;
    var rows = elementChildren(el);
    if (rows.length < 3 || rows.length > 40) return null;
    var rowTag = rows[0].tagName;
    if (rowTag === 'TABLE' || rowTag === 'SCRIPT' || rowTag === 'STYLE' || rowTag === 'BR' || rowTag === 'OPTION' || rowTag === 'INPUT') return null;
    if (!rows.every(function (row) { return row.tagName === rowTag; })) return null;
    var counts = rows.map(function (row) { return elementChildren(row).length; });
    var mode = mostCommonCount(counts);
    if (mode.value < 2 || mode.value > 16) return null;
    if (mode.count < Math.ceil(rows.length * 0.75)) return null;
    if (isLinkFarm(rows, mode.value)) return null;
    var matrix = [];
    var longCells = 0;
    var nonempty = 0;
    rows.forEach(function (row, index) {
      if (Math.abs(counts[index] - mode.value) > 1) return;
      var cells = elementChildren(row).slice(0, mode.value);
      var line = [];
      for (var c = 0; c < mode.value; c++) {
        var text = cells[c] ? cellText(cells[c]) : '';
        if (text.length > 160) longCells += 1;
        if (String(text).trim()) nonempty += 1;
        line.push(text);
      }
      matrix.push(line);
    });
    if (matrix.length < 3) return null;
    if (nonempty < matrix.length * mode.value * 0.45) return null;
    if (longCells > matrix.length) return null;
    var caption = captionOf(el);
    if (!caption && el.previousElementSibling && /^H[1-6]$/.test(el.previousElementSibling.tagName)) {
      caption = textOf(el.previousElementSibling);
    }
    return {
      element: el,
      kind: 'div',
      caption: caption,
      rows: matrix,
      rowCount: matrix.length,
      colCount: mode.value,
      headerRowCount: 1,
      layout: false,
      hidden: isHidden(el),
      inFrame: inFrame(el.ownerDocument),
      truncated: false
    };
  }

  function findDivGrids(doc) {
    var found = [];
    var seen = 0;
    function walk(node) {
      if (seen > 12000) return;
      seen += 1;
      if (!node) return;
      if (node.nodeType !== 1) {
        if (node.nodeType === 11 || node.nodeType === 9) {
          var roots = node.children || [];
          for (var i = 0; i < roots.length; i++) walk(roots[i]);
        }
        return;
      }
      if (node.shadowRoot) walk(node.shadowRoot);
      var grid = gridFromContainer(node);
      if (grid) found.push(grid);
      var kids = node.children;
      for (var c = 0; c < kids.length; c++) walk(kids[c]);
    }
    if (doc && doc.documentElement) walk(doc.documentElement);
    return found.filter(function (item) {
      return !found.some(function (other) {
        return other !== item && item.element.contains(other.element);
      });
    });
  }

  function collect(doc) {
    var real = findElements(doc).map(function (el) {
      var model = buildModel(el);
      if (!model) return null;
      return Object.assign({ element: el }, model);
    }).filter(Boolean);
    return real.concat(findDivGrids(doc));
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

  function rankOf(item) {
    if (item.layout) return 2;
    if (item.kind === 'div') return 1;
    return 0;
  }

  function orderTables(items) {
    return (items || []).map(function (item, index) {
      return Object.assign({}, item, {
        order: Number.isFinite(item.order) ? item.order : index
      });
    }).sort(function (a, b) {
      return rankOf(a) - rankOf(b) || a.order - b.order;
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

  function uniqueHeaders(rows) {
    var header = (rows && rows[0]) || [];
    var seen = {};
    return header.map(function (value, index) {
      var name = String(value == null ? '' : value).trim() || ('列' + (index + 1));
      var base = name;
      var n = 2;
      while (seen[name]) name = base + '_' + (n++);
      seen[name] = true;
      return name;
    });
  }

  function bodyRows(rows) {
    return (rows || []).slice(1);
  }

  function jsonText(value) {
    return JSON.stringify(value == null ? '' : String(value));
  }

  function toJSON(rows) {
    var headers = uniqueHeaders(rows);
    var objects = bodyRows(rows).map(function (row) {
      var obj = {};
      headers.forEach(function (key, index) {
        obj[key] = row[index] == null ? '' : String(row[index]);
      });
      return obj;
    });
    return JSON.stringify(objects, null, 2);
  }

  function htmlEscape(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toHTML(rows) {
    var headers = uniqueHeaders(rows);
    var head = '<tr>' + headers.map(function (cell) { return '<th>' + htmlEscape(cell) + '</th>'; }).join('') + '</tr>';
    var body = bodyRows(rows).map(function (row) {
      return '<tr>' + headers.map(function (_, index) {
        return '<td>' + htmlEscape(row[index] == null ? '' : row[index]).replace(/\n/g, '<br>') + '</td>';
      }).join('') + '</tr>';
    }).join('\n');
    return '<table>\n<thead>\n' + head + '\n</thead>\n<tbody>\n' + body + '\n</tbody>\n</table>';
  }

  function sqlName(caption) {
    var name = String(caption || 'sheet').trim() || 'sheet';
    return '"' + name.replace(/"/g, '""') + '"';
  }

  function sqlLiteral(value) {
    if (value == null || String(value) === '') return 'NULL';
    var text = String(value);
    if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(text)) return text;
    return "'" + text.replace(/'/g, "''") + "'";
  }

  function toSQL(rows, caption) {
    var headers = uniqueHeaders(rows);
    var table = sqlName(caption);
    var cols = headers.map(sqlName).join(', ');
    return bodyRows(rows).map(function (row) {
      var values = headers.map(function (_, index) { return sqlLiteral(row[index]); });
      return 'INSERT INTO ' + table + ' (' + cols + ') VALUES (' + values.join(', ') + ');';
    }).join('\n');
  }

  function latexEscape(value) {
    return String(value == null ? '' : value)
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/([&%$#_{}])/g, '\\$1')
      .replace(/~/g, '\\textasciitilde{}')
      .replace(/\^/g, '\\textasciicircum{}')
      .replace(/\n/g, ' ');
  }

  function toLatex(rows) {
    var width = 0;
    (rows || []).forEach(function (row) { width = Math.max(width, row.length); });
    var spec = new Array(width).fill('l').join(' ');
    var body = (rows || []).map(function (row) {
      var cells = [];
      for (var i = 0; i < width; i++) cells.push(latexEscape(row[i]));
      return cells.join(' & ') + ' \\\\';
    }).join('\n');
    return '\\begin{tabular}{' + spec + '}\n\\hline\n' + body + '\n\\hline\n\\end{tabular}';
  }

  function toPython(rows) {
    var lines = (rows || []).map(function (row) {
      return '    [' + row.map(function (value) { return jsonText(value); }).join(', ') + ']';
    });
    return 'rows = [\n' + lines.join(',\n') + '\n]';
  }

  function toPandas(rows) {
    var headers = uniqueHeaders(rows);
    var lines = bodyRows(rows).map(function (row) {
      var fields = headers.map(function (key, index) {
        return jsonText(key) + ': ' + jsonText(row[index]);
      });
      return '    {' + fields.join(', ') + '}';
    });
    return 'import pandas as pd\n\ndf = pd.DataFrame([\n' + lines.join(',\n') + '\n])';
  }

  function yamlScalar(value) {
    var text = value == null ? '' : String(value);
    if (text === '' || /[:#\n\r&*!|>'"%@`[\],{}]|^\s|\s$/.test(text) || /^(true|false|null|yes|no|~)$/i.test(text) || /^-?\d/.test(text)) {
      return jsonText(text);
    }
    return text;
  }

  function toYAML(rows) {
    var headers = uniqueHeaders(rows);
    return bodyRows(rows).map(function (row) {
      var lines = ['-'];
      headers.forEach(function (key, index) {
        lines.push('  ' + yamlScalar(key) + ': ' + yamlScalar(row[index]));
      });
      return lines.join('\n');
    }).join('\n');
  }

  function displayUnits(value) {
    var text = String(value == null ? '' : value).replace(/\n/g, ' ');
    var width = 0;
    for (var i = 0; i < text.length; i++) width += text.charCodeAt(i) > 255 ? 2 : 1;
    return { text: text, width: width };
  }

  function padDisplay(value, width) {
    var shown = displayUnits(value);
    var gap = Math.max(0, width - shown.width);
    return shown.text + new Array(gap + 1).join(' ');
  }

  function toASCII(rows) {
    var width = 0;
    (rows || []).forEach(function (row) { width = Math.max(width, row.length); });
    var cols = new Array(width).fill(3);
    (rows || []).forEach(function (row) {
      for (var c = 0; c < width; c++) cols[c] = Math.max(cols[c], displayUnits(row[c]).width);
    });
    var rule = '+' + cols.map(function (size) { return new Array(size + 3).join('-'); }).join('+') + '+';
    var render = function (row) {
      var cells = [];
      for (var c = 0; c < width; c++) cells.push(padDisplay(row[c], cols[c]));
      return '| ' + cells.join(' | ') + ' |';
    };
    var lines = [rule];
    (rows || []).forEach(function (row, index) {
      lines.push(render(row));
      if (index === 0) lines.push(rule);
    });
    lines.push(rule);
    return lines.join('\n');
  }

  function rName(name) {
    var text = String(name || 'col');
    if (/^[A-Za-z.][A-Za-z0-9._]*$/.test(text)) return text;
    return '`' + text.replace(/`/g, '') + '`';
  }

  function rString(value) {
    return '"' + String(value == null ? '' : value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
  }

  function toR(rows) {
    var headers = uniqueHeaders(rows);
    var cols = headers.map(function (header, index) {
      var values = bodyRows(rows).map(function (row) { return rString(row[index]); });
      return '  ' + rName(header) + ' = c(' + values.join(', ') + ')';
    });
    return 'df <- data.frame(\n' + cols.join(',\n') + ',\n  stringsAsFactors = FALSE\n)';
  }

  var ICONS = {
    copy: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.2" y="1.8" width="8.2" height="10.6" rx="1.3" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M3.6 4.6H3.1A1.3 1.3 0 0 0 1.8 5.9v7A1.3 1.3 0 0 0 3.1 14.2H10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    download: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v7.2M5 7.1 8 10.2l3-3.1M2.8 13.5h10.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  var FORMATS = [
    { id: 'xlsx', label: 'Excel', ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    { id: 'md', label: 'Markdown', ext: 'md', mime: 'text/markdown;charset=utf-8' },
    { id: 'tsv', label: 'TSV（Excel）', ext: 'tsv', mime: 'text/tab-separated-values;charset=utf-8' },
    { id: 'csv', label: 'CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
    { id: 'json', label: 'JSON', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'html', label: 'HTML', ext: 'html', mime: 'text/html;charset=utf-8' },
    { id: 'sql', label: 'SQL INSERT', ext: 'sql', mime: 'text/plain;charset=utf-8' },
    { id: 'latex', label: 'LaTeX', ext: 'tex', mime: 'text/plain;charset=utf-8' },
    { id: 'python', label: 'Python 列表', ext: 'py', mime: 'text/plain;charset=utf-8' },
    { id: 'pandas', label: 'pandas', ext: 'py', mime: 'text/plain;charset=utf-8' },
    { id: 'yaml', label: 'YAML', ext: 'yaml', mime: 'text/yaml;charset=utf-8' },
    { id: 'ascii', label: 'ASCII 表格', ext: 'txt', mime: 'text/plain;charset=utf-8' },
    { id: 'r', label: 'R data.frame', ext: 'R', mime: 'text/plain;charset=utf-8' }
  ];

  function renderFormat(id, rows, meta) {
    var caption = meta && meta.caption;
    if (id === 'tsv') return toTSV(rows);
    if (id === 'csv') return toCSV(rows);
    if (id === 'md') return toMarkdown(rows);
    if (id === 'json') return toJSON(rows);
    if (id === 'html') return toHTML(rows);
    if (id === 'sql') return toSQL(rows, caption);
    if (id === 'latex') return toLatex(rows);
    if (id === 'python') return toPython(rows);
    if (id === 'pandas') return toPandas(rows);
    if (id === 'yaml') return toYAML(rows);
    if (id === 'ascii') return toASCII(rows);
    if (id === 'r') return toR(rows);
    return '';
  }

  function formatById(id) {
    for (var i = 0; i < FORMATS.length; i++) {
      if (FORMATS[i].id === id) return FORMATS[i];
    }
    return FORMATS[0];
  }

  function defaultFormatPrefs() {
    return FORMATS.map(function (format) {
      return { id: format.id, enabled: true };
    });
  }

  function normalizeFormatPrefs(raw) {
    var known = {};
    FORMATS.forEach(function (format) { known[format.id] = true; });
    var seen = {};
    var list = [];
    var input = Array.isArray(raw) ? raw : [];
    input.forEach(function (item) {
      var id = item && item.id;
      if (!known[id] || seen[id]) return;
      seen[id] = true;
      list.push({ id: id, enabled: !(item.enabled === false || item.enabled === 'false') });
    });
    FORMATS.forEach(function (format) {
      if (!seen[format.id]) list.push({ id: format.id, enabled: true });
    });
    var enabled = list.some(function (item) { return item.enabled; });
    if (!enabled && list.length) list[0].enabled = true;
    return list;
  }

  function visibleFormats(raw) {
    return normalizeFormatPrefs(raw).filter(function (item) {
      return item.enabled;
    }).map(function (item) {
      return formatById(item.id);
    });
  }

  function resolveQuickFormat(lastId, raw) {
    var visible = visibleFormats(raw);
    for (var i = 0; i < visible.length; i++) {
      if (visible[i].id === lastId) return visible[i];
    }
    return visible[0];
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
    toJSON: toJSON,
    toHTML: toHTML,
    toSQL: toSQL,
    toLatex: toLatex,
    toPython: toPython,
    toPandas: toPandas,
    toYAML: toYAML,
    toASCII: toASCII,
    toR: toR,
    toWorkbookArray: toWorkbookArray,
    renderFormat: renderFormat,
    formatById: formatById,
    defaultFormatPrefs: defaultFormatPrefs,
    normalizeFormatPrefs: normalizeFormatPrefs,
    visibleFormats: visibleFormats,
    resolveQuickFormat: resolveQuickFormat,
    FORMATS: FORMATS,
    ICONS: ICONS,
    inferCell: inferCell,
    fileBase: fileBase,
    orderTables: orderTables,
    presentFrames: presentFrames,
    previewLine: previewLine
  };
});
