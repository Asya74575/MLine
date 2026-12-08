function initContactsMessengers() {
  for (const link of document.querySelectorAll('[data-contacts-messenger]')) {
    const channel = link.dataset.contactsMessenger;
    const address = window.ML_CONTACTS?.[channel];
    if (address) {
      link.href = address;
      link.removeAttribute('aria-disabled');
      link.removeAttribute('tabindex');
      delete link.dataset.todo;
    } else {
      link.href = '#';
      link.dataset.todo = channel;
      link.addEventListener('click', (event) => event.preventDefault());
    }
  }
}

function initContactsStatus() {
  const status = document.querySelector('[data-contacts-status]');
  if (!status) return;

  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Minsk',
    weekday: 'short',
    hour: '2-digit',
    hourCycle: 'h23',
  });

  function updateStatus() {
    const parts = clock.formatToParts(new Date());
    const weekday = parts.find((part) => part.type === 'weekday').value;
    const hour = Number(parts.find((part) => part.type === 'hour').value);
    const isOpen = weekday !== 'Sat' && weekday !== 'Sun' && hour >= 9 && hour < 18;
    const message = isOpen ? 'Сейчас открыто' : 'Сейчас закрыто';

    status.classList.toggle('is-open', isOpen);
    if (status.textContent !== message) status.textContent = message;
    status.hidden = false;
  }

  updateStatus();
  // Первое обновление совпадает с началом следующей минуты.
  window.setTimeout(() => {
    updateStatus();
    window.setInterval(updateStatus, 60_000);
  }, 60_000 - (Date.now() % 60_000));
}

function initContactsKeyboard() {
  // Общие блоки копируются с главной. Добавляем подписи к их иконкам в браузере.
  document.querySelector('.header__social-link')?.setAttribute('aria-label', 'Telegram');
  for (const icon of document.querySelectorAll('.header a svg, .header button svg, .footer a svg, .footer button svg')) {
    icon.setAttribute('aria-hidden', 'true');
  }
}

function initVisitLightbox(gallery) {
  const vbox = window.vBox;
  if (!vbox) return;

  const photos = Array.from(gallery.querySelectorAll('[data-vbox]'));
  const captions = new Map(photos.map((photo) => [photo.href, photo.querySelector('img').alt]));
  let opener;
  let overlay;

  const settings = {
    ...vbox.settings,
    titleattr: 'data-title',
    overlayColor: 'rgba(0, 0, 0, 0.9)',
    titlePosition: 'bottom',
    titleStyle: 'pill',
    onPreOpen(photo) {
      if (vbox.settings.onPreOpen(photo) === false) return false;
      opener = photo;
      // Vbox добавляет диалог синхронно после onPreOpen.
      queueMicrotask(() => {
        overlay = document.querySelector('.vbox-overlay');
        overlay.dataset.contactsLightbox = '';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', 'Фотографии ориентиров');
        overlay.querySelector('.vbox-title').setAttribute('aria-live', 'polite');

        const controls = [
          ['.vbox-close', 'Закрыть фото'],
          ['.vbox-prev', 'Предыдущее фото'],
          ['.vbox-next', 'Следующее фото'],
        ].map(([selector, label]) => {
          const control = overlay.querySelector(selector);
          control.tabIndex = 0;
          control.setAttribute('role', 'button');
          control.setAttribute('aria-label', label);
          control.querySelector('svg')?.setAttribute('aria-hidden', 'true');
          return control;
        });

        const [close] = controls;
        overlay.addEventListener('keydown', (event) => {
          if (event.key === 'Tab') {
            const visible = controls.filter((control) => control.getClientRects().length);
            const current = visible.indexOf(document.activeElement);
            const next = current + (event.shiftKey ? -1 : 1);
            event.preventDefault();
            visible[(next + visible.length) % visible.length].focus();
          } else if (controls.includes(event.target) && ['Enter', ' '].includes(event.key)) {
            event.preventDefault();
            event.target.click();
          }
        });
        close.focus();
      });
    },
    onContentLoaded(content) {
      vbox.settings.onContentLoaded(content);
      for (const photo of overlay?.querySelectorAll('.vbox-child img') ?? []) {
        photo.alt = captions.get(photo.src) ?? '';
      }
    },
    onNavComplete() {
      if (!overlay?.contains(document.activeElement)) overlay?.querySelector('.vbox-close').focus();
    },
    onPreClose() {
      if (vbox.settings.onPreClose() === false) return false;
      opener.focus({ preventScroll: true });
      if (overlay) overlay.inert = true;
      overlay = null;
    },
  };
  for (const photo of photos) photo.settings = settings;
}

