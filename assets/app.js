/* =========================================================
   Data Foot — logique du tableau de bord
   Les données viennent de data/meta.json et data/season_XXXX.json,
   fichiers créés par le script Python (scraper/scrape.py).
   ========================================================= */
(function () {
  const { hbar, diverging, columns, scatter, SERIES, esc } = window.Charts;

  const LEAGUE_COLORS = { FR1: SERIES[0], GB1: SERIES[1], ES1: SERIES[2], IT1: SERIES[3], L1: SERIES[4] };
  const LEAGUE_SHORT = { FR1: "L1", GB1: "PL", ES1: "Liga", IT1: "Serie A", L1: "Buli" };
  const POSITIONS = ["Gardien", "Défenseur", "Milieu", "Attaquant"];
  const POS_COLORS = { Gardien: SERIES[0], "Défenseur": SERIES[1], Milieu: SERIES[2], Attaquant: SERIES[3], Autre: "#6f747c" };
  const TABS = ["accueil", "championnats", "clubs", "joueurs", "mercato", "finances", "performance", "apropos"];

  // ---------- état de l'application (filtres) ----------
  const state = {
    tab: "accueil", season: null, league: "ALL", club: null, pos: "ALL",
    q: "", sort: { key: "value", dir: -1 }, page: 0, mercatoDir: "in",
  };
  let META = null;
  const cache = {};
  let D = null; // données de la saison affichée + index
  let DNCG = null; // comptes des clubs (DNCG), source financière
  const POS_PLURAL = { Gardien: "gardiens", "Défenseur": "défenseurs", Milieu: "milieux", Attaquant: "attaquants" };

  // ---------- formats ----------
  const nf1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
  const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
  function money(v) {
    if (v == null || isNaN(v)) return "—";
    const a = Math.abs(v), sign = v < 0 ? "-" : "";
    if (a >= 1e9) return sign + nf1.format(a / 1e9).replace(/,0$/, "") + " Md€";
    if (a >= 1e6) return sign + nf1.format(a / 1e6).replace(/,0$/, "") + " M€";
    if (a >= 1e3) return sign + nf0.format(a / 1e3) + " k€";
    return sign + nf0.format(a) + " €";
  }
  const axisMoney = (v) => money(v).replace(" M€", "M").replace(" Md€", "Md").replace(" k€", "k");
  const pct = (v) => (v == null ? "—" : nf0.format(v * 100) + " %");
  const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) || 0), 0);
  const avg = (arr, f) => { const v = arr.map(f).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const initials = (name) => (name || "?").replace(/^(FC|AS|OGC|RC|SC|Stade|Olympique|AJ|LOSC|SCO|US|AC|SS|CF|Real|Atlético|VfB|VfL|TSG|SV)\s+/i, "").split(/[\s-]+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase();
  const ord = (n) => (n === 1 ? "1er" : n + "e");
  const yearOf = (str) => { const m = String(str || "").match(/(\d{4})/g); return m ? +m[m.length - 1] : null; };

  // ---------- chargement ----------
  async function loadJSON(url) {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) throw new Error(url + " : " + r.status);
    return r.json();
  }
  async function loadSeason(id) {
    if (!cache[id]) cache[id] = await loadJSON(`data/season_${id}.json`);
    return cache[id];
  }
  // valeur de chaque joueur la saison précédente (pour comparer à joueurs constants)
  async function prevValues(id) {
    if (!META.seasons.some((s) => s.id === id - 1)) return new Map();
    try {
      const prev = await loadSeason(id - 1);
      const m = new Map();
      prev.players.forEach((p) => { if (p.value != null) m.set(p.id, Math.max(m.get(p.id) || 0, p.value)); });
      return m;
    } catch (e) { return new Map(); }
  }
  async function loadAll(id) {
    const raw = await loadSeason(id);
    const prev = await prevValues(id);
    raw.players.forEach((p) => { p._prev = prev.has(p.id) ? prev.get(p.id) : null; });
    return indexData(raw);
  }
  // évolution à joueurs constants : on ne compare que les joueurs présents les deux saisons
  function constantVariation(ps) {
    const same = ps.filter((p) => p.value != null && p._prev != null);
    const before = sum(same, (p) => p._prev), now = sum(same, (p) => p.value);
    return before ? { rate: now / before - 1, n: same.length, before, now } : null;
  }
  const signedPct = (r) => (r == null ? "—" : (r >= 0 ? "+" : "−") + nf1.format(Math.abs(r) * 100).replace(/,0$/, "") + " %");
  function indexData(raw) {
    const d = { ...raw };
    d.clubById = new Map(raw.clubs.map((c) => [c.id, c]));
    d.leagueName = Object.fromEntries((META.leagues || raw.leagues).map((l) => [l.code, l.name]));
    d.leagueCodes = raw.leagues.map((l) => l.code);
    d.playersByClub = new Map();
    raw.players.forEach((p) => {
      if (!d.playersByClub.has(p.club)) d.playersByClub.set(p.club, []);
      d.playersByClub.get(p.club).push(p);
    });
    // valeur et nombre de joueurs recalculés à partir des effectifs (si dispo)
    raw.clubs.forEach((c) => {
      const ps = d.playersByClub.get(c.id) || [];
      c._players = ps.length || c.squad || 0;
      c._value = ps.length ? sum(ps, (p) => p.value) : c.total_value || 0;
      c._age = ps.length ? avg(ps, (p) => p.age) : c.avg_age;
    });
    d.standingByClub = new Map(raw.standings.map((s) => [s.club, s]));
    d.financeByClub = new Map(raw.finances.map((f) => [f.club, f]));
    d.playerById = new Map(raw.players.map((p) => [p.id, p]));
    return d;
  }

  // ---------- sélection selon les filtres ----------
  function clubsInScope() {
    return D.clubs.filter((c) => state.league === "ALL" || c.league === state.league);
  }
  function playersInScope({ ignorePos = false, ignoreClub = false } = {}) {
    return D.players.filter((p) =>
      (state.league === "ALL" || p.league === state.league) &&
      (ignoreClub || !state.club || p.club === state.club) &&
      (ignorePos || state.pos === "ALL" || p.pos_group === state.pos));
  }
  const clubName = (id) => D.clubById.get(id)?.name || "—";
  const scopeLabel = () => state.club ? clubName(state.club) : state.league === "ALL" ? "5 grands championnats" : D.leagueName[state.league];

  // ---------- navigation / URL ----------
  function readHash() {
    const [tab, qs] = location.hash.replace(/^#/, "").split("?");
    if (TABS.includes(tab)) state.tab = tab;
    const p = new URLSearchParams(qs || "");
    if (p.get("saison")) state.season = +p.get("saison");
    if (p.get("ligue")) state.league = p.get("ligue");
    state.club = p.get("club") ? +p.get("club") : null;
    if (p.get("poste")) state.pos = p.get("poste");
  }
  function writeHash() {
    const p = new URLSearchParams();
    if (state.season && META.seasons[0] && state.season !== META.seasons[0].id) p.set("saison", state.season);
    if (state.league !== "ALL") p.set("ligue", state.league);
    if (state.club) p.set("club", state.club);
    if (state.pos !== "ALL") p.set("poste", state.pos);
    const h = "#" + state.tab + (p.toString() ? "?" + p : "");
    if (location.hash !== h) history.replaceState(null, "", h);
  }
  function set(patch, { goto } = {}) {
    Object.assign(state, patch);
    if ("league" in patch && !("club" in patch) && state.club && D.clubById.get(state.club)?.league !== state.league && state.league !== "ALL") state.club = null;
    if (!("page" in patch)) state.page = 0;
    if (goto) state.tab = goto;
    render();
    if (goto) window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function selectClub(id, goto) {
    const c = D.clubById.get(id);
    if (!c) return;
    set({ club: state.club === id && !goto ? null : id, league: c.league }, { goto });
  }

  // ---------- barre de filtres ----------
  function renderFilters() {
    const fs = document.getElementById("f-season");
    fs.innerHTML = META.seasons.map((s) => `<option value="${s.id}" ${s.id === state.season ? "selected" : ""}>${s.label}</option>`).join("");
    const fl = document.getElementById("f-league");
    fl.innerHTML = `<option value="ALL">Tous (5 championnats)</option>` + D.leagues.map((l) => `<option value="${l.code}" ${l.code === state.league ? "selected" : ""}>${esc(l.name)}</option>`).join("");
    fl.value = state.league;
    const fc = document.getElementById("f-club");
    const cl = clubsInScope().slice().sort((a, b) => a.name.localeCompare(b.name, "fr"));
    fc.innerHTML = `<option value="">Tous les clubs</option>` + cl.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
    fc.value = state.club || "";
    const fp = document.getElementById("f-pos");
    fp.innerHTML = ["ALL", ...POSITIONS].map((p) => `<button type="button" data-pos="${p}" class="${state.pos === p ? "on" : ""}">${p === "ALL" ? "Tous" : p}</button>`).join("");
    document.querySelectorAll("#tabs a").forEach((a) => a.classList.toggle("active", a.dataset.tab === state.tab));
  }
  function bindFilters() {
    document.getElementById("f-season").addEventListener("change", async (e) => {
      const id = +e.target.value;
      app().innerHTML = `<div class="loading">Chargement de la saison…</div>`;
      try { D = await loadAll(id); } catch (err) { return fail(err); }
      if (state.club && !D.clubById.get(state.club)) state.club = null;
      set({ season: id });
    });
    document.getElementById("f-league").addEventListener("change", (e) => set({ league: e.target.value, club: null }));
    document.getElementById("f-club").addEventListener("change", (e) => {
      const id = e.target.value ? +e.target.value : null;
      if (id) selectClub(id); else set({ club: null });
    });
    document.getElementById("f-pos").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (b) set({ pos: b.dataset.pos });
    });
    document.getElementById("f-reset").addEventListener("click", () => set({ league: "ALL", club: null, pos: "ALL", q: "" }));
    document.getElementById("tabs").addEventListener("click", (e) => {
      const a = e.target.closest("a"); if (!a) return;
      e.preventDefault(); set({ tab: a.dataset.tab }); window.scrollTo({ top: 0 });
    });
    window.addEventListener("hashchange", () => { readHash(); render(); });
    let t; window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(render, 200); });
    document.getElementById("modal-close").addEventListener("click", closeModal);
    document.getElementById("modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
  }

  // ---------- petits composants HTML ----------
  const app = () => document.getElementById("app");
  const kpi = (label, value, sub, attrs = "") => `<div class="card kpi ${attrs ? "clickable" : ""}" ${attrs}><div class="k-label">${esc(label)}</div><div class="k-value">${esc(value)}</div><div class="k-sub">${sub ? esc(sub) : "&nbsp;"}</div></div>`;
  const card = (id, title, hint, extra = "") => `<div class="card" ${extra}><div class="card-head"><h2>${esc(title)}</h2></div>${hint ? `<div class="hint">${esc(hint)}</div>` : ""}<div class="chart" id="${id}"></div></div>`;
  const head = (title, sub) => `<div class="page-head"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div></div>`;
  const $ = (id) => document.getElementById(id);
  const leagueTag = (code) => `<span class="tag"><span class="dot" style="background:${LEAGUE_COLORS[code]}"></span>${esc(LEAGUE_SHORT[code] || code)}</span>`;

  function playerRow(p, rank) {
    return `<tr class="link" data-player="${p.id}">
      ${rank != null ? `<td class="muted">${rank}</td>` : ""}
      <td><b>${esc(p.name)}</b><div class="muted" style="font-size:12px">${esc(p.position || p.pos_group)}</div></td>
      <td>${esc(clubName(p.club))}</td>
      <td>${leagueTag(p.league)}</td>
      <td class="num">${p.age ?? "—"}</td>
      <td>${esc(p.nationality || "—")}</td>
      <td class="num">${esc(p.contract ? yearOf(p.contract) : "—")}</td>
      <td class="num"><b>${money(p.value)}</b></td></tr>`;
  }
  function bindRows(root) {
    root.querySelectorAll("[data-player]").forEach((tr) => tr.addEventListener("click", () => openPlayer(+tr.dataset.player)));
    root.querySelectorAll("[data-club]").forEach((n) => n.addEventListener("click", () => selectClub(+n.dataset.club, "clubs")));
  }

  // =========================================================
  //  ONGLET 1 — ACCUEIL
  // =========================================================
  function tabAccueil() {
    const ps = playersInScope();
    const clubs = clubsInScope();
    const top = ps.filter((p) => p.value).sort((a, b) => b.value - a.value);
    const richest = clubs.slice().sort((a, b) => b._value - a._value)[0];
    const tIn = D.transfers.filter((t) => t.direction === "in" && t.fee && (state.league === "ALL" || t.league === state.league) && (!state.club || t.club === state.club));
    const bigT = tIn.sort((a, b) => b.fee - a.fee)[0];
    const total = state.club ? sum(ps, (p) => p.value) : sum(clubs, (c) => c._value);
    const leagueVal = (code) => sum(D.clubs.filter((c) => c.league === code), (c) => c._value);
    const posVals = POSITIONS.map((pos) => [pos, sum(playersInScope({ ignorePos: true }).filter((p) => p.pos_group === pos), (p) => p.value)]).sort((a, b) => b[1] - a[1]);
    const posTotal = sum(posVals, (x) => x[1]) || 1;
    const ratioPL = leagueVal("FR1") ? leagueVal("GB1") / leagueVal("FR1") : null;
    const ageBins = [[18, 20], [21, 23], [24, 26], [27, 29], [30, 32], [33, 45]].map(([a, b]) => [a, b, ps.filter((p) => p.age >= a && p.age <= b).length]).sort((x, y) => y[2] - x[2]);
    const evo = constantVariation(ps);

    app().innerHTML = `
      ${head("Vue d'ensemble", `${scopeLabel()} · saison ${D.label}`)}
      <div class="grid kpis">
        ${kpi("Valeur totale des effectifs", money(total), `${nf0.format(ps.length)} joueurs${state.pos !== "ALL" ? " · " + state.pos : ""}`)}
        ${kpi("Joueur le plus cher", top[0] ? money(top[0].value) : "—", top[0] ? `${top[0].name} · ${clubName(top[0].club)}` : "", top[0] ? `data-player="${top[0].id}"` : "")}
        ${kpi("Club le plus valorisé", richest ? money(richest._value) : "—", richest?.name, richest ? `data-club="${richest.id}"` : "")}
        ${kpi("Plus gros transfert", bigT ? money(bigT.fee) : "—", bigT ? `${bigT.player} → ${bigT.club_name}` : "Pas de transfert payant", bigT && D.playerById.get(bigT.player_id) ? `data-player="${bigT.player_id}"` : "")}
        ${kpi("Évolution sur un an", evo ? signedPct(evo.rate) : "—", evo ? `${evo.n} mêmes joueurs` : "saison précédente absente")}
      </div>
      <div class="grid cols-2">
        ${card("c-top", top[0] ? `${top[0].name} est le joueur le plus cher (${money(top[0].value)})` : "Joueurs les plus chers", "Top 10 des valeurs marchandes · clique sur un joueur pour voir sa fiche")}
        ${state.league === "ALL" && !state.club
          ? card("c-leagues", ratioPL ? `La Premier League vaut ${nf1.format(ratioPL)} fois la Ligue 1` : "Valeur totale par championnat", "Valeur totale des effectifs · clique sur une colonne pour filtrer")
          : card("c-clubs", state.club ? "Valeur par poste" : richest ? `${richest.name} a l'effectif le plus valorisé` : "Clubs les plus valorisés", state.club ? "Somme des valeurs marchandes" : "Top 10 des clubs · clique sur un club pour voir sa fiche")}
      </div>
      <div class="grid cols-2">
        ${card("c-pos", posVals[0] && posVals[0][1] ? `Les ${POS_PLURAL[posVals[0][0]]} portent ${pct(posVals[0][1] / posTotal)} de la valeur` : "Valeur par poste", "Répartition de la valeur par poste · clique sur un poste pour filtrer")}
        ${card("c-age", ageBins[0][2] ? `Les ${ageBins[0][0]}-${ageBins[0][1]} ans sont les plus nombreux (${ageBins[0][2]} joueurs)` : "Joueurs par âge", `Nombre de joueurs par tranche d'âge · ${scopeLabel()}`)}
      </div>`;

    hbar($("c-top"), top.slice(0, 10).map((p) => ({ id: p.id, label: p.name, sub: clubName(p.club), value: p.value, tip: `${clubName(p.club)} · ${p.position || ""} · ${p.age ?? "?"} ans · ${money(p.value)}` })),
      { fmt: money, onClick: (d) => openPlayer(d.id) });
    if ($("c-leagues")) {
      columns($("c-leagues"), D.leagues.map((l) => {
        const v = sum(D.clubs.filter((c) => c.league === l.code), (c) => c._value);
        return { id: l.code, label: l.name, short: LEAGUE_SHORT[l.code], value: v, color: LEAGUE_COLORS[l.code] };
      }), { fmt: money, axisFmt: axisMoney, onClick: (d) => set({ league: d.id }) });
    }
    if ($("c-clubs")) {
      if (state.club) posChart($("c-clubs"), playersInScope({ ignorePos: true }));
      else hbar($("c-clubs"), clubs.slice().sort((a, b) => b._value - a._value).slice(0, 10).map((c) => ({ id: c.id, label: c.name, value: c._value })), { fmt: money, onClick: (d) => selectClub(d.id, "clubs") });
    }
    posChart($("c-pos"), playersInScope({ ignorePos: true }));
    ageChart($("c-age"), ps);
    bindRows(app());
  }

  function posChart(el, ps) {
    const total = sum(ps, (p) => p.value) || 1;
    hbar(el, POSITIONS.map((pos) => {
      const v = sum(ps.filter((p) => p.pos_group === pos), (p) => p.value);
      return { id: pos, label: pos, value: v, color: POS_COLORS[pos], selected: state.pos === pos, tip: `${money(v)} · ${pct(v / total)} de la valeur` };
    }), { fmt: money, onClick: (d) => set({ pos: state.pos === d.id ? "ALL" : d.id }) });
  }
  function ageChart(el, ps) {
    const bins = [["≤ 20", 0, 20], ["21-23", 21, 23], ["24-26", 24, 26], ["27-29", 27, 29], ["30-32", 30, 32], ["33 +", 33, 99]];
    columns(el, bins.map(([label, a, b]) => {
      const n = ps.filter((p) => p.age != null && p.age >= a && p.age <= b);
      return { label, value: n.length, tip: `${n.length} joueurs · valeur moyenne ${money(avg(n, (p) => p.value))}` };
    }), { fmt: (v) => nf0.format(v), height: 220 });
  }

  // =========================================================
  //  ONGLET 2 — CHAMPIONNATS
  // =========================================================
  function tabChampionnats() {
    const rows = D.leagues.map((l) => {
      const cs = D.clubs.filter((c) => c.league === l.code);
      const ps = D.players.filter((p) => p.league === l.code);
      const foreign = ps.filter((p) => p.nationality && p.nationality !== l.country).length;
      const spent = sum(D.finances.filter((f) => f.league === l.code), (f) => f.spent);
      return { ...l, clubs: cs.length, players: ps.length, total: sum(cs, (c) => c._value), avgPlayer: avg(ps, (p) => p.value), age: avg(ps, (p) => p.age), foreign: ps.length ? foreign / ps.length : null, spent, top: ps.slice().sort((a, b) => (b.value || 0) - (a.value || 0))[0] };
    });
    const scopeClubs = clubsInScope().slice().sort((a, b) => b._value - a._value);
    const byCode = Object.fromEntries(rows.map((r) => [r.code, r]));
    const pl = byCode.GB1, l1 = byCode.FR1;
    const maxF = rows.slice().sort((a, b) => (b.foreign || 0) - (a.foreign || 0))[0];
    // combien de clubs suivants faut-il réunir pour dépasser le premier ?
    // nombre de clubs suivants dont la valeur cumulée reste inférieure à celle du premier
    let k = 0, acc = 0;
    for (let i = 1; i < scopeClubs.length && acc + scopeClubs[i]._value < scopeClubs[0]._value; i++) { acc += scopeClubs[i]._value; k = i; }
    const clubsTitle = k >= 2
      ? `${scopeClubs[0].name} vaut plus que les ${k} clubs suivants réunis`
      : scopeClubs[0] ? `${scopeClubs[0].name} a l'effectif le plus valorisé` : "Clubs par valeur";

    app().innerHTML = `
      ${head("Championnats", `Comparaison des 5 grands championnats · saison ${D.label}`)}
      <div class="card" style="margin-bottom:16px">
        <div class="card-head"><h2>Tableau comparatif</h2></div>
        <div class="hint">Clique sur une ligne pour filtrer le championnat</div>
        <div class="table-wrap"><table class="data">
          <thead><tr><th>Championnat</th><th class="num">Clubs</th><th class="num">Joueurs</th><th class="num">Valeur totale</th><th class="num">Valeur moy. / joueur</th><th class="num">Âge moyen</th><th class="num">Étrangers</th><th class="num">Dépenses mercato</th><th>Joueur le plus cher</th></tr></thead>
          <tbody>${rows.map((r) => `<tr class="link ${state.league === r.code ? "sel" : ""}" data-league="${r.code}">
            <td><span class="dot" style="background:${LEAGUE_COLORS[r.code]}"></span><b>${esc(r.name)}</b></td>
            <td class="num">${r.clubs}</td><td class="num">${nf0.format(r.players)}</td><td class="num"><b>${money(r.total)}</b></td>
            <td class="num">${money(r.avgPlayer)}</td><td class="num">${r.age ? nf1.format(r.age) : "—"}</td><td class="num">${pct(r.foreign)}</td>
            <td class="num">${money(r.spent)}</td><td>${r.top ? esc(r.top.name) + ` <span class="muted">${money(r.top.value)}</span>` : "—"}</td></tr>`).join("")}</tbody>
        </table></div>
      </div>
      <div class="grid cols-2">
        ${card("c-ltotal", pl && l1 && l1.total ? `La Premier League vaut ${nf1.format(pl.total / l1.total)} fois la Ligue 1` : "Valeur totale des effectifs", "Valeur totale des effectifs, en euros")}
        ${card("c-lavg", pl && l1 ? `Un joueur de Premier League vaut en moyenne ${money(pl.avgPlayer)}, contre ${money(l1.avgPlayer)} en Ligue 1` : "Valeur moyenne d'un joueur", "Valeur totale ÷ nombre de joueurs")}
      </div>
      <div class="grid cols-2">
        ${card("c-lclubs", clubsTitle, (state.league === "ALL" ? "Top 20 des clubs par valeur d'effectif" : `Clubs de ${D.leagueName[state.league]} par valeur d'effectif`) + " · clique sur un club pour voir sa fiche")}
        ${card("c-lforeign", maxF ? `La ${maxF.name} compte le plus d'étrangers (${pct(maxF.foreign)})` : "Part de joueurs étrangers", "Joueurs d'une autre nationalité que celle du pays du championnat")}
      </div>`;

    app().querySelectorAll("[data-league]").forEach((tr) => tr.addEventListener("click", () => set({ league: state.league === tr.dataset.league ? "ALL" : tr.dataset.league, club: null })));
    const sel = (code) => state.league !== "ALL" && state.league === code;
    columns($("c-ltotal"), rows.map((r) => ({ id: r.code, label: r.name, short: LEAGUE_SHORT[r.code], value: r.total, color: LEAGUE_COLORS[r.code], selected: sel(r.code) })), { fmt: money, axisFmt: axisMoney, onClick: (d) => set({ league: d.id, club: null }) });
    columns($("c-lavg"), rows.map((r) => ({ id: r.code, label: r.name, short: LEAGUE_SHORT[r.code], value: r.avgPlayer || 0, color: LEAGUE_COLORS[r.code], selected: sel(r.code) })), { fmt: money, axisFmt: axisMoney, onClick: (d) => set({ league: d.id, club: null }) });
    columns($("c-lforeign"), rows.map((r) => ({ id: r.code, label: r.name, short: LEAGUE_SHORT[r.code], value: Math.round((r.foreign || 0) * 100), color: LEAGUE_COLORS[r.code], selected: sel(r.code) })), { fmt: (v) => v + " %", onClick: (d) => set({ league: d.id, club: null }) });
    hbar($("c-lclubs"), scopeClubs.slice(0, state.league === "ALL" ? 20 : 30).map((c) => ({ id: c.id, label: c.name, sub: state.league === "ALL" ? LEAGUE_SHORT[c.league] : "", value: c._value, color: state.league === "ALL" ? LEAGUE_COLORS[c.league] : null, selected: state.club === c.id })), { fmt: money, onClick: (d) => selectClub(d.id, "clubs") });
  }

  // =========================================================
  //  ONGLET 3 — CLUBS
  // =========================================================
  function tabClubs() {
    if (!state.club) {
      const clubs = clubsInScope().slice().sort((a, b) => b._value - a._value);
      app().innerHTML = `
        ${head("Clubs", `Choisis un club · ${scopeLabel()} · ${clubs.length} clubs`)}
        <div class="club-grid">${clubs.map((c, i) => {
          const st = D.standingByClub.get(c.id);
          return `<button class="club-card" data-club="${c.id}" type="button">
            <span class="crest" style="box-shadow: inset 0 -3px 0 ${LEAGUE_COLORS[c.league]}">${esc(initials(c.name))}</span>
            <span><span class="c-name">${esc(c.name)}</span><br><span class="c-sub">${money(c._value)} · ${i + 1}<sup>e</sup> valeur${st ? ` · ${st.rank}<sup>e</sup> au classement` : ""}</span></span>
          </button>`; }).join("")}</div>`;
      bindRows(app());
      return;
    }
    const c = D.clubById.get(state.club);
    const all = (D.playersByClub.get(c.id) || []);
    const ps = all.filter((p) => state.pos === "ALL" || p.pos_group === state.pos).sort((a, b) => (b.value || 0) - (a.value || 0));
    const leagueClubs = D.clubs.filter((x) => x.league === c.league).sort((a, b) => b._value - a._value);
    const valueRank = leagueClubs.findIndex((x) => x.id === c.id) + 1;
    const st = D.standingByClub.get(c.id);
    const fin = D.financeByClub.get(c.id);
    const endYear = D.season + 1;
    const expiring = all.filter((p) => yearOf(p.contract) && yearOf(p.contract) <= endYear).sort((a, b) => (b.value || 0) - (a.value || 0));
    const foreign = all.filter((p) => p.nationality && p.nationality !== D.leagues.find((l) => l.code === c.league)?.country).length;
    const evo = constantVariation(all);
    const acc = DNCG ? DNCG.clubs.find((x) => x.club_id === c.id) : null;
    const expValue = sum(expiring, (p) => p.value);
    const topPos = POSITIONS.map((pos) => [pos, sum(all.filter((p) => p.pos_group === pos), (p) => p.value)]).sort((a, b) => b[1] - a[1])[0];

    app().innerHTML = `
      <div class="page-head">
        <div class="club-hero">
          <span class="crest big" style="box-shadow: inset 0 -4px 0 ${LEAGUE_COLORS[c.league]}">${esc(initials(c.name))}</span>
          <div><h1>${esc(c.name)}</h1><p>${esc(D.leagueName[c.league])} · saison ${D.label} · <a href="https://www.transfermarkt.fr/${esc(c.slug || "x")}/startseite/verein/${c.id}" target="_blank" rel="noopener">voir sur Transfermarkt</a></p></div>
        </div>
        <button class="btn-ghost" id="back-clubs" type="button">← Tous les clubs</button>
      </div>
      <div class="grid kpis">
        ${kpi("Valeur de l'effectif", money(c._value), `${ord(valueRank)} sur ${leagueClubs.length} en ${LEAGUE_SHORT[c.league]}`)}
        ${kpi("Classement", st ? ord(st.rank) : "—", st ? `${st.pts} pts · ${st.won}V ${st.draw}N ${st.lost}D` : "non disponible")}
        ${kpi("Joueurs", all.length, `${foreign} étrangers · âge moyen ${c._age ? nf1.format(c._age) : "—"}`)}
        ${kpi("Solde mercato", fin ? (fin.balance > 0 ? "+" : "") + money(fin.balance) : "—", fin ? `dépenses ${money(fin.spent)} · ventes ${money(fin.received)}` : "non disponible")}
        ${kpi("Joueur le plus cher", ps[0] ? money(ps[0].value) : "—", ps[0]?.name, ps[0] ? `data-player="${ps[0].id}"` : "")}
        ${kpi("Évolution sur un an", evo ? signedPct(evo.rate) : "—", evo ? `${evo.n} mêmes joueurs` : "saison précédente absente")}
        ${acc ? kpi("Salaires / recettes", pct(acc.masse_salariale_eur / acc.recettes_hors_mutations_eur), `comptes ${DNCG.exercice} · repère 70 %`) : ""}
        ${acc ? kpi("Résultat net", (acc.resultat_net_eur > 0 ? "+" : "") + money(acc.resultat_net_eur), `dont ${money(acc.plus_values_cessions_eur)} de ventes`) : ""}
      </div>
      <div class="grid cols-2-1">
        ${card("c-squad", ps[0] ? `${ps[0].name} est le joueur le plus cher du club (${money(ps[0].value)})` : "Effectif par valeur marchande", "Joueurs par valeur marchande · " + (state.pos === "ALL" ? "tous les postes · clique sur un joueur" : `${POS_PLURAL[state.pos] || state.pos} uniquement`))}
        <div>
          ${card("c-cpos", topPos && topPos[1] ? `Les ${POS_PLURAL[topPos[0]]} portent ${pct(topPos[1] / (c._value || 1))} de la valeur` : "Valeur par poste", "Valeur par poste · clique sur un poste pour filtrer")}
          <div style="height:16px"></div>
          ${card("c-cage", "Âge des joueurs", "")}
        </div>
      </div>
      <div class="grid cols-2">
        <div class="card"><h2>${expiring.length ? `${money(expValue)} de valeur en fin de contrat d'ici juin ${endYear}` : "Contrats qui se terminent bientôt"}</h2><div class="hint">Joueurs à prolonger ou à vendre avant de les voir partir libres</div>
          ${expiring.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Joueur</th><th>Poste</th><th class="num">Âge</th><th class="num">Fin</th><th class="num">Valeur</th></tr></thead><tbody>
            ${expiring.map((p) => `<tr class="link" data-player="${p.id}"><td><b>${esc(p.name)}</b></td><td class="sec">${esc(p.pos_group)}</td><td class="num">${p.age ?? "—"}</td><td class="num">${esc(p.contract)}</td><td class="num">${money(p.value)}</td></tr>`).join("")}
          </tbody></table></div>` : `<div class="empty small">${all.some((p) => p.contract) ? `Aucun contrat ne se termine d'ici ${endYear}.` : "Dates de fin de contrat non disponibles pour cette collecte."}</div>`}
        </div>
        <div class="card"><h2>${fin ? `Le mercato ${fin.balance >= 0 ? "a rapporté" : "a coûté"} ${money(Math.abs(fin.balance))} au club` : "Mercato du club"}</h2><div class="hint">Ventes − achats = solde, saison ${D.label}</div>
          <div class="chart" id="c-fall"></div>
          ${clubTransfersTable(c.id)}
        </div>
      </div>`;

    $("back-clubs").addEventListener("click", () => set({ club: null }));
    hbar($("c-squad"), ps.map((p) => ({ id: p.id, label: p.name, sub: p.pos_group, value: p.value || 0, color: POS_COLORS[p.pos_group], tip: `${p.position || p.pos_group} · ${p.age ?? "?"} ans · ${p.nationality || ""} · ${money(p.value)}` })), { fmt: money, onClick: (d) => openPlayer(d.id) });
    posChart($("c-cpos"), all);
    ageChart($("c-cage"), all);
    if (fin) Charts.waterfall($("c-fall"), [{ label: "Ventes", value: fin.received }, { label: "Achats", value: -fin.spent }], { fmt: money, axisFmt: axisMoney, totalLabel: "Solde", height: 220 });
    bindRows(app());
  }
  function clubTransfersTable(id) {
    const ts = D.transfers.filter((t) => t.club === id && t.kind !== "fin_pret").sort((a, b) => (b.fee || 0) - (a.fee || 0));
    if (!ts.length) return `<div class="empty small">Pas de transfert enregistré.</div>`;
    return `<div class="table-wrap"><table class="data"><thead><tr><th></th><th>Joueur</th><th>Club</th><th class="num">Montant</th></tr></thead><tbody>
      ${ts.slice(0, 30).map((t) => `<tr><td>${t.direction === "in" ? '<span class="up">↓ Arrivée</span>' : '<span class="down">↑ Départ</span>'}</td><td><b>${esc(t.player)}</b></td><td class="sec">${esc(t.other_club || "—")}</td><td class="num">${t.fee ? money(t.fee) : `<span class="muted">${esc(t.fee_text || "—")}</span>`}</td></tr>`).join("")}
    </tbody></table></div>`;
  }

  // =========================================================
  //  ONGLET 4 — JOUEURS
  // =========================================================
  const PAGE = 50;
  function tabJoueurs() {
    const q = state.q.trim().toLowerCase();
    let ps = playersInScope().filter((p) => !q || p.name.toLowerCase().includes(q) || (p.nationality || "").toLowerCase().includes(q) || clubName(p.club).toLowerCase().includes(q));
    const k = state.sort.key, dir = state.sort.dir;
    const val = (p) => k === "club" ? clubName(p.club) : k === "contract" ? yearOf(p.contract) : p[k];
    ps.sort((a, b) => { const x = val(a), y = val(b); if (x == null) return 1; if (y == null) return -1; return (typeof x === "string" ? x.localeCompare(y, "fr") : x - y) * dir; });
    const pages = Math.max(1, Math.ceil(ps.length / PAGE));
    const page = Math.min(state.page, pages - 1);
    const th = (key, label, cls = "") => `<th class="sortable ${cls} ${k === key ? "sorted" : ""}" data-sort="${key}">${label}${k === key ? (dir < 0 ? " ↓" : " ↑") : ""}</th>`;
    const nats = {};
    ps.forEach((p) => { if (p.nationality) nats[p.nationality] = (nats[p.nationality] || 0) + 1; });
    const topNats = Object.entries(nats).sort((a, b) => b[1] - a[1]).slice(0, 10);

    app().innerHTML = `
      ${head("Joueurs", `${nf0.format(ps.length)} joueurs · ${scopeLabel()}${state.pos !== "ALL" ? " · " + state.pos : ""}`)}
      <div class="grid cols-2">
        ${card("c-scatter", "Âge et valeur marchande", "Chaque point est un joueur. Les jeunes très chers sont en haut à gauche.")}
        ${card("c-nat", "Nationalités les plus représentées", "Nombre de joueurs")}
      </div>
      <div class="card">
        <div class="toolbar"><input type="search" id="q" placeholder="Rechercher un joueur, un club, une nationalité…" value="${esc(state.q)}"></div>
        <div class="table-wrap"><table class="data">
          <thead><tr><th>#</th>${th("name", "Joueur")}${th("club", "Club")}<th>Ligue</th>${th("age", "Âge", "num")}${th("nationality", "Nationalité")}${th("contract", "Contrat", "num")}${th("value", "Valeur", "num")}</tr></thead>
          <tbody>${ps.slice(page * PAGE, page * PAGE + PAGE).map((p, i) => playerRow(p, page * PAGE + i + 1)).join("") || `<tr><td colspan="8" class="empty small">Aucun joueur trouvé.</td></tr>`}</tbody>
        </table></div>
        <div class="pager"><button id="prev" ${page === 0 ? "disabled" : ""}>← Précédent</button><span>Page ${page + 1} / ${pages}</span><button id="next" ${page >= pages - 1 ? "disabled" : ""}>Suivant →</button></div>
      </div>`;

    const sc = ps.filter((p) => p.age != null && p.value);
    const best = sc.slice().sort((a, b) => b.value - a.value).slice(0, 5).map((p) => p.id);
    scatter($("c-scatter"), sc.map((p) => ({ id: p.id, x: p.age, y: p.value, label: p.name, hl: state.club && p.club === state.club, showLabel: best.includes(p.id) && sc.length < 2500, tip: `${clubName(p.club)} · ${p.age} ans · ${money(p.value)}` })),
      { xFmt: (v) => v + " ans", yFmt: axisMoney, xLabel: "Âge →", yLabel: "Valeur marchande", r: sc.length > 1500 ? 3 : 4.5, onClick: (d) => openPlayer(d.id) });
    hbar($("c-nat"), topNats.map(([n, c]) => ({ id: n, label: n, value: c, tip: `${c} joueurs` })), { fmt: (v) => nf0.format(v), onClick: (d) => set({ q: d.id }) });

    const input = $("q");
    input.addEventListener("input", () => { state.q = input.value; state.page = 0; clearTimeout(input._t); input._t = setTimeout(() => { tabJoueurs(); const n = $("q"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); });
    app().querySelectorAll("[data-sort]").forEach((thEl) => thEl.addEventListener("click", () => {
      const key = thEl.dataset.sort;
      state.sort = { key, dir: state.sort.key === key ? -state.sort.dir : (key === "name" || key === "club" || key === "nationality" ? 1 : -1) };
      state.page = 0; tabJoueurs();
    }));
    $("prev").addEventListener("click", () => { state.page = page - 1; tabJoueurs(); });
    $("next").addEventListener("click", () => { state.page = page + 1; tabJoueurs(); });
    bindRows(app());
  }

  // =========================================================
  //  ONGLET 5 — MERCATO
  // =========================================================
  function tabMercato() {
    const inScope = (x) => (state.league === "ALL" || x.league === state.league);
    const fins = D.finances.filter(inScope);
    const ts = D.transfers.filter(inScope);
    // un transfert entre deux clubs du top 5 apparaît deux fois (arrivée + départ) : on dédoublonne
    const seen = new Set();
    const paid = ts.filter((t) => t.fee && t.direction === "in" && (!state.club || t.club === state.club || clubName(state.club) === t.other_club))
      .concat(ts.filter((t) => t.fee && t.direction === "out" && (!state.club || t.club === state.club)))
      .filter((t) => { const key = t.player_id + "|" + t.fee; if (seen.has(key)) return false; seen.add(key); return true; })
      .sort((a, b) => b.fee - a.fee);
    const spent = sum(fins, (f) => f.spent), received = sum(fins, (f) => f.received);
    const topBuy = ts.filter((t) => t.direction === "in" && t.fee).sort((a, b) => b.fee - a.fee)[0];
    const topSell = ts.filter((t) => t.direction === "out" && t.fee).sort((a, b) => b.fee - a.fee)[0];
    const loans = ts.filter((t) => t.kind === "pret").length;
    const byBalance = fins.slice().sort((a, b) => a.balance - b.balance);
    const divData = (state.league === "ALL" ? [...byBalance.slice(0, 10), ...byBalance.slice(-10)] : byBalance)
      .filter((f, i, arr) => arr.indexOf(f) === i)
      .map((f) => ({ id: f.club, label: f.club_name || clubName(f.club), value: f.balance, selected: state.club === f.club, tip: `Dépenses ${money(f.spent)} · Ventes ${money(f.received)} · Solde ${money(f.balance)}` }));

    app().innerHTML = `
      ${head("Mercato", `Transferts de la saison ${D.label} · ${state.league === "ALL" ? "5 grands championnats" : D.leagueName[state.league]}`)}
      <div class="grid kpis">
        ${kpi("Dépenses totales", money(spent), `${fins.length} clubs`)}
        ${kpi("Ventes totales", money(received), "argent reçu")}
        ${kpi("Solde", (received - spent > 0 ? "+" : "") + money(received - spent), received - spent >= 0 ? "les clubs ont plus vendu qu'acheté" : "les clubs ont plus acheté que vendu")}
        ${kpi("Plus gros achat", topBuy ? money(topBuy.fee) : "—", topBuy ? `${topBuy.player} → ${topBuy.club_name}` : "")}
        ${kpi("Plus grosse vente", topSell ? money(topSell.fee) : "—", topSell ? `${topSell.player} (${topSell.club_name} → ${topSell.other_club || "?"})` : "")}
        ${kpi("Prêts", nf0.format(loans), "arrivées et départs en prêt")}
      </div>
      <div class="grid cols-2">
        ${card("c-balance", fins.length ? `Les clubs ont ${received >= spent ? "vendu" : "acheté"} pour ${money(Math.abs(received - spent))} de plus qu'ils n'ont ${received >= spent ? "acheté" : "vendu"}` : "Solde des transferts par club", (state.league === "ALL" ? "Solde par club : les 10 plus gros acheteurs et vendeurs" : "Solde des transferts par club") + " · bleu = a gagné de l'argent, orange = en a dépensé")}
        <div>
          ${(() => { const f = fins.slice().sort((a, b) => b.spent - a.spent)[0]; return card("c-spent", f ? `${f.club_name || clubName(f.club)} a le plus dépensé (${money(f.spent)})` : "Clubs qui ont le plus dépensé", "Dépenses en transferts · clique sur un club pour voir sa fiche"); })()}
          <div style="height:16px"></div>
          ${(() => { const f = fins.slice().sort((a, b) => b.received - a.received)[0]; return card("c-recv", f ? `${f.club_name || clubName(f.club)} a le plus vendu (${money(f.received)})` : "Clubs qui ont le plus vendu", "Ventes de joueurs"); })()}
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Les plus gros transferts</h2></div>
        <div class="hint">${state.club ? "Transferts de " + esc(clubName(state.club)) : "Transferts payants, du plus cher au moins cher"}</div>
        ${paid.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>#</th><th>Joueur</th><th class="num">Âge</th><th>De</th><th>Vers</th><th class="num">Valeur marchande</th><th class="num">Prix payé</th><th class="num">Écart</th></tr></thead><tbody>
          ${paid.slice(0, 30).map((t, i) => {
            const from = t.direction === "in" ? t.other_club : t.club_name, to = t.direction === "in" ? t.club_name : t.other_club;
            const gap = t.market_value ? t.fee - t.market_value : null;
            return `<tr ${D.playerById.get(t.player_id) ? `class="link" data-player="${t.player_id}"` : ""}><td class="muted">${i + 1}</td><td><b>${esc(t.player)}</b><div class="muted" style="font-size:12px">${esc(t.position || "")}</div></td><td class="num">${t.age ?? "—"}</td><td class="sec">${esc(from || "—")}</td><td>${esc(to || "—")}</td><td class="num sec">${money(t.market_value)}</td><td class="num"><b>${money(t.fee)}</b></td><td class="num ${gap == null ? "" : gap > 0 ? "down" : "up"}">${gap == null ? "—" : (gap > 0 ? "+" : "") + money(gap)}</td></tr>`;
          }).join("")}</tbody></table></div><div class="hint" style="margin-top:8px">Écart = prix payé − valeur marchande. En rouge : payé plus cher que sa valeur.</div>` : `<div class="empty small">Pas de transfert payant pour ce filtre.</div>`}
      </div>`;

    diverging($("c-balance"), divData, { fmt: money, onClick: (d) => selectClub(d.id), empty: "Bilan mercato non disponible." });
    hbar($("c-spent"), fins.slice().sort((a, b) => b.spent - a.spent).slice(0, 8).map((f) => ({ id: f.club, label: f.club_name || clubName(f.club), value: f.spent, selected: state.club === f.club, tip: `${f.arrivals ?? "?"} arrivées · ${money(f.spent)}` })), { fmt: money, onClick: (d) => selectClub(d.id, "clubs") });
    hbar($("c-recv"), fins.slice().sort((a, b) => b.received - a.received).slice(0, 8).map((f) => ({ id: f.club, label: f.club_name || clubName(f.club), value: f.received, color: SERIES[2], selected: state.club === f.club, tip: `${f.departures ?? "?"} départs · ${money(f.received)}` })), { fmt: money, onClick: (d) => selectClub(d.id, "clubs") });
    bindRows(app());
  }

  // =========================================================
  //  ONGLET — FINANCES (source 2 : comptes DNCG)
  // =========================================================
  function tabFinances() {
    if (!DNCG) { app().innerHTML = `${head("Santé financière", "Comptes des clubs")}<div class="empty">Comptes DNCG non disponibles.</div>`; return; }
    const nm = (r) => D.clubById.get(r.club_id)?.name || r.club_dncg;
    const rows = DNCG.clubs.map((r) => ({ ...r, name: nm(r), ratio: r.masse_salariale_eur / r.recettes_hors_mutations_eur, horsPV: r.resultat_net_eur - r.plus_values_cessions_eur, dep: r.plus_values_cessions_eur / (r.recettes_hors_mutations_eur + r.plus_values_cessions_eur) }));
    const n = rows.length, over = rows.filter((r) => r.ratio > 0.7).length, lossNoPV = rows.filter((r) => r.horsPV < 0).length;
    const totRN = sum(rows, (r) => r.resultat_net_eur), totMS = sum(rows, (r) => r.masse_salariale_eur), totRec = sum(rows, (r) => r.recettes_hors_mutations_eur);
    const sel = (r) => state.club === r.club_id;
    app().innerHTML = `
      ${head("Santé financière", `Comptes des ${n} clubs de Ligue 1 · exercice ${DNCG.exercice} (clos le 30 juin 2025) · source : DNCG`)}
      <div class="grid kpis">
        ${kpi("Résultat net cumulé", money(totRN), `${rows.filter((r) => r.resultat_net_eur < 0).length} clubs en perte sur ${n}`)}
        ${kpi("Salaires / recettes (Ligue 1)", pct(totMS / totRec), `${money(totMS)} de salaires pour ${money(totRec)} de recettes`)}
        ${kpi("Clubs au-dessus de 70 %", `${over} sur ${n}`, "repère du ratio de coût d'effectif UEFA")}
        ${kpi("En perte sans ventes de joueurs", `${lossNoPV} sur ${n}`, "résultat net moins plus-values de cessions")}
      </div>
      <div class="grid cols-2">
        ${card("c-ratio", `${over} clubs sur ${n} consacrent plus de 70 % de leurs recettes aux salaires`, "Masse salariale ÷ recettes hors ventes de joueurs · clique sur un club pour le mettre en avant")}
        ${card("c-horspv", `Sans les ventes de joueurs, ${lossNoPV} clubs sur ${n} seraient en perte`, "Résultat net moins plus-values de cessions · bleu = bénéfice, orange = perte")}
      </div>
      <div class="grid cols-2">
        ${card("c-msrn", "Payer plus de salaires ne garantit pas un meilleur résultat", "Masse salariale (horizontal) et résultat net (vertical), un point par club")}
        <div class="card"><h2>Les comptes club par club</h2><div class="hint">En euros · DNCG, comptes individuels ${DNCG.exercice}</div>
          <div class="table-wrap"><table class="data"><thead><tr><th>Club</th><th class="num">Recettes</th><th class="num">Salaires</th><th class="num">Ratio</th><th class="num">Plus-values</th><th class="num">Résultat net</th></tr></thead><tbody>
          ${rows.slice().sort((a, b) => b.recettes_hors_mutations_eur - a.recettes_hors_mutations_eur).map((r) => `<tr class="${D.clubById.get(r.club_id) ? "link" : ""} ${sel(r) ? "sel" : ""}" ${D.clubById.get(r.club_id) ? `data-club="${r.club_id}"` : ""}><td><b>${esc(r.name)}</b></td><td class="num">${money(r.recettes_hors_mutations_eur)}</td><td class="num">${money(r.masse_salariale_eur)}</td><td class="num ${r.ratio > 0.7 ? "down" : ""}">${pct(r.ratio)}</td><td class="num">${money(r.plus_values_cessions_eur)}</td><td class="num ${r.resultat_net_eur >= 0 ? "up" : "down"}">${r.resultat_net_eur > 0 ? "+" : ""}${money(r.resultat_net_eur)}</td></tr>`).join("")}
          </tbody></table></div>
          <div class="hint" style="margin-top:8px">Les comptes portent sur la saison 2024/25 : certains clubs ont changé de division depuis.</div>
        </div>
      </div>`;
    hbar($("c-ratio"), rows.slice().sort((a, b) => b.ratio - a.ratio).map((r) => ({ id: r.club_id, label: r.name, value: r.ratio, selected: sel(r), tip: `${money(r.masse_salariale_eur)} de salaires pour ${money(r.recettes_hors_mutations_eur)} de recettes` })),
      { fmt: pct, ref: { value: 0.7, label: "Repère UEFA : 70 %" }, onClick: (d) => set({ club: state.club === d.id ? null : d.id }) });
    diverging($("c-horspv"), rows.slice().sort((a, b) => b.horsPV - a.horsPV).map((r) => ({ id: r.club_id, label: r.name, value: r.horsPV, selected: sel(r), tip: `Résultat net ${money(r.resultat_net_eur)} dont ${money(r.plus_values_cessions_eur)} de plus-values · ventes = ${pct(r.dep)} des ressources` })),
      { fmt: money, onClick: (d) => set({ club: state.club === d.id ? null : d.id }) });
    scatter($("c-msrn"), rows.map((r) => ({ id: r.club_id, x: r.masse_salariale_eur, y: r.resultat_net_eur, label: r.name, hl: sel(r), showLabel: Math.abs(r.resultat_net_eur) > 60e6 || r.masse_salariale_eur > 300e6 || sel(r), tip: `Salaires ${money(r.masse_salariale_eur)} · résultat ${money(r.resultat_net_eur)}` })),
      { xFmt: axisMoney, yFmt: axisMoney, xMin: 0, xLabel: "Masse salariale →", yLabel: "Résultat net", onClick: (d) => set({ club: state.club === d.id ? null : d.id }) });
    bindRows(app());
  }

  // =========================================================
  //  ONGLET 6 — PERFORMANCE
  // =========================================================
  function tabPerformance() {
    const lg = state.league === "ALL" ? "FR1" : state.league;
    const st = D.standings.filter((s) => s.league === lg).sort((a, b) => a.rank - b.rank);
    const clubs = D.clubs.filter((c) => c.league === lg).sort((a, b) => b._value - a._value);
    const vRank = new Map(clubs.map((c, i) => [c.id, i + 1]));
    const rows = st.map((s) => ({ ...s, value: D.clubById.get(s.club)?._value, vr: vRank.get(s.club) })).filter((r) => r.value);
    rows.forEach((r) => { r.gap = r.vr - r.rank; r.ppm = r.value ? r.pts / (r.value / 1e6) : null; });
    const scorers = D.scorers.filter((s) => s.league === lg);
    const corr = (() => {
      const n = rows.length; if (n < 3) return null;
      const mx = avg(rows, (r) => r.value), my = avg(rows, (r) => r.pts);
      let a = 0, b = 0, c = 0;
      rows.forEach((r) => { a += (r.value - mx) * (r.pts - my); b += (r.value - mx) ** 2; c += (r.pts - my) ** 2; });
      return b && c ? a / Math.sqrt(b * c) : null;
    })();
    const best = rows.slice().sort((a, b) => b.gap - a.gap)[0];

    app().innerHTML = `
      ${head("Performance", `${D.leagueName[lg]} · saison ${D.label} · l'argent fait-il gagner ?${state.league === "ALL" ? " (choisis un championnat dans les filtres)" : ""}`)}
      <div class="grid cols-2">
        ${card("c-perf", corr == null ? "Valeur de l'effectif et points" : corr >= 0.5 ? `Plus l'effectif vaut cher, plus le club prend de points (corrélation ${nf1.format(corr).replace(",", ",")})` : `La valeur de l'effectif explique mal les points cette saison (corrélation ${nf1.format(corr)})`, "Valeur de l'effectif et points · pointillés = tendance : au-dessus, le club fait mieux que son budget")}
        ${card("c-gap", best && best.gap > 0 ? `${best.club_name} fait le mieux avec ses moyens (+${best.gap} places)` : "Qui fait mieux que son budget ?", "Rang de valeur − rang au classement : +5 = classé 5 places plus haut que sa valeur")}
      </div>
      <div class="grid cols-2">
        <div class="card"><h2>Classement</h2><div class="hint">Avec le rang de chaque club selon la valeur de son effectif</div>
          ${rows.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>#</th><th>Club</th><th class="num">J</th><th class="num">Pts</th><th class="num">Diff.</th><th class="num">Valeur</th><th class="num">Rang valeur</th><th class="num">Écart</th></tr></thead><tbody>
            ${rows.map((r) => `<tr class="link ${state.club === r.club ? "sel" : ""}" data-club="${r.club}"><td class="muted">${r.rank}</td><td><b>${esc(r.club_name)}</b></td><td class="num">${r.played}</td><td class="num"><b>${r.pts}</b></td><td class="num">${r.diff > 0 ? "+" : ""}${r.diff}</td><td class="num">${money(r.value)}</td><td class="num">${r.vr}</td><td class="num ${r.gap > 0 ? "up" : r.gap < 0 ? "down" : ""}">${r.gap > 0 ? "+" : ""}${r.gap}</td></tr>`).join("")}
          </tbody></table></div>` : `<div class="empty small">Classement non disponible.</div>`}
        </div>
        <div class="card"><h2>Meilleurs buteurs</h2><div class="hint">Avec leur valeur marchande</div>
          ${scorers.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>#</th><th>Joueur</th><th>Club</th><th class="num">Matchs</th><th class="num">Buts</th><th class="num">Valeur</th></tr></thead><tbody>
            ${scorers.slice(0, 20).map((s, i) => { const p = D.playerById.get(s.player_id); return `<tr ${p ? `class="link" data-player="${p.id}"` : ""}><td class="muted">${i + 1}</td><td><b>${esc(s.player)}</b></td><td class="sec">${esc(s.club_name || clubName(s.club))}</td><td class="num">${s.matches ?? "—"}</td><td class="num"><b>${s.goals}</b></td><td class="num">${money(p?.value)}</td></tr>`; }).join("")}
          </tbody></table></div>` : `<div class="empty small">Buteurs non disponibles.</div>`}
        </div>
      </div>`;

    scatter($("c-perf"), rows.map((r) => ({ id: r.club, x: r.value, y: r.pts, label: r.club_name, hl: state.club === r.club, showLabel: r.rank <= 3 || r.vr <= 3 || Math.abs(r.gap) >= 5, color: LEAGUE_COLORS[lg], tip: `${ord(r.rank)} · ${r.pts} pts · ${money(r.value)}` })),
      { xFmt: axisMoney, yFmt: String, xMin: 0, xLabel: "Valeur de l'effectif →", yLabel: "Points", trend: true, onClick: (d) => selectClub(d.id), empty: "Classement non disponible." });
    diverging($("c-gap"), rows.slice().sort((a, b) => b.gap - a.gap).map((r) => ({ id: r.club, label: r.club_name, value: r.gap, selected: state.club === r.club, tip: `${ord(r.rank)} au classement · ${ord(r.vr)} valeur` })), { fmt: (v) => String(v), onClick: (d) => selectClub(d.id), empty: "Classement non disponible." });
    bindRows(app());
  }

  // =========================================================
  //  ONGLET 7 — À PROPOS
  // =========================================================
  function tabAPropos() {
    const updated = META.updated_at ? new Date(META.updated_at).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" }) : "—";
    app().innerHTML = `
      ${head("À propos", "Comment ce site fonctionne")}
      <div class="grid kpis">
        ${kpi("Joueurs", nf0.format(D.players.length), `saison ${D.label}`)}
        ${kpi("Clubs", D.clubs.length, `${D.leagues.length} championnats`)}
        ${kpi("Transferts", nf0.format(D.transfers.length), "arrivées + départs")}
        ${kpi("Dernière mise à jour", updated.split(" à ")[0], updated.split(" à ")[1] || "")}
      </div>
      <div class="card prose">
        <h2>Le projet</h2>
        <p>Ce tableau de bord rassemble les valeurs marchandes, les effectifs, le mercato et les classements des 5 grands championnats européens (Ligue 1, Premier League, LaLiga, Serie A, Bundesliga).</p>
        <h2>D'où viennent les données ?</h2>
        <p><b>Source 1 :</b> <a href="https://www.transfermarkt.fr" target="_blank" rel="noopener">Transfermarkt</a>, le site de référence pour les valeurs marchandes, les effectifs et les transferts. Les valeurs marchandes sont des <b>estimations</b>, pas des prix officiels.</p>
        <p><b>Source 2 (financière) :</b> les <a href="https://www.lfp.fr/reports-dncg" target="_blank" rel="noopener">comptes individuels des clubs publiés par la DNCG</a> pour l'exercice 2024/25 : recettes, masse salariale, plus-values de cessions, résultat net.</p>
        <h2>Comment lire les graphiques ?</h2>
        <ul>
          <li>Chaque titre donne la conclusion du graphique ; la ligne grise en dessous dit ce qui est mesuré.</li>
          <li>Les barres sont triées et partent de zéro. Bleu = valeur positive ou club neutre, orange = valeur négative ou club sélectionné.</li>
          <li>L'évolution sur un an compare <b>les mêmes joueurs</b> d'une saison à l'autre : les effectifs d'une saison terminée comptent aussi les joueurs partis en cours de route.</li>
        </ul>
        <h2>Comment ça marche ?</h2>
        <ol>
          <li><b>Collecte</b> : un script Python (<code>scraper/scrape.py</code>) lit les pages de Transfermarkt avec les bibliothèques <code>requests</code> et <code>BeautifulSoup</code>, en attendant quelques secondes entre chaque page.</li>
          <li><b>Stockage</b> : les données sont enregistrées dans des fichiers JSON (<code>data/</code>), un par saison.</li>
          <li><b>Affichage</b> : cette page, en HTML, CSS et JavaScript, lit les fichiers JSON et dessine les graphiques. Tous les filtres sont reliés entre eux.</li>
          <li><b>Mise à jour automatique</b> : GitHub Actions relance le script chaque semaine, puis GitHub Pages publie la nouvelle version du site.</li>
        </ol>
        <h2>Limites</h2>
        <ul>
          <li>Les valeurs marchandes sont des estimations et changent quelques fois par saison.</li>
          <li>Les montants de transferts non dévoilés n'apparaissent pas (« ? » ou « non communiqué »).</li>
          <li>Les données dépendent de la structure du site source : si elle change, le script doit être adapté.</li>
        </ul>
      </div>`;
  }

  // ---------- fiche joueur ----------
  function openPlayer(id) {
    const p = D.playerById.get(id);
    if (!p) return;
    const sameLeague = D.players.filter((x) => x.league === p.league && x.value).sort((a, b) => b.value - a.value);
    const rankL = sameLeague.findIndex((x) => x.id === p.id) + 1;
    const clubPs = (D.playersByClub.get(p.club) || []).filter((x) => x.value).sort((a, b) => b.value - a.value);
    const rankC = clubPs.findIndex((x) => x.id === p.id) + 1;
    const samePos = sameLeague.filter((x) => x.pos_group === p.pos_group);
    const ts = D.transfers.filter((t) => t.player_id === p.id);
    $("modal-body").innerHTML = `
      <div class="sec" style="font-size:13px">${esc(clubName(p.club))} · ${esc(D.leagueName[p.league])}</div>
      <h2 id="modal-title" style="font-size:24px;margin:4px 0 8px">${esc(p.name)}</h2>
      <div class="big-value">${money(p.value)}</div>
      ${p._prev != null && p.value != null ? `<div class="${p.value >= p._prev ? "up" : "down"}" style="font-weight:600">${signedPct(p.value / p._prev - 1)} en un an (${money(p._prev)} la saison précédente)</div>` : ""}
      <div class="sec">${rankL ? `${ord(rankL)} joueur le plus cher de ${esc(D.leagueName[p.league])}` : ""}${rankC ? ` · ${ord(rankC)} de son club` : ""}</div>
      <div class="facts">
        <div><span>Poste</span>${esc(p.position || p.pos_group)}</div>
        <div><span>Âge</span>${p.age ?? "—"} ans${p.birth ? ` <span class="muted">(${esc(p.birth)})</span>` : ""}</div>
        <div><span>Nationalité</span>${esc((p.nationalities && p.nationalities.join(", ")) || p.nationality || "—")}</div>
        <div><span>Taille</span>${p.height ? p.height.toFixed(2).replace(".", ",") + " m" : "—"}</div>
        <div><span>Pied</span>${esc(p.foot || "—")}</div>
        <div><span>Au club depuis</span>${esc(p.joined || "—")}</div>
        <div><span>Contrat jusqu'au</span>${esc(p.contract || "—")}</div>
        <div><span>Moyenne au poste (${esc(D.leagueName[p.league])})</span>${money(avg(samePos, (x) => x.value))}</div>
      </div>
      ${ts.length ? `<h3 style="font-size:14px;margin-bottom:6px">Transferts cette saison</h3>${ts.map((t) => `<div class="sec">${t.direction === "in" ? "Arrivée de" : "Départ vers"} ${esc(t.other_club || "?")} · ${t.fee ? money(t.fee) : esc(t.fee_text || "")}</div>`).join("")}` : ""}
      <p style="margin-top:16px"><a href="https://www.transfermarkt.fr/x/profil/spieler/${p.id}" target="_blank" rel="noopener">Voir la fiche complète sur Transfermarkt →</a></p>`;
    $("modal").hidden = false;
  }
  function closeModal() { $("modal").hidden = true; }

  // ---------- rendu général ----------
  const VIEWS = { accueil: tabAccueil, championnats: tabChampionnats, clubs: tabClubs, joueurs: tabJoueurs, mercato: tabMercato, finances: tabFinances, performance: tabPerformance, apropos: tabAPropos };
  function render() {
    if (!D) return;
    renderFilters();
    writeHash();
    Charts.hideTip();
    VIEWS[state.tab]();
  }
  function fail(err) {
    console.error(err);
    app().innerHTML = `<div class="empty">
      <h2 style="color:var(--text-primary)">Pas encore de données</h2>
      <p>Le fichier <code>data/meta.json</code> est introuvable ou vide.<br>
      Lance le script Python (ou l'action GitHub « Mise à jour des données ») pour créer les données, puis recharge la page.</p>
      <p class="muted" style="font-size:12px">${esc(err.message)}</p></div>`;
  }

  async function init() {
    bindFilters();
    try {
      META = await loadJSON("data/meta.json");
      if (!META.seasons || !META.seasons.length) throw new Error("aucune saison dans meta.json");
      readHash();
      if (!state.season || !META.seasons.some((s) => s.id === state.season)) state.season = META.seasons[0].id;
      D = await loadAll(state.season);
      try { DNCG = await loadJSON("data/comptes_dncg.json"); } catch (e) { DNCG = null; }
      if (state.league !== "ALL" && !D.leagueCodes.includes(state.league)) state.league = "ALL";
      if (state.club && !D.clubById.get(state.club)) state.club = null;
      document.getElementById("updated").textContent = META.updated_at ? new Date(META.updated_at).toLocaleDateString("fr-FR") : "—";
      render();
    } catch (err) { fail(err); }
  }
  init();
})();
