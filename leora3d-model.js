// model.js — чистая логика spike-прототипа 3D-конфигуратора (issue #7).
// Параметры = единственный источник правды. Из них строится ОДИН список панелей,
// который отдаётся трём потребителям: 3D-превью (app.js), JSON-спецификация (BomPart),
// DXF R12 контуров. Производная геометрия как источник правды НЕ хранится
// (анти-паттерн app/08-integration.md §10).
(function (global) {
  'use strict';

  var DEFAULTS = {
    W: 800, D: 400, H: 1600,          // габариты корпуса, мм
    thickness: 16,                    // ЛДСП корпуса
    backThickness: 4,                 // ХДФ задняя стенка
    facadeThickness: 18,              // ЛДСП фасадов (глухие)
    facades: 2,                       // количество глухих фасадов
    facadeGap: 2,                     // зазор между фасадами, мм
    facadeReveal: 2,                  // свес фасада сверху/снизу, мм
    material: null,                   // заполняется ниже
    backMaterial: { code: 'HDF', name: 'ХДФ (ДВП)', color: '#c9c2b2', texture: 'гладкий' },
    edgeMaterial: 'ПВХ 0.4мм',
    edgeThickness: 0.4,
  };

  var MATERIALS = [
    { code: 'LDSP-WH', name: 'ЛДСП белый', color: '#e9e4d8', texture: 'белый матовый' },
    { code: 'LDSP-OAK', name: 'ЛДСП дуб', color: '#c8a06a', texture: 'дуб' },
    { code: 'LDSP-GR', name: 'ЛДСП графит', color: '#4a4a4a', texture: 'графит' },
  ];
  DEFAULTS.material = MATERIALS[0];

  function round(x) { return Math.round(x * 100) / 100; }

  // Мировой габарит box-ячейки из локальной 2D-грани (sizeX×sizeY) + толщины + плоскости.
  // plane 'xy' — грань в XY, толщина вдоль Z; 'xz' — грань в XZ, толщина вдоль Y;
  // 'yz' — грань в YZ, толщина вдоль X.
  function boxDims(sizeX, sizeY, thickness, plane) {
    if (plane === 'xy') return [sizeX, sizeY, thickness];
    if (plane === 'xz') return [sizeX, thickness, sizeY];
    if (plane === 'yz') return [thickness, sizeY, sizeX];
    throw new Error('unknown plane: ' + plane);
  }

  function edges4() {
    return ['top', 'bottom', 'left', 'right'].map(function (side) {
      return { side: side, material: DEFAULTS.edgeMaterial, thickness: DEFAULTS.edgeThickness };
    });
  }

  function panel(designation, name, sizeX, sizeY, thickness, material, plane, center, edges, textureAngle) {
    return {
      designation: designation,
      name: name,
      sizeX: round(sizeX),
      sizeY: round(sizeY),
      thickness: thickness,
      material: material,
      edges: edges,
      textureAngle: textureAngle, // 0 вдоль X, 1.5708 вдоль Y (раскрой-XML TEXTUREANG)
      qty: 1,
      plane: plane,
      center: center,
      box: boxDims(sizeX, sizeY, thickness, plane),
    };
  }

  function buildPanels(p) {
    var W = p.W, D = p.D, H = p.H;
    var t = p.thickness, tb = p.backThickness, tf = p.facadeThickness;
    var mat = p.material || DEFAULTS.material;
    var back = p.backMaterial || DEFAULTS.backMaterial;
    var n = Math.max(1, Math.round(p.facades || 1));
    var gap = p.facadeGap, rev = p.facadeReveal;

    var panels = [];

    // корпус: дно и крыша между боковинами; боковины во всю высоту между дном и крышей
    panels.push(panel('1', 'Дно', W, D, t, mat, 'xz', [W / 2, t / 2, D / 2], edges4(), 0));
    panels.push(panel('2', 'Крыша', W, D, t, mat, 'xz', [W / 2, H - t / 2, D / 2], edges4(), 0));
    panels.push(panel('3', 'Боковина левая', D, H - 2 * t, t, mat, 'yz', [t / 2, H / 2, D / 2], edges4(), 1.5708));
    panels.push(panel('4', 'Боковина правая', D, H - 2 * t, t, mat, 'yz', [W - t / 2, H / 2, D / 2], edges4(), 1.5708));
    // задняя стенка — ХДФ, без кромок
    panels.push(panel('5', 'Задняя стенка', W, H, tb, back, 'xy', [W / 2, H / 2, D - tb / 2], [], 0));

    // фасады (глухие), накладные, впереди корпуса (z < 0)
    var dw = (W - gap * (n - 1)) / n;
    var dh = H - 2 * rev;
    for (var i = 0; i < n; i++) {
      var cx = i * (dw + gap) + dw / 2;
      panels.push(panel('6', 'Фасад глухой', dw, dh, tf, mat, 'xy', [cx, rev + dh / 2, -tf / 2], edges4(), 1.5708));
    }

    return panels;
  }

  // JSON-спецификация: header + parts, поля маппятся на канонический BomPart
  // (app/08-integration.md §3). Одинаковые панели агрегируются в qty.
  function toBomJSON(p) {
    var panels = buildPanels(p);
    var groups = new Map();
    panels.forEach(function (pl) {
      var key = JSON.stringify([pl.name, pl.sizeX, pl.sizeY, pl.thickness, pl.material.code, pl.textureAngle, pl.edges]);
      if (!groups.has(key)) groups.set(key, { panel: pl, qty: 0 });
      groups.get(key).qty += 1;
    });
    var parts = [];
    groups.forEach(function (g) {
      parts.push({
        designation: g.panel.designation,
        name: g.panel.name,
        sizeX: g.panel.sizeX,
        sizeY: g.panel.sizeY,
        thickness: g.panel.thickness,
        material: g.panel.material,
        edges: g.panel.edges,
        textureAngle: g.panel.textureAngle,
        qty: g.qty,
      });
    });
    return {
      header: {
        product: 'Корпус/шкаф (представитель)',
        params: { W: p.W, D: p.D, H: p.H, thickness: p.thickness, facades: p.facades },
        generatedAt: new Date().toISOString(),
      },
      parts: parts,
    };
  }

  // DXF R12 ASCII: замкнутый POLYLINE на панель (контур = прямоугольник sizeX×sizeY).
  // Каждая панель — на своём слое PART-<обозначение>.
  function toDXF(p) {
    var panels = buildPanels(p);
    var L = [];
    L.push('0', 'SECTION', '2', 'ENTITIES');
    panels.forEach(function (pl) {
      var layer = 'PART-' + pl.designation;
      L.push('0', 'POLYLINE');
      L.push('8', layer);
      L.push('66', '1');   // далее идут VERTEX
      L.push('70', '1');   // замкнутый
      L.push('10', '0.0', '20', '0.0', '30', '0.0');
      [[0, 0], [pl.sizeX, 0], [pl.sizeX, pl.sizeY], [0, pl.sizeY]].forEach(function (c) {
        L.push('0', 'VERTEX');
        L.push('8', layer);
        L.push('10', String(round(c[0])));
        L.push('20', String(round(c[1])));
        L.push('30', '0.0');
      });
      L.push('0', 'SEQEND');
      L.push('8', layer);
    });
    L.push('0', 'ENDSEC', '0', 'EOF');
    return L.join('\r\n') + '\r\n';
  }

  var api = {
    DEFAULTS: DEFAULTS,
    MATERIALS: MATERIALS,
    buildPanels: buildPanels,
    toBomJSON: toBomJSON,
    toDXF: toDXF,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.Leora3D = api;
})(typeof window !== 'undefined' ? window : globalThis);