function initVisitSwiper() {
  const gallery = document.querySelector('[data-visit-gallery]');
  if (!gallery) return;

  initVisitLightbox(gallery);
  if (!window.Swiper) return;

  const slideGap = () => parseFloat(getComputedStyle(document.documentElement).fontSize) * 2;
  const phone = window.matchMedia('(max-width: 600px)');
  const slidesPerView = () => phone.matches ? 1.01 : 3;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const swiper = new window.Swiper(gallery.querySelector('.swiper'), {
    slidesPerView: slidesPerView(),
    speed: motion.matches ? 0 : 800,
    watchOverflow: true,
    spaceBetween: slideGap(),
    navigation: {
      prevEl: gallery.querySelector('[data-visit-prev]'),
      nextEl: gallery.querySelector('[data-visit-next]'),
    },
  });

  window.addEventListener('resize', () => {
    const gap = slideGap();
    const slides = slidesPerView();
    if (gap === swiper.params.spaceBetween && slides === swiper.params.slidesPerView) return;
    swiper.params.spaceBetween = gap;
    swiper.params.slidesPerView = slides;
    swiper.update();
  });
  motion.addEventListener('change', () => {
    swiper.params.speed = motion.matches ? 0 : 800;
  });
}

const visitMapCustomization = [
  { stylers: [{ saturation: -1 }] },
  { tags: { any: ['water', 'building'] }, elements: 'geometry.fill', stylers: [{ color: '#D9D9DE' }] },
  { tags: { any: ['road', 'vegetation', 'park'] }, elements: 'geometry.fill', stylers: [{ color: '#F2F2F5' }] },
  { elements: 'label.text.fill', stylers: [{ color: '#696979' }] },
];

function initYandexMap() {
  const block = document.querySelector('[data-visit-map]');
  if (!block) return;

  const config = window.ML_CONTACTS;
  const surface = block.querySelector('[data-visit-map-surface]');
  const view = block.querySelector('[data-visit-map-view]');
  const fallback = block.querySelector('[data-visit-map-fallback]');
  const status = block.querySelector('[data-visit-map-status]');
  const external = block.querySelector('[data-visit-map-external]');
  const hasCoordinates = (point) => Number.isFinite(point?.lat) && Number.isFinite(point?.lon)
    && Math.abs(point.lat) <= 90 && Math.abs(point.lon) <= 180 && (point.lat !== 0 || point.lon !== 0);

  if (config?.ymapsKey) delete view.dataset.todo;
  if (!hasCoordinates(config?.office)) return;

  const { lat, lon } = config.office;
  external.href = `https://yandex.by/maps/?pt=${lon},${lat}&z=17&l=map`;
  status.textContent = 'Карта загружается';

  function showMap(element) {
    element.inert = false;
    element.removeAttribute('aria-hidden');
    fallback.hidden = true;
  }

  function loadWidget() {
    const url = new URL('https://yandex.by/map-widget/v1/');
    const point = `${lon},${lat}`;
    url.search = new URLSearchParams({ ll: point, pt: point, z: '16', l: 'map', lang: 'ru_RU', scroll: 'false' });
    const frame = document.createElement('iframe');
    frame.className = 'contacts-visit__map-widget';
    frame.title = 'Яндекс.Карта · офис на улице Петра Мстиславца, 10';
    frame.inert = true;
    frame.setAttribute('aria-hidden', 'true');

    function showFallback() {
      window.clearTimeout(timer);
      status.textContent = 'Карта не загрузилась';
    }

    const timer = window.setTimeout(showFallback, 12_000);
    frame.addEventListener('error', () => {
      frame.remove();
      showFallback();
    }, { once: true });
    frame.addEventListener('load', () => {
      if (!frame.isConnected) return;
      window.clearTimeout(timer);
      showMap(frame);
    }, { once: true });
    frame.src = url.href;
    surface.prepend(frame);
  }

  async function loadApiMap() {
    const url = new URL('https://api-maps.yandex.ru/v3/');
    url.searchParams.set('apikey', config.ymapsKey);
    url.searchParams.set('lang', 'ru_RU');
    const script = document.createElement('script');
    script.src = url.href;
    script.async = true;

    let map;
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = window.setTimeout(reject, 12_000);
    });

    try {
      const api = new Promise((resolve, reject) => {
        script.addEventListener('load', () => {
          if (!window.ymaps3) {
            reject();
            return;
          }
          window.ymaps3.ready.then(() => resolve(window.ymaps3), reject);
        }, { once: true });
        script.addEventListener('error', () => reject(), { once: true });
        document.head.append(script);
      });
      const { YMap, YMapDefaultSchemeLayer, YMapDefaultFeaturesLayer, YMapMarker, YMapListener } =
        await Promise.race([api, deadline]);

      const center = [lon, lat];
      let zoom = 16;
      map = new YMap(view, { location: { center, zoom }, mode: 'vector', behaviors: ['drag'] });
      const groundId = YMapDefaultSchemeLayer.defaultProps.source + ':ground';
      let listener;
      await Promise.race([new Promise((resolve) => {
        listener = new YMapListener({
          onStateChanged(state) {
            const tiles = state.getLayerState(groundId, 'tile');
            if (tiles?.tilesLoaded > 0 && tiles.tilesReady > 0) resolve();
          },
        });
        map.addChild(listener);
        map.addChild(new YMapDefaultSchemeLayer({ customization: visitMapCustomization }));
      }), deadline]);
      map.removeChild(listener);
      map.addChild(new YMapDefaultFeaturesLayer());
      const marker = block.querySelector('[data-visit-map-marker]').content.firstElementChild.cloneNode(true);
      map.addChild(new YMapMarker({ coordinates: center }, marker));

      for (const button of block.querySelectorAll('[data-visit-map-zoom]')) {
        button.addEventListener('click', () => {
          zoom = Math.min(20, Math.max(3, zoom + Number(button.dataset.visitMapZoom)));
          map.setLocation({ zoom });
        });
      }

      showMap(view);
      block.querySelector('[data-visit-map-controls]').hidden = false;
      return true;
    } catch {
      map?.destroy();
      script.remove();
      return false;
    } finally {
      window.clearTimeout(timer);
    }
  }

  async function loadMap() {
    if (!navigator.onLine) {
      status.textContent = 'Карта не загрузилась';
      window.addEventListener('online', loadMap, { once: true });
      return;
    }

    status.textContent = 'Карта загружается';
    if (config.ymapsKey && await loadApiMap()) return;
    loadWidget();
  }

  if (!('IntersectionObserver' in window)) {
    loadMap();
    return;
  }

  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    loadMap();
  }, { rootMargin: `${window.innerHeight}px 0px` });
  observer.observe(block);
}

