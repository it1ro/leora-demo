// model.js — демо-конфигураторы LEORA: кухня, ванная, спальня.
// Параметры — единственный источник правды: из них строится список панелей,
// который идёт в 3D (app.js), JSON (конфигурация + BomPart) и DXF R12.
// Кабинетная часть переиспользует Leora3D.buildPanels (копия из ../3d/model.js, spike #7).
(function (global) {
  'use strict';

  var L3 = global.Leora3D;
  if (!L3) throw new Error('Leora3D не загружен — подключите leora3d-model.js');

  var LAYOUTS = {
    straight: 'Прямая',
    l: 'Угловая (Г)',
    u: 'П-образная (П)',
  };

  // Ряды ширин из прайса (шаг 100 мм — как в демо-слайдерах стен).
  // Порядок задаёт предпочтение при автонаборе.
  var KITCHEN_WIDTHS = [800, 600, 400, 300, 200, 1000, 900, 700, 500];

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
      layout: 'l',
      side: 'left',
      walls: { A: 3000, B: 2400, C: 2400 },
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
  function sum(arr) { return arr.reduce(function (s, x) { return s + x; }, 0); }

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

  // --- Кухня: гибкая планировка (прямая / Г / П) ---
  // Прямая: ряд по стене A. Г: A + левая B. П: задняя A + левые B и C (правая),
  // открытая сторона — к зрителю (−z). Углы занимают угловые модули 600×600,
  // ряды набираются автоматически из ряда ширин прайса под длину стены.

  // Подбор ширин модулей под длину: сумма точно равна длине, минимум модулей,
  // мелкие доборы (200–300) штрафуются. 0/невозможно → пустой массив.
  function fillWidths(total, allowed) {
    total = Math.round(total);
    if (total <= 0) return [];
    var memo = {};
    function solve(rem) {
      if (rem === 0) return { cost: 0, arr: [] };
      if (rem < 0) return null;
      if (memo[rem] !== undefined) return memo[rem];
      var best = null;
      for (var i = 0; i < allowed.length; i++) {
        var w = allowed[i];
        if (w > rem) continue;
        var rest = solve(rem - w);
        if (!rest) continue;
        var cost = rest.cost + 1 + (w < 400 ? 1 : 0);
        if (!best || cost < best.cost) best = { cost: cost, arr: [w].concat(rest.arr) };
      }
      memo[rem] = best;
      return best;
    }
    var res = solve(total);
    return res ? res.arr.slice().sort(function (a, b) { return b - a; }) : [];
  }

  // Раскладка кухни по стенам: где начинаются ряды, какие ширины подобраны.
  function kitchenRows(c) {
    var layout = c.layout || 'straight';
    var A = c.walls.A, B = c.walls.B, C = c.walls.C;
    var isU = layout === 'u';
    var isL = layout === 'l';
    var side = isL && c.side === 'right' ? 'right' : 'left';
    var leftWall = isU || (isL && side === 'left') ? B : 0;
    var rightWall = isU ? C : (isL && side === 'right' ? B : 0);
    var cornerLeft = leftWall > 0;
    var cornerRight = rightWall > 0;
    var warnings = [];

    var leftReserve = cornerLeft ? 600 : 0;
    var rightReserve = cornerRight ? 600 : 0;
    var tallOnLeft = isL && side === 'right';
    var tallW = 0;
    if (c.tall) {
      if (A - leftReserve - rightReserve >= c.tallWidth) tallW = c.tallWidth;
      else warnings.push('Пенал не помещается на стене A — уменьшите его ширину или увеличьте стену.');
    }
    var tallX = tallOnLeft ? 0 : A - rightReserve - tallW;
    var baseStartA = leftReserve + (tallOnLeft ? tallW : 0);
    var baseEndA = A - rightReserve - (tallOnLeft ? 0 : tallW);
    var baseAlen = Math.max(0, baseEndA - baseStartA);
    var baseA = fillWidths(baseAlen, KITCHEN_WIDTHS);
    if (baseAlen > 0 && sum(baseA) < baseAlen) {
      warnings.push('Стена A: остаток ' + (baseAlen - sum(baseA)) + ' мм не заполнен модулями из ряда.');
    }
    if (baseAlen === 0 && baseEndA <= baseStartA) warnings.push('Стена A: между углами и пеналом нет места под ряд.');

    var baseB = [], baseBEnd = 0;
    if (cornerLeft) {
      var lenB = Math.max(0, leftWall - 600);
      baseB = fillWidths(lenB, KITCHEN_WIDTHS);
      baseBEnd = -sum(baseB);
      if (lenB > 0 && sum(baseB) < lenB) warnings.push('Левая боковая стена: остаток ' + (lenB - sum(baseB)) + ' мм не заполнен.');
      if (lenB === 0) warnings.push('Левая боковая стена короткая: после углового модуля нет места под ряд.');
    }

    var baseC = [], baseCEnd = 0;
    if (cornerRight) {
      var lenC = Math.max(0, rightWall - 600);
      baseC = fillWidths(lenC, KITCHEN_WIDTHS);
      baseCEnd = -sum(baseC);
      if (lenC > 0 && sum(baseC) < lenC) warnings.push('Правая боковая стена: остаток ' + (lenC - sum(baseC)) + ' мм не заполнен.');
      if (lenC === 0) warnings.push('Правая боковая стена короткая: после углового модуля нет места под ряд.');
    }

    var upperStartA = cornerLeft ? 300 : (tallOnLeft ? tallW : 0);
    var upperEndA;
    if (tallOnLeft) upperEndA = A - (cornerRight ? 300 : 0);
    else if (cornerRight) upperEndA = tallW > 0 ? tallX : A - 300;
    else upperEndA = A - tallW;
    var upperAlen = Math.max(0, upperEndA - upperStartA);
    var upperA = fillWidths(upperAlen, KITCHEN_WIDTHS);
    if (upperAlen > 0 && sum(upperA) < upperAlen) warnings.push('Верх стены A: остаток ' + (upperAlen - sum(upperA)) + ' мм не заполнен.');

    var upperB = [], upperBStart = cornerLeft ? 300 : 0;
    if (cornerLeft) {
      var ubLen = Math.max(0, leftWall - 300);
      upperB = fillWidths(ubLen, KITCHEN_WIDTHS);
      if (ubLen > 0 && sum(upperB) < ubLen) warnings.push('Верх левой боковой стены: остаток ' + (ubLen - sum(upperB)) + ' мм не заполнен.');
    }

    var upperC = [], upperCStart = cornerRight ? 300 : 0;
    if (cornerRight) {
      var ucLen = Math.max(0, rightWall - 300);
      upperC = fillWidths(ucLen, KITCHEN_WIDTHS);
      if (ucLen > 0 && sum(upperC) < ucLen) warnings.push('Верх правой боковой стены: остаток ' + (ucLen - sum(upperC)) + ' мм не заполнен.');
    }

    if (cornerLeft && leftWall < 600) warnings.push('Левая боковая стена короче 600 мм — угловой модуль не помещается.');
    if (cornerRight && rightWall < 600) warnings.push('Правая боковая стена короче 600 мм — угловой модуль не помещается.');
    if (isU && A < 1200) warnings.push('Стена A короче 1200 мм — два угловых модуля не помещаются.');

    return {
      layout: layout, A: A, B: B, C: C,
      side: side, isU: isU,
      leftWall: leftWall, rightWall: rightWall,
      cornerLeft: cornerLeft, cornerRight: cornerRight,
      zBEnd: 600 - leftWall, zCEnd: 600 - rightWall,
      baseStartA: baseStartA, baseEndA: baseEndA, baseA: baseA,
      tallX: tallX, tallW: tallW,
      baseB: baseB, baseC: baseC,
      upperStartA: upperStartA, upperEndA: upperEndA, upperA: upperA,
      upperB: upperB, upperBStart: upperBStart, upperBEnd: upperBStart - sum(upperB),
      upperC: upperC, upperCStart: upperCStart, upperCEnd: upperCStart - sum(upperC),
      warnings: warnings,
    };
  }

  function plinthA(x1, x2, zFront) {
    return boxPanel('Цоколь', x2 - x1, 100, 40, (x1 + x2) / 2, 50, zFront + 20,
      FIXED.plinth, x2 - x1, 100);
  }
  // Цоколь вдоль оси Z: фронт по x = xFront (слева — 600, справа — A−600).
  function plinthB(zStart, zEnd, xFront) {
    return boxPanel('Цоколь', 40, 100, zStart - zEnd, xFront - 20, 50, (zStart + zEnd) / 2,
      FIXED.plinth, zStart - zEnd, 100);
  }

  // Угловой модуль 600×600: тело + фасады на двух обращённых в комнату гранях.
  function cornerBase(x0, z0, body, face, y0, D, H, kind) {
    var panels = [];
    var cx = x0 + D / 2, cz = z0 + D / 2;
    var dw = D - 4, dh = H - 4, cy = y0 + H / 2;
    panels.push(boxPanel('Угловой модуль', D, H, D, cx, cy, cz, body, D, H));
    panels.push(boxPanel('Фасад угловой', dw, dh, 18, cx, cy, z0 - 9, face, dw, dh));
    if (kind === 'AB') {
      panels.push(boxPanel('Фасад угловой', 18, dh, dw, x0 + D + 9, cy, cz, face, dw, dh));
    } else {
      panels.push(boxPanel('Фасад угловой', 18, dh, dw, x0 - 9, cy, cz, face, dw, dh));
    }
    return panels;
  }

  // Корпус на стене A (фронт −z) или B (фронт +x).
  function cabinetLocal(o, kind, start, zArg) {
    var ps = L3.buildPanels({
      W: o.W, D: o.D, H: o.H,
      thickness: 16, backThickness: 4, facadeThickness: 18,
      facades: o.doors, facadeGap: 2, facadeReveal: 2,
      material: o.body, backMaterial: FIXED.hdf,
    });
    var y = o.y || 0;
    return ps.map(function (pl) {
      var p = Object.assign({}, pl);
      var cx = pl.center[0], cy = pl.center[1] + y, cz = pl.center[2];
      if (kind === 'A') {
        p.center = [start + cx, cy, (zArg || 0) + cz];
      } else {
        p.center = [o.D - cz, cy, start - cx];
        p.box = [pl.box[2], pl.box[1], pl.box[0]];
      }
      if (pl.name === 'Задняя стенка') p.material = FIXED.hdf;
      else if (/Фасад/.test(pl.name)) p.material = o.face || o.body;
      else p.material = o.body;
      return p;
    });
  }

  // Корпус на правой стене C (x = wallX, фронт −x).
  function cabinetRight(o, start, wallX) {
    var ps = L3.buildPanels({
      W: o.W, D: o.D, H: o.H,
      thickness: 16, backThickness: 4, facadeThickness: 18,
      facades: o.doors, facadeGap: 2, facadeReveal: 2,
      material: o.body, backMaterial: FIXED.hdf,
    });
    var y = o.y || 0;
    return ps.map(function (pl) {
      var p = Object.assign({}, pl);
      p.center = [wallX - o.D + pl.center[2], pl.center[1] + y, start - pl.center[0]];
      p.box = [pl.box[2], pl.box[1], pl.box[0]];
      if (pl.name === 'Задняя стенка') p.material = FIXED.hdf;
      else if (/Фасад/.test(pl.name)) p.material = o.face || o.body;
      else p.material = o.body;
      return p;
    });
  }

  function buildKitchen(c) {
    var body = find(MATERIALS.body, c.body);
    var face = find(MATERIALS.facade, c.facade);
    var counterMat = find(MATERIALS.countertop, c.countertop);
    var rows = kitchenRows(c);
    var panels = [];
    var baseD = 600, wallD = 300, baseH = 850, wallH = 720, plinthH = 100, topT = 28;
    var topY = plinthH + baseH;
    var counterY = topY + topT / 2;
    var A = rows.A;
    var warnings = rows.warnings.slice();

    // Углы (низ)
    if (rows.cornerLeft) {
      panels = panels.concat(cornerBase(0, 0, body, face, plinthH, baseD, baseH, 'AB'));
      panels.push(plinthA(0, baseD, 0));
      panels.push(plinthB(baseD, 0, baseD));
    }
    if (rows.cornerRight) {
      panels = panels.concat(cornerBase(A - baseD, 0, body, face, plinthH, baseD, baseH, 'AC'));
      panels.push(plinthA(A - baseD, A, 0));
      panels.push(plinthB(baseD, 0, A - baseD));
    }

    // Стена A: низ
    var x = rows.baseStartA;
    rows.baseA.forEach(function (w) {
      panels = panels.concat(cabinetLocal({
        W: w, D: baseD, H: baseH, doors: w >= 600 ? 2 : 1,
        body: body, face: face, y: plinthH,
      }, 'A', x, 0));
      x += w;
    });
    if (rows.baseA.length) panels.push(plinthA(rows.baseStartA, x, 0));

    // Стена B (левая): низ
    var z = 0;
    rows.baseB.forEach(function (w) {
      panels = panels.concat(cabinetLocal({
        W: w, D: baseD, H: baseH, doors: w >= 600 ? 2 : 1,
        body: body, face: face, y: plinthH,
      }, 'B', z, 0));
      z -= w;
    });
    if (rows.baseB.length) panels.push(plinthB(0, z, baseD));

    // Стена C (правая, только П): низ
    var zc = 0;
    rows.baseC.forEach(function (w) {
      panels = panels.concat(cabinetRight({
        W: w, D: baseD, H: baseH, doors: w >= 600 ? 2 : 1,
        body: body, face: face, y: plinthH,
      }, zc, A));
      zc -= w;
    });
    if (rows.baseC.length) panels.push(plinthB(0, zc, A - baseD));

    // Верхние ряды
    var ux = rows.upperStartA;
    rows.upperA.forEach(function (w) {
      panels = panels.concat(cabinetLocal({
        W: w, D: wallD, H: wallH, doors: w >= 600 ? 2 : 1,
        body: body, face: face, y: 1500,
      }, 'A', ux, baseD - wallD));
      ux += w;
    });
    var uz = rows.upperBStart;
    rows.upperB.forEach(function (w) {
      panels = panels.concat(cabinetLocal({
        W: w, D: wallD, H: wallH, doors: w >= 600 ? 2 : 1,
        body: body, face: face, y: 1500,
      }, 'B', uz, 0));
      uz -= w;
    });
    var uzc = rows.upperCStart;
    rows.upperC.forEach(function (w) {
      panels = panels.concat(cabinetRight({
        W: w, D: wallD, H: wallH, doors: w >= 600 ? 2 : 1,
        body: body, face: face, y: 1500,
      }, uzc, A));
      uzc -= w;
    });

    // Пенал
    if (rows.tallW > 0) {
      panels = panels.concat(cabinetLocal({
        W: rows.tallW, D: baseD, H: 2100, doors: rows.tallW >= 600 ? 2 : 1,
        body: body, face: face, y: 0,
      }, 'A', rows.tallX, 0));
    }

    // Столешницы: полосы по стенам с вылетом 30 мм, без наложения
    function counterA(x1, x2) {
      if (x2 - x1 > 0) {
        panels.push(boxPanel('Столешница', x2 - x1, topT, baseD + 30, (x1 + x2) / 2, counterY,
          baseD / 2 - 15, counterMat, x2 - x1, baseD + 30));
      }
    }
    function counterB(z1, z2) {
      if (z2 - z1 > 0) {
        panels.push(boxPanel('Столешница', baseD + 30, topT, z2 - z1, (baseD + 30) / 2, counterY,
          (z1 + z2) / 2, counterMat, baseD + 30, z2 - z1));
      }
    }
    function counterC(z1, z2) {
      if (z2 - z1 > 0) {
        panels.push(boxPanel('Столешница', baseD + 30, topT, z2 - z1, A - (baseD + 30) / 2, counterY,
          (z1 + z2) / 2, counterMat, baseD + 30, z2 - z1));
      }
    }
    if (c.counter) {
      if (rows.layout === 'straight') {
        counterA(0, A - rows.tallW);
      } else if (rows.layout === 'l' && rows.side === 'left') {
        counterA(0, A - rows.tallW);
        counterB(rows.zBEnd, -30);
      } else if (rows.layout === 'l') {
        counterA(rows.tallW, A);
        counterC(rows.zCEnd, -30);
      } else {
        counterA(0, A - baseD - rows.tallW);
        counterA(A - baseD, A);
        counterB(rows.zBEnd, -30);
        counterC(rows.zCEnd, -30);
      }
    }

    // Мойка — на первом модуле стены A шириной от 600
    var sinkPlaced = false;
    if (c.sink) {
      var pos = rows.baseStartA;
      for (var i = 0; i < rows.baseA.length; i++) {
        var w = rows.baseA[i];
        if (w >= 600) {
          var sw = Math.min(600, w - 100);
          var sd = Math.min(420, baseD - 120);
          var sx = pos + w / 2;
          panels.push(boxPanel('Мойка', sw, 4, sd, sx, topY + topT + 2, baseD / 2,
            FIXED.metal, sw, sd));
          panels.push(boxPanel('Смеситель', 36, 180, 36, sx, topY + topT + 90, 480,
            FIXED.metal, 36, 36));
          sinkPlaced = true;
          break;
        }
        pos += w;
      }
      if (!sinkPlaced) warnings.push('Мойка не размещена: на стене A нет модуля шириной от 600 мм.');
    }

    // Стены комнаты — контекст сцены (в BOM не идут)
    panels.push(boxPanel('Стена', A + 40, 2600, 20, A / 2, 1300, baseD + 10,
      FIXED.wall, A + 40, 2600, true));
    if (rows.cornerLeft) {
      panels.push(boxPanel('Стена', 20, 2600, rows.leftWall, -10, 1300, 600 - rows.leftWall / 2,
        FIXED.wall, rows.leftWall, 2600, true));
    }
    if (rows.cornerRight) {
      panels.push(boxPanel('Стена', 20, 2600, rows.rightWall, A + 10, 1300, 600 - rows.rightWall / 2,
        FIXED.wall, rows.rightWall, 2600, true));
    }

    var baseCount = rows.baseA.length + rows.baseB.length + rows.baseC.length;
    var upperCount = rows.upperA.length + rows.upperB.length + rows.upperC.length;
    var corners = (rows.cornerLeft ? 1 : 0) + (rows.cornerRight ? 1 : 0);
    function rowNote(a, b, c) {
      var parts = [];
      if (a.length) parts.push('A: ' + a.join(' + '));
      if (rows.layout === 'l') {
        var sArr = rows.side === 'right' ? c : b;
        if (sArr.length) parts.push('бок: ' + sArr.join(' + '));
      } else if (rows.layout === 'u') {
        if (b.length) parts.push('B: ' + b.join(' + '));
        if (c.length) parts.push('C: ' + c.join(' + '));
      }
      return parts.join(' · ');
    }
    var baseNote = rowNote(rows.baseA, rows.baseB, rows.baseC);
    var upperNote = rowNote(rows.upperA, rows.upperB, rows.upperC);
    var planNote = LAYOUTS[rows.layout] +
      (rows.layout === 'l' ? ' · боковая ' + (rows.side === 'right' ? 'справа' : 'слева') : '');
    var wallsNote;
    if (rows.layout === 'l') {
      wallsNote = 'A ' + rows.A + ' · боковая ' + rows.B + ' мм (' + (rows.side === 'right' ? 'справа' : 'слева') + ')';
    } else if (rows.layout === 'u') {
      wallsNote = 'A ' + rows.A + ' · B ' + rows.B + ' · C ' + rows.C + ' мм';
    } else {
      wallsNote = 'A ' + rows.A + ' мм';
    }

    var items = [
      { name: 'Планировка', qty: 1, note: planNote },
      { name: 'Стены', qty: 1, note: wallsNote },
    ];
    if (baseCount) items.push({ name: 'Напольные модули', qty: baseCount, note: baseNote });
    if (upperCount) items.push({ name: 'Настенные модули', qty: upperCount, note: upperNote });
    if (corners) items.push({ name: 'Угловые модули', qty: corners, note: '600×600' });
    if (rows.tallW > 0) items.push({ name: 'Пенал', qty: 1, note: rows.tallW + ' мм' });
    if (c.counter) items.push({ name: 'Столешница', qty: 1, note: 'по стенам' });
    if (c.sink && sinkPlaced) items.push({ name: 'Мойка', qty: 1, note: 'накладная' });

    return { panels: panels, items: items, warnings: warnings, rows: rows };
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
    LAYOUTS: LAYOUTS,
    KITCHEN_WIDTHS: KITCHEN_WIDTHS,
    MATERIALS: MATERIALS,
    FIXED: FIXED,
    DEFAULTS: DEFAULTS,
    CHECKLISTS: CHECKLISTS,
    PRODUCT: PRODUCT,
    build: build,
    kitchenRows: kitchenRows,
    toBom: toBom,
    exportJSON: exportJSON,
    toDXF: toDXF,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.LeoraConfig = api;
})(typeof window !== 'undefined' ? window : globalThis);
