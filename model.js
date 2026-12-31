// model.js — демо-конфигураторы LEORA: кухня, ванная, спальня.
// Параметры — единственный источник правды: из них строится список панелей,
// который идёт в 3D (app.js), JSON (конфигурация + BomPart) и DXF R12.
// Кабинетная часть переиспользует Leora3D.buildPanels (копия из ../3d/model.js, spike #7).
(function (global) {
  'use strict';

  var L3 = global.Leora3D;
  if (!L3) throw new Error('Leora3D не загружен — подключите leora3d-model.js');

  var WIDTH_SERIES = [400, 500, 600, 700, 800, 900, 1000];

  var MATERIALS = {
    body: [
      { code: 'white', name: 'ЛДСП белый', color: '#ebe6da' },
      { code: 'oak', name: 'ЛДСП дуб', color: '#c8a06a' },
      { code: 'graphite', name: 'ЛДСП графит', color: '#4b4b4b' },
    ],
    facade: [
      { code: 'white', name: 'МДФ белый', color: '#f4f0e6' },
      { code: 'oak', name: 'Шпон дуб', color: '#c49a63' },
      { code: 'graphite', name: 'МДФ графит', color: '#3f3f3f' },
      { code: 'sage', name: 'МДФ шалфей', color: '#7d8f7a' },
      { code: 'terracotta', name: 'МДФ терракота', color: '#b56a4a' },
    ],
    countertop: [
      { code: 'white', name: 'Столешница белая', color: '#e4dfd3' },
      { code: 'graphite', name: 'Столешница графит', color: '#3a3a3a' },
    ],
  };

  var FIXED = {
    mirror: { code: 'MIRROR', name: 'Зеркало', color: '#cfe0e8', roughness: 0.15, metalness: 0.1 },
    hdf: { code: 'HDF', name: 'ХДФ', color: '#c9c2b2' },
    metal: { code: 'STEEL', name: 'Нержавейка', color: '#b8bcc0', roughness: 0.4, metalness: 0.3 },
    ceramic: { code: 'CERAMIC', name: 'Керамика', color: '#f6f5f1', roughness: 0.25, metalness: 0.02 },
    wall: { code: 'WALL', name: 'Стена', color: '#e8e3d8' },
    plinth: { code: 'PLINTH', name: 'Цоколь', color: '#3c3a35' },
    mattress: { code: 'MATTRESS', name: 'Матрас', color: '#dfd9cc' },
    pillow: { code: 'PILLOW', name: 'Подушка', color: '#f2eee4' },
  };

  var DEFAULTS = {
    kitchen: {
      baseWidths: [800, 600, 600, 400],
      wallWidths: [600, 600, 800],
      tall: true,
      tallWidth: 600,
      counter: true,
      sink: true,
      countertop: 'white',
      facade: 'oak',
      body: 'white',
    },
    bathroom: {
      vanityW: 800,
      vanityH: 600,
      depth: 450,
      hung: true,
      sink: 'overlay',
      mirror: true,
      mirrorW: 800,
      facade: 'sage',
      body: 'white',
    },
    bedroom: {
      wardrobeW: 2400,
      wardrobeH: 2400,
      depth: 600,
      sections: 3,
      fill: 'rod',
      showInside: false,
      doors: 'sliding',
      bed: true,
      bedW: 1600,
      facade: 'oak',
      body: 'white',
    },
  };

  var CHECKLISTS = {
    kitchen: [
      { id: 'tech', text: 'Схема встраиваемой техники приложена' },
      { id: 'well', text: 'Колодец под нижнюю петлю учтён' },
      { id: 'colors', text: 'Цвета и фасады согласованы с клиентом' },
    ],
    bathroom: [
      { id: 'plumb', text: 'Схема подводок и розеток приложена' },
      { id: 'sink', text: 'Раковина и смеситель выбраны' },
      { id: 'moist', text: 'Влагостойкая ЛДСП, кромка ПВХ 2 мм', auto: true },
    ],
    bedroom: [
      { id: 'ceiling', text: 'Замер потолка и стен выполнен' },
      { id: 'passages', text: 'Проходы и стык дверей проверены' },
      { id: 'colors', text: 'Цвета и фасады согласованы с клиентом' },
    ],
  };

  var PRODUCT = { kitchen: 'Кухня', bathroom: 'Ванная', bedroom: 'Спальня' };

  function find(list, code) {
    for (var i = 0; i < list.length; i++) if (list[i].code === code) return list[i];
    return list[0];
  }

  function round(x) { return Math.round(x * 100) / 100; }

  // Универсальная коробка. sx/sy/sz — мировые габариты (x, y, z), faceX/faceY — размер
  // лицевой грани для DXF/BOM; decor — контекст сцены (стена), в спецификацию не идёт.
  function boxPanel(name, sx, sy, sz, cx, cy, cz, material, faceX, faceY, decor) {
    return {
      designation: '',
      name: name,
      sizeX: faceX !== undefined ? faceX : sx,
      sizeY: faceY !== undefined ? faceY : sy,
      thickness: sz,
      material: material,
      edges: [],
      textureAngle: 0,
      qty: 1,
      plane: 'xy',
      center: [cx, cy, cz],
      box: [sx, sy, sz],
      decor: !!decor,
    };
  }

  // Корпус из spike-модели + сдвиг и замена материала фасадов/задней стенки.
  function cabinet(o) {
    var ps = L3.buildPanels({
      W: o.W, D: o.D, H: o.H,
      thickness: 16, backThickness: 4, facadeThickness: 18,
      facades: o.doors, facadeGap: 2, facadeReveal: 2,
      material: o.body, backMaterial: FIXED.hdf,
    });
    return ps.map(function (pl) {
      var p = Object.assign({}, pl);
      p.center = [pl.center[0] + o.x, pl.center[1] + o.y, pl.center[2] + o.z];
      if (pl.name === 'Задняя стенка') {
        p.material = FIXED.hdf;
      } else if (/Фасад/.test(pl.name)) {
        p.material = o.face || o.body;
      } else {
        p.material = o.body;
      }
      return p;
    });
  }

  // --- Кухня: ряд напольных + настенных + пенал, общая столешница ---
  function buildKitchen(c) {
    var body = find(MATERIALS.body, c.body);
    var face = find(MATERIALS.facade, c.facade);
    var counterMat = find(MATERIALS.countertop, c.countertop);
    var panels = [];

    var plinthH = 100, baseH = 850, baseD = 600, topT = 28;
    var wallH = 720, wallD = 300, wallY = 1500;

    var x = 0;
    c.baseWidths.forEach(function (w) {
      panels = panels.concat(cabinet({
        W: w, D: baseD, H: baseH, doors: w >= 600 ? 2 : 1,
        body: body, face: face, x: x, y: plinthH, z: 0,
      }));
      x += w;
    });
    var baseLen = x;

    if (baseLen > 0) {
      panels.push(boxPanel('Цоколь', baseLen, plinthH, 40, baseLen / 2, plinthH / 2, baseD - 20,
        FIXED.plinth, baseLen, plinthH));
    }
    if (c.counter && baseLen > 0) {
      panels.push(boxPanel('Столешница', baseLen, topT, baseD + 30, baseLen / 2,
        plinthH + baseH + topT / 2, baseD / 2 - 15, counterMat, baseLen, baseD + 30));
    }
    if (c.sink && baseLen > 0) {
      var firstW = c.baseWidths[0];
      var sw = Math.min(600, Math.max(300, firstW - 100));
      var sd = Math.min(420, baseD - 120);
      var sx = firstW / 2;
      panels.push(boxPanel('Мойка', sw, 4, sd, sx, plinthH + baseH + topT + 2, baseD / 2,
        FIXED.metal, sw, sd));
      panels.push(boxPanel('Смеситель', 36, 180, 36, sx, plinthH + baseH + topT + 90, 80,
        FIXED.metal, 36, 36));
    }

    var wx = 0;
    c.wallWidths.forEach(function (w) {
      panels = panels.concat(cabinet({
        W: w, D: wallD, H: wallH, doors: w >= 600 ? 2 : 1,
        body: body, face: face, x: wx, y: wallY, z: baseD - wallD,
      }));
      wx += w;
    });
    var wallLen = wx;

    // Пенал стоит вплотную справа от напольного ряда.
    if (c.tall) {
      panels = panels.concat(cabinet({
        W: c.tallWidth, D: baseD, H: 2100, doors: c.tallWidth >= 600 ? 2 : 1,
        body: body, face: face, x: baseLen, y: 0, z: 0,
      }));
    }

    var totalW = Math.max(baseLen + (c.tall ? c.tallWidth : 0), wallLen);
    panels.push(boxPanel('Стена', totalW + 400, 2600, 20, totalW / 2, 1300, baseD + 10,
      FIXED.wall, totalW + 400, 2600, true));

    var items = [
      { name: 'Напольные модули', qty: c.baseWidths.length, note: c.baseWidths.join(' / ') + ' мм' },
    ];
    if (c.wallWidths.length) {
      items.push({ name: 'Настенные модули', qty: c.wallWidths.length, note: c.wallWidths.join(' / ') + ' мм' });
    }
    if (c.tall) items.push({ name: 'Пенал', qty: 1, note: c.tallWidth + ' мм' });
    if (c.counter && baseLen > 0) items.push({ name: 'Столешница', qty: 1, note: baseLen + ' мм' });
    if (c.sink && baseLen > 0) items.push({ name: 'Мойка', qty: 1, note: 'накладная' });

    var warnings = [];
    if (baseLen === 0) warnings.push('Не выбран ни один напольный модуль.');
    if (baseLen > 0 && wallLen > baseLen) warnings.push('Настенный ряд длиннее напольного — проверьте компоновку.');
    if (c.tall && wallLen > baseLen) warnings.push('Пенал и настенный ряд пересекаются по ширине.');

    return { panels: panels, items: items, warnings: warnings };
  }

  // --- Ванная: тумба у стены + раковина + зеркальный шкаф ---
  function buildBathroom(c) {
    var body = find(MATERIALS.body, c.body);
    var face = find(MATERIALS.facade, c.facade);
    var panels = [];
    var w = c.vanityW, h = c.vanityH, d = c.depth;
    var y0 = c.hung ? 320 : 80;

    if (!c.hung) {
      panels.push(boxPanel('Цоколь', w, 80, d - 40, w / 2, 40, (d - 40) / 2,
        FIXED.plinth, w, 80));
    }

    panels = panels.concat(cabinet({
      W: w, D: d, H: h, doors: w >= 800 ? 2 : 1,
      body: body, face: face, x: 0, y: y0, z: 0,
    }));

    var topY = y0 + h;
    if (c.sink === 'overlay') {
      var ow = Math.min(520, w - 160);
      var od = Math.min(380, d - 100);
      panels.push(boxPanel('Раковина накладная', ow, 130, od, w / 2, topY + 65, d / 2,
        FIXED.ceramic, ow, od));
      panels.push(boxPanel('Смеситель', 36, 200, 36, w / 2, topY + 230, 70, FIXED.metal, 36, 36));
    } else {
      panels.push(boxPanel('Раковина встраиваемая', w - 120, 18, d - 90, w / 2, topY + 9, d / 2,
        FIXED.ceramic, w - 120, d - 90));
      panels.push(boxPanel('Смеситель', 36, 200, 36, w / 2, topY + 118, 70, FIXED.metal, 36, 36));
    }

    if (c.mirror) {
      var mw = c.mirrorW, mh = 700, md = 150;
      panels = panels.concat(cabinet({
        W: mw, D: md, H: mh, doors: mw >= 800 ? 2 : 1,
        body: body, face: FIXED.mirror, x: (w - mw) / 2, y: topY + 500, z: d - md,
      }));
    }

    var wallW = Math.max(w, c.mirror ? c.mirrorW : 0) + 300;
    panels.push(boxPanel('Стена', wallW, 2400, 20, w / 2, 1200, d + 10,
      FIXED.wall, wallW, 2400, true));

    var items = [
      { name: 'Тумба под раковину', qty: 1, note: w + '×' + d + '×' + h + ' мм' },
      { name: 'Раковина', qty: 1, note: c.sink === 'overlay' ? 'накладная' : 'встраиваемая' },
    ];
    if (c.mirror) items.push({ name: 'Зеркальный шкаф', qty: 1, note: c.mirrorW + '×150×700 мм' });
    items.push({ name: 'Крепление', qty: 1, note: c.hung ? 'навесное' : 'напольное' });

    var warnings = [];
    if (c.mirror && c.mirrorW > w) warnings.push('Зеркальный шкаф шире тумбы — проверьте привязку к стене.');

    return { panels: panels, items: items, warnings: warnings };
  }

  // --- Спальня: шкаф с наполнением + кровать и тумбы ---
  function buildBedroom(c) {
    var body = find(MATERIALS.body, c.body);
    var face = find(MATERIALS.facade, c.facade);
    var panels = [];
    var W = c.wardrobeW, H = c.wardrobeH, D = c.depth, n = c.sections, t = 16;
    var secW = W / n;

    // Корпус шкафа
    panels.push(boxPanel('Боковина', t, H, D, t / 2, H / 2, D / 2, body, D, H));
    panels.push(boxPanel('Боковина', t, H, D, W - t / 2, H / 2, D / 2, body, D, H));
    panels.push(boxPanel('Крыша', W - 2 * t, t, D, W / 2, H - t / 2, D / 2, body, W - 2 * t, D));
    panels.push(boxPanel('Дно', W - 2 * t, t, D, W / 2, t / 2, D / 2, body, W - 2 * t, D));
    panels.push(boxPanel('Задняя стенка', W - 2 * t, H - 2 * t, 4, W / 2, H / 2, D - 2,
      FIXED.hdf, W - 2 * t, H - 2 * t));
    for (var i = 1; i < n; i++) {
      panels.push(boxPanel('Перегородка', t, H - 2 * t, D - 20, i * secW, H / 2, D / 2 - 10,
        body, D - 20, H - 2 * t));
    }

    // Наполнение каждой секции
    for (var s = 0; s < n; s++) {
      var cx = s * secW + secW / 2;
      var innerW = secW - t - 20;
      if (c.fill === 'rod') {
        panels.push(boxPanel('Штанга', innerW, 24, 24, cx, H - 330, D / 2, FIXED.metal, innerW, 24));
        panels.push(boxPanel('Полка', innerW, t, D - 50, cx, H - 210, D / 2 - 10, body, innerW, D - 50));
      } else if (c.fill === 'shelves') {
        for (var k = 0; k < 5; k++) {
          var sy = t + 90 + k * ((H - 3 * t) / 5);
          panels.push(boxPanel('Полка', innerW, t, D - 50, cx, sy, D / 2 - 10, body, innerW, D - 50));
        }
      } else {
        for (var j = 0; j < 3; j++) {
          var dy = 120 + j * 180;
          panels.push(boxPanel('Ящик', innerW, 160, D - 90, cx, dy + 80, D / 2 - 20,
            body, innerW, 160));
        }
        panels.push(boxPanel('Полка', innerW, t, D - 50, cx, H - 260, D / 2 - 10, body, innerW, D - 50));
        panels.push(boxPanel('Штанга', innerW, 24, 24, cx, H - 420, D / 2, FIXED.metal, innerW, 24));
      }
    }

    // Двери
    if (!c.showInside) {
      if (c.doors === 'sliding') {
        var np = Math.max(2, Math.min(3, n));
        var overlap = 24;
        var pw = (W - overlap * (np - 1)) / np;
        for (var p = 0; p < np; p++) {
          var px = p * (pw - overlap) + pw / 2;
          var isMirror = (np === 3 && p === 1);
          panels.push(boxPanel(isMirror ? 'Дверь купе (зеркало)' : 'Дверь купе', pw, H - 40, 20,
            px, H / 2, -10, isMirror ? FIXED.mirror : face, pw, H - 40));
        }
      } else {
        for (var s2 = 0; s2 < n; s2++) {
          for (var q = 0; q < 2; q++) {
            var dw2 = secW / 2 - 3;
            var dx2 = s2 * secW + q * secW / 2 + secW / 4;
            panels.push(boxPanel('Дверь распашная', dw2, H - 20, 20, dx2, H / 2, -10,
              face, dw2, H - 20));
          }
        }
      }
    }

    // Кровать и тумбы — справа от шкафа, изголовьем к той же стене.
    if (c.bed) {
      var bw = c.bedW, bl = 2000, bx = W + 800;
      panels.push(boxPanel('Изголовье', bw, 900, 80, bx + bw / 2, 450, D - 40, face, bw, 900));
      panels.push(boxPanel('Каркас кровати', bw, 250, bl, bx + bw / 2, 125, D - bl / 2,
        body, bw, bl));
      panels.push(boxPanel('Матрас', bw - 100, 180, bl - 100, bx + bw / 2, 340, D - bl / 2,
        FIXED.mattress, bw - 100, bl - 100));
      panels.push(boxPanel('Подушка', 400, 110, 260, bx + bw / 2 - bw / 4, 485, D - 300,
        FIXED.pillow, 400, 260));
      panels.push(boxPanel('Подушка', 400, 110, 260, bx + bw / 2 + bw / 4, 485, D - 300,
        FIXED.pillow, 400, 260));
      panels.push(boxPanel('Тумба', 400, 450, 400, W + 300, 225, D - 200, face, 400, 450));
      panels.push(boxPanel('Тумба', 400, 450, 400, bx + bw + 300, 225, D - 200, face, 400, 450));
    }

    var totalW = c.bed ? W + 800 + c.bedW + 800 : W;
    panels.push(boxPanel('Стена', totalW + 400, 2600, 20, totalW / 2, 1300, D + 10,
      FIXED.wall, totalW + 400, 2600, true));

    var items = [
      { name: c.doors === 'sliding' ? 'Шкаф-купе' : 'Шкаф распашной', qty: 1, note: W + '×' + D + '×' + H + ' мм' },
      { name: 'Секции', qty: n, note: c.fill === 'rod' ? 'штанга' : c.fill === 'shelves' ? 'полки' : 'ящики' },
      { name: 'Двери', qty: c.doors === 'sliding' ? Math.max(2, Math.min(3, n)) : n * 2, note: c.doors === 'sliding' ? 'купе' : 'распашные' },
    ];
    if (c.bed) {
      items.push({ name: 'Кровать', qty: 1, note: c.bedW + '×2000 мм' });
      items.push({ name: 'Тумба прикроватная', qty: 2, note: '400×400×450 мм' });
    }

    var warnings = [];
    if (secW < 500) warnings.push('Секция уже 500 мм — проверьте наполнение и ширину дверей.');
    if (H > 2600) warnings.push('Высокий шкаф — проверьте замер потолка.');

    return { panels: panels, items: items, warnings: warnings };
  }

  function build(category, cfg) {
    if (category === 'kitchen') return buildKitchen(cfg);
    if (category === 'bathroom') return buildBathroom(cfg);
    if (category === 'bedroom') return buildBedroom(cfg);
    throw new Error('неизвестная категория: ' + category);
  }

  // Агрегированный BOM: одинаковые панели → одна строка с qty.
  function toBom(panels) {
    var groups = {};
    panels.forEach(function (p) {
      if (p.decor) return;
      var key = [p.name, p.sizeX, p.sizeY, p.thickness, p.material.code].join('|');
      if (!groups[key]) {
        groups[key] = {
          name: p.name,
          sizeX: round(p.sizeX),
          sizeY: round(p.sizeY),
          thickness: p.thickness,
          material: { code: p.material.code, name: p.material.name },
          qty: 0,
        };
      }
      groups[key].qty += 1;
    });
    return Object.keys(groups).map(function (k) { return groups[k]; });
  }

  function exportJSON(category, cfg, checks) {
    var built = build(category, cfg);
    return {
      header: {
        product: PRODUCT[category] || category,
        category: category,
        params: cfg,
        generatedAt: new Date().toISOString(),
      },
      items: built.items,
      warnings: built.warnings,
      checklist: (CHECKLISTS[category] || []).map(function (it) {
        return {
          id: it.id,
          text: it.text,
          auto: !!it.auto,
          done: it.auto ? true : !!(checks && checks[it.id]),
        };
      }),
      bom: toBom(built.panels),
    };
  }

  // DXF R12 ASCII: замкнутый POLYLINE на панель, слой PART-N. Контекст (декор) не выгружается.
  function toDXF(category, cfg) {
    var built = build(category, cfg);
    var ps = built.panels.filter(function (p) { return !p.decor; });
    var L = [];
    L.push('0', 'SECTION', '2', 'ENTITIES');
    ps.forEach(function (p, idx) {
      var layer = 'PART-' + (idx + 1);
      L.push('0', 'POLYLINE', '8', layer, '66', '1', '70', '1', '10', '0.0', '20', '0.0', '30', '0.0');
      [[0, 0], [p.sizeX, 0], [p.sizeX, p.sizeY], [0, p.sizeY]].forEach(function (pt) {
        L.push('0', 'VERTEX', '8', layer, '10', String(round(pt[0])), '20', String(round(pt[1])), '30', '0.0');
      });
      L.push('0', 'SEQEND', '8', layer);
    });
    L.push('0', 'ENDSEC', '0', 'EOF');
    return L.join('\r\n') + '\r\n';
  }

  var api = {
    WIDTH_SERIES: WIDTH_SERIES,
    MATERIALS: MATERIALS,
    FIXED: FIXED,
    DEFAULTS: DEFAULTS,
    CHECKLISTS: CHECKLISTS,
    PRODUCT: PRODUCT,
    build: build,
    toBom: toBom,
    exportJSON: exportJSON,
    toDXF: toDXF,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.LeoraConfig = api;
})(typeof window !== 'undefined' ? window : globalThis);
