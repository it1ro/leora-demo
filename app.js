// app.js — демо-конфигураторы LEORA: кухня, ванная, спальня.
// Зависит от глобалов THREE (three.min.js), Leora3D (leora3d-model.js),
// LeoraConfig (./model.js).
(function () {
  'use strict';

  var CFG = window.LeoraConfig;
  var data = JSON.parse(JSON.stringify(CFG.DEFAULTS));
  var checks = { kitchen: {}, bathroom: {}, bedroom: {} };
  var state = { category: 'kitchen' };
  var hash = (typeof location !== 'undefined' && location.hash || '').replace('#', '');
  if (CFG.PRODUCT[hash]) state.category = hash;

  // --- DOM ---
  var controlsEl = document.getElementById('controls');
  var specEl = document.getElementById('spec');
  var statsEl = document.getElementById('stats');
  var warningsEl = document.getElementById('warnings');
  var checklistEl = document.getElementById('checklist');
  var transferBtn = document.getElementById('transfer-btn');
  var transferHint = document.getElementById('transfer-hint');
  var catPill = document.getElementById('cat-pill');

  function cat() { return data[state.category]; }

  // --- 3D ---
  var container = document.getElementById('viewport');
  var renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
  container.appendChild(renderer.domElement);

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf3f0ea);

  var camera = new THREE.PerspectiveCamera(45, 1, 1, 40000);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xc9c1b2, 0.85));
  var key = new THREE.DirectionalLight(0xffffff, 0.85);
  key.position.set(1500, 2800, -2200);
  scene.add(key);
  var fill = new THREE.DirectionalLight(0xffffff, 0.35);
  fill.position.set(-1400, 900, 2000);
  scene.add(fill);

  var grid = new THREE.GridHelper(12000, 120, 0xcfc8ba, 0xe4dfd4);
  grid.position.y = -2;
  scene.add(grid);

  var group = new THREE.Group();
  scene.add(group);

  var target = new THREE.Vector3();
  var radius = 4000;
  var theta = Math.PI - 0.6;
  var phi = 1.15;

  function defaultView() {
    // У угловой кухни с боковой справа открытая сторона — слева-спереди.
    if (state.category === 'kitchen') {
      var c = cat();
      if (c.layout === 'l' && c.side === 'right') return { theta: Math.PI + 0.6, phi: 1.15 };
    }
    return { theta: Math.PI - 0.6, phi: 1.15 };
  }

  function updateCamera() {
    camera.position.set(
      target.x + radius * Math.sin(phi) * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * Math.sin(phi) * Math.cos(theta)
    );
    camera.lookAt(target);
  }

  function fitCamera(panels, keepAngles) {
    var fit = panels.filter(function (p) { return !p.decor; });
    if (!fit.length) fit = panels;
    if (!fit.length) return;
    var min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    fit.forEach(function (p) {
      for (var a = 0; a < 3; a++) {
        var h = p.box[a] / 2;
        min[a] = Math.min(min[a], p.center[a] - h);
        max[a] = Math.max(max[a], p.center[a] + h);
      }
    });
    target.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    var dx = max[0] - min[0], dy = max[1] - min[1], dz = max[2] - min[2];
    var halfDiag = Math.sqrt(dx * dx + dy * dy + dz * dz) / 2;
    var fov = THREE.MathUtils.degToRad(camera.fov);
    radius = Math.max(1200, halfDiag / Math.sin(fov / 2) * 1.08);
    if (!keepAngles) {
      var view = defaultView();
      theta = view.theta;
      phi = view.phi;
    }
    updateCamera();
  }

  function disposeGroup(g) {
    g.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); });
        else o.material.dispose();
      }
    });
  }

  function rebuild(resetView) {
    var built = CFG.build(state.category, cat());

    disposeGroup(group);
    scene.remove(group);
    group = new THREE.Group();
    scene.add(group);

    built.panels.forEach(function (pl) {
      var mat = pl.material || {};
      var geo = new THREE.BoxGeometry(pl.box[0], pl.box[1], pl.box[2]);
      var mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        color: new THREE.Color(mat.color || '#cccccc'),
        roughness: mat.roughness !== undefined ? mat.roughness : 0.62,
        metalness: mat.metalness !== undefined ? mat.metalness : 0.03,
      }));
      mesh.position.set(pl.center[0], pl.center[1], pl.center[2]);
      group.add(mesh);

      if (!pl.decor) {
        var edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo),
          new THREE.LineBasicMaterial({ color: 0x3a352c, transparent: true, opacity: 0.22 })
        );
        edges.position.copy(mesh.position);
        group.add(edges);
      }
    });

    fitCamera(built.panels, !resetView);
    renderSpec(built);
    renderStats(built);
    if (state.category === 'kitchen' && built.rows) renderComposition(built.rows);
  }

  // --- Спецификация ---
  function renderSpec(built) {
    specEl.innerHTML = built.items.map(function (it) {
      return '<div class="spec-row"><div><div class="spec-name">' + it.name + '</div>' +
        (it.note && it.note !== '—' ? '<div class="spec-note">' + it.note + '</div>' : '') +
        '</div><div class="spec-qty">×' + it.qty + '</div></div>';
    }).join('');

    warningsEl.innerHTML = built.warnings.length
      ? '<div class="warn-box">' + built.warnings.map(function (w) { return '<div>⚠ ' + w + '</div>'; }).join('') + '</div>'
      : '';
  }

  function renderStats(built) {
    var parts = built.panels.filter(function (p) { return !p.decor; });
    var area = parts.reduce(function (s, p) { return s + p.sizeX * p.sizeY; }, 0) / 1e6;
    statsEl.textContent = 'Панелей: ' + parts.length + ' · площадь деталей: ' + area.toFixed(2) + ' м²';
  }

  function renderComposition(rows) {
    var el = document.getElementById('composition');
    if (el) el.innerHTML = compositionHtml(rows);
  }

  // --- Блокеры ---
  function renderChecklist() {
    var list = CFG.CHECKLISTS[state.category] || [];
    checklistEl.innerHTML = list.map(function (it) {
      if (it.auto) {
        return '<div class="check-row auto"><span class="tick">✓</span><span>' + it.text + '</span></div>';
      }
      var done = !!checks[state.category][it.id];
      return '<label class="check-row"><input type="checkbox" data-check="' + it.id + '"' +
        (done ? ' checked' : '') + '><span>' + it.text + '</span></label>';
    }).join('');

    var unresolved = list.filter(function (it) {
      return !it.auto && !checks[state.category][it.id];
    });
    transferBtn.disabled = unresolved.length > 0;
    transferHint.className = 'hint' + (unresolved.length ? '' : ' ok');
    transferHint.textContent = unresolved.length
      ? 'Передача заблокирована: блокеров ' + unresolved.length
      : 'Все блокеры сняты — можно передавать';
  }

  // --- Панель параметров ---
  function rangeField(label, key, min, max, step, unit, value) {
    return '<div class="field"><label>' + label + ' <b data-val="' + key + '">' + value + ' ' + unit + '</b></label>' +
      '<input type="range" data-key="' + key + '" data-unit="' + unit + '" min="' + min + '" max="' + max +
      '" step="' + step + '" value="' + value + '"></div>';
  }

  function selField(label, attrs, options, value) {
    var opts = options.map(function (opt) {
      var v = (typeof opt === 'object') ? opt.v : opt;
      var t = (typeof opt === 'object') ? opt.t : opt;
      return '<option value="' + v + '"' + (String(v) === String(value) ? ' selected' : '') + '>' + t + '</option>';
    }).join('');
    return '<div class="field"><label>' + label + '</label><select ' + attrs + '>' + opts + '</select></div>';
  }

  function checkField(label, key, checked) {
    return '<label class="chk"><input type="checkbox" data-key="' + key + '"' +
      (checked ? ' checked' : '') + '><span>' + label + '</span></label>';
  }

  function matOptions(group) {
    return CFG.MATERIALS[group].map(function (m) { return { v: m.code, t: m.name }; });
  }

  function wallRange(label, wall, min, max, value) {
    return '<div class="field"><label>' + label + ' <b data-val="walls.' + wall + '">' + value + ' мм</b></label>' +
      '<input type="range" data-wall="' + wall + '" data-unit="мм" min="' + min + '" max="' + max +
      '" step="100" value="' + value + '"></div>';
  }

  function layoutSeg(c) {
    var items = [
      { k: 'straight', t: 'Прямая', icon: '<path d="M3 6h22v5H3z"/>' },
      { k: 'l', t: 'Угловая', icon: '<path d="M3 4h22v5H8v9H3z"' + (c.side === 'right' ? ' transform="translate(28 0) scale(-1 1)"' : '') + '/>' },
      { k: 'u', t: 'П-образная', icon: '<path d="M3 4h22v14h-5v-9H8v9H3z"/>' },
    ];
    return '<div class="seg">' + items.map(function (it) {
      return '<button type="button" data-layout="' + it.k + '"' +
        (c.layout === it.k ? ' class="active"' : '') + '>' +
        '<svg viewBox="0 0 28 18" aria-hidden="true">' + it.icon + '</svg>' + it.t + '</button>';
    }).join('') + '</div>';
  }

  function sideSeg(c) {
    var cur = c.side === 'right' ? 'right' : 'left';
    return '<div class="seg seg-2">' +
      '<button type="button" data-side="left"' + (cur === 'left' ? ' class="active"' : '') + '>Боковая слева</button>' +
      '<button type="button" data-side="right"' + (cur === 'right' ? ' class="active"' : '') + '>Боковая справа</button>' +
      '</div>';
  }

  function compRow(label, arr) {
    return '<div class="comp-row"><span>' + label + '</span><b>' + (arr && arr.length ? arr.join(' + ') : '—') + '</b></div>';
  }

  function compositionHtml(rows) {
    var h = '';
    function add(label, arr) { if (arr && arr.length) h += compRow(label, arr); }
    add('Низ A', rows.baseA);
    if (rows.layout === 'l') add('Низ бок', rows.side === 'right' ? rows.baseC : rows.baseB);
    else if (rows.layout === 'u') { add('Низ B', rows.baseB); add('Низ C', rows.baseC); }
    add('Верх A', rows.upperA);
    if (rows.layout === 'l') add('Верх бок', rows.side === 'right' ? rows.upperC : rows.upperB);
    else if (rows.layout === 'u') { add('Верх B', rows.upperB); add('Верх C', rows.upperC); }
    return h || '<div class="comp-empty">Нет модулей</div>';
  }

  function kitchenHtml(c) {
    var rows = CFG.kitchenRows(c);
    return '' +
      '<div class="group"><h2>Планировка</h2>' + layoutSeg(c) +
        (c.layout === 'l' ? '<div class="field"><label>Боковая сторона</label>' + sideSeg(c) + '</div>' : '') +
        '<div class="note">' + (c.layout === 'u' ? 'A — ширина задней стены, B и C — боковые. ' : '') +
        (c.layout === 'l' ? 'Боковую стену можно поставить слева или справа. ' : '') +
        'Углы занимают угловые модули 600×600.</div>' +
      '</div>' +
      '<div class="group"><h2>Стены, мм</h2>' +
        wallRange(c.layout === 'u' ? 'Стена A — задняя' : 'Стена A — основная', 'A', 1200, 4200, c.walls.A) +
        (c.layout !== 'straight' ? wallRange(c.layout === 'u' ? 'Стена B — левая' : 'Стена B — боковая', 'B', 1200, 3600, c.walls.B) : '') +
        (c.layout === 'u' ? wallRange('Стена C — правая', 'C', 1200, 3600, c.walls.C) : '') +
      '</div>' +
      '<div class="group"><h2>Состав рядов</h2>' +
        '<div class="note">Автонабор из ряда прайса под длину стены.</div>' +
        '<div id="composition">' + compositionHtml(rows) + '</div>' +
      '</div>' +
      '<div class="group"><h2>Заполнение</h2>' +
        checkField('Пенал', 'tall', c.tall) +
        selField('Ширина пенала', 'data-key="tallWidth" data-num="1"', [400, 500, 600], c.tallWidth) +
        checkField('Столешница', 'counter', c.counter) +
        checkField('Мойка', 'sink', c.sink) +
      '</div>' +
      '<div class="group"><h2>Материалы</h2>' +
        selField('Фасады', 'data-mat="facade"', matOptions('facade'), c.facade) +
        selField('Корпус', 'data-mat="body"', matOptions('body'), c.body) +
        selField('Столешница', 'data-mat="countertop"', matOptions('countertop'), c.countertop) +
      '</div>';
  }

  function bathroomHtml(c) {
    var widths = [{ v: 600, t: '600 мм' }, { v: 800, t: '800 мм' }, { v: 1000, t: '1000 мм' }, { v: 1200, t: '1200 мм' }];
    return '' +
      '<div class="group"><h2>Тумба</h2>' +
        selField('Ширина', 'data-key="vanityW" data-num="1"', widths, c.vanityW) +
        rangeField('Высота', 'vanityH', 450, 750, 50, 'мм', c.vanityH) +
        selField('Глубина', 'data-key="depth" data-num="1"', [400, 450, 500], c.depth) +
        checkField('Навесная (без цоколя)', 'hung', c.hung) +
      '</div>' +
      '<div class="group"><h2>Раковина и зеркало</h2>' +
        selField('Раковина', 'data-key="sink"',
          [{ v: 'overlay', t: 'накладная' }, { v: 'inset', t: 'встраиваемая' }], c.sink) +
        checkField('Зеркальный шкаф', 'mirror', c.mirror) +
        selField('Ширина зеркала', 'data-key="mirrorW" data-num="1"', [600, 800, 1000, 1200], c.mirrorW) +
      '</div>' +
      '<div class="group"><h2>Материалы</h2>' +
        selField('Фасады', 'data-mat="facade"', matOptions('facade'), c.facade) +
        selField('Корпус', 'data-mat="body"', matOptions('body'), c.body) +
      '</div>';
  }

  function bedroomHtml(c) {
    return '' +
      '<div class="group"><h2>Шкаф</h2>' +
        rangeField('Ширина', 'wardrobeW', 1600, 3200, 100, 'мм', c.wardrobeW) +
        rangeField('Высота', 'wardrobeH', 2100, 2700, 50, 'мм', c.wardrobeH) +
        selField('Глубина', 'data-key="depth" data-num="1"', [500, 600], c.depth) +
        selField('Секции', 'data-key="sections" data-num="1"', [2, 3, 4], c.sections) +
        selField('Наполнение', 'data-key="fill"',
          [{ v: 'rod', t: 'штанга' }, { v: 'shelves', t: 'полки' }, { v: 'drawers', t: 'ящики' }], c.fill) +
        selField('Двери', 'data-key="doors"',
          [{ v: 'sliding', t: 'купе' }, { v: 'hinged', t: 'распашные' }], c.doors) +
        checkField('Показать наполнение (без дверей)', 'showInside', c.showInside) +
      '</div>' +
      '<div class="group"><h2>Спальное место</h2>' +
        checkField('Кровать', 'bed', c.bed) +
        selField('Ширина кровати', 'data-key="bedW" data-num="1"',
          [{ v: 1400, t: '1400' }, { v: 1600, t: '1600' }, { v: 1800, t: '1800' }], c.bedW) +
      '</div>' +
      '<div class="group"><h2>Материалы</h2>' +
        selField('Фасады', 'data-mat="facade"', matOptions('facade'), c.facade) +
        selField('Корпус', 'data-mat="body"', matOptions('body'), c.body) +
      '</div>';
  }

  function renderControls() {
    var c = cat();
    var html;
    if (state.category === 'kitchen') html = kitchenHtml(c);
    else if (state.category === 'bathroom') html = bathroomHtml(c);
    else html = bedroomHtml(c);
    controlsEl.innerHTML = html;
  }

  // --- События панели параметров ---
  controlsEl.addEventListener('input', function (e) {
    var t = e.target;
    if (t.type !== 'range') return;
    var c = cat();
    if (t.dataset.key) {
      var key = t.dataset.key;
      c[key] = Number(t.value);
      var out = controlsEl.querySelector('[data-val="' + key + '"]');
      if (out) out.textContent = t.value + ' ' + (t.dataset.unit || '');
    } else if (t.dataset.wall) {
      var wall = t.dataset.wall;
      c.walls[wall] = Number(t.value);
      var out2 = controlsEl.querySelector('[data-val="walls.' + wall + '"]');
      if (out2) out2.textContent = t.value + ' ' + (t.dataset.unit || '');
    } else {
      return;
    }
    rebuild(false);
  });

  controlsEl.addEventListener('change', function (e) {
    var t = e.target;
    if (t.type === 'range') return;
    var c = cat();
    if (t.dataset.check) return;

    if (t.dataset.key) {
      if (t.type === 'checkbox') c[t.dataset.key] = t.checked;
      else if (t.dataset.num) c[t.dataset.key] = Number(t.value);
      else c[t.dataset.key] = t.value;
      rebuild(false);
    } else if (t.dataset.mat) {
      c[t.dataset.mat] = t.value;
      rebuild(false);
    }
  });

  controlsEl.addEventListener('click', function (e) {
    var c = cat();
    var layoutBtn = e.target.closest('[data-layout]');
    if (layoutBtn) {
      c.layout = layoutBtn.dataset.layout;
      if (c.layout !== 'straight' && c.walls.B < 1200) c.walls.B = 1200;
      if (c.layout === 'u' && c.walls.C < 1200) c.walls.C = 1200;
      renderControls();
      rebuild(true);
      return;
    }
    var sideBtn = e.target.closest('[data-side]');
    if (sideBtn) {
      c.side = sideBtn.dataset.side;
      renderControls();
      rebuild(true);
    }
  });

  // --- Вкладки категорий ---
  document.getElementById('tabs').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-cat]');
    if (!btn || btn.dataset.cat === state.category) return;
    state.category = btn.dataset.cat;
    Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) {
      b.classList.toggle('active', b === btn);
    });
    catPill.textContent = CFG.PRODUCT[state.category];
    if (location.hash !== '#' + state.category) location.hash = state.category;
    renderControls();
    renderChecklist();
    rebuild(true);
  });

  // --- Виды камеры ---
  document.querySelector('.view-buttons').addEventListener('click', function (e) {
    var b = e.target.closest('[data-view]');
    if (!b) return;
    var v = b.dataset.view;
    if (v === '3d') {
      var view = defaultView();
      theta = view.theta; phi = view.phi;
    } else if (v === 'front') {
      theta = Math.PI;
      phi = Math.PI / 2;
    }
    else if (v === 'plan') { theta = Math.PI; phi = 0.08; }
    updateCamera();
  });

  // --- Блокеры ---
  checklistEl.addEventListener('change', function (e) {
    var t = e.target;
    if (!t.dataset.check) return;
    checks[state.category][t.dataset.check] = t.checked;
    renderChecklist();
  });

  transferBtn.addEventListener('click', function () {
    transferHint.className = 'hint ok';
    transferHint.textContent = 'Демо: конфигурация передана в работу (без сохранения).';
  });

  // --- Экспорт ---
  function download(name, text, type) {
    var blob = new Blob([text], { type: type + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  document.getElementById('export-json').addEventListener('click', function () {
    var payload = CFG.exportJSON(state.category, cat(), checks[state.category]);
    download('config-' + state.category + '.json', JSON.stringify(payload, null, 2), 'application/json');
  });
  document.getElementById('export-dxf').addEventListener('click', function () {
    download('panels-' + state.category + '.dxf', CFG.toDXF(state.category, cat()), 'application/dxf');
  });

  // --- Модалка «О демо» ---
  var infoModal = document.getElementById('info-modal');
  document.getElementById('info-btn').addEventListener('click', function () {
    infoModal.hidden = false;
  });
  document.getElementById('info-close').addEventListener('click', function () {
    infoModal.hidden = true;
  });
  document.getElementById('info-ok').addEventListener('click', function () {
    infoModal.hidden = true;
  });
  infoModal.addEventListener('click', function (e) {
    if (e.target === infoModal) infoModal.hidden = true;
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') infoModal.hidden = true;
  });

  // --- Камера: мышь/касание ---
  var dom = renderer.domElement;
  var dragging = false, px = 0, py = 0;
  dom.addEventListener('pointerdown', function (e) {
    dragging = true; px = e.clientX; py = e.clientY;
    dom.setPointerCapture(e.pointerId);
  });
  dom.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - px, dy = e.clientY - py;
    px = e.clientX; py = e.clientY;
    theta -= dx * 0.005;
    phi -= dy * 0.005;
    phi = Math.max(0.05, Math.min(Math.PI - 0.05, phi));
    updateCamera();
  });
  dom.addEventListener('pointerup', function () { dragging = false; });
  dom.addEventListener('pointercancel', function () { dragging = false; });
  dom.addEventListener('wheel', function (e) {
    e.preventDefault();
    radius *= Math.exp(e.deltaY * 0.001);
    radius = Math.max(400, Math.min(20000, radius));
    updateCamera();
  }, { passive: false });

  function resize() {
    var w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  function animate() {
    requestAnimationFrame(animate);
    renderer.render(scene, camera);
  }

  // --- Старт ---
  catPill.textContent = CFG.PRODUCT[state.category];
  Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) {
    b.classList.toggle('active', b.dataset.cat === state.category);
  });
  renderControls();
  renderChecklist();
  resize();
  rebuild(true);
  animate();
})();
