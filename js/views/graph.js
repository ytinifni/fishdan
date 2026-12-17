// Link map of fiches: a simple force-directed layout on a canvas
import * as store from '../store.js';
import { toFa } from '../util.js';
import { icon, topbar, empty, ficheRow } from '../ui.js';
import { similarCards } from '../keywords.js';
import { textScale } from '../theme.js';

let withSimilar = false;
// Removes the resize listener of the currently drawn map (re-renders replace it)
let offResize = null;

function buildGraph() {
  const nodes = new Map();
  const edges = [];
  const seen = new Set();
  const node = (c) => {
    if (!nodes.has(c.id)) nodes.set(c.id, { id: c.id, c, x: 0, y: 0, vx: 0, vy: 0, deg: 0 });
    return nodes.get(c.id);
  };
  const edge = (a, b, kind) => {
    const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    const na = node(a);
    const nb = node(b);
    na.deg++;
    nb.deg++;
    edges.push({ a: na, b: nb, kind });
  };
  const all = store.cards();
  for (const c of all) for (const id of c.links) {
    const o = store.card(id);
    if (o && o.id !== c.id) edge(c, o, 'link');
  }
  if (withSimilar) for (const c of all) for (const { card } of similarCards(c, { limit: 2, min: 0.3 })) edge(c, card, 'similar');
  return { nodes: [...nodes.values()], edges };
}

// Layout: repulsion between all nodes, attraction along edges, gentle pull to the center
function layout({ nodes, edges }) {
  const n = nodes.length;
  const R = 40 * Math.sqrt(n);
  nodes.forEach((p, i) => {
    const a = i * 2.399963; // Golden angle for the initial spread
    const r = R * Math.sqrt((i + 0.5) / n);
    p.x = r * Math.cos(a);
    p.y = r * Math.sin(a);
  });
  for (let step = 0; step < 300; step++) {
    const temp = 1 - step / 300;
    for (let i = 0; i < n; i++) {
      const p = nodes[i];
      for (let j = i + 1; j < n; j++) {
        const q = nodes[j];
        let dx = p.x - q.x;
        let dy = p.y - q.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 0.01) {
          dx = Math.random() - 0.5;
          dy = Math.random() - 0.5;
          d2 = 0.5;
        }
        if (d2 > 90000) continue;
        const f = 1800 / d2;
        p.vx += dx * f;
        p.vy += dy * f;
        q.vx -= dx * f;
        q.vy -= dy * f;
      }
    }
    for (const e of edges) {
      const dx = e.b.x - e.a.x;
      const dy = e.b.y - e.a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = ((d - (e.kind === 'link' ? 70 : 100)) / d) * 0.06;
      e.a.vx += dx * f;
      e.a.vy += dy * f;
      e.b.vx -= dx * f;
      e.b.vy -= dy * f;
    }
    for (const p of nodes) {
      p.vx -= p.x * 0.004;
      p.vy -= p.y * 0.004;
      const v = Math.hypot(p.vx, p.vy);
      const max = 30 * temp + 1;
      if (v > max) {
        p.vx *= max / v;
        p.vy *= max / v;
      }
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.5;
      p.vy *= 0.5;
    }
  }
}

