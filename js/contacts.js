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
  const lightboxItems = new Map();
  const lightboxGroup = document.createElement('div');
  lightboxGroup.hidden = true;
  let opener;
  let overlay;
  let restoreKeyboardFocus = true;

  gallery.addEventListener('click', (event) => {
    if (event.target.closest('.contacts-visit__photo[data-vbox]')) {
      restoreKeyboardFocus = event.detail === 0 && !event.pointerType;
    }
  });

  const settings = {
    ...vbox.settings,
    titleattr: 'data-title',
    overlayColor: 'rgba(0, 0, 0, 0.9)',
    titlePosition: 'bottom',
    titleStyle: 'pill',
    onPreOpen(photo) {
      if (vbox.settings.onPreOpen(photo) === false) return false;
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
        overlay.addEventListener('pointerdown', () => { restoreKeyboardFocus = false; });
        overlay.addEventListener('keydown', (event) => {
          if (['Tab', 'Enter', ' ', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
            restoreKeyboardFocus = true;
          }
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
      const currentPreview = opener.isConnected && !opener.closest('[inert]')
        ? opener
        : [...gallery.querySelectorAll('.swiper-slide:not([inert]) [data-vbox]')].find(photo => photo.href === opener.href);
      if (currentPreview && !restoreKeyboardFocus) {
        currentPreview.dataset.contactsPointerFocus = '';
        const clearPointerFocus = () => {
          delete currentPreview.dataset.contactsPointerFocus;
          currentPreview.removeEventListener('blur', clearPointerFocus);
          currentPreview.removeEventListener('keydown', clearPointerFocus);
        };
        currentPreview.addEventListener('blur', clearPointerFocus);
        currentPreview.addEventListener('keydown', clearPointerFocus);
      }
      currentPreview?.focus({ preventScroll: true });
      if (overlay) overlay.inert = true;
      overlay = null;
    },
  };
  // Порядок в лайтбоксе остаётся прежним при циклическом свайпе.
  const previewSettings = {
    onPreOpen(photo) {
      opener = photo;
      vbox.open(lightboxItems.get(photo.href));
      return false;
    },
  };
  for (const photo of photos) {
    const item = photo.cloneNode(false);
    item.className = 'vbox-item';
    item.removeAttribute('data-vbox');
    item.settings = settings;
    lightboxItems.set(photo.href, item);
    lightboxGroup.append(item);
    photo.removeAttribute('data-gall');
    photo.settings = previewSettings;
  }
  gallery.append(lightboxGroup);
}

function initVisitSwiper() {
  const gallery = document.querySelector('[data-visit-gallery]');
  if (!gallery) return;

  initVisitLightbox(gallery);
  if (!window.Swiper) return;

  const track = gallery.querySelector('.swiper');
  const wrapper = track.querySelector('.swiper-wrapper');
  const swipeHint = gallery.querySelector('.contacts-visit__swipe');
  const slides = Array.from(wrapper.children);
  const slideGap = () => parseFloat(getComputedStyle(document.documentElement).fontSize) * 2;
  const phone = window.matchMedia('(max-width: 600px)');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const slidesPerView = () => phone.matches ? 1 : 3;
  const speed = () => motion.matches ? 0 : 800;
  let swiper;
  let copies = [];

  if (swipeHint && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      swipeHint.classList.toggle('is-in-view', entry.isIntersecting);
    });
    observer.observe(swipeHint);
  }

  function syncSwipeHint(instance) {
    gallery.classList.toggle('has-swipe', !instance.isLocked);
  }

  function syncVisibleSlides(instance) {
    const visible = instance.slides.slice(instance.activeIndex, instance.activeIndex + 3);
    for (const slide of instance.slides) slide.inert = !visible.includes(slide);
  }

  function buildSwiper() {
    const initialSlide = swiper ? swiper.realIndex % slides.length : 0;
    swiper?.destroy();
    copies.forEach(slide => slide.remove());
    slides.forEach(slide => { slide.inert = false; });
    const loop = !phone.matches && slides.length >= 3;
    // Swiper нужен запас слайдов, чтобы прокрутить три видимых фото по кругу.
    copies = loop && slides.length === 3 ? slides.map(slide => {
      const copy = slide.cloneNode(true);
      copy.querySelector('a').settings = slide.querySelector('a').settings;
      return copy;
    }) : [];
    wrapper.append(...copies);
    swiper = new window.Swiper(track, {
      initialSlide,
      loop,
      slidesPerView: slidesPerView(),
      speed: speed(),
      watchOverflow: true,
      spaceBetween: slideGap(),
      a11y: loop ? { slideLabelMessage: '', scrollOnFocus: false } : {},
      on: {
        init(instance) {
          syncSwipeHint(instance);
          if (loop) syncVisibleSlides(instance);
        },
        lock: syncSwipeHint,
        unlock: syncSwipeHint,
        ...(loop && { transitionEnd: syncVisibleSlides, resize: syncVisibleSlides }),
      },
    });
  }

  buildSwiper();
  phone.addEventListener('change', buildSwiper);
  window.addEventListener('resize', () => {
    const gap = slideGap();
    const slides = slidesPerView();
    if (gap === swiper.params.spaceBetween && slides === swiper.params.slidesPerView) return;
    swiper.params.spaceBetween = gap;
    swiper.params.slidesPerView = slides;
    swiper.update();
  });
  motion.addEventListener('change', () => {
    swiper.params.speed = speed();
  });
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

document.addEventListener('DOMContentLoaded', () => {
  initContactsMessengers();
  initContactsStatus();
  initContactsKeyboard();
  initVisitSwiper();
  initContactsCopy();
});
