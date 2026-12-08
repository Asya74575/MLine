/* 3D-карта Медиа Лайн. Сцена и механика полёта перенесены из «Арки 123».
   Камера следует за прокруткой, указатель движется по пешеходному пути.
   Дома и рёбра перед указателем повторно рисуются на прозрачном холсте.
   Данные © участники OpenStreetMap. */
(() => {
  const script = document.currentScript;
  const root = document.querySelector('[data-fly]');
  if (!root) return;

  const section = root.closest('.contacts-route');
  const stage = root.querySelector('.fly__stage');
  const darkStill = stage.querySelector('[data-fly-still-dark]');
  const view = root.querySelector('.fly__view');
  const canvas = root.querySelector('.fly__canvas');
  const labelsEl = root.querySelector('.fly__labels');
  const guide = root.querySelector('.fly__guide');
  const controls = guide.querySelector('.fly__controls');
  const steps = [...guide.querySelectorAll('.fly__step')];
  const arrivalTitle = steps.at(-1).querySelector('h3');
  const after = section.querySelector('.fly__after');
  const panel = after.querySelector('.fly__panel');
  const backBtn = panel.querySelector('.fly__back');
  const panelActions = backBtn.parentElement;
  const header = document.querySelector('.header');
  const directions = panel.querySelector('[data-fly-directions]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const wide = matchMedia('(min-width: 1280px)');
  const narrow = matchMedia('(max-width: 1024px)');
  const steadyMarker = matchMedia('(max-width: 1025px)');
  const phone = matchMedia('(max-width: 600px)');
  const panelIn = () => section.classList.contains('is-panel-in');
  const qs = new URLSearchParams(location.search);
  const progressParam = parseFloat(qs.get('flyp'));
  const fixedP = Number.isFinite(progressParam) ? Math.min(1, Math.max(0, progressParam)) : null;
  const capture = fixedP === 1 && qs.get('flystill') === '1';
  const config = window.ML_CONTACTS;
  const destination = config?.entrance?.confirmed ? config.entrance : config?.office;
  if (Number.isFinite(destination?.lat) && Number.isFinite(destination?.lon)) {
    directions.href = 'https://yandex.by/maps/?rtext=~' + destination.lat + ',' + destination.lon + '&rtt=pd';
    if (config.entrance?.confirmed) delete directions.dataset.todo;
  }

  let T, D, flight, loading = false, unavailable = false;
  let darkTheme;
  function syncTheme() {
    const dark = document.documentElement.classList.contains('_dark-theme');
    if (dark === darkTheme) return;
    darkTheme = dark;
    if (darkStill) darkStill.media = dark ? 'all' : 'not all';
    flight?.updatePalette();
  }
  new MutationObserver(syncTheme).observe(document.documentElement, {
    attributes: true, attributeFilter: ['class'],
  });
  syncTheme();

  function writeWalkingTimes() {
    const times = { metro: D.walkMinutes, mall: D.walking.mall.minutes, parking: D.walking.parking.minutes };
    const plural = new Intl.PluralRules('ru');
    const units = { one: 'минута', few: 'минуты', many: 'минут', other: 'минут' };
    document.querySelectorAll('[data-route-time]').forEach((el) => {
      const count = times[el.dataset.routeTime];
      el.textContent = count + '\u00A0' + units[plural.select(count)];
    });
    panel.querySelectorAll('[data-route-minutes]').forEach((el) => {
      el.textContent = times[el.dataset.routeMinutes];
    });
  }

  const compactLayout = () => !wide.matches && !capture;
  function placePanel() {
    const live = section.classList.contains('is-live');
    const inStage = wide.matches && !capture && live;
    const parent = inStage ? stage : after;
    if (panel.parentElement !== parent) parent.appendChild(panel);
    section.classList.toggle('is-panel-in', inStage);
    const inControls = compactLayout() && live;
    const backParent = inControls ? controls : panelActions;
    if (backBtn.parentElement !== backParent) {
      if (inControls) controls.prepend(backBtn);
      else panelActions.appendChild(backBtn);
      backBtn.classList.toggle('button-sm', inControls);
      backBtn.classList.toggle('button-md', !inControls);
    }
  }

  // Внутри трека fixed держит панель на одном пикселе при масштабе 125 %.
  let pinned = false;
  function pinStage() {
    let withinTrack = false;
    if (!coarse && !capture && section.classList.contains('is-live')) {
      const bounds = root.getBoundingClientRect();
      withinTrack = bounds.top <= 0 && bounds.bottom > stage.offsetHeight;
      if (withinTrack) {
        const left = bounds.left + 'px', width = bounds.width + 'px';
        if (section.style.getPropertyValue('--fly-x') !== left) section.style.setProperty('--fly-x', left);
        if (section.style.getPropertyValue('--fly-w') !== width) section.style.setProperty('--fly-w', width);
      }
    }
    if (withinTrack !== pinned) {
      pinned = withinTrack;
      section.classList.toggle('is-pinned', pinned);
    }
  }

  function fail() {
    unavailable = true;
    syncMode();
  }

  const version = new URL(script.src).search;
  const load = (path, ready) => new Promise((resolve, reject) => {
    if (ready()) { resolve(); return; }
    const asset = document.createElement('script');
    asset.src = new URL(path + version, script.src).href;
    const timer = setTimeout(() => { asset.remove(); reject(); }, 6000);
    asset.onload = () => { clearTimeout(timer); ready() ? resolve() : reject(); };
    asset.onerror = () => { clearTimeout(timer); reject(); };
    document.head.appendChild(asset);
  });

  // Данные и движок загружаются за два экрана до карты.
  const approach = new IntersectionObserver((entries, observer) => {
    if (motion.matches || loading || unavailable || !entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    let context;
    try {
      context = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch { fail(); return; }
    if (!context) { fail(); return; }
    loading = true;
    Promise.all([
      load('../../libs/three/three-map.js', () => window.THREE_MAP),
      load('map-data.js', () => window.ML_ROUTE_MAP),
    ]).then(() => {
      loading = false;
      if (unavailable || motion.matches) return;
      T = window.THREE_MAP;
      D = window.ML_ROUTE_MAP;
      writeWalkingTimes();
      section.classList.add('is-live');
      flight = build(context);
      syncMode();
    }).catch(fail);
  }, { rootMargin: '200% 0px' });

  function syncMode() {
    const live = Boolean(flight) && !motion.matches && !unavailable;
    section.classList.toggle('is-live', live);
    section.classList.toggle('is-still-capture', live && capture);
    placePanel();
    pinStage();
    flight?.setEnabled(live);
    if (!flight && !motion.matches && !loading && !unavailable) approach.observe(root);
    else approach.disconnect();
    if (flight || unavailable) window.ScrollTrigger?.refresh();
  }

  motion.addEventListener('change', syncMode);
  canvas.addEventListener('webglcontextlost', fail);
  addEventListener('scroll', () => {
    if (!section.classList.contains('is-live')) return;
    pinStage();
    flight?.requestFrame();
  }, { passive: true });
  addEventListener('resize', pinStage);
  wide.addEventListener('change', () => { placePanel(); flight?.fit(); window.ScrollTrigger?.refresh(); });
  syncMode();

  function build(context) {
    const colors = new Map();
    function color(name) {
      const value = new T.Color();
      colors.set(name, value);
      return value;
    }
    const C = {
      bg: color('bg'), parking: color('parking'), park: color('park'), water: color('water'),
      fountainWater: color('fountain-water'), fountainJet: color('fountain-jet'),
      path: color('road-path'), minor: color('road-minor'), street: color('road-street'), major: color('road-major'),
      bld: color('bld'), bldEdge: color('bld-edge'), glass: color('glass'), glassEdge: color('glass-edge'),
      office: color('office'), officeEdge: color('office-edge'), tree: color('tree'), tree2: color('tree-2'),
      route: color('route'), routeCase: color('route-case'), packet: color('packet'),
      beam: color('beam'), beamGlow: color('beam-glow'),
    };
    function readPalette() {
      const palette = getComputedStyle(document.documentElement);
      for (const [name, value] of colors) value.set(palette.getPropertyValue('--map-' + name).trim());
    }
    readPalette();

    // У материалов и шейдеров общие объекты цвета, чтобы не пересобирать сцену при смене темы.
    function mapMaterial(Material, color, options) {
      const material = new Material(options);
      material.color = color;
      return material;
    }

    const renderer = new T.WebGLRenderer({ canvas, context });

    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(C.bg, 1);
    const scene = new T.Scene();
    scene.background = C.bg;
    scene.fog = new T.Fog(C.bg, 1000, 3000);
    scene.fog.color = C.bg;
    const camera = new T.PerspectiveCamera(28, 16 / 9, 10, 8000);

    // Свет и тени неподвижны, дома сразу имеют полную высоту.
    const [x0, y0, x1, y1] = D.box, cx = (x0 + x1) / 2, cz = (y0 + y1) / 2;
    const sky = new T.HemisphereLight(0xffffff, C.bldEdge, 1.5);
    sky.groundColor = C.bldEdge;
    scene.add(sky);
    const sun = new T.DirectionalLight(0xffffff, 1.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -1150; sc.right = 1150; sc.top = 1150; sc.bottom = -1150; sc.near = 10; sc.far = 4200;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
    if ('intensity' in sun.shadow) sun.shadow.intensity = 0.55;
    sun.position.set(cx - 700, 1000, cz + 420); sun.target.position.set(cx, 0, cz);
    scene.add(sun, sun.target);

    // ---------- Земля: плоские фигуры по слоям (рисуются первыми, глубину не пишут — дома всегда поверх) ----------
    const flatMat = (color, order) => [mapMaterial(T.MeshLambertMaterial, color, { depthWrite: false, depthTest: false }), order];
    const addFlat = (geo, [mat, order]) => { const m = new T.Mesh(geo, mat); m.renderOrder = order; m.receiveShadow = true; scene.add(m); return m; };
    const plane = new T.PlaneGeometry(16000, 16000); plane.rotateX(-Math.PI / 2); plane.translate(cx, 0, cz);
    addFlat(plane, flatMat(C.bg, -20));
    const fill = (list) => {
      const geos = list.filter((f) => f.length >= 6).map((f) => { const sh = new T.Shape(); for (let i = 0; i < f.length; i += 2) (i ? sh.lineTo : sh.moveTo).call(sh, f[i], -f[i + 1]); const g = new T.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.deleteAttribute('uv'); return g; });
      return geos.length ? T.mergeGeometries(geos, false) : null;
    };
    // На стыках ленты расстояние пакета света считается по направлению пути.
    function ribbon(f, w, y, out, along) {
      const hw = w / 2, seg = along ? 10 : 6;
      const P = []; for (let i = 0; i < f.length; i += 2) P.push([f[i], f[i + 1]]);
      const acc = [0]; for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      P.forEach(([px, pz], k) => {
        const pa = P[Math.max(0, k - 1)], pb = P[Math.min(P.length - 1, k + 1)], tl = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) || 1, tx = (pb[0] - pa[0]) / tl, tz = (pb[1] - pa[1]) / tl;
        for (let j = 0; j < seg; j++) {
          const a1 = j / seg * Math.PI * 2, a2 = (j + 1) / seg * Math.PI * 2, c1 = Math.cos(a1) * hw, s1 = Math.sin(a1) * hw, c2 = Math.cos(a2) * hw, s2 = Math.sin(a2) * hw;
          out.push(px, y, pz, px + c2, y, pz + s2, px + c1, y, pz + s1);
          if (along) along.push(acc[k], acc[k] + c2 * tx + s2 * tz, acc[k] + c1 * tx + s1 * tz);
        }
      });
      for (let i = 0; i < P.length - 1; i++) {
        const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = -dz / l * hw, nz = dx / l * hw;
        out.push(ax + nx, y, az + nz, bx + nx, y, bz + nz, bx - nx, y, bz - nz, ax + nx, y, az + nz, bx - nx, y, bz - nz, ax - nx, y, az - nz);
        if (along) { const a = acc[i], b = acc[i + 1]; along.push(a, b, b, a, b, a); }
      }
    }
    // Улицы собираются индексированной лентой из двух вершин на узел.
    // Круглые стыки нужны ленте маршрута с пакетами света.
    function roadGeo(list, width) {
      const positions = [], indices = [];
      const half = width / 2;
      for (const points of list) {
        if (points.length < 4) continue;
        const base = positions.length / 3;
        let lastX = 0, lastZ = 0;
        for (let i = 0; i < points.length; i += 2) {
          const x = points[i], z = points[i + 1];
          const xNext = points[i + 2] ?? x, zNext = points[i + 3] ?? z;
          const length = Math.hypot(xNext - x, zNext - z);
          const nx = length ? -(zNext - z) / length : lastX;
          const nz = length ? (xNext - x) / length : lastZ;
          const sumX = nx + lastX, sumZ = nz + lastZ;
          const sum = Math.hypot(sumX, sumZ);
          const mx = sum > 0.01 ? sumX / sum : nx;
          const mz = sum > 0.01 ? sumZ / sum : nz;
          const offset = half / Math.max(0.65, mx * nx + mz * nz);
          positions.push(x + mx * offset, 0, z + mz * offset, x - mx * offset, 0, z - mz * offset);
          const index = base + i;
          if (i) indices.push(index - 2, index, index + 1, index - 2, index + 1, index - 1);
          lastX = nx;
          lastZ = nz;
        }
      }
      const geo = new T.BufferGeometry();
      geo.setIndex(indices);
      geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geo.computeVertexNormals();
      return geo;
    }
    [[D.parking, C.parking, -19], [D.park, C.park, -18], [D.water, C.water, -17]].forEach(([list, color, order]) => { const g = fill(list); if (g) addFlat(g, flatMat(color, order)); });
    [[D.roads.path, C.path, 2.2, -16], [D.roads.minor, C.minor, 6, -15], [D.roads.street, C.street, 12, -14], [D.roads.major, C.major, 18, -13]].forEach(([list, color, w, order]) => { if (list && list.length) addFlat(roadGeo(list, w), flatMat(color, order)); });


    // У боковых граней координата окна идёт вдоль соответствующего ребра контура.
    // Плоскости крыши и основания получают нулевой признак фасада.
    function wallCoordinates(geo) {
      const positions = geo.getAttribute('position');
      const uv = new Float32Array(positions.count * 4);
      for (const { start, count, materialIndex } of geo.groups) {
        if (materialIndex !== 1) continue;
        for (let i = start; i < start + count; i += 6) {
          const x = positions.getX(i), z = positions.getZ(i);
          const dx = positions.getX(i + 1) - x, dz = positions.getZ(i + 1) - z;
          const length = Math.hypot(dx, dz);
          if (length < 0.01) continue;
          for (let v = i; v < i + 6; v++) {
            const along = ((positions.getX(v) - x) * dx + (positions.getZ(v) - z) * dz) / length;
            uv.set([along, positions.getY(v), length, 1], v * 4);
          }
        }
      }
      geo.setAttribute('aFacade', new T.BufferAttribute(uv, 4));
    }

    const facadeStyles = { windows: 0, office: 1, strips: 2, curtain: 3 };
    function facadeMaterial(building, wallColor, edgeColor, flatShading = false) {
      const material = mapMaterial(T.MeshLambertMaterial, wallColor, { flatShading });
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, {
          uStory: { value: building.h / building.levels },
          uFacadeStyle: { value: facadeStyles[building.facade] },
          uGlass: { value: C.glass },
          uGlassEdge: { value: C.glassEdge },
          uFacadeEdge: { value: edgeColor },
        });
        shader.vertexShader = 'attribute vec4 aFacade;\nvarying vec4 vFacade;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\nvFacade = aFacade;'
        );
        shader.fragmentShader = `varying vec4 vFacade;
          uniform vec3 uGlass, uGlassEdge, uFacadeEdge;
          uniform float uStory, uFacadeStyle;
        ` + shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          if (vFacade.w > 0.5) {
            float row = vFacade.y / uStory;
            float fy = fract(row);
            float column = (vFacade.x - vFacade.z * 0.5) / 3.5 + 0.5;
            float fx = abs(fract(column) - 0.5);
            float aaX = max(0.012, fwidth(column));
            float aaY = max(0.012, fwidth(row));
            float line = 1.0 - smoothstep(0.020, 0.020 + aaY, min(fy, 1.0 - fy));
            float width = 0.32;
            float top = 0.79;
            if (uFacadeStyle > 0.5 && uFacadeStyle < 1.5 && row < 2.0) {
              // Два нижних ряда дома 10 — арочные проёмы.
              top = 0.58 + 0.27 * sqrt(max(0.0, 1.0 - pow(fx / width, 2.0)));
            }
            if (uFacadeStyle > 1.5) {
              width = 0.5;
              top = uFacadeStyle > 2.5 ? 0.94 : 0.82;
            }
            float sill = uFacadeStyle > 2.5 ? 0.08 : 0.21;
            float vertical = smoothstep(sill, sill + aaY, fy) * (1.0 - smoothstep(top - aaY, top, fy));
            float horizontal = uFacadeStyle > 1.5 ? 1.0 : 1.0 - smoothstep(width - aaX, width, fx);
            float edge = smoothstep(0.08, 0.38, min(vFacade.x, vFacade.z - vFacade.x));
            float joints = uFacadeStyle > 1.5 ? smoothstep(0.43, 0.5, fx) : 0.0;
            float windowMask = vertical * horizontal * edge;
            float distant = smoothstep(0.12, 0.42, max(aaX, aaY));
            vec3 glass = mix(uGlass, uGlassEdge, 0.52 * joints);
            diffuseColor.rgb = mix(diffuseColor.rgb, uFacadeEdge, line * 0.55 * (1.0 - distant));
            diffuseColor.rgb = mix(diffuseColor.rgb, glass, windowMask * mix(0.93, 0.30, distant));
          }`);
      };
      return material;
    }

    const extrude = (f, holes, h) => {
      const sh = new T.Shape(); for (let i = 0; i < f.length; i += 2) (i ? sh.lineTo : sh.moveTo).call(sh, f[i], -f[i + 1]);
      (holes || []).forEach((hh) => { const p = new T.Path(); for (let i = 0; i < hh.length; i += 2) (i ? p.lineTo : p.moveTo).call(p, hh[i], -hh[i + 1]); sh.holes.push(p); });
      const geo = new T.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 1 }); geo.rotateX(-Math.PI / 2); geo.deleteAttribute('uv'); return geo;
    };
    // Дома над проходами оставляют видимым отрезок пути внутри своего контура.
    const inPoly = (x, y, f) => { let c = false; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) { const xi = f[i], yi = f[i + 1], xj = f[j], yj = f[j + 1]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
    const passageBuildings = new Set();
    const passRuns = (() => {
      const hits = []; let acc = 0;
      for (let i = 2; i < D.route.length; i += 2) {
        const ax = D.route[i - 2], az = D.route[i - 1], bx = D.route[i], bz = D.route[i + 1], L = Math.hypot(bx - ax, bz - az);
        if (!L) continue;
        for (let s = 0; s <= L; s += 2) {
          const x = ax + (bx - ax) * s / L, z = az + (bz - az) * s / L;
          D.bld.forEach((b) => { if (b.osmId !== D.office.osmId && inPoly(x, z, b.p) && !(b.hl || []).some((h) => inPoly(x, z, h))) { passageBuildings.add(b); hits.push([acc + s - b.h * 2.5, acc + s + b.h * 2.5]); } });
        }
        acc += L;
      }
      // запас по 2,5 высоты дома с каждой стороны: дом закрывает и дорогу перед своей стеной (при высоте камеры 25–40° — до 13–35 м)
      hits.sort((p, q) => p[0] - q[0]);
      const runs = [];
      hits.forEach(([a, b]) => { const r = runs[runs.length - 1]; if (r && a <= r[1]) r[1] = Math.max(r[1], b); else runs.push([a, b]); });
      return runs.slice(0, 4);
    })();

    // Офис состоит из общего основания и частей с высотами из сборщика.
    const A = D.office.c;
    const tower = D.officeParts.find(part => part.levels === 13);
    const towerCenter = [0, 0];
    const vertices = tower.p.length / 2 - 1;
    for (let i = 0; i < vertices; i++) {
      towerCenter[0] += tower.p[2 * i] / vertices;
      towerCenter[1] += tower.p[2 * i + 1] / vertices;
    }
    const officeTop = tower.h;
    const groups = new Map();
    const ordinary = mapMaterial(T.MeshLambertMaterial, C.bld);
    const ordinaryEdge = mapMaterial(T.LineBasicMaterial, C.bldEdge, { transparent: true, opacity: 0.75 });
    const officeEdge = mapMaterial(T.LineBasicMaterial, C.officeEdge, { transparent: true, opacity: 0.9 });
    function addVolume(geo, material, edges, passage = false) {
      const mesh = new T.Mesh(geo, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const wire = new T.LineSegments(edges.geometry, edges.material);
      mesh.userData.pass = wire.userData.pass = passage;
      scene.add(mesh, wire);
    }
    function addFacade(building, geo, passage = false) {
      const office = building.facade === 'office';
      wallCoordinates(geo);
      const material = facadeMaterial(building, office ? C.office : C.bld, office ? C.officeEdge : C.bldEdge);
      if (building.osmId === D.office.osmId) {
        // Нижний контур местами совпадает со стенами надстроек.
        material.polygonOffset = true;
        material.polygonOffsetFactor = 1;
        material.polygonOffsetUnits = 1;
      }
      addVolume(geo, material, {
        geometry: new T.EdgesGeometry(geo, 28), material: office ? officeEdge : ordinaryEdge,
      }, passage);
    }
    D.bld.forEach((b) => {
      const passage = passageBuildings.has(b);
      const geo = extrude(b.p, b.hl, Math.max(2, b.h));
      if (b.facade) addFacade(b, geo, passage);
      else {
        // Пакеты по кварталам позволяют отсечь геометрию за кадром.
        const key = passage ? 'passage' : Math.floor(b.p[0] / 180) + ':' + Math.floor(b.p[1] / 180);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(geo);
      }
    });
    D.officeParts.forEach((part) => {
      const geo = extrude(part.p, [], part.h - part.minHeight);
      geo.translate(0, part.minHeight, 0);
      addFacade(part, geo);
    });

    groups.forEach((geos, name) => {
      const edges = geos.map(geo => new T.EdgesGeometry(geo, 28));
      addVolume(T.mergeGeometries(geos, false), ordinary, {
        geometry: T.mergeGeometries(edges, false), material: ordinaryEdge,
      }, name === 'passage');
    });

    // Национальная библиотека: контур стилобата из OSM, верх на паспортной отметке.
    const L = D.library, lc = L.c, styH = L.podiumHeight;
    let lAng = 0, lBest = 0;
    for (let i = 0; i < L.p.length - 2; i += 2) { const dx = L.p[i + 2] - L.p[i], dy = L.p[i + 3] - L.p[i + 1], len = Math.hypot(dx, dy); if (len > lBest) { lBest = len; lAng = Math.atan2(dy, dx); } }
    const kk = 1 + Math.SQRT2, rs = (L.h - styH + 1) / (2 * kk), pts = [];
    for (const a of [-1, 1]) for (const b2 of [-1, 1]) for (const c of [-kk, kk]) pts.push([a, b2, c], [a, c, b2], [c, a, b2]);
    const dia = new T.ConvexGeometry(pts.map(([a, b2, c]) => new T.Vector3(a * rs, b2 * rs, c * rs)));
    dia.rotateY(-lAng); dia.translate(lc[0], styH + kk * rs - 1, lc[1]);
    addFacade({ ...L, h: styH, levels: L.podiumLevels }, extrude(L.p, L.hl, styH));
    const diamondPosition = dia.getAttribute('position'), diamondNormal = dia.getAttribute('normal');
    const diamondUV = new Float32Array(diamondPosition.count * 4);
    for (let i = 0; i < diamondPosition.count; i++) {
      const nx = diamondNormal.getX(i), nz = diamondNormal.getZ(i);
      const side = Math.hypot(nx, nz);
      const x = diamondPosition.getX(i) - lc[0], z = diamondPosition.getZ(i) - lc[1];
      const along = side > 0.1 ? (x * nz - z * nx) / side : 0;
      diamondUV.set([along + 60, diamondPosition.getY(i), 120, side > 0.1 ? 1 : 0], i * 4);
    }
    dia.setAttribute('aFacade', new T.BufferAttribute(diamondUV, 4));
    addVolume(dia, facadeMaterial({ ...L, facade: 'curtain' }, C.glass, C.glassEdge, true), {
      geometry: new T.EdgesGeometry(dia, 1), material: mapMaterial(T.LineBasicMaterial, C.glassEdge),
    });

    // Условная чаша со струями отмечает фонтан на площади.
    const [fx, fz] = D.fountain.c;
    const radius = D.fountain.radius;
    const rim = 0.9, waterY = 0.43;
    const circle = (r) => {
      const points = Array.from({ length: 48 }, (_, i) => {
        const a = i / 48 * 2 * Math.PI;
        return [fx + r * Math.cos(a), fz + r * Math.sin(a)];
      });
      return [...points, points[0]].flat();
    };
    const basin = extrude(circle(radius), [circle(radius - rim)], 0.6);
    scene.add(new T.Mesh(basin, ordinary), new T.LineSegments(new T.EdgesGeometry(basin, 28), ordinaryEdge));
    const pool = new T.Mesh(fill([circle(radius - rim + 0.05)]), mapMaterial(T.MeshBasicMaterial, C.fountainWater));
    pool.position.y = waterY;
    scene.add(pool);

    // Центральная струя и дуги остаются читаемыми в неподвижном кадре.
    const jetHeight = radius * 0.7;
    const jets = [new T.CylinderGeometry(0.20, 0.46, jetHeight, 8).translate(fx, waterY + jetHeight / 2, fz)];
    for (let i = 0; i < 6; i++) {
      const angle = (i + 0.25) * Math.PI / 3;
      const dx = Math.cos(angle), dz = Math.sin(angle);
      const arcPoint = (t) => {
        const distance = radius * (0.12 + 0.65 * t);
        return new T.Vector3(fx + dx * distance, waterY + radius * 2 * t * (1 - t), fz + dz * distance);
      };
      let from = arcPoint(0);
      for (let j = 1; j <= 12; j++) {
        const to = arcPoint(j / 12);
        const direction = to.clone().sub(from);
        const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), direction.clone().normalize());
        const center = from.clone().lerp(to, 0.5);
        jets.push(new T.CylinderGeometry(0.25, 0.25, direction.length() + 0.08, 6)
          .applyQuaternion(rotation).translate(center.x, center.y, center.z));
        from = to;
      }
    }
    scene.add(new T.Mesh(T.mergeGeometries(jets, false), mapMaterial(T.MeshLambertMaterial, C.fountainJet)));

    // Дверь закреплена на ближайшем ребре нижнего контура к точке входа из OSM.
    const footprint = D.bld.find(b => b.osmId === D.office.osmId).p;
    const [doorX, doorZ] = D.route.slice(-2);
    let wall;
    for (let i = 0; i < footprint.length - 2; i += 2) {
      const x = footprint[i], z = footprint[i + 1];
      const dx = footprint[i + 2] - x, dz = footprint[i + 3] - z;
      const length = Math.hypot(dx, dz);
      if (length < 2) continue;
      const tx = dx / length, tz = dz / length;
      const along = Math.max(1, Math.min(length - 1, (doorX - x) * tx + (doorZ - z) * tz));
      const cx = x + tx * along, cz = z + tz * along;
      const distance = Math.hypot(cx - doorX, cz - doorZ);
      if (!wall || distance < wall.distance) wall = { cx, cz, tx, tz, distance };
    }
    if (wall) {
      const { cx, cz, tx, tz } = wall;
      const door = new T.Mesh(new T.PlaneGeometry(2, 2.5), mapMaterial(T.MeshBasicMaterial, C.route, {
        side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      }));
      door.rotation.y = Math.atan2(-tz, tx);
      door.position.set(cx, 1.25, cz);
      door.userData.occlusionDetail = true;
      scene.add(door);
    }
    // деревья: те же правила, что в кадре макета
    let seed = 123; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const treesAt = [];
    D.park.forEach((f) => {
      let ax = 1e9, ay = 1e9, bx = -1e9, by = -1e9;
      for (let i = 0; i < f.length; i += 2) { ax = Math.min(ax, f[i]); bx = Math.max(bx, f[i]); ay = Math.min(ay, f[i + 1]); by = Math.max(by, f[i + 1]); }
      const ar = (bx - ax) * (by - ay); if (ar < 300) return;
      const n = Math.min(400, Math.round(ar / 260));
      for (let i = 0; i < n; i++) { const x = ax + rnd() * (bx - ax), y = ay + rnd() * (by - ay); if (inPoly(x, y, f)) treesAt.push([x, y, 2.6 + rnd() * 2.2, rnd()]); }
    });
    const trees = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshLambertMaterial({ flatShading: true }), treesAt.length);
    const m4 = new T.Matrix4(), treeColor = new T.Color();
    treesAt.forEach(([x, y, r], i) => {
      m4.makeScale(r, r * 1.15, r).setPosition(x, r * 1.1, y);
      trees.setMatrixAt(i, m4);
    });
    function updateTreeColors() {
      treesAt.forEach(([, , , t], i) => trees.setColorAt(i, treeColor.copy(C.tree).lerp(C.tree2, t)));
      if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
    }
    updateTreeColors();
    trees.castShadow = true; trees.receiveShadow = true; scene.add(trees);
    renderer.shadowMap.needsUpdate = true;   // сцена неподвижна — тени считаются один раз

    const accOf = (P) => { const acc = [0]; for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return acc; };
    const lineAt = (P, acc, s, out = [0, 0]) => { s = Math.min(acc[acc.length - 1], Math.max(0, s)); let i = 1; while (i < acc.length - 1 && acc[i] < s) i++; const t = (s - acc[i - 1]) / ((acc[i] - acc[i - 1]) || 1); out[0] = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t; out[1] = P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t; return out; };
    const RP0 = []; for (let i = 0; i < D.route.length; i += 2) RP0.push([D.route[i], D.route[i + 1]]);
    const RACC0 = accOf(RP0);
    const STOP_END = { t: [A[0] - 4, 18, A[1] + 8], az: -42, el: 32, d: 305, sx: 0, sy: 0.04, sxP: -0.17, syP: 0.06 };
    // Последняя видимая точка считается один раз. Лента и метка заканчиваются вместе.
    const RP = (() => {
      const occ = scene.children.filter((o) => o.isMesh && o.castShadow && !o.isInstancedMesh && !o.userData.pass), ray = new T.Raycaster(), q = new T.Vector3();
      const az = T.MathUtils.degToRad(STOP_END.az), el = T.MathUtils.degToRad(STOP_END.el), rx = Math.cos(az), rz = -Math.sin(az);   // «вправо на экране» по земле
      const cams = [1, 1.7].map((k) => [new T.Vector3(STOP_END.t[0] + STOP_END.d * k * Math.sin(az) * Math.cos(el), STOP_END.t[1] + STOP_END.d * k * Math.sin(el), STOP_END.t[2] + STOP_END.d * k * Math.cos(az) * Math.cos(el)), k]);
      const clear = (c, x, y, z) => { q.set(x, y, z).sub(c); const l = q.length(); ray.set(c, q.divideScalar(l)); ray.far = l; return ray.intersectObjects(occ, false).length === 0; };
      // Проверяем острие и края метки лучами с последней остановки.
      const whole = (s) => { const [x, z] = lineAt(RP0, RACC0, s); return cams.every(([c, k]) => [-4.5 * k, 0, 4.5 * k].every((dx) => [1.5, 8 * k, 15 * k].every((h) => clear(c, x + rx * dx, h, z + rz * dx)))); };
      const len = RACC0[RACC0.length - 1];
      let ok = len; while (ok > len - 80 && !whole(ok)) ok -= 2;
      if (!whole(ok)) return RP0;
      if (ok < len) { let bad = ok + 2; for (let it = 0; it < 4; it++) { const m = (ok + bad) / 2; if (whole(m)) ok = m; else bad = m; } }
      const out = RP0.filter((_, i) => RACC0[i] < ok); out.push(lineAt(RP0, RACC0, ok));
      return out;
    })();
    const RACC = accOf(RP), RLEN = RACC[RACC.length - 1];
    const routeAt = (w, out) => lineAt(RP, RACC, w * RLEN, out);
    // Лента целиком видна с начала полёта. Пакеты света пробегают до её конца.
    const uRoute = { uDraw: { value: RLEN + 20 }, uTime: { value: 0 }, uMoving: { value: 0 } };
    const routeGeo = (w, y) => { const pos = [], al = []; ribbon(RP.flat(), w, y, pos, al); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aAlong', new T.Float32BufferAttribute(al, 1)); return g; };
    const routeMat = (color, test, opacity, packets, passOnly) => {
      const m = mapMaterial(T.MeshBasicMaterial, color, { depthTest: test, depthWrite: false, transparent: true, opacity, side: T.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, uRoute, { uPacket: { value: C.packet }, uPk: { value: packets ? 1 : 0 }, uPo: { value: passOnly ? 1 : 0 }, uPass: { value: [0, 1, 2, 3].map((k) => new T.Vector2(...(passRuns[k] || [-1, -1]))) } });
        sh.vertexShader = 'attribute float aAlong;\nvarying float vAlong;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = aAlong;');
        sh.fragmentShader = 'uniform float uDraw, uTime, uMoving, uPk, uPo;\nuniform vec2 uPass[4];\nuniform vec3 uPacket;\nvarying float vAlong;\n' + sh.fragmentShader.replace('#include <color_fragment>',
          `#include <color_fragment>
          if (vAlong > uDraw) discard;
          if (uPo > 0.5) { bool inP = false; for (int k = 0; k < 4; k++) inP = inP || (vAlong >= uPass[k].x && vAlong <= uPass[k].y); if (!inP) discard; }
          float ph = fract((vAlong - uTime * 22.0) / 64.0);
          float pk = smoothstep(0.0, 0.06, ph) * (1.0 - smoothstep(0.1, 0.32, ph)) * smoothstep(0.0, 12.0, uDraw - vAlong);
          diffuseColor.rgb = mix(diffuseColor.rgb, uPacket, pk * uPk * uMoving);`);
      };
      return m;
    };
    // Дома закрывают ленту. Видимой поверх дома остаётся только линия вдоль прохода.
    const rCase = routeGeo(10, 0.6), rLine = routeGeo(4.5, 0.8);
    // Отрезки пути внутри контура дома (passRuns) — те же кайма и линия без проверки глубины: дорога не обрывается под зданием
    const routeMeshes = [[rCase, C.routeCase, true, 1, 10, false, false], [rLine, C.route, true, 1, 11, true, false]];
    if (passRuns.length) routeMeshes.push([rCase, C.routeCase, false, 1, 13, false, true], [rLine, C.route, false, 1, 14, true, true]);
    routeMeshes.forEach(([geo, color, test, op, order, pk, po]) => { const m = new T.Mesh(geo, routeMat(color, test, op, pk, po)); m.renderOrder = order; m.frustumCulled = false; scene.add(m); });


    // Столб света над зданием офиса.
    const BEAM_H = 110;
    const beam = (radius, color, a0, segs) => {
      const g = new T.CylinderGeometry(radius, radius, BEAM_H, segs, 8, true);
      const pos = g.attributes.position, colA = new Float32Array(pos.count * 4);
      for (let i = 0; i < pos.count; i++) { const t = (pos.getY(i) + BEAM_H / 2) / BEAM_H, a = a0 * Math.pow(1 - t, 1.6); colA.set([1, 1, 1, a], i * 4); }
      g.setAttribute('color', new T.BufferAttribute(colA, 4));
      g.translate(towerCenter[0], officeTop + BEAM_H / 2, towerCenter[1]);
      const m = new T.Mesh(g, mapMaterial(T.MeshBasicMaterial, color, { vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, fog: false }));
      m.renderOrder = 12; scene.add(m); return m;
    };
    beam(9, C.beamGlow, 0.32, 4).rotation.y = 0; beam(3.2, C.beam, 0.95, 4);

    const W2 = lineAt(RP0, RACC0, 0.55 * RACC0[RACC0.length - 1]);
    // t — цель камеры; az и el — азимут и угол подъёма; d — расстояние.
    // azN и dN задают ракурс до 1024 px, sxP и syP оставляют место под правую панель.
    const STOPS = [
      { t: [-100, 0, -155], az: -28, azN: 0, el: 48, d: 1460, sx: 0, sy: 0.05, sxP: -0.13, syP: 0.03 },
      { t: [RP[0][0], 0, RP[0][1]], az: -24, azN: -14, el: 46, d: 650, sx: 0, sy: 0.05, sxP: -0.17, syP: 0.04 },
      { t: [W2[0], 0, W2[1]], az: 5, el: 56, d: 1190, dN: 1260, sx: 0.08, sy: 0.12, sxP: -0.06, syP: 0.12 },
      STOP_END,
    ];
    // азимуты без скачка через 360°
    const unwrap = (list) => { for (let i = 1; i < list.length; i++) { while (list[i] - list[i - 1] > 180) list[i] -= 360; while (list[i] - list[i - 1] < -180) list[i] += 360; } return list; };
    const AZ_W = unwrap(STOPS.map((s) => s.az));
    const AZ_N = unwrap(STOPS.map((s) => s.azN ?? s.az));
    // последний отрезок кончается на SPAN хода; остаток (0,1) — камера стоит у дома, потом блок отпускается
    const LEGS = [11, 11, 8], SUM = LEGS.reduce((a, b) => a + b, 0), SPAN = 0.9;
    const WALK_MID = 0.55, OUT_E = 0.85;
    function flight(p) {
      let q = Math.min(1, Math.max(0, p / SPAN)) * SUM, leg = 0;
      while (leg < LEGS.length - 1 && q > LEGS[leg]) { q -= LEGS[leg]; leg++; }
      const f = Math.min(1, q / LEGS[leg]), s = f * f * (3 - 2 * f);
      return { leg, f, e: 0.3 * f + 0.7 * s };
    }
    const cr = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); };
    const KEYS = (s, az, d) => [s.t[0], s.t[1], s.t[2], az, s.el, Math.log(d), s.sx, s.sy];
    const KS_W = STOPS.map((s, i) => KEYS(s, AZ_W[i], s.d));
    const KS_N = STOPS.map((s, i) => KEYS({ ...s, sx: 0 }, AZ_N[i], s.dN ?? s.d));
    const KS_P = STOPS.map((s, i) => KEYS({ ...s, sx: s.sxP != null ? s.sxP : s.sx, sy: s.syP != null ? s.syP : s.sy }, AZ_W[i], s.dP || s.d));
    const cam = { tx: 0, ty: 0, tz: 0, az: 0, el: 0, d: 0, sx: 0, sy: 0, walk: 0, walkOn: false };
    function camAt(p) {
      const { leg, f, e } = flight(p);
      const KS = narrow.matches && !capture ? KS_N : panelIn() ? KS_P : KS_W;
      const i0 = Math.max(0, leg - 1), i1 = leg, i2 = leg + 1, i3 = Math.min(KS.length - 1, leg + 2);
      const v = KS[i1].map((_, k) => cr(KS[i0][k], KS[i1][k], KS[i2][k], KS[i3][k], e));
      [cam.tx, cam.ty, cam.tz, cam.az, cam.el] = v; cam.d = Math.exp(v[5]); cam.sx = v[6]; cam.sy = v[7];
      // отрезки 1 и 2 — пешком: камера смотрит на точку пути
      let walk = leg < 1 ? 0 : 1;
      if (leg === 1) { walk = WALK_MID * e; const r = routeAt(walk); cam.tx = r[0]; cam.ty = 0; cam.tz = r[1]; }
      if (leg === 2) { walk = WALK_MID + (1 - WALK_MID) * Math.min(1, e / 0.75); const r = routeAt(walk), k = e * e * (3 - 2 * e); cam.tx = r[0] + (STOPS[3].t[0] - r[0]) * k; cam.ty = STOPS[3].t[1] * k; cam.tz = r[1] + (STOPS[3].t[2] - r[1]) * k; }
      // Указатель появляется у выхода из метро и ждёт начала пешего отрезка.
      cam.walk = walk; cam.walkOn = leg >= 1 || e > OUT_E;
      return { stop: Math.min(STOPS.length - 1, leg + (e >= 0.5 ? 1 : 0)), final: p >= SPAN };
    }

    // Метки стоят остриём на пути. Масштаб ограничен, чтобы метки читались на общем плане.
    const v3 = new T.Vector3();
    let stageW = 1, stageH = 1;
    const toScreen = (x, y, z) => {
      v3.set(x, y, z).project(camera);
      return [(v3.x + 1) / 2 * stageW, (1 - v3.y) / 2 * stageH, v3.z];
    };
    const mk = (cls, html) => {
      const el = document.createElement('div');
      el.className = 'fl is-off ' + cls;
      el.innerHTML = html;
      labelsEl.appendChild(el);
      return el;
    };
    const logo = '<img src="img/logo/logo-medialine.svg" alt="" draggable="false">';
    const pin = '<span class="fl__hop"><span class="fl__pin">' + logo + '</span></span>';
    const wordmark = '<svg aria-hidden="true" viewBox="0 0 148 20"><use href="img/sprite/logo.svg#text"></use></svg>';
    const walkerEl = mk('fl--walker fl--marker', pin);
    const endEl = mk('fl--end fl--marker', pin + '<span class="fl__plate fl__plate--brand">' + logo + wordmark + '<span><span class="fl__arrival-separator">· </span>2&nbsp;этаж, пом.&nbsp;252</span></span>');
    if (!D.entrance.confirmed) endEl.dataset.todo = 'office-entrance';
    const walkerHop = walkerEl.firstElementChild, endHop = endEl.firstElementChild;
    const markerHeight = 24;
    let rem = 10, walkerHeight = 1, endHeight = 1;
    function projectPin(hop, point, lift) {
      const [x, z] = point;
      const height = toScreen(x, 0, z)[1] - toScreen(x, markerHeight, z)[1];
      const naturalHeight = hop === walkerHop ? walkerHeight : endHeight;
      const scale = Math.min(1, Math.max(0.55, height / naturalHeight));
      // В адаптиве шаг уменьшается вместе с меткой и не превышает десктопные 3 px.
      const hopScale = compactLayout() ? scale * Math.min(1, 10 / rem) : 1;
      hop.style.transform = 'translateY(' + (lift * hopScale).toFixed(2) + 'px) scale(' + scale.toFixed(3) + ')';
      return [x, 0, z];
    }
    const ray = new T.Raycaster(), rayDirection = new T.Vector3();
    const occluders = scene.children.filter(o => o.isMesh && o.castShadow && !o.isInstancedMesh && !o.userData.pass);
    function visiblePoint([x, , z]) {
      rayDirection.set(x, 1.5, z).sub(camera.position);
      ray.far = Math.max(0, rayDirection.length() - 1.5);
      ray.set(camera.position, rayDirection.normalize());
      return ray.intersectObjects(occluders, false).length === 0;
    }

    let walkPrev = null;
    function walkerAt(dt, scrollActivity) {
      const w = cam.walk;
      const distance = w * RLEN;
      const speed = fixedP == null && walkPrev != null && dt > 0 ? Math.abs(w - walkPrev) * RLEN / dt : 0;
      walkPrev = w;
      // Шаг зависит от пройденного расстояния, а высота подскока гаснет при замедлении.
      const stride = 0.5 - 0.5 * Math.cos(distance * 2 * Math.PI / 16);
      const hop = steadyMarker.matches ? 0 : -stride * 0.3 * rem * Math.min(1, speed / 65) ** 2 * scrollActivity;
      walkerEl.classList.toggle('is-in-metro', !cam.walkOn);
      return projectPin(walkerHop, routeAt(w), hop);
    }
    const endAt = () => projectPin(endHop, routeAt(1), 0);
    const METRO = '<svg class="fl__m" viewBox="-16 -16 32 32" width="32" height="32" role="img" aria-label="Метро"><circle r="15" fill="#fff" stroke="#E31E25" stroke-width="2"/><path d="M-11.2-4.5H-3L0-1.4 2.9-4.5H11.2V4.5H3.1L0 7.7-3.2 4.5H-11.2Z" fill="#E31E25"/></svg>';
    const metroEl = mk('fl--metro', METRO + '<span class="fl__plate">Метро «Восток»</span>');
    // Сторона подписи у метро выбирается по первым 30 метрам пути и меняется только у края.
    const [metroX, metroZ] = RP[0];
    const metroAngle = T.MathUtils.degToRad(AZ_W[1]);
    const metroAhead = routeAt(30 / RLEN);
    const metroLeft = (metroAhead[0] - metroX) * Math.cos(metroAngle) - (metroAhead[1] - metroZ) * Math.sin(metroAngle) > 0;
    let metroAtLeft = metroLeft;
    const LB = [
      { el: endEl, at: endAt, pin: endHop, when: () => cam.walk >= 0.9999 },
      { el: walkerEl, at: walkerAt, pin: walkerHop, when: () => cam.walkOn && cam.walk < 0.9999 },
      { el: metroEl, at: () => [metroX, 0, metroZ], metro: true },
      { el: mk('fl--place', '<span class="fl__plate fl__plate--brand">' + logo + 'Медиа Лайн</span>'),
        at: () => [towerCenter[0], officeTop + 40, towerCenter[1]], when: () => cam.walk < 0.9999 },
      { key: 'mall', el: mk('fl--place', '<span class="fl__plate">ТРЦ Dana Mall</span>'), at: () => [D.mall.c[0], D.mall.h, D.mall.c[1]],
        nearer: () => [D.mall.nearRoof[0], D.mall.h, D.mall.nearRoof[1]] },
      { el: mk('fl--place', '<span class="fl__plate">Национальная библиотека</span>'), at: () => [lc[0], L.h, lc[1]] },
    ];
    const mallLabel = LB.find(label => label.key === 'mall');
    const nearMallLabels = [...LB.slice(0, 2), mallLabel, ...LB.slice(2).filter(label => label !== mallLabel)];
    const measure = () => {
      rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      walkerHeight = walkerHop.offsetHeight || 1;
      endHeight = endHop.offsetHeight || 1;
      LB.forEach(label => {
        label.w = label.metro ? label.el.querySelector('.fl__plate').offsetWidth : label.el.offsetWidth;
        label.h = label.el.offsetHeight;
        label.pinWidth = label.pin?.offsetWidth;
      });
    };
    const overRect = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    let keepOut = [];
    let leftEdge = 0, rightEdge = 0, topEdge = 0, guideTop = 0;
    let cameraLift = 0, targetCameraLift = 0;
    function measureLayout() {
      const s = stage.getBoundingClientRect();
      const bounds = (el) => {
        const r = el.getBoundingClientRect();
        return [r.left - s.left, r.top - s.top, r.right - s.left, r.bottom - s.top];
      };
      keepOut = capture || active < 0 ? [] : [bounds(steps[active])];
      topEdge = (capture ? 1 : 10) * rem;
      targetCameraLift = 0;
      if (compactLayout()) {
        const guideBox = bounds(guide);
        guideTop = guideBox[1];
        topEdge = (header?.offsetHeight ?? 0) + 1.2 * rem;
        keepOut = [guideBox];
        // Цель камеры находится посередине свободной области над подписью.
        targetCameraLift = Math.max(0, (stageH - topEdge - guideTop + 1.4 * rem) / (2 * stageH));
      }
      leftEdge = rem;
      rightEdge = panelIn() ? panel.offsetLeft - rem : stageW - rem;
    }

    function placeLabels(dt, scrollActivity) {
      const taken = [...keepOut];
      const padding = 0.6 * rem;
      const box = (x, y, w, h) => [x - padding, y - padding, x + w + padding, y + h + padding];
      const within = b => b[0] >= leftEdge && b[2] <= rightEdge && b[1] >= topEdge && b[3] <= stageH - rem;
      const fits = b => within(b) && !taken.some(area => overRect(b, area));
      const compact = compactLayout();
      const showMall = !capture && (active === 1 || active === 2);
      for (const label of compact && showMall ? nearMallLabels : LB) {
        const { el, w, h, pinWidth } = label;
        label.pt = label.at(dt, scrollActivity);
        let [px, py, depth] = toScreen(...label.pt);
        const keepMall = showMall && label === mallLabel;
        if (label.nearer && (compact && keepMall ? (px < leftEdge || px > rightEdge) : !fits(box(px - w / 2, py - h, w, h)))) {
          [px, py, depth] = toScreen(...label.nearer());
        }
        const centered = phone.matches && !capture && el === endEl;
        let x = px - (centered ? w : pinWidth || w) / 2;
        let y = py - h;
        let rect;
        let inBounds;
        if (label.metro) {
          const half = 1.6 * rem;
          const atExit = cam.walkOn && cam.walk < 0.05;
          const gap = (atExit ? 2.6 : 0.8) * rem;
          y = py - h / 2;
          const plate = (left) => box(left ? px - half - gap - w : px + half + gap, y, w, h);
          const side = [metroAtLeft, !metroAtLeft].find(left => fits(plate(left)));
          if (side != null) metroAtLeft = side;
          x = metroAtLeft ? px - half - gap - w : px - half;
          rect = plate(metroAtLeft);
          inBounds = side != null && within(box(px - half, y, half * 2, h));
          el.classList.toggle('is-flip', metroAtLeft);
          el.classList.toggle('is-at-exit', atExit);
        } else {
          if (!label.pin && px >= leftEdge && px <= rightEdge) {
            x = Math.max(leftEdge + padding, Math.min(rightEdge - w - padding, x));
          }
          if (keepMall) {
            const inset = padding + 1;
            x = Math.max(leftEdge + inset, Math.min(rightEdge - w - inset, x));
            const bottomEdge = compact ? guideTop : stageH - rem;
            y = Math.max(topEdge + inset, Math.min(bottomEdge - h - inset, y));
            // Если рядом указатель, ищем ближайшее место чуть выше или ниже его границы.
            if (!fits(box(x, y, w, h))) {
              const alternatives = taken
                .filter(area => x - padding < area[2] && x + w + padding > area[0])
                .flatMap(area => [area[1] - h - inset, area[3] + inset]);
              alternatives.sort((a, b) => Math.abs(a - y) - Math.abs(b - y));
              y = alternatives.find(next => fits(box(x, next, w, h))) ?? y;
            }
          }
          rect = box(x, y, w, h);
          inBounds = fits(rect);
        }
        const inView = depth > -1 && depth < 1 && px >= leftEdge && px <= rightEdge && inBounds;
        const on = inView && (!label.when || label.when()) && (!label.pin || over || visiblePoint(label.pt));
        if (on) taken.push(rect);
        // Обе метки продолжают следовать проекции во время смены в конце пути.
        el.style.transform = 'translate(' + x.toFixed(2) + 'px, ' + y.toFixed(2) + 'px)';
        el.classList.toggle('is-off', !on);
      }
    }

    // Перед указателем рисуется только часть сцены ближе вертикальной плоскости через острие.
    // Второй холст повторяет основной свет и тени, область перерисовки ограничена рамкой метки.

    const overEl = document.createElement('canvas');
    overEl.className = 'fly__over'; overEl.setAttribute('aria-hidden', 'true'); labelsEl.appendChild(overEl);
    let over = null, occlude = () => {}, warmOverlay = async () => {};
    const washColor = C.bg.clone().convertLinearToSRGB();
    try { over = new T.WebGLRenderer({ canvas: overEl, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { overEl.remove(); }
    if (over) {
      const OCC = 1;   // слой сцены второго холста: дома, рёбра, библиотека, деревья и свет; подложка — только в нём
      over.outputColorSpace = renderer.outputColorSpace; over.toneMapping = renderer.toneMapping;
      over.shadowMap.enabled = true; over.shadowMap.autoUpdate = false; over.shadowMap.needsUpdate = true;
      over.setClearColor(0x000000, 0);
      // плоскость отсечения — у материалов домов; основной холст её не видит (localClippingEnabled только у второго)
      const clip = new T.Plane(new T.Vector3(0, 1, 0), 1e6);
      over.localClippingEnabled = true;
      scene.children.forEach((o) => {
        const occludes = o.isLight || o.isLineSegments || o.userData.occlusionDetail || (o.isMesh && o.castShadow);
        if (!o.userData.pass && occludes) {
          o.layers.enable(OCC);
          if (o.material) o.material.clippingPlanes = [clip];
        }
      });
      // Цвет подложки в CSS и во втором холсте берётся из одной переменной.
      const uWash = {
        uSize: { value: new T.Vector2(1, 1) },
        uOrigin: { value: new T.Vector2(0, 0) },
        uWashColor: { value: washColor },
        uMode: { value: capture ? 0 : 1 },
      };
      // Константы three.js: Custom, DstAlpha, OneMinusSrcAlpha, Zero, One.
      const washMat = new T.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, blending: 5, blendSrc: 206, blendDst: 205, blendSrcAlpha: 200, blendDstAlpha: 201 });
      washMat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, uWash);
        sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = vec4(position.xy, 0.0, 1.0);');
        sh.fragmentShader = 'uniform vec2 uSize, uOrigin;\nuniform float uMode;\nuniform vec3 uWashColor;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
          vec2 f = (gl_FragCoord.xy + uOrigin) / uSize;   // y — от низа полного кадра
          float ax = f.x < 0.24 ? mix(0.94, 0.7, f.x / 0.24) : mix(0.7, 0.0, clamp((f.x - 0.24) / 0.2, 0.0, 1.0));
          float a = uMode > 0.5 ? ax * (1.0 - clamp((f.y - 0.34) / 0.28, 0.0, 1.0)) : 0.0;
          gl_FragColor = vec4(uWashColor * a, a);`);
      };
      const wash = new T.Mesh(new T.PlaneGeometry(2, 2), washMat);
      wash.renderOrder = 1e6; wash.frustumCulled = false; wash.layers.set(OCC); scene.add(wash);
      const pins = LB.filter((l) => l.pin);
      let drawn = false;
      let patchW = 1, patchH = 1;
      const draw = () => { const bg = scene.background; scene.background = null; camera.layers.set(OCC); over.render(scene, camera); camera.layers.set(0); scene.background = bg; };
      occlude = () => {
        // рамка видимых меток в кадре сцены (на смене позы — и гаснущего), с запасом 2 px
        const s = view.getBoundingClientRect();
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, at = null;
        pins.forEach((l) => {
          if (!l.pt || (l.el.classList.contains('is-off') && !(+getComputedStyle(l.el).opacity > 0.01))) return;
          const r = l.pin.firstElementChild.getBoundingClientRect();
          x0 = Math.min(x0, r.left - s.left); y0 = Math.min(y0, r.top - s.top); x1 = Math.max(x1, r.right - s.left); y1 = Math.max(y1, r.bottom - s.top);
          at = l.pt;
        });
        x0 = Math.max(0, Math.floor(x0 - 2)); y0 = Math.max(0, Math.floor(y0 - 2)); x1 = Math.min(stageW, Math.ceil(x1 + 2)); y1 = Math.min(stageH, Math.ceil(y1 + 2));
        if (!at || x1 <= x0 || y1 <= y0) {
          if (drawn) {
            over.setScissorTest(false);
            over.clear();
            drawn = false;
          }
          return;
        }
        // плоскость: через острие, повёрнута к камере вокруг вертикали, на 3 м ближе к ней; рисуется то, что по сторону камеры
        const c = camera.position, nl = Math.hypot(c.x - at[0], c.z - at[2]) || 1, ux = (c.x - at[0]) / nl, uz = (c.z - at[2]) / nl;
        clip.normal.set(ux, 0, uz); clip.constant = -(ux * (at[0] + ux * 3) + uz * (at[2] + uz * 3));
        const { offsetX, offsetY } = camera.view;
        // Кадр перекрытия совпадает с этим прямоугольником основного кадра.
        // Узкий фрустум отсекает кварталы в стороне от указателя до их отрисовки.
        const left = Math.min(x0, stageW - patchW), top = Math.min(y0, stageH - patchH);
        const width = Math.min(x1 - x0, patchW - (x0 - left));
        const height = Math.min(y1 - y0, patchH - (y0 - top));
        if (width <= 0 || height <= 0) return;
        camera.setViewOffset(stageW, stageH, offsetX + left, offsetY + top, patchW, patchH);
        const dpr = over.getPixelRatio();
        uWash.uOrigin.value.set(left * dpr, (stageH - top - patchH) * dpr);
        over.setScissorTest(false);
        over.clear();
        over.setScissorTest(true);
        over.setScissor(x0 - left, patchH - (y0 - top) - height, width, height);
        draw();
        camera.setViewOffset(stageW, stageH, offsetX, offsetY, stageW, stageH);
        overEl.style.transform = 'translate(' + left + 'px, ' + top + 'px)';
        drawn = true;
      };
      over.fit = () => {
        const dpr = renderer.getPixelRatio();
        const unit = parseFloat(getComputedStyle(document.documentElement).fontSize);
        patchW = Math.min(stageW, Math.ceil(unit * 10));
        patchH = Math.min(stageH, Math.ceil(unit * 14));
        over.setPixelRatio(dpr);
        over.setSize(patchW, patchH);
        renderer.getDrawingBufferSize(uWash.uSize.value);
      };
      // Прогреваем именно слой перекрытия и его карту теней до появления указателя.
      warmOverlay = async () => {
        camera.layers.set(OCC);
        const compiling = over.compileAsync(scene, camera);
        camera.layers.set(0);
        await compiling;
        if (!enabled) return;
        const cull = [];
        scene.traverse(o => {
          if (o.frustumCulled) { o.frustumCulled = false; cull.push(o); }
        });
        const { offsetX, offsetY } = camera.view;
        camera.setViewOffset(stageW, stageH, offsetX + stageW / 2, offsetY + stageH / 2, patchW, patchH);
        over.setScissorTest(true);
        over.setScissor(0, 0, patchW, patchH);
        draw();
        camera.setViewOffset(stageW, stageH, offsetX, offsetY, stageW, stageH);
        cull.forEach(o => { o.frustumCulled = true; });
        over.setScissorTest(false);
        over.clear();
        const gl = over.getContext();
        const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!fence) return;
        gl.flush();
        const until = performance.now() + 1200;
        while (enabled && performance.now() < until && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
          await new Promise(resolve => setTimeout(resolve, 16));
        }
        gl.deleteSync(fence);
      };
    }

    const target = new T.Vector3();
    const orbit = { az: 0, el: 0, taz: 0, tel: 0 };
    function applyCamera() {
      const aspect = stageW / stageH;
      const far = Math.min(1.7, Math.max(1, Math.pow(1.78 / aspect, 0.8)));
      const az = T.MathUtils.degToRad(cam.az + orbit.az);
      const el = T.MathUtils.degToRad(Math.min(80, Math.max(8, cam.el + orbit.el)));
      const d = cam.d * far;
      target.set(cam.tx, cam.ty, cam.tz);
      camera.position.set(target.x + d * Math.sin(az) * Math.cos(el), target.y + d * Math.sin(el), target.z + d * Math.cos(az) * Math.cos(el));
      camera.aspect = aspect;
      camera.near = Math.max(5, d * 0.02);
      camera.far = d * 4 + 2500;
      camera.setViewOffset(stageW, stageH, -cam.sx * stageW, Math.max(cam.sy, cameraLift) * stageH, stageW, stageH);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      scene.fog.near = d * 0.95;
      scene.fog.far = d * 2.5;
    }

    const clamp01 = (x) => Math.min(1, Math.max(0, x));
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
    const readScroll = () => {
      if (fixedP != null) return fixedP;
      const r = root.getBoundingClientRect();
      return clamp01(-r.top / Math.max(1, r.height - stageH));
    };
    let shown = 0, active = -1, isFinal = false;
    let previousProgress = 0, lastProgressChange = -Infinity;
    function setStep(index) {
      if (index === active) return;
      active = index;
      steps.forEach((step, i) => step.classList.toggle('is-on', i === index));
      measureLayout();
    }

    // В конце полёта можно повернуть карту и вернуть ракурс маршрута.
    let drag = null;
    const endDrag = () => { drag = null; section.classList.remove('is-dragging'); };
    function showBack(visible) {
      if (backBtn.hidden === !visible) return;
      backBtn.hidden = !visible;
      if (compactLayout()) measureLayout();
    }
    function setFinal(on) {
      if (on === isFinal) return;
      isFinal = on;
      section.classList.toggle('is-final', on);
      if (!on) { orbit.taz = orbit.tel = 0; showBack(false); endDrag(); }
    }
    view.addEventListener('pointerdown', (event) => {
      if (!isFinal || capture || event.button !== 0) return;
      drag = { x: event.clientX, y: event.clientY, id: event.pointerId };
      view.setPointerCapture(event.pointerId);
      section.classList.add('is-dragging');
    });
    view.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      orbit.taz -= (event.clientX - drag.x) * 0.22;
      orbit.tel = Math.min(30, Math.max(-24, orbit.tel + (event.clientY - drag.y) * 0.12));
      drag.x = event.clientX;
      drag.y = event.clientY;
      if (Math.abs(orbit.taz) > 3 || Math.abs(orbit.tel) > 3) showBack(true);
      requestFrame();
    });
    view.addEventListener('lostpointercapture', endDrag);
    backBtn.addEventListener('click', () => {
      orbit.taz = orbit.tel = 0;
      if (document.activeElement === backBtn) arrivalTitle.focus({ preventScroll: true });
      showBack(false);
      requestFrame();
    });

    const start = performance.now();
    let enabled = false, inView = false, ready = false, warming;
    let last = start, loopId = 0, drawCount = 0;
    let pixelRatio = 0;
    function fit() {
      if (!enabled) return;
      const width = view.clientWidth || 1, height = view.clientHeight || 1;
      const ratio = Math.min(capture ? 2 : Math.min(1.5, 1536 / width), window.devicePixelRatio || 1);
      if (stageW !== width || stageH !== height || pixelRatio !== ratio) {
        stageW = width;
        stageH = height;
        pixelRatio = ratio;
        renderer.setPixelRatio(ratio);
        renderer.setSize(stageW, stageH, false);
        if (over) over.fit();
      }
      measure();
      measureLayout();
      requestFrame();
    }

    function frame(now) {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const progress = readScroll();
      if (progress !== previousProgress) {
        previousProgress = progress;
        lastProgressChange = now;
      }
      // Когда прокрутка остановилась, маркер больше не шагает на остатке плавного хода камеры.
      const scrollActivity = clamp01((lastProgressChange + 150 - now) / 100);
      shown = fixedP != null || Math.abs(shown - progress) < 0.00005 ? progress : damp(shown, progress, 6, dt);
      const state = camAt(shown);
      setFinal(state.final);
      setStep(state.stop);
      // Появление кнопки меняет высоту подписи. Камера плавно смещается к новому центру.
      cameraLift = compactLayout() && Math.abs(cameraLift - targetCameraLift) > 0.0001
        ? damp(cameraLift, targetCameraLift, 8, dt) : targetCameraLift;
      orbit.az = damp(orbit.az, orbit.taz, 5, dt);
      orbit.el = damp(orbit.el, orbit.tel, 5, dt);
      const packets = fixedP == null && shown < SPAN;
      uRoute.uMoving.value = Number(packets);
      uRoute.uTime.value = packets ? (now - start) / 1000 : 0;
      applyCamera();
      renderer.render(scene, camera);
      placeLabels(dt, scrollActivity);
      occlude();
      drawCount++;
      return packets || Math.abs(shown - progress) >= 0.00005 || cameraLift !== targetCameraLift
        || Math.abs(orbit.az - orbit.taz) > 0.01 || Math.abs(orbit.el - orbit.tel) > 0.01;
    }
    function cancelFrame() {
      if (loopId) cancelAnimationFrame(loopId);
      loopId = 0;
    }
    function requestFrame() {
      if (!enabled || !ready || !inView || loopId) return;
      last = performance.now();
      loopId = requestAnimationFrame(loop);
    }
    function loop(now) {
      loopId = 0;
      if (!enabled || !inView) return;
      try {
        // Оставляем композитору время на страницы между двумя проходами WebGL.
        if (fixedP == null && now - last < 20) {
          loopId = requestAnimationFrame(loop);
          return;
        }
        if (frame(now)) loopId = requestAnimationFrame(loop);
      } catch {
        fail();
      }
    }
    const resize = new ResizeObserver(fit);
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView) requestFrame();
      else cancelFrame();
    }, { rootMargin: '100px 0px' });

    function setEnabled(on) {
      if (enabled === on) return;
      enabled = on;
      if (!on) {
        cancelFrame();
        resize.disconnect();
        visibility.disconnect();
        inView = ready = false;
        setFinal(false);
        endDrag();
        section.classList.remove('is-ready');
        return;
      }
      fit();
      cameraLift = targetCameraLift;
      shown = previousProgress = readScroll();
      lastProgressChange = -Infinity;
      walkPrev = null;
      resize.observe(view);
      resize.observe(panel);
      visibility.observe(stage);
      document.fonts.ready.then(async () => {
        if (!enabled || ready) return;
        if (!warming) {
          camAt(shown);
          applyCamera();
          renderer.render(scene, camera);
          warming = warmOverlay().catch(() => {});
        }
        await warming;
        if (!enabled || ready) return;
        section.classList.add('is-ready');
        fit();
        frame(performance.now());
        ready = true;
        window.ScrollTrigger?.refresh();
        requestFrame();
      }).catch(fail);
    }

    // Данные для браузерной проверки полёта и совпадения метки с концом маршрута.
    window.__flyView = {
      info: () => ({ progress: shown, walk: cam.walk, active, isFinal, canvasOverlay: Boolean(over),
        length: RLEN, dataLength: RACC0.at(-1), passage: passRuns, camera: camera.position.toArray(),
        drawCount, stageSize: [stageW, stageH], pixelRatio, packets: Boolean(uRoute.uMoving.value) }),
      marker: () => {
        const point = routeAt(cam.walk);
        return {
          moving: !walkerEl.classList.contains('is-off'),
          arrived: !endEl.classList.contains('is-off'),
          point,
          screen: toScreen(point[0], 0, point[1]),
        };
      },
      route: () => RP.map(([x, z]) => toScreen(x, 0, z).slice(0, 2)),
    };
    function updatePalette() {
      readPalette();
      renderer.setClearColor(C.bg, 1);
      washColor.copy(C.bg).convertLinearToSRGB();
      updateTreeColors();
      requestFrame();
    }

    return { setEnabled, requestFrame, fit, updatePalette };
  }
})();