export function render(view, focusId) {
  offResize?.();
  offResize = null;
  const g = buildGraph();
  const nLinks = g.edges.filter((e) => e.kind === 'link').length;

  view.innerHTML = `
    ${topbar({ title: 'نقشه‌ی پیوندها', sub: g.nodes.length ? `${toFa(g.nodes.length)} فیش، ${toFa(g.edges.length)} پیوند` : '', back: '#/topics' })}
    <main class="page graph-page">
      <label class="check graph-toggle"><input type="checkbox" data-similar ${withSimilar ? 'checked' : ''}> فیش‌های هم‌محتوا را هم وصل کن <small>(خط‌چین)</small></label>
      ${
        g.nodes.length
          ? `<div class="graph-box">
              <canvas aria-label="نقشه‌ی پیوند فیش‌ها"></canvas>
              <div class="graph-zoom">
                <button class="icon-btn" data-zoom="1.3" aria-label="بزرگ‌نمایی">${icon('plus')}</button>
                <button class="icon-btn" data-zoom="0.77" aria-label="کوچک‌نمایی">${icon('minus')}</button>
                <button class="icon-btn" data-fit aria-label="نمای کامل">${icon('scan')}</button>
              </div>
            </div>
            <div class="graph-pick" hidden></div>
            <p class="hint">روی هر نقطه بزنید تا فیش و پیوندهایش را ببینید. با کشیدن جابه‌جا کنید و با دو انگشت (یا چرخ موس) بزرگ و کوچک کنید. نقطه‌های بزرگ‌تر پیوند بیشتری دارند.</p>`
          : empty({
              title: nLinks ? '' : 'هنوز پیوندی بین فیش‌ها نیست',
              text: 'در صفحه‌ی هر فیش با «پیوند به فیش» آن را به فیش‌های دیگر وصل کنید تا اینجا نقشه‌ی ارتباط ایده‌ها را ببینید. یا گزینه‌ی بالا را بزنید تا فیش‌های هم‌محتوا خودکار وصل شوند.',
            })
      }
    </main>`;

  view.querySelector('[data-similar]').onchange = (e) => {
    withSimilar = e.target.checked;
    render(view, focusId);
  };
  if (!g.nodes.length) return;

  layout(g);
  const canvas = view.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const pickEl = view.querySelector('.graph-pick');
  const css = getComputedStyle(document.documentElement);
  const col = (v) => css.getPropertyValue(v).trim();
  const theme = { ink: col('--ink'), ink3: col('--ink-3'), line: col('--line'), accent: col('--accent'), paper: col('--paper'), soft: col('--accent-soft') };
  const radius = (p) => 5 + Math.min(9, Math.sqrt(p.deg) * 2.4);

  let scale = 1;
  let ox = 0;
  let oy = 0;
  let selected = focusId ? g.nodes.find((p) => p.id === focusId) || null : null;
  let W = 0;
  let H = 0;

  const fit = () => {
    const xs = g.nodes.map((p) => p.x);
    const ys = g.nodes.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    // Screen-space margins: room for half a label at the sides and a label line on top
    const padX = Math.min(80, W / 4);
    const padY = 40;
    scale = Math.min(2, (W - 2 * padX) / Math.max(1, maxX - minX), (H - 2 * padY) / Math.max(1, maxY - minY));
    ox = W / 2 - ((minX + maxX) / 2) * scale;
    oy = H / 2 - ((minY + maxY) / 2) * scale;
  };
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    W = r.width;
    H = r.height;
    const dpr = devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const neighbors = (p) => new Set(g.edges.filter((e) => e.a === p || e.b === p).flatMap((e) => [e.a, e.b]));

  const draw = () => {
    const fs = textScale();
    ctx.clearRect(0, 0, W, H);
    const near = selected ? neighbors(selected) : null;
    ctx.lineCap = 'round';
    for (const e of g.edges) {
      const on = selected && (e.a === selected || e.b === selected);
      ctx.strokeStyle = on ? theme.accent : theme.line;
      ctx.globalAlpha = selected && !on ? 0.35 : 1;
      ctx.lineWidth = on ? 2.5 : 1.5;
      ctx.setLineDash(e.kind === 'similar' ? [4, 5] : []);
      ctx.beginPath();
      ctx.moveTo(ox + e.a.x * scale, oy + e.a.y * scale);
      ctx.lineTo(ox + e.b.x * scale, oy + e.b.y * scale);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const p of g.nodes) {
      const x = ox + p.x * scale;
      const y = oy + p.y * scale;
      const r = radius(p) * Math.max(0.7, Math.min(1.4, scale));
      const dim = near && !near.has(p);
      ctx.globalAlpha = dim ? 0.3 : 1;
      ctx.beginPath();
      ctx.arc(x, y, r + 2, 0, Math.PI * 2);
      ctx.fillStyle = theme.paper; // Ring in the background color, to separate overlapping nodes
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = p === selected ? theme.accent : near?.has(p) ? theme.accent : theme.ink3;
      ctx.fill();
      // Labels: for the selected node and its neighbors, or well-linked nodes when zoomed in
      if (p === selected || near?.has(p) || (scale > 1.1 && p.deg >= 3)) {
        const text = (p.c.text || '[بدون متن]').replace(/\s+/g, ' ');
        const label = text.length > 22 ? `${text.slice(0, 22)}…` : text;
        ctx.font = `${p === selected ? 700 : 500} ${12 * fs}px Vazirmatn, sans-serif`;
        ctx.direction = 'rtl';
        ctx.textAlign = 'center';
        // Keep the label inside the canvas: nudge it in from the sides, and put it
        // under the node when there is no room above
        const half = ctx.measureText(label).width / 2 + 6;
        const lx = half * 2 >= W ? W / 2 : Math.min(W - half, Math.max(half, x));
        const ly = y - r - 7 < 16 ? y + r + 18 : y - r - 7;
        ctx.lineWidth = 4;
        ctx.strokeStyle = theme.paper;
        ctx.strokeText(label, lx, ly);
        ctx.fillStyle = theme.ink;
        ctx.fillText(label, lx, ly);
      }
    }
    ctx.globalAlpha = 1;
  };

  const showPick = () => {
    if (!selected) {
      pickEl.hidden = true;
      return;
    }
    const n = neighbors(selected).size - 1;
    pickEl.hidden = false;
    pickEl.innerHTML = `${ficheRow(selected.c)}<small>${toFa(n)} فیش مرتبط</small>`;
  };

  // ---------- Pan, zoom, select ----------
  const pointers = new Map();
  let moved = false;
  let pinch = null;
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const zoomAt = (f, x, y) => {
    const s = Math.max(0.2, Math.min(5, scale * f));
    ox = x - ((x - ox) * s) / scale;
    oy = y - ((y - oy) * s) / scale;
    scale = s;
    draw();
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, at(e));
    moved = false;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    const cur = at(e);
    pointers.set(e.pointerId, cur);
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt(d / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
      pinch.d = d;
      moved = true;
      return;
    }
    if (Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y) > 0) {
      ox += cur.x - prev.x;
      oy += cur.y - prev.y;
      if (Math.hypot(cur.x - prev.x, cur.y - prev.y) > 1) moved = true;
      draw();
    }
  });
  const up = (e) => {
    const pos = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (moved || !pos || e.type === 'pointercancel') return;
    // Nearest node (the touch target is larger than the node itself)
    let best = null;
    let bestD = 24;
    for (const p of g.nodes) {
      const d = Math.hypot(ox + p.x * scale - pos.x, oy + p.y * scale - pos.y);
      if (d < bestD) {
        best = p;
        bestD = d;
      }
    }
    selected = best === selected ? null : best;
    draw();
    showPick();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = at(e);
      zoomAt(e.deltaY < 0 ? 1.15 : 0.87, p.x, p.y);
    },
    { passive: false },
  );
  view.querySelectorAll('[data-zoom]').forEach((b) => (b.onclick = () => zoomAt(Number(b.dataset.zoom), W / 2, H / 2)));
  view.querySelector('[data-fit]').onclick = () => (fit(), draw());

  const onResize = () => {
    resize();
    draw();
  };
  resize();
  fit();
  if (selected) {
    ox = W / 2 - selected.x * scale;
    oy = H / 2 - selected.y * scale;
  }
  draw();
  showPick();
  addEventListener('resize', onResize);
  offResize = () => removeEventListener('resize', onResize);
  return () => {
    offResize?.();
    offResize = null;
  };
}
