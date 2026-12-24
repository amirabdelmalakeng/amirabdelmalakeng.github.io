// The fixed-size page images keep every sheet readable with scripts off or from a local copy.
// On the web, Mozilla PDF.js adds high-resolution rendering and selectable text.
(() => {
  const get = id => document.getElementById(id);
  const reader = get('document');
  const stack = get('sheets');
  const sheets = Array.from(stack.querySelectorAll('.sheet'));
  const input = get('page-number');
  const progress = document.querySelector('.progress');
  const steps = [0.65, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5, 3];
  let zoom = steps.indexOf(1);
  let current = 1;
  let frame = 0;

  function followScroll() {
    frame = 0;
    const center = reader.getBoundingClientRect().top + Math.min(reader.clientHeight / 2, sheets[0].getBoundingClientRect().height * 0.48);
    let distance = Infinity;
    for (const [i, sheet] of sheets.entries()) {
      const bounds = sheet.getBoundingClientRect();
      const delta = Math.abs((bounds.top + bounds.bottom) / 2 - center);
      if (delta < distance) { current = i + 1; distance = delta; }
    }
    if (reader.scrollTop <= 1) current = 1;
    if (reader.scrollTop + reader.clientHeight >= reader.scrollHeight - 1) current = sheets.length;
    if (document.activeElement !== input) input.value = String(current);
    const fraction = reader.scrollTop / Math.max(1, reader.scrollHeight - reader.clientHeight);
    progress.style.transform = 'scaleX(' + Math.max(0, Math.min(1, fraction)) + ')';
  }

  function queueScroll() {
    if (!frame) frame = requestAnimationFrame(followScroll);
  }
  reader.addEventListener('scroll', queueScroll, { passive: true });
  window.addEventListener('resize', queueScroll);
  input.addEventListener('focus', () => input.select());
  input.addEventListener('blur', () => { input.value = String(current); });
  input.form.addEventListener('submit', event => {
    event.preventDefault();
    const number = Number(input.value);
    if (Number.isInteger(number) && number >= 1 && number <= sheets.length) {
      const top = sheets[number - 1].getBoundingClientRect().top - reader.getBoundingClientRect().top;
      reader.scrollTop += top - 6;
    }
    reader.focus({ preventScroll: true });
    followScroll();
  });

  function zoomTo(index) {
    followScroll();
    const target = sheets[current - 1];
    const old = target.getBoundingClientRect();
    const center = reader.getBoundingClientRect().top + Math.min(reader.clientHeight / 2, sheets[0].getBoundingClientRect().height * 0.48);
    const relY = (center - old.top) / old.height;
    const relX = (reader.clientWidth / 2 - old.left) / old.width;
    zoom = Math.max(0, Math.min(steps.length - 1, index));
    stack.style.setProperty('--zoom', steps[zoom]);
    get('zoom-value').textContent = Math.round(steps[zoom] * 100) + '%';
    get('out').disabled = zoom === 0;
    get('in').disabled = zoom === steps.length - 1;
    const bounds = target.getBoundingClientRect();
    reader.scrollTop += bounds.top + relY * bounds.height - center;
    reader.scrollLeft += bounds.left + relX * bounds.width - reader.clientWidth / 2;
    followScroll();
  }
  get('in').addEventListener('click', () => zoomTo(zoom + 1));
  get('out').addEventListener('click', () => zoomTo(zoom - 1));
  get('reset').addEventListener('click', () => zoomTo(steps.indexOf(1)));
  document.querySelector('.controls').hidden = false;
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target === input) return;
    if (e.key === '+' || e.key === '=') zoomTo(zoom + 1);
    if (e.key === '-') zoomTo(zoom - 1);
    if (e.key === '0') zoomTo(steps.indexOf(1));
    if (e.target === document.body && ['PageDown','PageUp','Home','End','ArrowDown','ArrowUp',' '].includes(e.key))
      reader.focus({ preventScroll: true });
  });
  followScroll();

  // Keep only the canvases near the viewport, including on the 30-page rotorcraft report.
  async function enhance() {
    if (location.protocol === 'file:' || !window.IntersectionObserver || !window.ResizeObserver) return;
    const base = new URL('../pdfjs/', document.baseURI);
    const pdfjs = await import(new URL('pdf.min.js', base).href);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.js', base).href;
    const pdf = await pdfjs.getDocument({
      url: new URL(reader.dataset.pdf, document.baseURI).href,
      standardFontDataUrl: new URL('fonts/',base).href,
      useWasm: false, isEvalSupported: false, useSystemFonts: false
    }).promise;
    if (pdf.numPages !== sheets.length) return;
    const running = new Map();
    const visible = new Set();
    function cancel(sheet) {
      const state = running.get(sheet);
      if (state) {
        state.task?.cancel();
        state.layer?.cancel();
        running.delete(sheet);
      }
    }
    function release(sheet) {
      cancel(sheet);
      sheet.querySelectorAll('canvas,.text-layer').forEach(el => el.remove());
      sheet.querySelector('img').removeAttribute('aria-hidden');
    }
    async function render(sheet) {
      const width = sheet.getBoundingClientRect().width;
      const pixels = Math.min(2240, Math.round(width * Math.max(1.6, window.devicePixelRatio || 1)));
      const key = width + '/' + pixels;
      if (running.get(sheet)?.key === key) return;
      cancel(sheet);
      const state = {key};
      running.set(sheet,state);
      const active = () => running.get(sheet) === state;
      try {
        const page = await pdf.getPage(sheets.indexOf(sheet) + 1);
        if (!active()) return;
        const unit = page.getViewport({scale: 1});
        const viewport = page.getViewport({scale: pixels / unit.width});
        const canvas = document.createElement('canvas');
        canvas.width = pixels;
        canvas.height = Math.ceil(viewport.height);
        canvas.setAttribute('aria-hidden','true');
        state.task = page.render({canvasContext: canvas.getContext('2d', {alpha:false}),viewport});
        await state.task.promise;
        if (!active()) return;
        state.task = null;
        sheet.querySelector('canvas')?.remove();
        sheet.querySelector('.text-layer')?.remove();
        sheet.append(canvas);
        const overlay = document.createElement('div');
        overlay.className = 'text-layer';
        overlay.style.setProperty('--total-scale-factor',width / unit.width);
        const text = await page.getTextContent();
        if (!active() || !text.items.length) return;
        state.layer = new pdfjs.TextLayer({
          container: overlay, textContentSource: text, viewport: page.getViewport({scale: width / unit.width})
        });
        await state.layer.render();
        if (!active()) return;
        state.layer = null;
        sheet.querySelector('img').setAttribute('aria-hidden','true');
        sheet.append(overlay);
      } catch (error) {
        if (active()) {
          release(sheet);
          console.warn('Using the included page image.', error);
        }
      }
    }
    const range = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const sheet = entry.target;
        if (entry.isIntersecting) { visible.add(sheet); render(sheet); }
        else { visible.delete(sheet); release(sheet); }
      }
    }, {root: reader, rootMargin:'420px 0px'});
    sheets.forEach(sheet => range.observe(sheet));
    let timer;
    const resize = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => visible.forEach(render), 125);
    });
    resize.observe(stack);
  }
  enhance().catch(error => console.warn('Using the included report pages.', error));
})();