function initContactsCopy() {
  const section = document.querySelector('.contacts-requisites');
  if (!section) return;

  const button = section.querySelector('[data-contacts-copy]');
  const status = section.querySelector('[data-contacts-copy-status]');
  const details = section.querySelector('details');
  const rows = details.querySelectorAll('tr');
  let toastTimer;

  function showToast(message) {
    window.clearTimeout(toastTimer);
    status.textContent = message;
    status.classList.add('is-visible');
    toastTimer = window.setTimeout(() => {
      status.classList.remove('is-visible');
      status.textContent = '';
    }, 2_000);
  }

  button.hidden = false;
  button.addEventListener('click', async () => {
    const text = Array.from(rows, (row) => Array.from(
      row.cells, (cell) => cell.textContent.replace(/\s+/g, ' ').trim(),
    ).join(': ')).join('\n');

    try {
      await navigator.clipboard.writeText(text);
      showToast('Реквизиты скопированы');
    } catch {
      details.open = true;
      showToast('Не\u00a0удалось скопировать, выделите текст вручную');
    }
  });
}

function initClientsMarquee() {
  const viewport = document.querySelector('[data-contacts-clients]');
  const list = viewport?.querySelector('.contacts-clients__list');
  if (!list) return;

  // Два одинаковых набора с одинаковым зазором стыкуются при сдвиге на 50%.
  const duplicate = list.cloneNode(true);
  duplicate.setAttribute('aria-hidden', 'true');
  list.after(duplicate);
  viewport.classList.add('has-marquee');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  viewport.addEventListener('blur', () => {
    if (!motion.matches) viewport.scrollLeft = 0;
  });

  if (!('IntersectionObserver' in window)) {
    viewport.classList.add('is-in-view');
    return;
  }

  const observer = new IntersectionObserver(([entry]) => {
    viewport.classList.toggle('is-in-view', entry.isIntersecting);
  });
  observer.observe(viewport);
}

function initContactsCursor() {
  if (!document.querySelector('.contacts-main')) return;

  const media = window.matchMedia('(min-width: 1280px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const cursor = document.createElement('span');
  cursor.className = 'contacts-cursor';
  cursor.setAttribute('aria-hidden', 'true');
  document.body.append(cursor);

  let x;
  let y;
  let targetX;
  let targetY;
  let lastTime;
  let frame = 0;

  function paint() {
    cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }

  function follow(time) {
    const progress = 1 - Math.exp(-Math.min(time - lastTime, 50) / 55);
    lastTime = time;
    x += (targetX - x) * progress;
    y += (targetY - y) * progress;

    if (Math.hypot(targetX - x, targetY - y) > 0.25) {
      frame = requestAnimationFrame(follow);
    } else {
      x = targetX;
      y = targetY;
      frame = 0;
    }
    paint();
  }

  function hide() {
    cancelAnimationFrame(frame);
    frame = 0;
    x = undefined;
    cursor.classList.remove('is-visible');
  }

  window.addEventListener('pointermove', (event) => {
    if (!media.matches || event.pointerType !== 'mouse') {
      hide();
      return;
    }

    targetX = event.clientX;
    targetY = event.clientY;
    if (x === undefined) {
      x = targetX;
      y = targetY;
      paint();
      cursor.classList.add('is-visible');
    } else if (!frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(follow);
    }
  }, { passive: true });

  document.documentElement.addEventListener('pointerleave', hide);
  document.addEventListener('focusin', (event) => {
    if (event.target.matches(':focus-visible')) hide();
  });
  window.addEventListener('blur', hide);
  media.addEventListener('change', hide);
}

document.addEventListener('DOMContentLoaded', () => {
  initContactsMessengers();
  initContactsStatus();
  initContactsKeyboard();
  initVisitSwiper();
  initYandexMap();
  initContactsCopy();
  initClientsMarquee();
  initContactsCursor();
});
