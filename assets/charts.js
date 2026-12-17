/* =========================================================
   Petite bibliothèque de graphiques (sans dépendance)
   - Charts.hbar       : barres horizontales classées
   - Charts.diverging  : barres +/- autour de zéro (solde mercato)
   - Charts.columns    : colonnes verticales
   - Charts.scatter    : nuage de points (avec droite de tendance)
   Tous les graphiques ont une infobulle au survol et un clic optionnel.
   ========================================================= */
(function () {
  const SERIES = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
  const tip = () => document.getElementById("tip");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function showTip(evt, html) {
    const t = tip();
    t.innerHTML = html;
    t.hidden = false;
    const pad = 14, w = t.offsetWidth, h = t.offsetHeight;
    let x = evt.clientX + pad, y = evt.clientY + pad;
    if (x + w > window.innerWidth - 8) x = evt.clientX - w - pad;
    if (y + h > window.innerHeight - 8) y = evt.clientY - h - pad;
    t.style.left = x + "px";
    t.style.top = y + "px";
  }
  function hideTip() { tip().hidden = true; }
  function bindTip(node, html) {
    node.addEventListener("mousemove", (e) => showTip(e, html));
    node.addEventListener("mouseleave", hideTip);
  }

  function emptyState(el, msg) {
    el.innerHTML = `<div class="empty small">${esc(msg || "Pas de données pour ce filtre.")}</div>`;
  }

  /* ---------- barres horizontales ---------- */
  function hbar(el, data, opt = {}) {
    if (!data.length) return emptyState(el, opt.empty);
    const fmt = opt.fmt || ((v) => v);
    const max = Math.max(...data.map((d) => d.value || 0), opt.ref ? opt.ref.value * 1.08 : 0) || 1;
    const anySel = data.some((d) => d.selected);
    el.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "hbar";
    wrap.setAttribute("role", "list");
    if (opt.ref) {
      const lg = document.createElement("div");
      lg.className = "ref-legend";
      lg.innerHTML = `<span class="ref-swatch"></span>${esc(opt.ref.label)}`;
      wrap.appendChild(lg);
    }
    data.forEach((d) => {
      const row = document.createElement("div");
      row.className = "hbar-row" + (opt.onClick ? " click" : "") + (anySel && !d.selected ? " dim" : "");
      row.setAttribute("role", "listitem");
      row.setAttribute("aria-label", `${d.label} : ${fmt(d.value)}`);
      const ref = opt.ref ? `<div class="ref-line" style="left:${(100 * opt.ref.value) / max}%"></div>` : "";
      row.innerHTML = `
        <div class="hbar-label" title="${esc(d.label)}">${d.color ? `<span class="dot" style="background:${d.color}"></span>` : ""}${esc(d.label)}${d.sub ? `<small>${esc(d.sub)}</small>` : ""}</div>
        <div class="hbar-track"><div class="hbar-fill" style="width:${Math.max(0.5, (100 * (d.value || 0)) / max)}%;${d.color ? `background:${d.color}` : ""}"></div>${ref}</div>
        <div class="hbar-value">${esc(fmt(d.value))}</div>`;
      bindTip(row, `<b>${esc(d.label)}</b><span>${esc(d.tip || fmt(d.value))}</span>`);
      if (opt.onClick) row.addEventListener("click", () => { hideTip(); opt.onClick(d); });
      wrap.appendChild(row);
    });
    el.appendChild(wrap);
  }

  /* ---------- barres divergentes ---------- */
  function diverging(el, data, opt = {}) {
    if (!data.length) return emptyState(el, opt.empty);
    const fmt = opt.fmt || ((v) => v);
    const max = Math.max(...data.map((d) => Math.abs(d.value || 0))) || 1;
    const anySel = data.some((d) => d.selected);
    el.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "hbar";
    data.forEach((d) => {
      const pct = (50 * Math.abs(d.value || 0)) / max;
      const row = document.createElement("div");
      row.className = "hbar-row" + (opt.onClick ? " click" : "") + (anySel && !d.selected ? " dim" : "");
      row.innerHTML = `
        <div class="hbar-label" title="${esc(d.label)}">${esc(d.label)}</div>
        <div class="div-track"><div class="axis"></div><div class="bar ${d.value >= 0 ? "pos" : "neg"}" style="width:${Math.max(0.4, pct)}%;${anySel && !d.selected ? "opacity:.35" : ""}"></div></div>
        <div class="hbar-value ${d.value >= 0 ? "up" : "down"}">${d.value > 0 ? "+" : ""}${esc(fmt(d.value))}</div>`;
      bindTip(row, `<b>${esc(d.label)}</b><span>${esc(d.tip || fmt(d.value))}</span>`);
      if (opt.onClick) row.addEventListener("click", () => { hideTip(); opt.onClick(d); });
      wrap.appendChild(row);
    });
    el.appendChild(wrap);
  }

  /* ---------- outils d'échelle ---------- */
  function niceTicks(min, max, count = 5) {
    if (min === max) { max = min + 1; }
    const span = max - min;
    const step0 = Math.pow(10, Math.floor(Math.log10(span / count)));
    const err = (count * step0) / span;
    const step = step0 * (err <= 0.15 ? 10 : err <= 0.35 ? 5 : err <= 0.75 ? 2 : 1);
    const start = Math.floor(min / step) * step;
    const ticks = [];
    for (let v = start; v <= max + step * 0.5; v += step) ticks.push(+v.toFixed(10));
    return ticks;
  }
  const svgNS = "http://www.w3.org/2000/svg";
  function s(tag, attrs, parent) {
    const n = document.createElementNS(svgNS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  /* ---------- colonnes verticales ---------- */
  function columns(el, data, opt = {}) {
    if (!data.length) return emptyState(el, opt.empty);
    const fmt = opt.fmt || ((v) => v);
    const W = Math.max(280, el.clientWidth || 500), H = opt.height || 240;
    const m = { t: 22, r: 8, b: 34, l: 52 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const ticks = niceTicks(0, Math.max(...data.map((d) => d.value || 0)));
    const ymax = ticks[ticks.length - 1] || 1;
    const svg = s("svg", { class: "viz", viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": opt.alt || data.map((d) => `${d.label} ${fmt(d.value)}`).join(", ") });
    const g = s("g", { transform: `translate(${m.l},${m.t})` }, svg);
    ticks.forEach((t) => {
      const y = ih - (t / ymax) * ih;
      s("line", { class: "gridline", x1: 0, x2: iw, y1: y, y2: y }, g);
      s("text", { x: -8, y: y + 4, "text-anchor": "end" }, g).textContent = (opt.axisFmt || fmt)(t);
    });
    const band = iw / data.length, bw = Math.min(56, band * 0.62);
    const anySel = data.some((d) => d.selected);
    data.forEach((d, i) => {
      const h = ((d.value || 0) / ymax) * ih;
      const x = i * band + (band - bw) / 2, y = ih - h;
      const r = Math.min(4, bw / 2, h);
      const path = `M${x},${ih} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${ih} Z`;
      const bar = s("path", { d: path, fill: d.color || SERIES[0], class: "mark", opacity: anySel && !d.selected ? 0.35 : 1 }, g);
      // zone de survol plus large que la barre
      const hit = s("rect", { x: i * band, y: 0, width: band, height: ih, fill: "transparent", class: "mark" }, g);
      [bar, hit].forEach((n) => {
        bindTip(n, `<b>${esc(d.label)}</b><span>${esc(d.tip || fmt(d.value))}</span>`);
        if (opt.onClick) n.addEventListener("click", () => { hideTip(); opt.onClick(d); });
      });
      const lab = s("text", { x: x + bw / 2, y: ih + 16, "text-anchor": "middle" }, g);
      lab.textContent = d.short || d.label;
      if (opt.valueLabels !== false && data.length <= 12) {
        const v = s("text", { x: x + bw / 2, y: y - 6, "text-anchor": "middle", class: "label-strong" }, g);
        v.textContent = fmt(d.value);
      }
    });
    s("line", { class: "axisline", x1: 0, x2: iw, y1: ih, y2: ih }, g);
    el.innerHTML = "";
    el.appendChild(svg);
  }

  /* ---------- nuage de points ---------- */
  function scatter(el, pts, opt = {}) {
    if (!pts.length) return emptyState(el, opt.empty);
    const W = Math.max(280, el.clientWidth || 500), H = opt.height || 320;
    const m = { t: 12, r: 14, b: 40, l: 58 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const xt = niceTicks(opt.xMin ?? Math.min(...xs), Math.max(...xs));
    const yt = niceTicks(opt.yMin ?? Math.min(0, ...ys), Math.max(...ys));
    const x0 = xt[0], x1 = xt[xt.length - 1], y0 = yt[0], y1 = yt[yt.length - 1];
    const X = (v) => ((v - x0) / (x1 - x0 || 1)) * iw;
    const Y = (v) => ih - ((v - y0) / (y1 - y0 || 1)) * ih;
    const svg = s("svg", { class: "viz", viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": opt.alt || `Nuage de ${pts.length} points` });
    const g = s("g", { transform: `translate(${m.l},${m.t})` }, svg);
    yt.forEach((t) => {
      s("line", { class: "gridline", x1: 0, x2: iw, y1: Y(t), y2: Y(t) }, g);
      s("text", { x: -8, y: Y(t) + 4, "text-anchor": "end" }, g).textContent = (opt.yFmt || String)(t);
    });
    xt.forEach((t) => {
      s("text", { x: X(t), y: ih + 16, "text-anchor": "middle" }, g).textContent = (opt.xFmt || String)(t);
    });
    s("line", { class: "axisline", x1: 0, x2: iw, y1: ih, y2: ih }, g);
    if (opt.xLabel) s("text", { x: iw, y: ih + 34, "text-anchor": "end" }, g).textContent = opt.xLabel;
    if (opt.yLabel) s("text", { x: 0, y: -2, "text-anchor": "start" }, g).textContent = "";
    // droite de tendance (moindres carrés)
    if (opt.trend && pts.length > 2) {
      const n = pts.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
      let num = 0, den = 0;
      pts.forEach((p) => { num += (p.x - mx) * (p.y - my); den += (p.x - mx) ** 2; });
      const a = den ? num / den : 0, b = my - a * mx;
      const xa = Math.min(...xs), xb = Math.max(...xs);
      s("line", { x1: X(xa), y1: Y(a * xa + b), x2: X(xb), y2: Y(a * xb + b), stroke: "#9c9c9c", "stroke-width": 1.5, "stroke-dasharray": "5 5" }, g);
    }
    const anyHl = pts.some((p) => p.hl);
    const ordered = [...pts].sort((a, b) => (a.hl ? 1 : 0) - (b.hl ? 1 : 0)); // points surlignés au-dessus
    ordered.forEach((p) => {
      const c = s("circle", {
        cx: X(p.x), cy: Y(p.y), r: p.hl ? 6.5 : (opt.r || 4.5),
        fill: p.hl ? SERIES[1] : (p.color || SERIES[0]),
        "fill-opacity": anyHl && !p.hl ? 0.35 : 0.85,
        stroke: "#171a20", "stroke-width": 2, class: "mark",
      }, g);
      bindTip(c, `<b>${esc(p.label)}</b><span>${esc(p.tip || "")}</span>`);
      if (opt.onClick) c.addEventListener("click", () => { hideTip(); opt.onClick(p); });
      if (p.showLabel) {
        const right = X(p.x) > iw * 0.75;
        const t = s("text", { x: X(p.x) + (right ? -9 : 9), y: Y(p.y) + 4, class: "label-strong", "text-anchor": right ? "end" : "start" }, g);
        t.textContent = p.label;
      }
    });
    el.innerHTML = "";
    if (opt.yLabel) {
      const cap = document.createElement("div");
      cap.className = "hint";
      cap.style.margin = "0 0 4px";
      cap.textContent = "↑ " + opt.yLabel;
      el.appendChild(cap);
    }
    el.appendChild(svg);
  }

  /* ---------- cascade (waterfall) ----------
     steps : [{label, value}] ajoutés l'un après l'autre, puis une barre de total */
  function waterfall(el, steps, opt = {}) {
    if (!steps.length) return emptyState(el, opt.empty);
    const fmt = opt.fmt || ((v) => v);
    const W = Math.max(280, el.clientWidth || 500), H = opt.height || 240;
    const m = { t: 24, r: 8, b: 34, l: 56 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    let run = 0;
    const bars = steps.map((st) => { const a = run; run += st.value; return { ...st, a, b: run }; });
    bars.push({ label: opt.totalLabel || "Total", a: 0, b: run, value: run, total: true });
    const lo = Math.min(0, ...bars.map((b) => Math.min(b.a, b.b))), hi = Math.max(0, ...bars.map((b) => Math.max(b.a, b.b)));
    const ticks = niceTicks(lo, hi);
    const y0v = ticks[0], y1v = ticks[ticks.length - 1];
    const Y = (v) => ih - ((v - y0v) / (y1v - y0v || 1)) * ih;
    const svg = s("svg", { class: "viz", viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": bars.map((b) => `${b.label} ${fmt(b.value)}`).join(", ") });
    const g = s("g", { transform: `translate(${m.l},${m.t})` }, svg);
    ticks.forEach((t) => {
      s("line", { class: "gridline", x1: 0, x2: iw, y1: Y(t), y2: Y(t) }, g);
      s("text", { x: -8, y: Y(t) + 4, "text-anchor": "end" }, g).textContent = (opt.axisFmt || fmt)(t);
    });
    s("line", { class: "axisline", x1: 0, x2: iw, y1: Y(0), y2: Y(0) }, g);
    const band = iw / bars.length, bw = Math.min(70, band * 0.6);
    bars.forEach((b, i) => {
      const x = i * band + (band - bw) / 2, top = Y(Math.max(b.a, b.b)), h = Math.max(1, Math.abs(Y(b.a) - Y(b.b)));
      const color = b.total ? "#9c9c9c" : b.value >= 0 ? SERIES[0] : SERIES[1];
      const r = s("rect", { x, y: top, width: bw, height: h, rx: 3, fill: color, class: "mark" }, g);
      bindTip(r, `<b>${esc(b.label)}</b><span>${b.value > 0 && !b.total ? "+" : ""}${esc(fmt(b.value))}</span>`);
      if (i < bars.length - 1) s("line", { x1: x + bw, x2: x + band + (band - bw) / 2, y1: Y(b.b), y2: Y(b.b), stroke: "#6f747c", "stroke-dasharray": "3 3" }, g);
      s("text", { x: x + bw / 2, y: ih + 16, "text-anchor": "middle" }, g).textContent = b.label;
      s("text", { x: x + bw / 2, y: top - 6, "text-anchor": "middle", class: "label-strong" }, g).textContent = (b.value > 0 && !b.total ? "+" : "") + fmt(b.value);
    });
    el.innerHTML = "";
    el.appendChild(svg);
  }

  window.Charts = { hbar, diverging, columns, scatter, waterfall, SERIES, hideTip, esc };
})();
