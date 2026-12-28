document.documentElement.classList.add('js');

addEventListener('DOMContentLoaded', () => {
  const button = document.querySelector('.menu-button');
  const menu = document.querySelector('.menu');
  const setOpen = (open) => {
    menu.classList.toggle('open', open);
    button.setAttribute('aria-expanded', String(open));
  };
  button.addEventListener('click', () => setOpen(!menu.classList.contains('open')));
  menu.addEventListener('click', (e) => e.target.closest('a') && setOpen(false));
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.classList.contains('open')) {
      setOpen(false);
      button.focus();
    }
  });

  const toc = document.querySelector('.toc');
  if (toc) contents(toc);
  const demo = document.querySelector('.demo');
  if (demo) scrubDemo(demo);
});

// The manual's contents: folded away on small screens, and marks the section
// being read on large ones.
function contents(toc) {
  const wide = matchMedia('(min-width: 961px)');
  const fold = () => { toc.open = wide.matches; };
  fold();
  wide.addEventListener('change', fold);
  toc.addEventListener('click', (e) => {
    if (e.target.closest('a') && !wide.matches) toc.open = false;
  });
  const links = [...toc.querySelectorAll('a')];
  const sections = links.map((a) => document.querySelector(a.hash));
  const mark = () => {
    let at = sections.findLastIndex((s) => s.getBoundingClientRect().top < innerHeight * 0.3);
    if (innerHeight + scrollY >= document.body.scrollHeight - 4) at = sections.length - 1;
    links.forEach((a, i) => a.classList.toggle('here', i === Math.max(0, at)));
  };
  addEventListener('scroll', mark, { passive: true });
  mark();
}

// Scrub real frames with the app's own rules: sideways is time, height is
// speed, from 0.05x at the top to 3x at the bottom.
function scrubDemo(demo) {
  const TIMES = [1, 2, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12.3, 12.6, 13, 14, 15, 15.5, 16,
    17, 19, 20, 21, 22, 23, 24, 26, 27, 28, 28.5, 29, 30, 31, 32, 33, 34, 36, 37, 38, 39];
  const FIRST = TIMES[0];
  const LAST = TIMES[TIMES.length - 1];
  const MIN = 0.05;
  const MAX = 3;
  const SECONDS_PER_PX = 0.05;

  const video = demo.querySelector('.demo-video');
  const canvas = demo.querySelector('canvas');
  const finger = demo.querySelector('.demo-finger');
  const speedText = demo.querySelector('.demo-speed');
  const timeText = demo.querySelector('.demo-now');
  const progress = demo.querySelector('.demo-progress i');
  const ctx = canvas.getContext('2d');
  const frames = TIMES.map(() => null);
  let time = FIRST;
  let drawn = -1;

  const speedAt = (y) => MIN * (MAX / MIN) ** Math.min(1, Math.max(0, y));

  const nearest = () => {
    let best = -1;
    TIMES.forEach((t, i) => {
      if (frames[i] && (best < 0 || Math.abs(t - time) < Math.abs(TIMES[best] - time))) best = i;
    });
    return best;
  };

  const draw = (force) => {
    const i = nearest();
    if (i < 0 || (i === drawn && !force)) return;
    drawn = i;
    const img = frames[i];
    const scale = Math.max(canvas.width / img.width, canvas.height / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    // On a narrow screen, keep the skydivers in the crop.
    ctx.drawImage(img, (canvas.width - w) * 0.52, (canvas.height - h) / 2, w, h);
  };

  const show = (speed) => {
    if (speed) speedText.textContent = `${speed.toFixed(2)}×`;
    const label = `0:${String(Math.floor(time)).padStart(2, '0')}`;
    timeText.textContent = label;
    progress.style.transform = `scaleX(${time / 59})`;
    video.setAttribute('aria-valuenow', time.toFixed(1));
    video.setAttribute('aria-valuetext', label);
    draw();
  };

  const moveTo = (t, speed) => {
    time = Math.min(LAST, Math.max(FIRST, t));
    show(speed);
  };

  const placeFinger = (x, y) => {
    finger.style.left = `${x}px`;
    finger.style.top = `${y}px`;
  };

  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(video.clientWidth * ratio);
    canvas.height = Math.round(video.clientHeight * ratio);
    draw(true);
  }).observe(video);

  const load = (i) => new Promise((done) => {
    const img = new Image();
    img.onload = () => { frames[i] = img; draw(); done(); };
    img.onerror = done;
    img.src = `img/scrub/${String(i).padStart(2, '0')}.webp`;
  });

  let touched = false;
  let last = null;
  video.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    touched = true;
    last = e.clientX;
    video.setPointerCapture(e.pointerId);
    placeFinger(e.offsetX, e.offsetY);
    finger.classList.add('on');
  });
  video.addEventListener('pointermove', (e) => {
    if (last == null) return;
    const box = video.getBoundingClientRect();
    const speed = speedAt((e.clientY - box.top) / box.height);
    moveTo(time + (e.clientX - last) * SECONDS_PER_PX * speed, speed);
    last = e.clientX;
    placeFinger(e.clientX - box.left, e.clientY - box.top);
  });
  const lift = () => { last = null; finger.classList.remove('on'); };
  video.addEventListener('pointerup', lift);
  video.addEventListener('pointercancel', lift);
  video.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key];
    const to = e.key === 'Home' ? FIRST : e.key === 'End' ? LAST : step && time + step;
    if (!to) return;
    e.preventDefault();
    touched = true;
    moveTo(to);
  });

  // Once the frames are in, show the gesture: fast along the bottom, then up
  // the picture to slow down.
  const demonstrate = () => {
    const began = performance.now();
    const LENGTH = 4200;
    const step = (now) => {
      if (touched) return;
      const p = Math.min(1, (now - began) / LENGTH);
      const ease = p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2;
      const y = 0.8 - 0.5 * ease;
      placeFinger(video.clientWidth * (0.22 + 0.5 * ease), video.clientHeight * y);
      moveTo(FIRST + 22 * (1 - (1 - ease) ** 2), speedAt(y));
      if (p < 1) requestAnimationFrame(step);
      else finger.classList.remove('on');
    };
    finger.classList.add('on');
    requestAnimationFrame(step);
  };

  const seen = (options) => new Promise((done) => {
    const watcher = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      watcher.disconnect();
      done();
    }, options);
    watcher.observe(video);
  });

  show(1);
  (async () => {
    // The demo is well down the page, so only fetch its frames on the way there.
    await seen({ rootMargin: '1000px' });
    await load(0);
    await Promise.all(TIMES.slice(1).map((_, i) => load(i + 1)));
    await seen({ threshold: 0.5 });
    if (!touched && !matchMedia('(prefers-reduced-motion: reduce)').matches) demonstrate();
  })();
}
