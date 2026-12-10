(() => {
  const media = window.matchMedia('(min-width: 1280px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const interactive = ':is(a:any-link, button, summary, [role="button"], [data-select-form-trigger]):not(:disabled, [aria-disabled="true"])';
  const labelInput = 'input:is([type="checkbox"], [type="radio"], [type="file"]):enabled';
  const cursor = document.createElement('span');
  cursor.className = 'site-cursor';
  cursor.setAttribute('aria-hidden', 'true');

  cursor.innerHTML = `
    <svg focusable="false" width="0" height="0" style="position: absolute;">
      <filter id="site-cursor-colors" color-interpolation-filters="sRGB">
        <feColorMatrix in="SourceGraphic" result="backdrop-mask" />
        <feFlood style="flood-color: var(--primary-main);" />
        <feComposite in2="backdrop-mask" operator="in" result="accent" />
        <feFlood flood-color="black" result="ink" />
        <feComposite in="accent" in2="ink" operator="over" />
      </filter>
    </svg>`;
  document.body.append(cursor);
  const mask = cursor.querySelector('feColorMatrix');

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const sample = canvas.getContext('2d', { willReadFrequently: true });
  if (sample) sample.globalCompositeOperation = 'copy';

  let hoveredControl;
  let x;
  let y;
  let targetX;
  let targetY;
  let lastTime;
  let frame = 0;

  function sampleColor(color) {
    sample.fillStyle = color;
    sample.fillRect(0, 0, 1, 1);
    return sample.getImageData(0, 0, 1, 1).data;
  }

  function readBackdrop(control) {
    const root = document.documentElement;
    const backdropHint = getComputedStyle(control).getPropertyValue('--site-cursor-backdrop').trim();
    let red = 0;
    let green = 0;
    let blue = 0;
    let opacity = 0;
    for (let element = control; sample && element && opacity < 0.99; element = element.parentElement) {
      // Общий фон страницы лежит за изображением под прозрачной шапкой.
      if (backdropHint && element === document.body) break;
      const { backgroundColor } = getComputedStyle(element);
      if (backgroundColor === 'rgba(0, 0, 0, 0)') continue;

      const [r, g, b, alpha] = sampleColor(backgroundColor);
      const weight = (1 - opacity) * alpha / 255;
      red += r / 255 * weight;
      green += g / 255 * weight;
      blue += b / 255 * weight;
      opacity += weight;
    }
    const backdrop = backdropHint || getComputedStyle(root).getPropertyValue('--bg-primary').trim();
    const [r, g, b] = sample && backdrop ? sampleColor(backdrop) : [253, 253, 253];
    const remainder = (1 - opacity) / 255;
    return [red + r * remainder, green + g * remainder, blue + b * remainder];
  }

  function updateFilter() {
    if (!hoveredControl) return;

    const [red, green, blue] = readBackdrop(hoveredControl);
    const light = 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.55;
    // Считаем маску относительно цвета фона. Синий, как на первом экране,
    // остаётся красным и у края светлой кнопки.
    const blueBias = light ? 0.85 : -0.5;
    const weights = [0.2126 - blueBias, 0.7152, 0.0722 + blueBias];
    const brightness = weights[0] * red + weights[1] * green + weights[2] * blue;
    const slope = light ? 5 : -8;
    const cutoff = brightness + (light ? -0.105 : 0.035);
    const coefficients = weights.map(weight => (weight * slope).toFixed(4));
    const offset = (1 - slope * cutoff).toFixed(4);
    mask.setAttribute('values', `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${coefficients.join(' ')} 0 ${offset}`);
  }

  function updateControl(target) {
    if (!(target instanceof Element)) return;
    const label = target.closest('label');
    const control = target.closest(interactive) || (label?.querySelector(labelInput) ? label : null);
    if (control === hoveredControl) return;

    hoveredControl = control;
    cursor.classList.toggle('is-expanded', Boolean(control));
    updateFilter();
  }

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
    hoveredControl = null;
    cursor.classList.remove('is-visible', 'is-expanded');
  }

  window.addEventListener('pointermove', (event) => {
    if (!media.matches || event.pointerType !== 'mouse') {
      hide();
      return;
    }

    updateControl(event.target);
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

  window.addEventListener('pointerover', (event) => {
    if (media.matches && event.pointerType === 'mouse') updateControl(event.target);
  }, { passive: true });
  document.addEventListener('transitionend', (event) => {
    if (event.propertyName === 'background-color' && hoveredControl && event.target.contains(hoveredControl)) {
      updateFilter();
    }
  });
  new MutationObserver(updateFilter).observe(document.documentElement, { attributeFilter: ['class'] });
  document.documentElement.addEventListener('pointerleave', hide);
  document.addEventListener('focusin', (event) => {
    if (event.target.matches(':focus-visible')) hide();
  });
  window.addEventListener('blur', hide);
  media.addEventListener('change', hide);
})();
