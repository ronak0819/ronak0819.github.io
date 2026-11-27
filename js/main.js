/* Ronak Komandla — portfolio interactions. No dependencies. */
(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;

  /* --------------------------------------------------------
     Hero: the name resolves coarse to fine (1 → 64 blocks),
     the way CNLA generates a sentence level by level.
     -------------------------------------------------------- */
  const hero = $('.hero');
  const h1 = $('.hero__name');
  const canvas = $('.hero__resolve');
  const levelChips = $$('.hero__levels span');

  const photo = $('.hero__photo img');
  const markLoaded = () => hero.classList.add('is-loaded');
  if (photo.complete) requestAnimationFrame(markLoaded);
  else photo.addEventListener('load', markLoaded, { once: true });

  async function resolveName() {
    const reveal = () => h1.classList.remove('is-hidden');
    if (reduced || !canvas.getContext) { reveal(); return; }

    await Promise.race([document.fonts.ready, sleep(2500)]);
    await sleep(250);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const box = h1.getBoundingClientRect();
    const W = Math.round(box.width * dpr);
    const H = Math.round(box.height * dpr);
    if (!W || !H) { reveal(); return; }

    // Draw the real name off-screen, using the h1's own font settings.
    const off = document.createElement('canvas');
    off.width = W; off.height = H;
    const o = off.getContext('2d', { willReadFrequently: true });
    const colors = ['#EDF1E6', '#F4C95D'];
    $$('span', h1).forEach((span, i) => {
      const cs = getComputedStyle(span);
      const r = span.getBoundingClientRect();
      o.font = `${cs.fontWeight} ${parseFloat(cs.fontSize) * dpr}px ${cs.fontFamily}`;
      if ('fontStretch' in o) o.fontStretch = 'condensed';
      o.fillStyle = colors[i] || colors[0];
      o.textBaseline = 'alphabetic';
      const m = o.measureText(span.textContent);
      const asc = m.fontBoundingBoxAscent || parseFloat(cs.fontSize) * dpr * .8;
      const desc = m.fontBoundingBoxDescent || parseFloat(cs.fontSize) * dpr * .2;
      const top = (r.top - box.top) * dpr;
      const base = top + ((r.height * dpr) - (asc + desc)) / 2 + asc;
      o.fillText(span.textContent, (r.left - box.left) * dpr, base);
    });
    const px = o.getImageData(0, 0, W, H).data;

    canvas.width = W; canvas.height = H;
    const c = canvas.getContext('2d');
    const levels = [1, 2, 4, 8, 16, 32, 64];

    // Average colour and coverage of every block at a given level.
    function blocks(cols) {
      const cw = W / cols;
      const rows = Math.max(1, Math.round(H / cw));
      const ch = H / rows;
      const acc = new Float32Array(cols * rows * 5);
      const step = cols < 16 ? 3 : 2; // sample every few pixels; plenty for averages
      for (let y = 0; y < H; y += step) {
        const by = Math.min(rows - 1, (y / ch) | 0);
        for (let x = 0; x < W; x += step) {
          const i = (y * W + x) * 4;
          const a = px[i + 3] / 255;
          const k = (by * cols + Math.min(cols - 1, (x / cw) | 0)) * 5;
          acc[k] += px[i] * a; acc[k + 1] += px[i + 1] * a; acc[k + 2] += px[i + 2] * a;
          acc[k + 3] += a; acc[k + 4] += 1;
        }
      }
      return { cols, rows, cw, ch, acc };
    }

    function draw({ cols, rows, cw, ch, acc }) {
      c.clearRect(0, 0, W, H);
      const gap = cw > 10 * dpr ? Math.max(1, dpr) : 0;
      for (let by = 0; by < rows; by++) {
        for (let bx = 0; bx < cols; bx++) {
          const k = (by * cols + bx) * 5;
          const a = acc[k + 3];
          if (a <= 0) continue;
          const cov = a / acc[k + 4];
          if (cov < .03) continue;
          c.fillStyle = `rgba(${acc[k] / a | 0},${acc[k + 1] / a | 0},${acc[k + 2] / a | 0},${Math.min(1, cov * 1.35)})`;
          c.fillRect(bx * cw + gap / 2, by * ch + gap / 2, cw - gap, ch - gap);
        }
      }
    }

    const frames = levels.map(blocks);
    for (let i = 0; i < frames.length; i++) {
      draw(frames[i]);
      levelChips.forEach((chip, j) => chip.classList.toggle('is-on', j === i));
      await sleep(i < 2 ? 260 : 170);
    }
    reveal();
    canvas.classList.add('is-done');
    await sleep(700);
    levelChips.forEach((chip) => chip.classList.remove('is-on'));
    levelChips[levelChips.length - 1].classList.add('is-on');
  }
  resolveName();

  // Sunlight follows the pointer across the hero.
  const light = $('.hero__light');
  let lightRaf = 0;
  hero.addEventListener('pointermove', (e) => {
    if (reduced) return;
    cancelAnimationFrame(lightRaf);
    lightRaf = requestAnimationFrame(() => {
      const r = hero.getBoundingClientRect();
      light.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
      light.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
    });
  });

  /* --------------------------------------------------------
     About: each word lights up as it is read.
     -------------------------------------------------------- */
  const about = $('[data-lit]');
  const keyWords = /^(concepts|CNLA|MEDNEX|NEXUS)/;
  const words = about.textContent.trim().split(/\s+/);
  about.setAttribute('aria-label', words.join(' '));
  about.innerHTML = words
    .map((w) => `<span class="w${keyWords.test(w) ? ' k' : ''}" aria-hidden="true">${w}</span>`)
    .join(' ');
  const wordEls = $$('.w', about);

  function updateAbout(vh) {
    const r = about.getBoundingClientRect();
    const p = clamp((vh * .82 - r.top) / (r.height + vh * .25), 0, 1);
    const lit = p * (wordEls.length + 6);
    wordEls.forEach((el, i) => el.style.setProperty('--o', (.16 + clamp(lit - i, 0, 6) / 6 * .84).toFixed(3)));
  }

  /* --------------------------------------------------------
     Work: pinned horizontal gallery on large screens,
     a plain stacked list everywhere else.
     -------------------------------------------------------- */
  const work = $('#work');
  const track = $('#workTrack');
  const panels = $$('.panel', track);
  const N = panels.length;
  const idxEl = $('#workIndex');
  const barEl = $('#workBar');
  const prevBtn = $('#workPrev');
  const nextBtn = $('#workNext');
  const bigScreen = matchMedia('(min-width: 1000px) and (min-height: 680px)');
  let horizontal = false;
  let current = -1;

  function setMode() {
    root.style.setProperty('--vw', `${root.clientWidth}px`);
    horizontal = bigScreen.matches && !reduced;
    root.classList.toggle('h-scroll', horizontal);
    root.classList.toggle('no-h', !horizontal);
    if (!horizontal) track.style.removeProperty('--tx');
  }
  setMode();
  bigScreen.addEventListener?.('change', () => { setMode(); onScroll(); });

  function setCurrent(i) {
    if (i === current) return;
    current = i;
    panels.forEach((p, j) => p.classList.toggle('is-current', j === i));
    idxEl.textContent = i + 1;
    prevBtn.disabled = i === 0;
    nextBtn.disabled = i === N - 1;
    panelEnter(panels[i]);
  }

  function updateWork(vh) {
    if (!horizontal) return;
    const r = work.getBoundingClientRect();
    const total = work.offsetHeight - vh;
    const p = clamp(-r.top / total, 0, 1);
    const vw = document.documentElement.clientWidth;
    track.style.setProperty('--tx', `${-p * (N - 1) * vw}px`);
    barEl.style.setProperty('--p', (1 + p * (N - 1)) / N);
    if (r.top < vh * .5 && r.bottom > vh * .5) setCurrent(Math.round(p * (N - 1)));
  }

  function goTo(i) {
    i = clamp(i, 0, N - 1);
    if (!horizontal) { panels[i].scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); return; }
    const total = work.offsetHeight - innerHeight;
    window.scrollTo({ top: work.offsetTop + (i / (N - 1)) * total + 1, behavior: 'smooth' });
  }
  prevBtn.addEventListener('click', () => goTo(current - 1));
  nextBtn.addEventListener('click', () => goTo(current + 1));

  // Focus can scroll a clipped container sideways; the track handles position itself.
  const sticky = $('.work__sticky');
  sticky.addEventListener('scroll', () => { sticky.scrollLeft = 0; sticky.scrollTop = 0; });

  // Keep keyboard users oriented: tabbing into an off-screen panel slides to it.
  track.addEventListener('focusin', (e) => {
    if (!horizontal) return;
    const panel = e.target.closest('.panel');
    const i = panels.indexOf(panel);
    if (i !== -1 && i !== current) {
      const total = work.offsetHeight - innerHeight;
      window.scrollTo({ top: work.offsetTop + (i / (N - 1)) * total + 1 });
    }
  });

  document.addEventListener('keydown', (e) => {
    if (!horizontal || e.target.closest('input, textarea')) return;
    const r = work.getBoundingClientRect();
    if (r.top > 1 || r.bottom < innerHeight - 1) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(current + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(current - 1); }
  });

  // Stacked mode: mark panels current as they scroll into view.
  const panelObserver = new IntersectionObserver((entries) => {
    if (horizontal) return;
    entries.forEach((en) => { if (en.isIntersecting) setCurrent(panels.indexOf(en.target)); });
  }, { threshold: .45 });
  panels.forEach((p) => panelObserver.observe(p));

  const entered = new Set();
  function panelEnter(panel) {
    if (entered.has(panel.id)) return;
    entered.add(panel.id);
    if (panel.id === 'p-cnla') setTimeout(() => cnla.run(), 500);
    if (panel.id === 'p-mednex') med.parse();
  }

  /* --------------------------------------------------------
     Demo: CNLA — plan in concepts, then six levels of codes.
     -------------------------------------------------------- */
  const cnla = (() => {
    const qs = [
      { plan: ['book', 'location: on', 'table'], out: 'The book is on the table.' },
      { plan: ['bike', 'ownership', 'Meera'], out: 'The bike belongs to Meera.' },
      { plan: ['ice', 'transition: melt', 'water'], out: 'The ice melted into water.' },
    ];
    const LEVELS = [1, 2, 4, 8, 16, 32];
    const units = $('#cnlaUnits');
    const levelsEl = $('#cnlaLevels');
    const out = $('#cnlaOut');
    const go = $('#cnlaGo');
    const radios = $$('.cnla__qs button');
    let q = 0;
    let running = false;
    let token = 0;

    levelsEl.innerHTML = LEVELS.map((n) =>
      `<div class="cnla__row"><span>${n}</span><div class="cnla__cells" style="grid-template-columns:repeat(${n},1fr)">${'<i></i>'.repeat(n)}</div></div>`
    ).join('');
    const rows = $$('.cnla__row', levelsEl);

    function hash(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

    function reset() {
      token++;
      running = false;
      go.disabled = false;
      units.innerHTML = qs[q].plan.map((u) => `<li>${u}</li>`).join('');
      rows.forEach((r) => { r.classList.remove('lit'); $$('i', r).forEach((i) => i.classList.remove('on')); });
      out.innerHTML = '&nbsp;';
    }

    async function run() {
      if (running) return;
      reset();
      running = true;
      go.disabled = true;
      const my = token;
      const step = reduced ? 0 : 1;
      const lis = $$('li', units);
      for (const li of lis) { li.classList.add('on'); await sleep(240 * step); if (my !== token) return; }
      for (let l = 0; l < rows.length; l++) {
        const row = rows[l];
        row.classList.add('lit');
        // every code in a level is predicted at once
        $$('i', row).forEach((cell, k) => {
          const h = hash(`${qs[q].out}|${l}|${k}`);
          cell.style.setProperty('--h', 30 + (h % 120));
          cell.style.setProperty('--l', `${38 + (h >> 8) % 40}%`);
          cell.classList.add('on');
        });
        await sleep(300 * step);
        if (my !== token) return;
      }
      out.innerHTML = qs[q].out.split('').map((ch) => `<span class="ch">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('');
      out.setAttribute('aria-label', qs[q].out);
      const chs = $$('.ch', out);
      chs.forEach((el, i) => setTimeout(() => el.classList.add('on'), i * 18 * step));
      await sleep(chs.length * 18 * step + 200);
      running = false;
      go.disabled = false;
      go.textContent = 'Generate again';
    }

    radios.forEach((b) => b.addEventListener('click', () => {
      q = +b.dataset.q;
      radios.forEach((r) => r.setAttribute('aria-checked', String(r === b)));
      go.textContent = 'Generate answer';
      reset();
      run();
    }));
    radioKeys(radios);
    go.addEventListener('click', run);
    reset();
    return { run };
  })();

  function radioKeys(list) {
    list.forEach((b, i) => {
      b.tabIndex = (b.getAttribute('aria-checked') ?? b.getAttribute('aria-selected')) === 'true' ? 0 : -1;
      b.addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        const n = list[(i + d + list.length) % list.length];
        list.forEach((x) => (x.tabIndex = -1));
        n.tabIndex = 0;
        n.focus({ preventScroll: true });
        n.click();
      });
      b.addEventListener('click', () => { list.forEach((x) => (x.tabIndex = -1)); b.tabIndex = 0; });
    });
  }

  /* --------------------------------------------------------
     Demo: NEXUS — observe, decide, ask, act, verify, remember.
     -------------------------------------------------------- */
  (() => {
    const steps = $$('#nexusSteps li');
    const arc = $('#nexusArc');
    const runBtn = $('#nexusRun');
    const ask = $('#nexusAsk');
    const allow = $('#nexusAllow');
    const deny = $('#nexusDeny');
    const log = $('#nexusLog');
    const C = 2 * Math.PI * 120;
    arc.style.strokeDasharray = C;
    arc.style.strokeDashoffset = C;

    steps.forEach((li, i) => {
      const a = (-90 + i * 60) * Math.PI / 180;
      li.style.setProperty('--x', `${50 + 37.5 * Math.cos(a)}%`);
      li.style.setProperty('--y', `${50 + 37.5 * Math.sin(a)}%`);
    });

    const msgs = [
      'Observing: 42 files in Downloads, 5 file types.',
      'Decided: group by type into Images, Documents, Archives, Installers, Video.',
      'Waiting for your permission.',
      'Acting: moving files.',
      'Verifying: 42 of 42 files in place, nothing overwritten.',
      'Remembered: saved as a procedure for next time.',
    ];

    function show(k, waiting) {
      steps.forEach((li, i) => {
        li.classList.toggle('done', i < k);
        li.classList.toggle('now', i === k && !waiting);
        li.classList.toggle('wait', i === k && waiting);
      });
      arc.style.strokeDashoffset = C * (1 - (k + (waiting ? .5 : 1)) / steps.length);
      log.textContent = msgs[k];
    }
    function clear() {
      steps.forEach((li) => li.classList.remove('done', 'now', 'wait'));
      arc.style.strokeDashoffset = C;
    }

    const t = reduced ? 0 : 1;
    let decision = null;

    async function run() {
      runBtn.disabled = true;
      clear();
      show(0); await sleep(800 * t);
      show(1); await sleep(900 * t);
      show(2, true);
      ask.hidden = false;
      allow.focus({ preventScroll: true });
      const ok = await new Promise((res) => (decision = res));
      ask.hidden = true;
      if (!ok) {
        clear();
        log.textContent = 'Denied. Nothing on your machine was changed.';
      } else {
        show(3); await sleep(900 * t);
        show(4); await sleep(900 * t);
        show(5); await sleep(900 * t);
        steps.forEach((li) => { li.classList.remove('now'); li.classList.add('done'); });
        log.textContent = 'Done. 42 files sorted into 5 folders, and NEXUS remembers how.';
      }
      runBtn.disabled = false;
      runBtn.textContent = 'Run again';
      runBtn.focus({ preventScroll: true });
    }
    runBtn.addEventListener('click', run);
    allow.addEventListener('click', () => decision && decision(true));
    deny.addEventListener('click', () => decision && decision(false));
  })();

  /* --------------------------------------------------------
     Demo: MEDNEX — finite phrase list, misspellings, negation.
     -------------------------------------------------------- */
  const med = (() => {
    const input = $('#medIn');
    const tokensEl = $('#medTokens');
    const yes = $('#medYes');
    const no = $('#medNo');

    const vocab = [
      ['sore throat', ['sore throat', 'throat pain', 'throat ache', 'throat hurts', 'sore throught']],
      ['runny nose', ['runny nose', 'runy nose', 'running nose', 'blocked nose', 'stuffy nose']],
      ['cold', ['common cold', 'cold']],
      ['cough', ['cough', 'coughing', 'caugh', 'cogh']],
      ['fever', ['fever', 'feaver', 'fevar', 'temperature']],
      ['headache', ['headache', 'head ache', 'hedache', 'head pain']],
      ['stomach pain', ['stomach pain', 'stomach ache', 'stomachache', 'stomache', 'tummy ache', 'belly pain']],
      ['nausea', ['nausea', 'nauseous', 'feel sick', 'feeling sick']],
      ['tiredness', ['tiredness', 'tired', 'fatigue', 'exhausted']],
      ['sneezing', ['sneezing', 'sneeze', 'sneezes']],
    ];
    const urgent = ['chest pain', 'cant breathe', "can't breathe", 'difficulty breathing', 'trouble breathing', 'fainted'];
    const typos = { 'runy nose': 'runny', feaver: 'fever', fevar: 'fever', hedache: 'headache', stomache: 'stomach ache', caugh: 'cough', cogh: 'cough', 'sore throught': 'throat' };
    const negators = ['no', 'not', 'without', 'never', 'none', "don't", 'dont', "haven't", 'havent', "didn't", 'didnt'];
    const breakers = ['but', 'however', 'though', 'although', 'yet', 'except'];

    const phrases = [];
    vocab.forEach(([label, list]) => list.forEach((p) => phrases.push({ p: p.split(' '), label, raw: p })));
    urgent.forEach((p) => phrases.push({ p: p.split(' '), label: p, raw: p, urgent: true }));
    phrases.sort((a, b) => b.p.length - a.p.length);

    const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

    function parse() {
      const text = input.value;
      const parts = text.split(/(\s+|[,.;!?]+)/).filter((s) => s !== '');
      const words = parts.map((s, i) => ({ s, i, w: s.toLowerCase().replace(/[^a-z']/g, '') }));
      const real = words.filter((x) => x.w);
      const marks = new Map();
      const found = new Map();
      let negated = false;

      for (let k = 0; k < real.length; k++) {
        const prevPart = parts[real[k].i - 1] || '';
        if (/[.;!?]/.test(prevPart)) negated = false;
        if (breakers.includes(real[k].w)) { negated = false; continue; }
        if (negators.includes(real[k].w)) { negated = true; marks.set(real[k].i, { cls: 'neg' }); continue; }
        if (real[k].w === 'and' && ['i', 'have', 'my', 'im', "i'm"].includes(real[k + 1]?.w)) negated = false;

        const hit = phrases.find((ph) => ph.p.every((t, j) => real[k + j]?.w === t.replace(/[^a-z']/g, '')));
        if (!hit) continue;
        const span = real.slice(k, k + hit.p.length);
        const fix = typos[hit.raw];
        const isNeg = negated && !hit.urgent;
        span.forEach((x, j) => marks.set(x.i, { cls: isNeg ? 'miss' : 'hit', fix: j === 0 ? fix : null, cont: j > 0 }));
        if (!found.has(hit.label) || !isNeg) found.set(hit.label, { neg: isNeg, urgent: hit.urgent, from: span.map((x) => x.s).join(' '), fix });
        k += hit.p.length - 1;
      }

      // Render the sentence with phrases merged into single highlighted spans.
      let html = '';
      for (let i = 0; i < parts.length; i++) {
        const m = marks.get(i);
        if (!m) { html += /^\s+$/.test(parts[i]) ? ' ' : `<span>${esc(parts[i])}</span>`; continue; }
        if (m.cls === 'neg') { html += `<span class="neg">${esc(parts[i])}</span>`; continue; }
        let j = i; let txt = parts[i];
        while (marks.get(j + 2)?.cont && /^\s+$/.test(parts[j + 1])) { txt += ' ' + parts[j + 2]; j += 2; }
        html += `<span class="${m.cls}${m.fix ? ' fix' : ''}"${m.fix ? ` data-fix="read as ${m.fix}"` : ''}>${esc(txt)}</span>`;
        i = j;
      }
      tokensEl.innerHTML = html;

      const pos = [...found].filter(([, v]) => !v.neg);
      const neg = [...found].filter(([, v]) => v.neg);
      yes.innerHTML = pos.length
        ? pos.map(([label, v]) => v.urgent
          ? `<li><strong>Urgent warning phrase</strong><small>MEDNEX tells you to contact local emergency help.</small></li>`
          : `<li>${esc(label)}<small>${v.fix ? `from “${esc(v.from)}”, a known misspelling` : `matched “${esc(v.from)}”`}</small></li>`).join('')
        : '<li class="empty">Nothing matched. MEDNEX would ask you to rephrase.</li>';
      no.innerHTML = neg.length
        ? neg.map(([label, v]) => `<li>${esc(label)}<small>you said “${esc(v.from)}” after a negation</small></li>`).join('')
        : '<li class="empty">None</li>';
    }

    let timer;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(parse, 120); });
    parse();
    return { parse };
  })();

  /* --------------------------------------------------------
     Demo: Zepto capstone — three module pipelines.
     -------------------------------------------------------- */
  (() => {
    const mods = [
      { steps: ['Scrape product listings', 'Clean and normalise prices', 'Convert currency', 'Load into SQLite', 'Analyse with SQL and pandas'], cmd: 'python data_pipeline\\main.py' },
      { steps: ['Profile the Titanic data', 'Exploratory data analysis', 'Train classifiers', 'Handle class imbalance', 'Tune and compare', 'Fit a regression'], cmd: 'python analytics\\02_modeling.py' },
      { steps: ['Ingest support documents', 'Embed with Sentence Transformers', 'Store vectors in ChromaDB', 'Route the question with LangGraph', 'Validate with Pydantic', 'Answer over FastAPI'], cmd: 'uvicorn support_assistant.main:app --reload' },
    ];
    const tabs = $$('.zep__tabs button');
    const flow = $('#zepFlow');
    const cmd = $('#zepCmd');
    function show(m) {
      tabs.forEach((t, i) => t.setAttribute('aria-selected', String(i === m)));
      flow.innerHTML = mods[m].steps.map((s, i) => `<li style="animation-delay:${i * 70}ms"><b>${s}</b></li>`).join('');
      cmd.textContent = mods[m].cmd;
    }
    tabs.forEach((t) => t.addEventListener('click', () => show(+t.dataset.m)));
    radioKeys(tabs);
    show(0);
  })();

  /* --------------------------------------------------------
     Contact: the headline stretches with the pointer.
     -------------------------------------------------------- */
  const contact = $('.contact');
  const big = $('.contact__big');
  contact.addEventListener('pointermove', (e) => {
    if (reduced) return;
    const r = contact.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    big.style.setProperty('--cw', `${Math.round(58 + x * 50)}%`);
  });
  contact.addEventListener('pointerleave', () => big.style.removeProperty('--cw'));

  /* --------------------------------------------------------
     Nav state, active section, and the scroll loop.
     -------------------------------------------------------- */
  const nav = $('#nav');
  const navLinks = $$('.nav__links a');
  const sections = navLinks.map((a) => $(a.getAttribute('href')));
  const photoWrap = $('.hero__photo');

  let ticking = false;
  function onScroll() {
    ticking = false;
    const vh = innerHeight;
    const y = scrollY;
    nav.classList.toggle('is-scrolled', y > 20);
    const wr = work.getBoundingClientRect();
    nav.classList.toggle('is-light', wr.top <= 68 && wr.bottom > 68);

    let active = -1;
    sections.forEach((s, i) => { const r = s.getBoundingClientRect(); if (r.top <= vh * .4 && r.bottom > vh * .4) active = i; });
    navLinks.forEach((a, i) => a.classList.toggle('is-active', i === active));

    if (!reduced && y < vh) photoWrap.style.setProperty('--py', `${y * .12}px`);
    updateAbout(vh);
    updateWork(vh);
  }
  const requestTick = () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } };
  addEventListener('scroll', requestTick, { passive: true });
  addEventListener('resize', () => { setMode(); requestTick(); });
  onScroll();
})();
