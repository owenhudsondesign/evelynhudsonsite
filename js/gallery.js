(function () {
  // "Title, medium, size, year"
  const CAPTION = /^(.*?),\s*((?:oil|wool|\d).*?),\s*(\d{4})$/;
  const EASE = 'cubic-bezier(.2, .7, .2, 1)';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ms = (n) => (reduced.matches ? 0 : n);
  const wait = (n) => new Promise((resolve) => setTimeout(resolve, n));

  function toPainting(link) {
    const img = link.querySelector('img');
    const caption = link.parentElement.querySelector('.image-caption').textContent.trim();
    const [, title, details, year] = caption.match(CAPTION) || [null, caption, '', ''];
    const srcset = img.getAttribute('srcset');
    return {
      caption, title, details, year, srcset,
      slug: title.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-'),
      src: img.getAttribute('src'),
      small: srcset.split(' ')[0],
      width: Number(img.getAttribute('width')),
      height: Number(img.getAttribute('height')),
    };
  }

  const read = (root) => [...root.querySelectorAll('.painting-link')].map(toPainting);

  const links = new Map([...document.querySelectorAll('.painting-link')].map((a) => [toPainting(a).slug, a]));
  let paintings = read(document);
  let current = null;
  let pushed = false;
  let opener = null;

  const viewer = document.createElement('dialog');
  viewer.className = 'viewer';
  viewer.tabIndex = -1;
  viewer.setAttribute('aria-label', 'Paintings');
  viewer.innerHTML = `
    <div class="viewer-paper"></div>
    <div class="viewer-top">
      <div class="viewer-years"></div>
      <button type="button" data-do="close">Close</button>
    </div>
    <div class="viewer-stage"></div>
    <div class="viewer-foot">
      <div class="viewer-caption" aria-live="polite"><h2></h2><p></p></div>
      <div class="viewer-actions">
        <button type="button" data-do="ask">Ask about this painting</button>
      </div>
      <div class="viewer-step">
        <button type="button" data-do="previous">Previous</button>
        <span></span>
        <button type="button" data-do="next">Next</button>
      </div>
      <form class="viewer-form" hidden>
        <h2></h2>
        <label>Name<input name="name" type="text" maxlength="256" autocomplete="name"></label>
        <label>Email<input name="email" type="email" maxlength="254" autocomplete="email" required></label>
        <label>Message<textarea name="message" maxlength="5000" required></textarea></label>
        <input name="fax" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" style="display:none">
        <div class="viewer-send">
          <button type="submit">Send</button>
          <button type="button" data-do="cancel">Cancel</button>
          <span role="status"></span>
        </div>
      </form>
    </div>
    <div class="viewer-index" hidden></div>
    <div class="viewer-zoom" hidden></div>`;
  document.body.append(viewer);

  const $ = (selector) => viewer.querySelector(selector);
  const paper = $('.viewer-paper');
  const topBar = $('.viewer-top');
  const stage = $('.viewer-stage');
  const foot = $('.viewer-foot');
  const form = $('.viewer-form');
  const overview = $('.viewer-index');
  const zoom = $('.viewer-zoom');
  const status = $('.viewer-send span');
  const footParts = [$('.viewer-caption'), $('.viewer-actions'), $('.viewer-step')];

  const fade = (el, from, to, duration) =>
    el.animate({ opacity: [from, to] }, { duration: ms(duration), easing: 'ease', fill: to ? 'none' : 'forwards' });

  // Move an element from one box to another without changing its layout.
  function fly(el, from, to, reverse) {
    const moved = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
    const frames = [{ transform: moved, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }];
    return el.animate(reverse ? frames.reverse() : frames, { duration: ms(420), easing: EASE, fill: reverse ? 'forwards' : 'none' });
  }

  function fit(img, painting) {
    const scale = Math.min(stage.clientWidth / painting.width, stage.clientHeight / painting.height, 1);
    const width = Math.round(painting.width * scale);
    img.style.width = width + 'px';
    img.style.height = Math.round(painting.height * scale) + 'px';
    img.sizes = width + 'px';
  }

  function makeImage(painting, placeholder) {
    const img = new Image();
    img.className = 'viewer-image';
    img.alt = painting.caption;
    img.draggable = false;
    img.style.backgroundImage = `url("${placeholder || painting.small}")`;
    fit(img, painting);
    img.srcset = painting.srcset;
    img.src = painting.src;
    return img;
  }

  const image = () => stage.querySelector('.viewer-image:last-child');
  const at = (step) => {
    const i = paintings.findIndex((p) => p.slug === current.slug);
    return paintings[(i + step + paintings.length) % paintings.length];
  };

  function describe() {
    $('.viewer-caption h2').textContent = current.title;
    $('.viewer-caption p').textContent = [current.details, current.year].filter(Boolean).join(', ');
    $('.viewer-step span').textContent = `${paintings.indexOf(at(0)) + 1} of ${paintings.length}`;
    markYear(current.year);
  }

  const mark = (el, on) => (on ? el.setAttribute('aria-current', 'true') : el.removeAttribute('aria-current'));

  function markYear(year) {
    topBar.querySelectorAll('[data-year]').forEach((button) => {
      mark(button, button.dataset.year === year);
    });
  }

  function preload(painting) {
    const img = makeImage(painting);
    new Image().src = painting.small;
    return img;
  }

  async function show(painting, from) {
    const old = [...stage.children];
    current = painting;
    describe();
    const img = makeImage(painting, from && from.src);
    if (!from && old.length) await Promise.race([img.decode().catch(() => {}), wait(250)]);
    if (current !== painting) return;
    stage.append(img);
    img.style.cursor = canZoom() ? '' : 'default';
    if (from) fly(img, from.box, img.getBoundingClientRect());
    else if (old.length) fade(img, 0, 1, 280);
    old.forEach((el) => {
      if (from) el.remove();
      else fade(el, getComputedStyle(el).opacity, 0, 280).finished.then(() => el.remove());
    });
    preload(at(1));
    preload(at(-1));
  }

  function go(painting) {
    if (painting.slug === current.slug) return;
    history.replaceState(history.state, '', '#' + painting.slug);
    closeForm();
    show(painting);
  }

  function lockPage(locked) {
    const bar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.paddingRight = locked && bar ? bar + 'px' : '';
    document.documentElement.style.overflow = locked ? 'hidden' : '';
  }

  function open(painting, link) {
    const thumb = link && link.querySelector('img');
    opener = link;
    lockPage(true);
    viewer.showModal();
    viewer.focus();
    [paper, topBar, foot].forEach((el) => {
      el.getAnimations().forEach((a) => a.cancel());
      fade(el, 0, 1, 300);
    });
    show(painting, thumb && { box: thumb.getBoundingClientRect(), src: thumb.currentSrc });
    if (!thumb) fade(stage, 0, 1, 300);
  }

  async function close() {
    if (!viewer.open || viewer.dataset.closing) return;
    viewer.dataset.closing = 'true';
    closeZoom(true);
    const link = links.get(current.slug);
    const thumb = overview.hidden && link && link.querySelector('img');
    if (thumb) {
      const box = thumb.getBoundingClientRect();
      if (box.bottom < 80 || box.top > window.innerHeight - 80) link.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    const moves = [paper, topBar, foot, overview].map((el) => fade(el, 1, 0, 340));
    moves.push(thumb
      ? fly(image(), thumb.getBoundingClientRect(), image().getBoundingClientRect(), true)
      : fade(image(), 1, 0, 200));
    await Promise.all(moves.map((move) => move.finished));
    viewer.close();
    lockPage(false);
    (link || opener || document.body).focus({ preventScroll: true });
    resetViewer();
  }

  function resetViewer() {
    delete viewer.dataset.closing;
    stage.replaceChildren();
    current = null;
    overview.getAnimations().forEach((a) => a.cancel());
    showOverview(false);
    closeForm();
    form.reset();
  }

  // Closing goes through history so the back button and Close do the same thing.
  function leave() {
    if (pushed) history.back();
    else {
      history.replaceState(null, '', location.pathname + location.search);
      close();
    }
  }

  function showOverview(visible) {
    overview.hidden = !visible;
    stage.hidden = foot.hidden = visible;
    mark($('[data-do="overview"]'), visible);
  }

  function openOverview(year) {
    if (overview.hidden) {
      closeForm();
      showOverview(true);
      fade(overview, 0, 1, 280);
      if (!year) overview.querySelector(`[data-slug="${current.slug}"]`).scrollIntoView({ block: 'center' });
    } else if (year) {
      const heading = overview.querySelector(`h2[data-year="${year}"]`);
      overview.scrollTo({ top: heading.offsetTop, behavior: reduced.matches ? 'auto' : 'smooth' });
    }
    markYear(year);
  }

  function pick(button) {
    const thumb = button.querySelector('img');
    const from = { box: thumb.getBoundingClientRect(), src: thumb.currentSrc };
    const painting = paintings.find((p) => p.slug === button.dataset.slug);
    history.replaceState(history.state, '', '#' + painting.slug);
    showOverview(false);
    show(painting, from);
    fade(foot, 0, 1, 300);
  }

  function goToYear(year) {
    if (!overview.hidden) return openOverview(year);
    return go(paintings.find((p) => p.year === year));
  }

  function makeThumb(painting) {
    const button = document.createElement('button');
    const img = new Image(painting.width, painting.height);
    button.type = 'button';
    button.className = 'viewer-thumb';
    button.dataset.slug = painting.slug;
    img.loading = 'lazy';
    img.alt = '';
    img.src = painting.small;
    button.append(img, painting.title);
    return button;
  }

  function buildCollections() {
    const years = [...new Set(paintings.map((p) => p.year))];
    $('.viewer-years').innerHTML = '<button type="button" data-do="overview">All paintings</button>' +
      years.map((year) => `<button type="button" data-year="${year}">${year}</button>`).join('');
    overview.replaceChildren(...years.flatMap((year) => {
      const heading = document.createElement('h2');
      const thumbs = document.createElement('div');
      heading.dataset.year = heading.textContent = year;
      thumbs.className = 'viewer-thumbs';
      thumbs.append(...paintings.filter((p) => p.year === year).map(makeThumb));
      return [heading, thumbs];
    }));
  }

  // Resize the painting smoothly when the form takes or gives back space.
  function swapFoot(asking) {
    const img = image();
    const before = img && img.getBoundingClientRect();
    footParts.forEach((el) => { el.hidden = asking; });
    form.hidden = !asking;
    if (!img || !viewer.open) return;
    fit(img, current);
    fly(img, before, img.getBoundingClientRect());
    fade(foot, 0, 1, 300);
  }

  function openForm() {
    form.querySelector('h2').textContent = 'About ' + current.title;
    status.textContent = '';
    swapFoot(true);
    form.elements[form.elements.name.value ? 'message' : 'name'].focus();
  }

  function closeForm() {
    if (!form.hidden) swapFoot(false);
  }

  async function send(event) {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    const painting = current;
    button.disabled = true;
    status.textContent = 'Sending';
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...Object.fromEntries(new FormData(form)),
          painting: painting.title,
          page: `art-${painting.year}#${painting.slug}`,
        }),
      });
      if (!response.ok) throw new Error('Contact form returned ' + response.status);
      form.elements.message.value = '';
      closeForm();
      flash($('[data-do="ask"]'), 'Message sent, thank you');
    } catch (error) {
      console.error(error);
      status.textContent = 'That didn’t send. Please try again.';
    } finally {
      button.disabled = false;
    }
  }

  function flash(button, text) {
    const label = button.dataset.label || button.textContent;
    button.dataset.label = label;
    button.textContent = text;
    clearTimeout(button.timer);
    button.timer = setTimeout(() => { button.textContent = label; }, 2500);
  }

  const zoomWidth = () => Math.min(current.width, Math.max(image().offsetWidth * 2.5, window.innerWidth));
  const canZoom = () => zoomWidth() >= image().offsetWidth * 1.2;

  function openZoom(event) {
    if (!canZoom()) return;
    const box = image().getBoundingClientRect();
    const width = zoomWidth();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    const img = makeImage(current, image().currentSrc);
    img.style.width = width + 'px';
    img.style.height = width * current.height / current.width + 'px';
    img.sizes = width + 'px';
    zoom.replaceChildren(img);
    zoom.hidden = false;
    zoom.scrollTo(img.offsetWidth * x - zoom.clientWidth / 2, img.offsetHeight * y - zoom.clientHeight / 2);
    fly(img, box, img.getBoundingClientRect());
  }

  function closeZoom(instant) {
    if (zoom.hidden) return;
    const box = zoom.firstChild.getBoundingClientRect();
    zoom.hidden = true;
    zoom.replaceChildren();
    if (!instant) fly(image(), box, image().getBoundingClientRect());
    viewer.focus();
  }

  let dragged = false;

  function dragToPan(event) {
    dragged = false;
    if (event.pointerType !== 'mouse') return;
    event.preventDefault();
    const start = { x: event.clientX + zoom.scrollLeft, y: event.clientY + zoom.scrollTop };
    const move = (e) => {
      dragged = dragged || Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) > 5;
      zoom.scrollTo(start.x - e.clientX, start.y - e.clientY);
    };
    const stop = () => window.removeEventListener('pointermove', move);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop, { once: true });
  }

  let swipe = null;

  function endSwipe(event) {
    if (!swipe) return;
    const { img, x } = swipe;
    const moved = event.type === 'pointerup' ? event.clientX - x : 0;
    swipe = null;
    if (Math.abs(moved) > 50) return go(at(moved < 0 ? 1 : -1));
    img.animate({ transform: [img.style.transform || 'none', 'none'] }, { duration: ms(200), easing: EASE });
    img.style.transform = '';
  }

  stage.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' || !event.isPrimary || pinched()) return;
    swipe = { x: event.clientX, img: image() };
  });
  stage.addEventListener('pointermove', (event) => {
    if (swipe && event.isPrimary) swipe.img.style.transform = `translateX(${event.clientX - swipe.x}px)`;
  });
  stage.addEventListener('pointerup', endSwipe);
  stage.addEventListener('pointercancel', endSwipe);
  stage.addEventListener('click', (event) => {
    if (event.target === stage) return;
    if (form.hidden) openZoom(event);
    else closeForm();
  });
  zoom.addEventListener('pointerdown', dragToPan);
  zoom.addEventListener('click', () => { if (!dragged) closeZoom(); });

  // Once someone has pinched in, let them pan freely instead of swiping.
  const pinched = () => window.visualViewport && window.visualViewport.scale > 1.01;
  window.visualViewport?.addEventListener('resize', () => {
    stage.style.touchAction = pinched() ? 'auto' : '';
  });

  const actions = {
    close: leave,
    ask: openForm,
    cancel: closeForm,
    overview: () => openOverview(),
    next: () => go(at(1)),
    previous: () => go(at(-1)),
  };

  viewer.addEventListener('click', (event) => {
    if ([viewer, paper, stage].includes(event.target)) return escape();
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.do) actions[button.dataset.do]();
    else if (button.dataset.year) goToYear(button.dataset.year);
    else if (button.dataset.slug) pick(button);
  });

  function escape() {
    if (!zoom.hidden) closeZoom();
    else if (!form.hidden) closeForm();
    else if (!overview.hidden) {
      showOverview(false);
      markYear(current.year);
    } else leave();
  }

  viewer.addEventListener('cancel', (event) => {
    event.preventDefault();
    escape();
  });

  viewer.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      return escape();
    }
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (step && form.hidden && overview.hidden && zoom.hidden) go(at(step));
  });

  form.addEventListener('submit', send);

  window.addEventListener('resize', () => {
    if (viewer.open && !stage.hidden) fit(image(), current);
  });

  document.addEventListener('click', (event) => {
    const link = event.target.closest('.painting-link');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const { slug } = toPainting(link);
    history.scrollRestoration = 'manual';
    history.pushState({ viewer: true }, '', '#' + slug);
    pushed = true;
    open(paintings.find((p) => p.slug === slug), link);
  });

  function openFromAddress() {
    const painting = paintings.find((p) => '#' + p.slug === location.hash);
    if (painting && !viewer.open) open(painting);
    else if (painting) show(painting);
    return Boolean(painting);
  }

  window.addEventListener('popstate', () => {
    pushed = Boolean(history.state && history.state.viewer);
    if (!openFromAddress()) {
      close();
      history.scrollRestoration = 'auto';
    }
  });

  // The home page lists every painting, so other pages borrow its list.
  async function loadAll() {
    if (document.querySelector('.paintings-grid')) return;
    try {
      const response = await fetch('/');
      if (!response.ok) throw new Error('Home page returned ' + response.status);
      const all = read(new DOMParser().parseFromString(await response.text(), 'text/html'));
      if (all.length) paintings = all;
    } catch (error) {
      console.error('Showing this page only:', error);
    }
  }

  buildCollections();
  openFromAddress();
  loadAll().then(() => {
    buildCollections();
    if (current) describe();
    else if (location.hash) openFromAddress();
  });
})();
