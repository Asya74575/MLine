/* 3D-карта района офиса. Данные © участники OpenStreetMap. */
(() => {
  const script = document.currentScript;
  const root = document.querySelector('[data-fly]');
  if (!root) return;

  const view = root.querySelector('.fly__view');
  const canvas = root.querySelector('.fly__canvas');
  const labelsEl = root.querySelector('.fly__labels');
  const play = root.querySelector('.fly__play');
  const back = root.querySelector('.fly__back');
  const fullscreen = root.querySelector('.fly__fullscreen');
  const slot = root.parentElement;
  const dialog = slot.querySelector('.fly__dialog');
  const darkSources = root.querySelectorAll('[data-fly-still-dark]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const query = new URLSearchParams(location.search);
  const capture = query.get('flystill') === '1';
  const progressParam = parseFloat(query.get('flyp'));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const fixedProgress = Number.isFinite(progressParam) ? clamp(progressParam, 0, 1) : null;
  if (window.ML_CONTACTS?.entrance?.confirmed) delete root.dataset.todo;

  const nativeFullscreen = document.fullscreenEnabled && typeof root.requestFullscreen === 'function';
  const modalFullscreen = typeof dialog.showModal === 'function';
  fullscreen.hidden = capture || (!nativeFullscreen && !modalFullscreen);
  let fullscreenPending = false, expanded = false, pageScroll;

  function syncFullscreen() {
    const active = document.fullscreenElement === root || dialog.open === true;
    if (active === expanded) return;
    expanded = active;
    const label = active ? 'Свернуть карту' : 'Развернуть карту на весь экран';
    fullscreen.setAttribute('aria-label', label);
    fullscreen.setAttribute('aria-expanded', String(active));
    fullscreen.title = label;
    if (!active && pageScroll) {
      window.scrollTo({ ...pageScroll, behavior: 'instant' });
      pageScroll = undefined;
    }
    fullscreen.focus({ preventScroll: true });
  }

  fullscreen.addEventListener('click', async () => {
    if (fullscreenPending) return;
    fullscreenPending = true;
    try {
      if (dialog.open) {
        dialog.close();
        return;
      }
      if (document.fullscreenElement === root) {
        await document.exitFullscreen();
        return;
      }
      pageScroll = { top: window.scrollY, left: window.scrollX };
      if (nativeFullscreen) {
        try {
          await root.requestFullscreen({ navigationUI: 'hide' });
          syncFullscreen();
          return;
        } catch {
          // Если браузер ограничивает полноэкранный API, открываем карту поверх страницы.
        }
      }
      if (modalFullscreen) {
        dialog.showModal();
        dialog.append(root);
        syncFullscreen();
      }
    } catch {
      syncFullscreen();
    } finally {
      fullscreenPending = false;
    }
  });
  document.addEventListener('fullscreenchange', syncFullscreen);
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    slot.prepend(root);
    syncFullscreen();
  });

  let T, D, map, loading = false, unavailable = false;
  let darkTheme;
  function syncTheme() {
    const dark = document.documentElement.classList.contains('_dark-theme');
    if (dark === darkTheme) return;
    darkTheme = dark;
    darkSources.forEach(source => { source.media = dark ? source.dataset.flyStillDark : 'not all'; });
    map?.updatePalette();
  }
  new MutationObserver(syncTheme).observe(document.documentElement, {
    attributes: true, attributeFilter: ['class'],
  });
  syncTheme();

  const version = new URL(script.src).search;
  function load(path, ready) {
    return new Promise((resolve, reject) => {
      if (ready()) { resolve(); return; }
      const asset = document.createElement('script');
      asset.src = new URL(path + version, script.src).href;
      const timer = setTimeout(() => { asset.remove(); reject(); }, 6000);
      asset.onload = () => { clearTimeout(timer); ready() ? resolve() : reject(); };
      asset.onerror = () => { clearTimeout(timer); reject(); };
      document.head.appendChild(asset);
    });
  }

  function fail() {
    unavailable = true;
    syncMode();
  }

  // Данные карты и движок загружаются при приближении к блоку.
  const approach = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting || motion.matches || loading || unavailable) return;
    approach.disconnect();
    loading = true;
    try {
      const context = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
      if (!context) { fail(); return; }
      await Promise.all([
        load('../../libs/three/three-map.js', () => window.THREE_MAP),
        load('map-data.js', () => window.ML_ROUTE_MAP),
      ]);
      if (unavailable) return;
      T = window.THREE_MAP;
      D = window.ML_ROUTE_MAP;
      const plural = new Intl.PluralRules('ru');
      const units = { one: 'минута', few: 'минуты', many: 'минут' };
      document.querySelectorAll('[data-route-time="metro"]').forEach(el => {
        el.textContent = D.walkMinutes + ' ' + units[plural.select(D.walkMinutes)];
      });
      map = build(context);
    } catch (error) {
      if (capture) console.error(error);
      fail();
    } finally {
      loading = false;
      syncMode();
    }
  }, { rootMargin: '100% 0px' });

  function syncMode() {
    const live = Boolean(map) && !motion.matches && !unavailable;
    root.classList.toggle('is-live', live);
    root.classList.toggle('is-still-capture', live && capture);
    play.hidden = !live || fixedProgress !== null || capture;
    map?.setEnabled(live);
    if (!map && !motion.matches && !loading && !unavailable) approach.observe(root);
    else approach.disconnect();
  }
  motion.addEventListener('change', syncMode);
  canvas.addEventListener('webglcontextlost', fail);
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
      centerGlass: color('center-glass'), mallRoof: color('mall-roof'), mallWall: color('mall-wall'),
      mallPanels: color('mall-panels'),
      office: color('office'), officeEdge: color('office-edge'), tree: color('tree'), tree2: color('tree-2'),
      route: color('route'), routeCase: color('route-case'),
    };
    function readPalette() {
      const palette = getComputedStyle(document.documentElement);
      for (const [name, value] of colors) value.set(palette.getPropertyValue('--map-' + name).trim());
    }
    readPalette();
    const [mallStart, mallEnd] = D.mall.axis;
    const mallDX = mallEnd[0] - mallStart[0], mallDZ = mallEnd[1] - mallStart[1];
    const mallLength = Math.hypot(mallDX, mallDZ);
    const alongMallX = mallDX / mallLength, alongMallZ = mallDZ / mallLength;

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
    // На стыках ленты расстояние вдоль маршрута считается по направлению пути.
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
    function wallCoordinates(geo, mall = false) {
      const positions = geo.getAttribute('position');
      const normals = geo.getAttribute('normal');
      const uv = new Float32Array(positions.count * 4);
      for (const { start, count, materialIndex } of geo.groups) {
        if (materialIndex !== 1) continue;
        for (let i = start; i < start + count; i += 6) {
          const x = positions.getX(i), z = positions.getZ(i);
          const dx = positions.getX(i + 1) - x, dz = positions.getZ(i + 1) - z;
          const length = Math.hypot(dx, dz);
          if (length < 0.01) continue;
          const frontage = mall && normals.getX(i) * alongMallZ - normals.getZ(i) * alongMallX > 0.65;
          for (let v = i; v < i + 6; v++) {
            const vx = positions.getX(v), vz = positions.getZ(v);
            const along = mall ? (vx - mallStart[0]) * alongMallX + (vz - mallStart[1]) * alongMallZ
              : ((vx - x) * dx + (vz - z) * dz) / length;
            uv.set([along, positions.getY(v), length, frontage ? 2 : 1], v * 4);
          }
        }
      }
      geo.setAttribute('aFacade', new T.BufferAttribute(uv, 4));
    }

    const facadeStyles = { windows: 0, office: 1, strips: 2, curtain: 3, mall: 4, center: 5 };
    function facadeMaterial(building, wallColor, edgeColor, flatShading = false) {
      const material = mapMaterial(T.MeshLambertMaterial, wallColor, { flatShading });
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, {
          uStory: { value: building.h / building.levels },
          uFacadeStyle: { value: facadeStyles[building.facade] },
          uGlass: { value: building.facade === 'center' ? C.centerGlass : C.glass },
          uGlassEdge: { value: C.glassEdge },
          uFacadeEdge: { value: edgeColor },
          uMallWall: { value: C.mallWall },
          uMallPanels: { value: C.mallPanels },
        });
        shader.vertexShader = 'attribute vec4 aFacade;\nvarying vec4 vFacade;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\nvFacade = aFacade;'
        );
        shader.fragmentShader = `varying vec4 vFacade;
          uniform vec3 uGlass, uGlassEdge, uFacadeEdge, uMallWall, uMallPanels;
          uniform float uStory, uFacadeStyle;
        ` + shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          if (vFacade.w > 0.5 && uFacadeStyle > 3.5 && uFacadeStyle < 4.5) {
            float level = vFacade.y / (uStory * 3.0);
            float rib = smoothstep(0.39, 0.49, abs(fract(vFacade.x / 2.8) - 0.5));
            float entry = (1.0 - smoothstep(0.20, 0.24, level)) * (1.0 - 0.56 * rib);
            vec3 wall = mix(uMallWall, uGlassEdge, entry);
            if (vFacade.w > 1.5) {
              // Волнистые панели и светлый пояс главного фасада по фото.
              float wave = 0.48 + 0.14 * cos(vFacade.x * 0.081);
              float panel = smoothstep(wave, wave + 0.035, level) * (1.0 - smoothstep(0.90, 0.94, level));
              float belt = 1.0 - smoothstep(0.024, 0.055, abs(level - wave + 0.035));
              wall = mix(wall, uMallPanels, panel * (0.94 - rib * 0.18));
              wall = mix(wall, diffuseColor.rgb, belt * 0.85);
            }
            diffuseColor.rgb = wall;
          } else if (vFacade.w > 0.5) {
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
            if (uFacadeStyle > 4.5) {
              float level = row / 11.0;
              float belt = 1.0 - smoothstep(0.018, 0.045, min(abs(level - 0.15), abs(level - 0.72)));
              diffuseColor.rgb = mix(mix(diffuseColor.rgb, glass, 0.50), uFacadeEdge, belt * 0.9);
            }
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
      const mall = building.facade === 'mall';
      wallCoordinates(geo, mall);
      const roofColor = mall ? C.mallRoof : office ? C.office : C.bld;
      const material = facadeMaterial(building, roofColor, office ? C.officeEdge : C.bldEdge);
      if (building.osmId === D.office.osmId || building.osmId === 732634117) {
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
    D.buildingParts.forEach((part) => {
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

    // Надстройки и световой фонарь приближены по виду крыши на панораме.
    const roofStructures = [
      { along: 0.22, across: 5, size: [55, 3.3, 18] },
      { along: 0.48, across: -6, size: [23, 4.1, 17], glazed: true },
      { along: 0.70, across: 7, size: [40, 2.9, 15] },
      { along: 0.87, across: 2, size: [29, 2.5, 14] },
    ];
    for (const { along, across, size: [w, h, depth], glazed } of roofStructures) {
      const geo = glazed
        ? new T.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(w / 2, h, depth / 2)
        : new T.BoxGeometry(w, h, depth);
      const x = mallStart[0] + mallDX * along + alongMallZ * across;
      const z = mallStart[1] + mallDZ * along - alongMallX * across;
      geo.rotateY(-Math.atan2(mallDZ, mallDX));
      geo.translate(x, D.mall.h + (glazed ? 0 : h / 2), z);
      addVolume(geo, mapMaterial(T.MeshLambertMaterial, glazed ? C.glass : C.bld), {
        geometry: new T.EdgesGeometry(geo, 30), material: ordinaryEdge,
      });
    }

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
    const [doorX, doorZ] = D.entrance.point;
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
    const RP = []; for (let i = 0; i < D.route.length; i += 2) RP.push([D.route[i], D.route[i + 1]]);
    const RACC = accOf(RP);
    const RLEN = RACC[RACC.length - 1];
    const routeAt = (w, out) => lineAt(RP, RACC, w * RLEN, out);
    const routeGeo = (w, y) => { const pos = [], al = []; ribbon(RP.flat(), w, y, pos, al); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aAlong', new T.Float32BufferAttribute(al, 1)); return g; };
    const routeMat = (color, passOnly) => {
      const m = mapMaterial(T.MeshBasicMaterial, color, {
        depthTest: !passOnly, depthWrite: false, transparent: true, side: T.DoubleSide,
        fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      });
      if (!passOnly) return m;
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uPass = { value: [0, 1, 2, 3].map(k => new T.Vector2(...(passRuns[k] || [-1, -1]))) };
        sh.vertexShader = 'attribute float aAlong;\nvarying float vAlong;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = aAlong;');
        sh.fragmentShader = 'uniform vec2 uPass[4];\nvarying float vAlong;\n' + sh.fragmentShader.replace('#include <color_fragment>',
          `#include <color_fragment>
          bool inPassage = false;
          for (int k = 0; k < 4; k++) inPassage = inPassage || (vAlong >= uPass[k].x && vAlong <= uPass[k].y);
          if (!inPassage) discard;`);
      };
      return m;
    };
    // Дома закрывают ленту. Видимой поверх дома остаётся только линия вдоль прохода.
    const rCase = routeGeo(10, 0.6), rLine = routeGeo(4.5, 0.8);
    // Отрезки пути внутри контура дома (passRuns) — те же кайма и линия без проверки глубины: дорога не обрывается под зданием
    const routeMeshes = [[rCase, C.routeCase, 10, false], [rLine, C.route, 11, false]];
    if (passRuns.length) routeMeshes.push([rCase, C.routeCase, 13, true], [rLine, C.route, 14, true]);
    routeMeshes.forEach(([geo, color, order, passOnly]) => {
      const mesh = new T.Mesh(geo, routeMat(color, passOnly));
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      scene.add(mesh);
    });

    // Указатель здания стоит на крыше южной башни, к которой ведёт путь.
    const tower = D.buildingParts.find(part => part.osmId === D.office.towerId);
    const roof = extrude(tower.p, [], tower.h);
    const roofPosition = roof.getAttribute('position');
    let towerPoint, bestTriangle = 0;
    for (let i = 0; i < roofPosition.count; i += 3) {
      if ([i, i + 1, i + 2].some(j => Math.abs(roofPosition.getY(j) - tower.h) > 0.01)) continue;
      const ax = roofPosition.getX(i), az = roofPosition.getZ(i);
      const bx = roofPosition.getX(i + 1), bz = roofPosition.getZ(i + 1);
      const cx = roofPosition.getX(i + 2), cz = roofPosition.getZ(i + 2);
      const area = Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax));
      if (area <= bestTriangle) continue;
      bestTriangle = area;
      towerPoint = [(ax + bx + cx) / 3, tower.h, (az + bz + cz) / 3];
    }
    roof.dispose();

    const createLabel = (classes, markup) => {
      const label = document.createElement('div');
      label.className = 'fl ' + classes;
      label.innerHTML = markup;
      labelsEl.appendChild(label);
      return label;
    };
    const METRO = '<svg class="fl__m" viewBox="-16 -16 32 32" width="32" height="32" role="img" aria-label="Метро"><circle r="15" fill="#fff" stroke="#E31E25" stroke-width="2"/><path d="M-11.2-4.5H-3L0-1.4 2.9-4.5H11.2V4.5H3.1L0 7.7-3.2 4.5H-11.2Z" fill="#E31E25"/></svg>';
    const metro = createLabel('fl--metro', METRO);
    const metroName = createLabel('fl__plate fl--metro-name', 'Метро «Восток»');
    const mallLabel = createLabel('fl--mall', '<span class="fl__plate">Dana Mall</span>');
    const office = createLabel('fl--office', '<span class="fl__plate"><img src="img/logo/logo-medialine.svg" alt="" draggable="false">Медиа Лайн</span>');
    const library = createLabel('fl--place', '<span class="fl__plate">Национальная библиотека</span>');
    const walker = createLabel('fl--walker', '<img src="img/contacts/route-ml-team.png" alt="" draggable="false">');
    const point3D = ([x, z]) => [x, 0, z];
    const mallRoofAt = fraction => [
      mallStart[0] + mallDX * fraction, D.mall.h, mallStart[1] + mallDZ * fraction,
    ];
    const mallLabelNear = mallRoofAt(0.18);
    const mallLabelPoints = [0.31, 0.38, 0.24].map(mallRoofAt).concat([mallLabelNear], [0.11, 0.44, 0.07].map(mallRoofAt));
    const compactMallPoints = [mallLabelNear, ...mallLabelPoints, ...[0.50, 0.58, 0.66].map(mallRoofAt)];
    const libraryPoint = [lc[0], L.h, lc[1]];
    const streets = D.streetLabels.map(({ name, paths }) => {
      const el = createLabel('fl--street', '');
      el.textContent = name;
      const anchors = paths.flatMap(path => {
        const acc = accOf(path);
        const length = acc.at(-1);
        return [0.5, 0.3, 0.7, 0.15, 0.85].map(fraction => [0, -20, 20].map(offset =>
          point3D(lineAt(path, acc, length * fraction + offset))
        ));
      });
      return { el, anchors };
    });

    // Камера подбирает общий план под фактическую форму блока.
    const focus = [
      ...RP.map(point3D), towerPoint, libraryPoint, [lc[0], styH, lc[1] + 35],
      mallRoofAt(0.43),
      ...streets.map(street => street.anchors[0][0]),
    ];
    const target = new T.Vector3(-102, 3, -155);
    const projected = new T.Vector3();
    let width = 1, height = 1, ratio = 0;
    let azimuth = 0, elevation = 0;
    function screen(point) {
      projected.fromArray(point).project(camera);
      return [(projected.x + 1) * width / 2, (1 - projected.y) * height / 2];
    }

    function applyCamera() {
      const az = T.MathUtils.degToRad(-39 + azimuth);
      const el = T.MathUtils.degToRad(54 + elevation);
      const direction = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      camera.aspect = width / height;
      camera.clearViewOffset();
      let distance = 850;
      let midX, midY;
      // В расчёте оставляем место для подписей и компактных кнопок.
      const marginX = Math.min(72, width * 0.19), marginTop = 55, marginBottom = 54;
      const availableWidth = Math.max(1, width - 2 * marginX);
      const availableHeight = Math.max(1, height - marginTop - marginBottom);
      for (let i = 0; i < 6; i++) {
        camera.position.copy(target).addScaledVector(direction, distance);
        camera.lookAt(target);
        camera.updateMatrixWorld();
        const points = focus.map(screen);
        const left = Math.min(...points.map(point => point[0]));
        const right = Math.max(...points.map(point => point[0]));
        const top = Math.min(...points.map(point => point[1]));
        const bottom = Math.max(...points.map(point => point[1]));
        midX = (left + right) / 2;
        midY = (top + bottom) / 2;
        const scale = Math.max((right - left) / availableWidth, (bottom - top) / availableHeight);
        if (Math.abs(scale - 1) < 0.01 || i === 5) break;
        distance *= clamp(scale, 0.7, 1.8);
      }
      camera.setViewOffset(width, height, midX - width / 2,
        midY - (marginTop + availableHeight / 2), width, height);
      scene.fog.near = distance + 130;
      scene.fog.far = distance + 1000;
    }

    const ray = new T.Raycaster(), rayDirection = new T.Vector3();
    const occluders = scene.children.filter(object =>
      object.isMesh && object.castShadow && !object.isInstancedMesh && !object.userData.pass);
    function visibleFromCamera(point, tolerance) {
      rayDirection.fromArray(point).sub(camera.position);
      ray.far = Math.max(0, rayDirection.length() - tolerance);
      ray.set(camera.position, rayDirection.normalize());
      return ray.intersectObjects(occluders, false).length === 0;
    }

    function positionLabels() {
      const bounds = root.getBoundingClientRect();
      const taken = [...root.querySelectorAll('.fly__fullscreen, .fly__controls button, .fly__osm')]
        .filter(control => control.offsetWidth > 0)
        .map(control => {
          const box = control.getBoundingClientRect();
          const left = box.left - bounds.left, right = box.right - bounds.left;
          const top = box.top - bounds.top, bottom = box.bottom - bounds.top;
          return { corners: [[left, top], [right, top], [right, bottom], [left, bottom]], axes: [[1, 0], [0, 1]] };
        });
      const padding = width < 500 ? 2 : 4;

      // Для наклонных подписей сравниваем углы самих плашек.
      function overlaps(a, b) {
        return [...a.axes, ...b.axes].every(([ux, uy]) => {
          const project = ([x, y]) => x * ux + y * uy;
          const p = a.corners.map(project), q = b.corners.map(project);
          return Math.min(...p) < Math.max(...q) && Math.min(...q) < Math.max(...p);
        });
      }

      function place(el, x, y, angle = 0) {
        const w = el.offsetWidth, h = el.offsetHeight;
        const c = Math.cos(angle), s = Math.sin(angle), halfW = w / 2 + padding, halfH = h / 2 + padding;
        const corners = [[-halfW, -halfH], [halfW, -halfH], [halfW, halfH], [-halfW, halfH]]
          .map(([dx, dy]) => [x + c * dx - s * dy, y + s * dx + c * dy]);
        const rect = { corners, axes: [[c, s], [-s, c]] };
        if (corners.some(([px, py]) => px < 6 || py < 6 || px > width - 6 || py > height - 6)
          || taken.some(previous => overlaps(rect, previous))) return false;
        el.style.transform = 'translate(' + (x - w / 2) + 'px,' + (y - h / 2) + 'px) rotate(' + angle + 'rad)';
        taken.push(rect);
        return true;
      }

      const [officeX, officeY] = screen(towerPoint);
      const officeHalf = office.offsetWidth / 2;
      const officeCenter = clamp(officeX, officeHalf + 11, width - officeHalf - 11);
      office.style.setProperty('--fly-arrow-x', (officeX - officeCenter + officeHalf) + 'px');
      office.classList.toggle('is-off', !place(office, officeCenter, officeY - office.offsetHeight / 2));
      const [metroX, metroY] = screen(point3D(D.metro));
      const metroVisible = place(metro, metroX, metroY);
      metro.classList.toggle('is-off', !metroVisible);
      const metroGap = 2 * padding + 2;
      const metroNameHalf = metroName.offsetWidth / 2;
      const metroNameX = metroX - metro.offsetWidth / 2 - metroGap - metroNameHalf;
      const metroNameInset = metroNameHalf + padding + 7;
      const metroNameNearLeft = clamp(metroNameX, metroNameInset, width - metroNameInset);
      const metroNameDy = (metro.offsetHeight + metroName.offsetHeight) / 2 + metroGap;
      // У левого края поднимаем или опускаем плашку, сохраняя знак на точке маршрута.
      const metroNameVisible = metroVisible && (
        place(metroName, metroNameX, metroY)
        || place(metroName, metroNameNearLeft, metroY + metroNameDy)
        || place(metroName, metroNameNearLeft, metroY - metroNameDy)
      );
      metroName.classList.toggle('is-off', !metroNameVisible);
      const compact = width < 340;
      const mallVisible = (compact ? compactMallPoints : mallLabelPoints).some(point => {
        const [x, y] = screen(point);
        return [-5, -17, 7].some(offset => place(mallLabel, x, y + offset));
      });
      mallLabel.classList.toggle('is-off', !mallVisible);

      // Название улицы Петра Мстиславца привязано к узкому промежутку между ориентирами.
      const streetOrder = compact ? [streets[2], streets[0], streets[1]] : streets;
      for (const { el, anchors } of streetOrder) {
        const probes = anchors.map(([point, from, to]) => {
          const [x, y] = screen(point);
          const [ax, ay] = screen(from), [bx, by] = screen(to);
          let angle = Math.atan2(by - ay, bx - ax);
          if (angle > Math.PI / 2) angle -= Math.PI;
          if (angle < -Math.PI / 2) angle += Math.PI;
          return { x, y, angle };
        });
        const on = probes.some(({ x, y, angle }) => place(el, x, y, angle))
          || probes.some(({ x, y }) => place(el, x, y))
          || (compact && probes.some(({ x, y }) => [-17, 17].some(offset => place(el, x, y + offset))));
        el.classList.toggle('is-off', !on);
      }
      const [libX, libY] = screen(libraryPoint);
      const libraryInset = library.offsetWidth / 2 + 11;
      const libraryX = clamp(libX, libraryInset, width - libraryInset);
      const libraryVisible = [[0, -7], [0, 15], [12, -7], [-12, -7], [0, -24]]
        .some(([dx, dy]) => place(library, libraryX + dx, libY + dy));
      library.classList.toggle('is-off', !libraryVisible);
    }

    function positionWalker() {
      if (!markerShown) {
        walker.classList.add('is-off');
        return;
      }
      const point = point3D(routeAt(shown));
      const [x, y] = screen(point);
      walker.style.transform = 'translate(' + (x - walker.offsetWidth / 2) + 'px,' + (y - walker.offsetHeight) + 'px)';
      const atStop = shown === 0 || (1 - shown) * RLEN < 6;
      walker.classList.toggle('is-off', !atStop && !visibleFromCamera([point[0], 3, point[2]], 2));
    }

    let enabled = false, visible = false, needsFit = true, needsRender = true;
    let frameId = 0, shown = fixedProgress ?? 0, drag, travel;
    let markerShown = fixedProgress !== null, routeActive = false, lastScrollY = window.scrollY;
    const duration = 8500;
    function requestFrame() {
      if (enabled && !frameId) frameId = requestAnimationFrame(draw);
    }
    function advanceTravel(now) {
      const elapsed = clamp(now - travel.updatedAt, 0, 40);
      travel.updatedAt = now;
      if (travel.byScroll) {
        const remaining = travel.to - shown;
        const maxStep = elapsed * 0.0014;
        const step = remaining * (1 - Math.exp(-elapsed / 85));
        shown += clamp(step, -maxStep, maxStep);
        if (Math.abs(travel.to - shown) > 0.00015) return;
      } else {
        travel.elapsed += elapsed;
        const progress = Math.min(travel.elapsed / travel.duration, 1);
        const eased = progress * progress * (3 - 2 * progress);
        shown = travel.from + (travel.to - travel.from) * eased;
        if (progress < 1) return;
      }
      shown = travel.to;
      travel = undefined;
    }
    function draw(now) {
      frameId = 0;
      if (!enabled) return;
      try {
        if (needsFit) {
          applyCamera();
          positionLabels();
          needsFit = false;
          needsRender = true;
        }
        if (travel && visible) advanceTravel(now);
        // Пока маркер идёт, неподвижная 3D-сцена остаётся на холсте.
        if (needsRender) {
          renderer.render(scene, camera);
          needsRender = false;
        }
        positionWalker();
        root.classList.add('is-ready');
        if (travel && visible) requestFrame();
      } catch (error) {
        if (capture) console.error(error);
        fail();
      }
    }
    function fit() {
      if (!enabled) return;
      const nextWidth = view.clientWidth, nextHeight = view.clientHeight;
      const nextRatio = Math.min(capture ? 2 : 1.5, devicePixelRatio || 1, 1800 / Math.max(nextWidth, 1) * (capture ? 2 : 1));
      if (!nextWidth || !nextHeight || (width === nextWidth && height === nextHeight && ratio === nextRatio)) return;
      width = nextWidth;
      height = nextHeight;
      ratio = nextRatio;
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      needsFit = true;
      requestFrame();
    }
    function stop() {
      routeActive = false;
      travel = undefined;
      play.textContent = 'Показать путь';
    }
    play.addEventListener('click', () => {
      if (routeActive) {
        stop();
        return;
      }
      routeActive = true;
      markerShown = true;
      play.textContent = 'Остановить';
      if (shown < 1) {
        travel = {
          from: shown, to: 1, elapsed: 0, updatedAt: performance.now(),
          duration: Math.max(100, (1 - shown) * duration),
        };
      }
      requestFrame();
    });

    function followScroll(delta) {
      if (!enabled || !visible || !routeActive || !delta) return;
      const previous = travel?.byScroll ? travel.to : shown;
      const to = clamp(previous + delta / clamp(height * 0.8, 240, 520), 0, 1);
      if (previous === to) return;
      // Прокрутка меняет цель, а маркер догоняет её из текущей точки.
      if (travel?.byScroll) travel.to = to;
      else travel = { to, updatedAt: performance.now(), byScroll: true };
      requestFrame();
    }
    window.addEventListener('scroll', () => {
      const delta = window.scrollY - lastScrollY;
      lastScrollY = window.scrollY;
      if (!expanded && !fullscreenPending) followScroll(delta);
    }, { passive: true });
    root.addEventListener('wheel', event => {
      if (expanded && !event.ctrlKey) {
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
        followScroll(event.deltaY * unit);
      }
    }, { passive: true });

    function rotate(dx, dy) {
      const nextAzimuth = clamp(azimuth + dx, -90, 90);
      const nextElevation = clamp(elevation + dy, -12, 21);
      if (nextAzimuth === azimuth && nextElevation === elevation) return;
      azimuth = nextAzimuth;
      elevation = nextElevation;
      back.hidden = azimuth === 0 && elevation === 0;
      needsFit = true;
      requestFrame();
    }
    function resetView() {
      if (document.activeElement === back) view.focus({ preventScroll: true });
      rotate(-azimuth, -elevation);
    }
    back.addEventListener('click', resetView);
    view.addEventListener('keydown', event => {
      const offsets = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] };
      if (offsets[event.key]) rotate(...offsets[event.key]);
      else if (event.key === 'Home') resetView();
      else return;
      event.preventDefault();
    });
    view.addEventListener('pointerdown', event => {
      if (!enabled || capture || event.button !== 0 || !event.isPrimary) return;
      view.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, y: event.clientY, id: event.pointerId };
      root.classList.add('is-dragging');
    });
    view.addEventListener('pointermove', event => {
      if (event.pointerId !== drag?.id) return;
      rotate((drag.x - event.clientX) * 0.23, (event.clientY - drag.y) * 0.16);
      drag.x = event.clientX;
      drag.y = event.clientY;
    });
    view.addEventListener('lostpointercapture', () => {
      drag = null;
      root.classList.remove('is-dragging');
    });

    const resize = new ResizeObserver(fit);
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && travel) {
        travel.updatedAt = performance.now();
        requestFrame();
      }
    });
    function setEnabled(on) {
      if (enabled === on) return;
      enabled = on;
      if (on) {
        resize.observe(view);
        visibility.observe(view);
        fit();
        const refreshLabels = () => {
          needsFit = true;
          requestFrame();
        };
        document.fonts.ready.then(refreshLabels);
        office.querySelector('img').decode().then(refreshLabels, refreshLabels);
      } else {
        stop();
        cancelAnimationFrame(frameId);
        frameId = 0;
        resize.disconnect();
        visibility.disconnect();
        if (drag && view.hasPointerCapture(drag.id)) view.releasePointerCapture(drag.id);
        resetView();
        root.classList.remove('is-ready');
      }
    }

    window.__flyView = {
      info: () => ({ progress: shown, playing: Boolean(travel), camera: camera.position.toArray(), stageSize: [width, height], pixelRatio: ratio }),
      marker: () => ({ point: routeAt(shown), visible: !walker.classList.contains('is-off') }),
      office: () => ({ osmId: tower.osmId, point: towerPoint.slice(), screen: screen(towerPoint) }),
      route: () => RP.map(point => screen(point3D(point))),
    };
    function updatePalette() {
      readPalette();
      renderer.setClearColor(C.bg, 1);
      updateTreeColors();
      needsRender = true;
      requestFrame();
    }
    return { setEnabled, updatePalette };
  }
})();
