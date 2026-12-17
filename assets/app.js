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
  const TABS = ["accueil", "championnats", "clubs", "joueurs", "mercato", "finances", "performance", "decider", "apropos"];
  // à qui sert chaque graphique, et à quel moment
  const WHO = {
    "c-top": ["Directeur sportif", "avant chaque mercato"],
    "c-leagues": ["Direction générale", "au bilan de fin de saison"],
    "c-clubs": ["Direction sportive", "pour se situer face aux concurrents"],
    "c-pos": ["Directeur sportif", "pour équilibrer l'effectif avant le mercato"],
    "c-age": ["Cellule de recrutement", "pour préparer le renouvellement de l'effectif"],
    "c-ltotal": ["Direction générale", "une fois par an, pour se comparer à l'Europe"],
    "c-lavg": ["Cellule de recrutement", "pour fixer un budget par joueur"],
    "c-lclubs": ["Direction générale", "pour se comparer aux rivaux"],
    "c-lforeign": ["Cellule de recrutement", "pour choisir les marchés où chercher"],
    "c-box": ["Cellule de recrutement", "avant une négociation, pour savoir ce qu'est un prix « normal »"],
    "c-small": ["Directeur sportif", "pour comparer la structure des effectifs"],
    "c-heat": ["Directeur sportif", "avant le mercato, pour repérer un poste sous-doté"],
    "c-squad": ["Directeur sportif", "à chaque revue d'effectif (mensuelle)"],
    "c-cpos": ["Directeur sportif", "avant le mercato"],
    "c-cage": ["Cellule de recrutement", "en fin de saison"],
    "c-fall": ["Direction financière", "après chaque fenêtre de transferts"],
    "c-scatter": ["Cellule de recrutement", "pour repérer les jeunes joueurs sous-évalués"],
    "c-nat": ["Cellule de recrutement", "pour cibler des pays"],
    "c-balance": ["Direction financière", "après chaque fenêtre de transferts"],
    "c-spent": ["Direction financière", "après chaque fenêtre de transferts"],
    "c-recv": ["Direction financière", "après chaque fenêtre de transferts"],
    "c-ratio": ["Direction financière et président", "à la clôture des comptes (30 juin)"],
    "c-horspv": ["Direction financière", "lors de la préparation du budget"],
    "c-msrn": ["Direction financière", "lors de la préparation du budget"],
    "c-perf": ["Président", "à mi-saison et en fin de saison"],
    "c-gap": ["Président et entraîneur", "à mi-saison"],
    "c-fl-ratio": ["Président et direction financière", "une fois par an, à la publication des comptes (été)"],
    "c-fl-rev": ["Direction générale", "une fois par an, pour mesurer l'écart avec les autres pays"],
    "c-fl-res": ["Direction financière", "une fois par an, à la publication des comptes"],
    "c-fl-mix": ["Direction commerciale", "lors de la négociation des droits TV et des sponsors"],
    "c-fc-bal": ["Direction financière", "après chaque fenêtre de transferts"],
    "c-fc-pts": ["Président", "avant de valider le budget du mercato"],
    "c-proj": ["Président et entraîneur", "chaque semaine, après la journée de championnat"],
    "c-simu": ["Direction financière", "pendant la préparation du budget et avant le mercato d'été"],
  };
  // filtres qui ont un effet réel sur chaque onglet (les autres sont masqués)
  const FILTERS = {
    accueil: ["season", "league", "club", "pos", "level"],
    championnats: ["season", "league", "level"],
    clubs: ["season", "league", "club", "pos", "level"],
    joueurs: ["season", "league", "club", "pos"],
    mercato: ["season", "league", "club", "level"],
    finances: ["season", "league", "club", "level"],
    performance: ["season", "league", "club", "level"],
    decider: ["season", "level"],
    apropos: [],
  };
  // graphiques masqués dans la vue « Direction » (détail réservé à l'analyste)
  const DETAIL = new Set(["c-fl-mix", "c-fc-pts", "c-age", "c-lavg", "c-lforeign", "c-box", "c-small", "c-cage", "c-scatter", "c-nat", "c-msrn", "c-gap", "c-cpos"]);

  // ---------- état de l'application (filtres) ----------
  const state = {
    tab: "accueil", season: null, league: "ALL", club: null, pos: "ALL",
    q: "", sort: { key: "value", dir: -1 }, page: 0, mercatoDir: "in",
    level: "analyste", simSale: 70, simWage: 5,
  };
  let META = null;
  const cache = {};
  let D = null; // données de la saison affichée + index
  let DNCG = null; // comptes des clubs (DNCG), source financière
  let LFIN = null; // recettes et salaires des 5 championnats (Deloitte)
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
    state.league = p.get("ligue") || "ALL";
    state.club = p.get("club") ? +p.get("club") : null;
    state.pos = p.get("poste") || "ALL";
    state.level = p.get("vue") === "direction" ? "direction" : "analyste";
  }
  function writeHash() {
    const p = new URLSearchParams();
    if (state.season && META.seasons[0] && state.season !== META.seasons[0].id) p.set("saison", state.season);
    if (state.league !== "ALL") p.set("ligue", state.league);
    if (state.club) p.set("club", state.club);
    if (state.pos !== "ALL") p.set("poste", state.pos);
    if (state.level === "direction") p.set("vue", "direction");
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
    document.querySelectorAll("#tabs a").forEach((a) => {
      a.classList.toggle("active", a.dataset.tab === state.tab);
      if (a.dataset.tab === state.tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    document.querySelectorAll("#f-level button").forEach((b) => { b.classList.toggle("on", b.dataset.level === state.level); b.setAttribute("aria-pressed", b.dataset.level === state.level); });
    const on = (FILTERS[state.tab] || []).filter((k) => !(state.tab === "clubs" && !state.club && (k === "pos" || k === "level"))); // liste des clubs : le poste ne change rien
    const show = (id, k) => { const el = document.getElementById(id).closest(".field"); el.hidden = !on.includes(k); };
    show("f-season", "season"); show("f-league", "league"); show("f-club", "club"); show("f-pos", "pos"); show("f-level", "level");
    document.getElementById("f-reset").hidden = !["league", "club", "pos"].some((k) => on.includes(k));
    document.getElementById("filters").hidden = !on.length;
    document.body.classList.toggle("direction", state.level === "direction" && on.includes("level"));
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
    document.getElementById("f-level").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (b) set({ level: b.dataset.level });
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
  const whoLine = (id) => WHO[id] ? `<div class="who"><span>Pour qui :</span> ${esc(WHO[id][0])} · <span>Quand :</span> ${esc(WHO[id][1])}</div>` : "";
  const card = (id, title, hint, extra = "") => `<section class="card ${DETAIL.has(id) ? "detail" : ""}" ${extra} aria-labelledby="h-${id}"><div class="card-head"><h2 id="h-${id}">${esc(title)}</h2></div>${hint ? `<div class="hint">${esc(hint)}</div>` : ""}<div class="chart" id="${id}"></div>${whoLine(id)}</section>`;
  const updatedShort = () => META && META.updated_at ? new Date(META.updated_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "—";
  const head = (title, sub) => `<div class="page-head"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><div class="stamp">Données à jour au ${esc(updatedShort())}</div></div>`;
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
      ${storyBlock()}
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
    app().querySelectorAll("[data-goto]").forEach((x) => x.addEventListener("click", (e) => { e.preventDefault(); set({}, { goto: x.dataset.goto }); }));
    app().querySelectorAll("[data-story]").forEach((b) => b.addEventListener("click", () => {
      const v = b.dataset.story;
      if (v === "club") set({ club: null }); else set({ league: v, club: null });
    }));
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
    // boîtes à moustaches : valeur « typique » d'un joueur dans chaque championnat
    const medOf = (code) => { const v = D.players.filter((p) => p.league === code && p.value).map((p) => p.value).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
    const meds = rows.map((r) => [r, medOf(r.code)]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
    const boxTitle = meds.length >= 2 && meds[meds.length - 1][1] ? `Le joueur médian de ${meds[0][0].name} vaut ${nf1.format(meds[0][1] / meds[meds.length - 1][1])} fois celui de ${meds[meds.length - 1][0].name}` : "Valeur typique d'un joueur par championnat";
    const attShare = (code) => { const ps = D.players.filter((p) => p.league === code); const t = sum(ps, (p) => p.value) || 1; return sum(ps.filter((p) => p.pos_group === "Attaquant"), (p) => p.value) / t; };
    const attMax = rows.slice().sort((a, b) => attShare(b.code) - attShare(a.code))[0];
    const smallTitle = attMax ? `C'est en ${attMax.name} que les attaquants pèsent le plus (${pct(attShare(attMax.code))} de la valeur)` : "Valeur par poste et par championnat";
    const clubsTitle = k >= 2
      ? `${scopeClubs[0].name} vaut plus que les ${k} clubs suivants réunis`
      : scopeClubs[0] ? `${scopeClubs[0].name} a l'effectif le plus valorisé` : "Clubs par valeur";

    app().innerHTML = `
      ${head("Championnats", `Comparaison des 5 grands championnats · saison ${D.label}`)}
      <div class="card detail" style="margin-bottom:16px">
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
      </div>
      <div class="grid cols-2">
        ${card("c-box", boxTitle, `Valeur marchande des joueurs, échelle logarithmique · survole une boîte pour le détail`)}
        ${card("c-small", smallTitle, "Valeur totale par poste, même échelle pour les 5 championnats")}
      </div>`;

    app().querySelectorAll("[data-league]").forEach((tr) => tr.addEventListener("click", () => set({ league: state.league === tr.dataset.league ? "ALL" : tr.dataset.league, club: null })));
    const sel = (code) => state.league !== "ALL" && state.league === code;
    columns($("c-ltotal"), rows.map((r) => ({ id: r.code, label: r.name, short: LEAGUE_SHORT[r.code], value: r.total, color: LEAGUE_COLORS[r.code], selected: sel(r.code) })), { fmt: money, axisFmt: axisMoney, onClick: (d) => set({ league: d.id, club: null }) });
    columns($("c-lavg"), rows.map((r) => ({ id: r.code, label: r.name, short: LEAGUE_SHORT[r.code], value: r.avgPlayer || 0, color: LEAGUE_COLORS[r.code], selected: sel(r.code) })), { fmt: money, axisFmt: axisMoney, onClick: (d) => set({ league: d.id, club: null }) });
    columns($("c-lforeign"), rows.map((r) => ({ id: r.code, label: r.name, short: LEAGUE_SHORT[r.code], value: Math.round((r.foreign || 0) * 100), color: LEAGUE_COLORS[r.code], selected: sel(r.code) })), { fmt: (v) => v + " %", onClick: (d) => set({ league: d.id, club: null }) });
    Charts.boxplot($("c-box"), rows.map((r) => ({ id: r.code, label: LEAGUE_SHORT[r.code] === "Buli" ? "Bundesliga" : LEAGUE_SHORT[r.code] === "L1" ? "Ligue 1" : LEAGUE_SHORT[r.code], color: LEAGUE_COLORS[r.code],
      values: D.players.filter((p) => p.league === r.code && p.value).map((p) => p.value) })),
      { fmt: money, axisFmt: axisMoney, onClick: (d) => set({ league: d.id, club: null }) });
    const smEl = $("c-small");
    smEl.innerHTML = `<div class="small-multiples">${rows.map((r) => `<div class="sm" id="sm-${r.code}"></div>`).join("")}</div>`;
    const posMax = Math.max(...rows.flatMap((r) => POSITIONS.map((pos) => sum(D.players.filter((p) => p.league === r.code && p.pos_group === pos), (p) => p.value))));
    rows.forEach((r) => columns($("sm-" + r.code), POSITIONS.map((pos) => ({ label: pos, short: pos.slice(0, 3) + ".", value: sum(D.players.filter((p) => p.league === r.code && p.pos_group === pos), (p) => p.value), color: POS_COLORS[pos] })),
      { fmt: money, axisFmt: axisMoney, ymax: posMax, height: 150, title: r.name, valueLabels: false, dataView: false }));
    Charts.dataView(smEl, ["Championnat", ...POSITIONS], rows.map((r) => [r.name, ...POSITIONS.map((pos) => money(sum(D.players.filter((p) => p.league === r.code && p.pos_group === pos), (p) => p.value)))]));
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
        ${card("c-heat", heatTitle(clubs), `Part de la valeur de l'effectif par poste · ${state.league === "ALL" ? "les 20 clubs les plus valorisés, tous championnats confondus (choisis un championnat pour voir tous ses clubs)" : `tous les clubs de ${D.leagueName[state.league]}`} · plus la case est claire, plus le poste pèse · clique sur un club pour sa fiche`)}
        <h2 class="sub-title">Tous les clubs</h2>
        <div class="club-grid">${clubs.map((c, i) => {
          const st = D.standingByClub.get(c.id);
          return `<button class="club-card" data-club="${c.id}" type="button">
            <span class="crest" style="box-shadow: inset 0 -3px 0 ${LEAGUE_COLORS[c.league]}">${esc(initials(c.name))}</span>
            <span><span class="c-name">${esc(c.name)}</span><br><span class="c-sub">${money(c._value)} · ${i + 1}<sup>e</sup> valeur${st ? ` · ${st.rank}<sup>e</sup> au classement` : ""}</span></span>
          </button>`; }).join("")}</div>`;
      const hc = state.league === "ALL" ? clubs.slice(0, 20) : clubs;
      const share = (c, pos) => { const ps = D.playersByClub.get(c.id) || []; return c._value ? sum(ps.filter((p) => p.pos_group === pos), (p) => p.value) / c._value : 0; };
      Charts.heatmap($("c-heat"), hc.map((c) => ({ id: c.id, label: c.name + (state.league === "ALL" ? ` (${LEAGUE_SHORT[c.league]})` : ""), c })), POSITIONS,
        (r, pos) => { const v = share(r.c, pos); return { value: v, text: pct(v), tip: `${pct(v)} de la valeur du club · ${money(v * r.c._value)}` }; },
        { alt: "Part de la valeur de chaque club par poste", totalLabel: "Valeur", total: (r) => r.c._value, fmt: money, lowLabel: "Faible part", highLabel: "Forte part", onRow: (id) => selectClub(+id, "clubs") });
      Charts.dataView($("c-heat"), ["Club", ...POSITIONS], hc.map((c) => [c.name, ...POSITIONS.map((pos) => pct(share(c, pos)))]));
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
        <div class="card"><h2>${expiring.length ? `${money(expValue)} de valeur en fin de contrat d'ici juin ${endYear}` : "Contrats qui se terminent bientôt"}</h2><div class="hint">Joueurs à prolonger ou à vendre avant de les voir partir libres · <a href="#decider" data-goto="decider">simuler leur vente →</a></div>
          ${expiring.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Joueur</th><th>Poste</th><th class="num">Âge</th><th class="num">Fin</th><th class="num">Valeur</th></tr></thead><tbody>
            ${expiring.map((p) => `<tr class="link" data-player="${p.id}"><td><b>${esc(p.name)}</b></td><td class="sec">${esc(p.pos_group)}</td><td class="num">${p.age ?? "—"}</td><td class="num">${esc(p.contract)}</td><td class="num">${money(p.value)}</td></tr>`).join("")}
          </tbody></table></div>` : `<div class="empty small">${all.some((p) => p.contract) ? `Aucun contrat ne se termine d'ici ${endYear}.` : "Dates de fin de contrat non disponibles pour cette collecte."}</div>`}
        </div>
        <div class="card"><h2>${fin ? `Le mercato ${fin.balance >= 0 ? "a rapporté" : "a coûté"} ${money(Math.abs(fin.balance))} au club` : "Mercato du club"}</h2><div class="hint">Ventes − achats = solde, saison ${D.label}</div>
          <div class="chart" id="c-fall"></div>
          ${whoLine("c-fall")}
          <div class="detail">${clubTransfersTable(c.id)}</div>
        </div>
      </div>`;

    $("back-clubs").addEventListener("click", () => set({ club: null }));
    app().querySelectorAll("[data-goto]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); set({}, { goto: a.dataset.goto }); }));
    hbar($("c-squad"), ps.map((p) => ({ id: p.id, label: p.name, sub: p.pos_group, value: p.value || 0, color: POS_COLORS[p.pos_group], tip: `${p.position || p.pos_group} · ${p.age ?? "?"} ans · ${p.nationality || ""} · ${money(p.value)}` })), { fmt: money, onClick: (d) => openPlayer(d.id) });
    posChart($("c-cpos"), all);
    ageChart($("c-cage"), all);
    if (fin) Charts.waterfall($("c-fall"), [{ label: "Ventes", value: fin.received }, { label: "Achats", value: -fin.spent }], { fmt: money, axisFmt: axisMoney, totalLabel: "Solde", height: 220 });
    bindRows(app());
  }
  function heatTitle(clubs) {
    const hc = state.league === "ALL" ? clubs.slice(0, 20) : clubs;
    const cnt = {};
    hc.forEach((c) => {
      const ps = D.playersByClub.get(c.id) || [];
      const top = POSITIONS.map((pos) => [pos, sum(ps.filter((p) => p.pos_group === pos), (p) => p.value)]).sort((a, b) => b[1] - a[1])[0];
      if (top) cnt[top[0]] = (cnt[top[0]] || 0) + 1;
    });
    const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
    if (!best) return "Où se concentre la valeur de chaque club";
    const who = state.league === "ALL" ? `des ${hc.length} clubs les plus riches d'Europe` : `des ${hc.length} clubs de ${D.leagueName[state.league]}`;
    return `Pour ${best[1]} ${who}, ce sont les ${POS_PLURAL[best[0]]} qui valent le plus`;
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
      <div class="card detail">
        <div class="toolbar"><input type="search" id="q" aria-label="Rechercher un joueur" placeholder="Rechercher un joueur, un club, une nationalité…" value="${esc(state.q)}"></div>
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
      <div class="card detail">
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
    const lgScope = state.league === "ALL" ? null : state.league;
    const showDncg = DNCG && (!lgScope || lgScope === "FR1");
    const FL = LFIN ? LFIN.championnats.map((r) => ({ ...r, name: D.leagueName[r.code] || r.code })) : [];
    const cur = lgScope ? FL.find((r) => r.code === lgScope) : null;
    const byRev = FL.slice().sort((a, b) => b.recettes_eur - a.recettes_eur);
    const over = FL.filter((r) => r.ratio_salaires_recettes > 0.7);
    const neg = FL.filter((r) => r.resultat_exploitation_eur < 0);
    const ref = cur && cur.code !== "GB1" ? cur : FL.find((r) => r.code === "FR1");
    const pl = FL.find((r) => r.code === "GB1");
    const tvShare = (r) => r.droits_tv_eur / r.recettes_eur;
    const tvMax = FL.slice().sort((a, b) => tvShare(b) - tvShare(a))[0];
    const totRec = sum(FL, (r) => r.recettes_eur), totMS = sum(FL, (r) => r.masse_salariale_eur), totRE = sum(FL, (r) => r.resultat_exploitation_eur);

    // club par club (Transfermarkt), pour tous les championnats
    const fins = D.finances.filter((f) => !lgScope || f.league === lgScope);
    const perfLg = lgScope || (state.club ? D.clubById.get(state.club)?.league : null) || "FR1";
    const perf = D.finances.filter((f) => f.league === perfLg).map((f) => ({ ...f, st: D.standingByClub.get(f.club) })).filter((f) => f.st);
    const net = (f) => f.spent - f.received;
    const corr = (() => {
      const n = perf.length; if (n < 4) return null;
      const mx = avg(perf, net), my = avg(perf, (f) => f.st.pts);
      let a = 0, b = 0, c = 0;
      perf.forEach((f) => { a += (net(f) - mx) * (f.st.pts - my); b += (net(f) - mx) ** 2; c += (f.st.pts - my) ** 2; });
      return b && c ? a / Math.sqrt(b * c) : null;
    })();
    const byBal = fins.slice().sort((a, b) => b.balance - a.balance);
    const balData = (lgScope ? byBal : [...byBal.slice(0, 10), ...byBal.slice(-10)]).filter((f, i, arr) => arr.indexOf(f) === i);
    const sellers = fins.filter((f) => f.balance > 0).length;

    app().innerHTML = `
      ${head("Santé financière", `${lgScope ? D.leagueName[lgScope] : "5 grands championnats"} · recettes et salaires ${LFIN ? LFIN.exercice : ""} (Deloitte) · transferts ${D.label} (Transfermarkt)${showDncg ? " · comptes des clubs de Ligue 1 (DNCG)" : ""}`)}
      <div class="grid kpis">
        ${cur ? kpi("Recettes des clubs", money(cur.recettes_eur), `${ord(byRev.indexOf(cur) + 1)} sur 5 championnats`) : kpi("Recettes des 5 championnats", money(totRec), `exercice ${LFIN ? LFIN.exercice : "—"}`)}
        ${cur ? kpi("Salaires / recettes", pct(cur.ratio_salaires_recettes), cur.ratio_salaires_recettes > 0.7 ? "au-dessus du repère de 70 %" : "sous le repère de 70 %") : kpi("Salaires / recettes", pct(totMS / totRec), `${over.length} championnat${over.length > 1 ? "s" : ""} au-dessus de 70 %`)}
        ${cur ? kpi("Résultat d'exploitation", (cur.resultat_exploitation_eur > 0 ? "+" : "") + money(cur.resultat_exploitation_eur), "avant ventes de joueurs") : kpi("Résultat d'exploitation cumulé", (totRE > 0 ? "+" : "") + money(totRE), `${neg.length} championnat${neg.length > 1 ? "s" : ""} en perte`)}
        ${kpi("Solde des transferts", (sum(fins, (f) => f.balance) > 0 ? "+" : "") + money(sum(fins, (f) => f.balance)), `${sellers} clubs vendeurs nets sur ${fins.length} · saison ${D.label}`)}
      </div>
      <h2 class="sub-title">1 · Les 5 championnats comparés</h2>
      <div class="grid cols-2">
        ${card("c-fl-ratio", over.length === 1 ? `La ${over[0].name} est le seul championnat au-dessus de 70 % de salaires (${pct(over[0].ratio_salaires_recettes)})` : over.length ? `${over.length} championnats dépassent 70 % de salaires` : "Aucun championnat ne dépasse 70 % de salaires", "Masse salariale ÷ recettes, moyenne des clubs · clique pour filtrer le championnat")}
        ${card("c-fl-rev", pl && ref ? `Les clubs de Premier League encaissent ${nf1.format(pl.recettes_eur / ref.recettes_eur)} fois plus que ceux de ${ref.name}` : "Recettes par championnat", "Recettes totales des clubs, en euros · clique pour filtrer")}
      </div>
      <div class="grid cols-2">
        ${card("c-fl-res", neg.length === 1 ? `Seule la ${neg[0].name} perd de l'argent avant ventes de joueurs (${money(neg[0].resultat_exploitation_eur)})` : "Résultat d'exploitation par championnat", "Résultat d'exploitation (avant ventes de joueurs) · bleu = bénéfice, orange = perte")}
        ${card("c-fl-mix", tvMax ? `La ${tvMax.name} dépend le plus des droits TV (${pct(tvShare(tvMax))} des recettes)` : "D'où vient l'argent ?", "Recettes par source : billetterie, droits TV, commercial · même échelle pour les 5 championnats")}
      </div>
      <h2 class="sub-title">2 · Club par club : l'argent des transferts</h2>
      <div class="grid cols-2">
        ${card("c-fc-bal", byBal[0] ? `${byBal[0].club_name || clubName(byBal[0].club)} a le plus gagné sur le marché des transferts (+${money(byBal[0].balance)})` : "Solde des transferts par club", (lgScope ? `Tous les clubs de ${D.leagueName[lgScope]}` : "10 plus gros vendeurs et 10 plus gros acheteurs") + ` · ventes − achats, saison ${D.label} · clique sur un club`)}
        ${card("c-fc-pts", corr == null ? "Dépenses nettes et points" : corr >= 0.4 ? `En ${D.leagueName[perfLg]}, dépenser plus rapporte des points (corrélation ${nf1.format(corr)})` : `En ${D.leagueName[perfLg]}, dépenser plus ne garantit pas plus de points (corrélation ${nf1.format(corr)})`, "Achats − ventes de la saison (horizontal) et points au classement (vertical)")}
      </div>
      <h2 class="sub-title">3 · Les comptes officiels des clubs</h2>
      ${showDncg ? dncgHtml() : `<div class="card"><h2>Comptes club par club : disponibles seulement en Ligue 1</h2><div class="hint">Pourquoi cette section est vide pour ${esc(D.leagueName[lgScope])}</div>
        <p class="sec" style="margin:0">En France, la DNCG publie chaque année les comptes de chaque club avec la même méthode. Les autres pays ne publient pas d'équivalent harmonisé : les chiffres officiels comparables existent seulement au niveau du championnat (sections 1 et 2 ci-dessus). Choisis « Ligue 1 » dans les filtres pour voir les comptes club par club.</p></div>`}`;

    const pickLg = (d) => set({ league: state.league === d.id ? "ALL" : d.id, club: null });
    const selLg = (code) => lgScope === code;
    hbar($("c-fl-ratio"), FL.slice().sort((a, b) => b.ratio_salaires_recettes - a.ratio_salaires_recettes).map((r) => ({ id: r.code, label: r.name, value: r.ratio_salaires_recettes, color: LEAGUE_COLORS[r.code], selected: selLg(r.code), tip: `${money(r.masse_salariale_eur)} de salaires pour ${money(r.recettes_eur)} de recettes` })),
      { fmt: pct, ref: { value: 0.7, label: "Repère UEFA : 70 %" }, colLabel: "Championnat", onClick: pickLg, empty: "Données Deloitte non disponibles." });
    hbar($("c-fl-rev"), byRev.map((r) => ({ id: r.code, label: r.name, value: r.recettes_eur, color: LEAGUE_COLORS[r.code], selected: selLg(r.code), tip: `${money(r.recettes_eur)} · ${money(r.recettes_eur / D.clubs.filter((c) => c.league === r.code).length)} par club en moyenne` })),
      { fmt: money, colLabel: "Championnat", onClick: pickLg, empty: "Données Deloitte non disponibles." });
    diverging($("c-fl-res"), FL.slice().sort((a, b) => b.resultat_exploitation_eur - a.resultat_exploitation_eur).map((r) => ({ id: r.code, label: r.name, value: r.resultat_exploitation_eur, selected: selLg(r.code) })),
      { fmt: money, colLabel: "Championnat", onClick: pickLg, empty: "Données Deloitte non disponibles." });
    const mixEl = $("c-fl-mix");
    if (FL.length) {
      const SRC = [["billetterie_eur", "Billetterie", SERIES[0]], ["droits_tv_eur", "Droits TV", SERIES[1]], ["commercial_eur", "Commercial", SERIES[2]]];
      const mixMax = Math.max(...FL.flatMap((r) => SRC.map((x) => r[x[0]])));
      mixEl.innerHTML = `<div class="small-multiples">${byRev.map((r) => `<div class="sm ${lgScope && !selLg(r.code) ? "dimmed" : ""}" id="mx-${r.code}"></div>`).join("")}</div>`;
      byRev.forEach((r) => columns($("mx-" + r.code), SRC.map((x) => ({ label: x[1], short: x[1] === "Billetterie" ? "Billet." : x[1] === "Commercial" ? "Comm." : "TV", value: r[x[0]], color: x[2], tip: `${money(r[x[0]])} · ${pct(r[x[0]] / r.recettes_eur)} des recettes` })),
        { fmt: money, axisFmt: axisMoney, ymax: mixMax, height: 150, title: r.name, valueLabels: false, dataView: false }));
      Charts.dataView(mixEl, ["Championnat", "Billetterie", "Droits TV", "Commercial"], byRev.map((r) => [r.name, money(r.billetterie_eur), money(r.droits_tv_eur), money(r.commercial_eur)]));
    } else mixEl.innerHTML = `<div class="empty small">Données Deloitte non disponibles.</div>`;
    diverging($("c-fc-bal"), balData.map((f) => ({ id: f.club, label: (f.club_name || clubName(f.club)) + (lgScope ? "" : ` (${LEAGUE_SHORT[f.league]})`), value: f.balance, selected: state.club === f.club, tip: `Achats ${money(f.spent)} · ventes ${money(f.received)}` })),
      { fmt: money, colLabel: "Club", onClick: (d) => selectClub(d.id), empty: "Bilan des transferts non disponible." });
    scatter($("c-fc-pts"), perf.map((f) => ({ id: f.club, x: net(f), y: f.st.pts, label: f.club_name || clubName(f.club), hl: state.club === f.club, color: LEAGUE_COLORS[perfLg], showLabel: state.club === f.club || f.st.rank <= 2 || Math.abs(net(f)) > 80e6, tip: `${ord(f.st.rank)} · ${f.st.pts} pts · dépenses nettes ${money(net(f))}` })),
      { xFmt: axisMoney, yFmt: String, xFull: money, xLabel: "Dépenses nettes →", yLabel: "Points", colLabel: "Club", trend: true, onClick: (d) => selectClub(d.id), empty: "Classement non disponible." });
    if (showDncg) dncgRender();
    bindRows(app());
  }

  // ---------- comptes DNCG (Ligue 1 uniquement) ----------
  function dncgRows() {
    const nm = (r) => D.clubById.get(r.club_id)?.name || r.club_dncg;
    return DNCG.clubs.map((r) => ({ ...r, name: nm(r), ratio: r.masse_salariale_eur / r.recettes_hors_mutations_eur, horsPV: r.resultat_net_eur - r.plus_values_cessions_eur, dep: r.plus_values_cessions_eur / (r.recettes_hors_mutations_eur + r.plus_values_cessions_eur) }));
  }
  function dncgHtml() {
    const rows = dncgRows();
    const n = rows.length, over = rows.filter((r) => r.ratio > 0.7).length, lossNoPV = rows.filter((r) => r.horsPV < 0).length;
    const totRN = sum(rows, (r) => r.resultat_net_eur);
    const sel = (r) => state.club === r.club_id;
    return `
      <div class="hint" style="margin:-4px 0 12px">Comptes des ${n} clubs de Ligue 1 · exercice ${DNCG.exercice} (clos le 30 juin 2025) · source : DNCG · résultat net cumulé ${money(totRN)}</div>
      <div class="grid cols-2">
        ${card("c-ratio", `${over} clubs sur ${n} consacrent plus de 70 % de leurs recettes aux salaires`, "Masse salariale ÷ recettes hors ventes de joueurs · clique sur un club pour le mettre en avant")}
        ${card("c-horspv", `Sans les ventes de joueurs, ${lossNoPV} clubs sur ${n} seraient en perte`, "Résultat net moins plus-values de cessions · bleu = bénéfice, orange = perte")}
      </div>
      <div class="grid cols-2">
        ${card("c-msrn", "Payer plus de salaires ne garantit pas un meilleur résultat", "Masse salariale (horizontal) et résultat net (vertical), un point par club")}
        <div class="card detail"><h2>Les comptes club par club</h2><div class="hint">En euros · DNCG, comptes individuels ${DNCG.exercice}</div>
          <div class="table-wrap"><table class="data"><thead><tr><th>Club</th><th class="num">Recettes</th><th class="num">Salaires</th><th class="num">Ratio</th><th class="num">Plus-values</th><th class="num">Résultat net</th></tr></thead><tbody>
          ${rows.slice().sort((a, b) => b.recettes_hors_mutations_eur - a.recettes_hors_mutations_eur).map((r) => `<tr class="${D.clubById.get(r.club_id) ? "link" : ""} ${sel(r) ? "sel" : ""}" ${D.clubById.get(r.club_id) ? `data-club="${r.club_id}"` : ""}><td><b>${esc(r.name)}</b></td><td class="num">${money(r.recettes_hors_mutations_eur)}</td><td class="num">${money(r.masse_salariale_eur)}</td><td class="num ${r.ratio > 0.7 ? "down" : ""}">${pct(r.ratio)}</td><td class="num">${money(r.plus_values_cessions_eur)}</td><td class="num ${r.resultat_net_eur >= 0 ? "up" : "down"}">${r.resultat_net_eur > 0 ? "+" : ""}${money(r.resultat_net_eur)}</td></tr>`).join("")}
          </tbody></table></div>
          <div class="hint" style="margin-top:8px">Les comptes portent sur la saison 2024/25 : certains clubs ont changé de division depuis.</div>
        </div>
      </div>`;
  }
  function dncgRender() {
    const rows = dncgRows();
    const sel = (r) => state.club === r.club_id;
    const pick = (d) => { const c = D.clubById.get(d.id); set(c ? { club: state.club === d.id ? null : d.id, league: state.league === "ALL" ? "ALL" : c.league } : { club: null }); };
    hbar($("c-ratio"), rows.slice().sort((a, b) => b.ratio - a.ratio).map((r) => ({ id: r.club_id, label: r.name, value: r.ratio, selected: sel(r), tip: `${money(r.masse_salariale_eur)} de salaires pour ${money(r.recettes_hors_mutations_eur)} de recettes` })),
      { fmt: pct, ref: { value: 0.7, label: "Repère UEFA : 70 %" }, colLabel: "Club", onClick: pick });
    diverging($("c-horspv"), rows.slice().sort((a, b) => b.horsPV - a.horsPV).map((r) => ({ id: r.club_id, label: r.name, value: r.horsPV, selected: sel(r), tip: `Résultat net ${money(r.resultat_net_eur)} dont ${money(r.plus_values_cessions_eur)} de plus-values · ventes = ${pct(r.dep)} des ressources` })),
      { fmt: money, colLabel: "Club", onClick: pick });
    scatter($("c-msrn"), rows.map((r) => ({ id: r.club_id, x: r.masse_salariale_eur, y: r.resultat_net_eur, label: r.name, hl: sel(r), showLabel: Math.abs(r.resultat_net_eur) > 60e6 || r.masse_salariale_eur > 300e6 || sel(r), tip: `Salaires ${money(r.masse_salariale_eur)} · résultat ${money(r.resultat_net_eur)}` })),
      { xFmt: axisMoney, yFmt: axisMoney, xFull: money, yFull: money, xMin: 0, xLabel: "Masse salariale →", yLabel: "Résultat net", colLabel: "Club", onClick: pick });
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
        <div class="card detail"><h2>Classement</h2><div class="hint">Avec le rang de chaque club selon la valeur de son effectif</div>
          ${rows.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>#</th><th>Club</th><th class="num">J</th><th class="num">Pts</th><th class="num">Diff.</th><th class="num">Valeur</th><th class="num">Rang valeur</th><th class="num">Écart</th></tr></thead><tbody>
            ${rows.map((r) => `<tr class="link ${state.club === r.club ? "sel" : ""}" data-club="${r.club}"><td class="muted">${r.rank}</td><td><b>${esc(r.club_name)}</b></td><td class="num">${r.played}</td><td class="num"><b>${r.pts}</b></td><td class="num">${r.diff > 0 ? "+" : ""}${r.diff}</td><td class="num">${money(r.value)}</td><td class="num">${r.vr}</td><td class="num ${r.gap > 0 ? "up" : r.gap < 0 ? "down" : ""}">${r.gap > 0 ? "+" : ""}${r.gap}</td></tr>`).join("")}
          </tbody></table></div>` : `<div class="empty small">Classement non disponible.</div>`}
        </div>
        <div class="card detail"><h2>Meilleurs buteurs</h2><div class="hint">Avec leur valeur marchande</div>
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
  //  ANALYSE PRÉDICTIVE ET PRESCRIPTIVE
  // =========================================================
  // Prévision des points en fin de saison.
  // 1) on mesure le lien entre valeur de l'effectif et points par match (régression sur le log de la valeur)
  // 2) pour les matchs restants, on mélange le rythme actuel du club (50 %) et le rythme « attendu » vu sa valeur (50 %)
  function predict(lg) {
    const st = D.standings.filter((x) => x.league === lg);
    const rows = st.map((x) => ({ ...x, value: D.clubById.get(x.club)?._value })).filter((r) => r.value && r.played);
    if (rows.length < 4) return null;
    const games = 2 * (st.length - 1);
    const xs = rows.map((r) => Math.log(r.value)), ys = rows.map((r) => r.pts / r.played);
    const n = rows.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; syy += (ys[i] - my) ** 2; });
    const b = sxx ? sxy / sxx : 0, a = my - b * mx, r2 = sxx && syy ? (sxy * sxy) / (sxx * syy) : 0;
    rows.forEach((r) => {
      r.expPpm = Math.max(0, Math.min(3, a + b * Math.log(r.value)));
      r.left = Math.max(0, games - r.played);
      r.proj = Math.round(r.pts + r.left * (0.5 * (r.pts / r.played) + 0.5 * r.expPpm));
    });
    rows.sort((x, y) => y.proj - x.proj || y.pts - x.pts);
    rows.forEach((r, i) => { r.projRank = i + 1; });
    const byValue = rows.slice().sort((x, y) => y.value - x.value);
    byValue.forEach((r, i) => { r.valueRank = i + 1; });
    return { rows, games, r2, played: Math.round(avg(rows, (r) => r.played)) };
  }

  // Liste d'actions conseillées pour un club (règles simples, chiffrées)
  function actions(clubId, sim) {
    const c = D.clubById.get(clubId); if (!c) return [];
    const all = D.playersByClub.get(c.id) || [];
    const endYear = D.season + 1;
    const out = [];
    const exp = all.filter((p) => p.value && yearOf(p.contract) && yearOf(p.contract) <= endYear).sort((a, b) => b.value - a.value);
    exp.slice(0, 3).forEach((p) => {
      const sell = (p.age || 0) >= 29;
      out.push({ prio: p.value >= 10e6 ? "Haute" : "Moyenne", title: `${sell ? "Vendre" : "Prolonger"} ${p.name} avant l'été`,
        why: `Contrat jusqu'au ${p.contract}, valeur ${money(p.value)}, ${p.age ?? "?"} ans. ${sell ? "À son âge, sa valeur va baisser : mieux vaut encaisser maintenant que le voir partir libre." : "Jeune et valorisé : le prolonger protège un actif qui peut encore prendre de la valeur."}` });
    });
    const acc = DNCG ? DNCG.clubs.find((x) => x.club_id === c.id) : null;
    if (acc) {
      const ratio = acc.masse_salariale_eur / acc.recettes_hors_mutations_eur;
      if (ratio > 0.7) {
        const cut = acc.masse_salariale_eur - 0.7 * acc.recettes_hors_mutations_eur;
        out.push({ prio: ratio > 0.9 ? "Haute" : "Moyenne", title: `Baisser la masse salariale de ${money(cut)} (−${nf0.format((cut / acc.masse_salariale_eur) * 100)} %)`,
          why: `Les salaires représentent ${pct(ratio)} des recettes, au-dessus du repère UEFA de 70 %. Levier : ne pas remplacer les fins de contrat les mieux payées.` });
      }
      const horsPV = acc.resultat_net_eur - acc.plus_values_cessions_eur;
      if (horsPV < 0) out.push({ prio: "Moyenne", title: `Budgéter au moins ${money(-horsPV)} de ventes de joueurs par an`,
        why: `Sans plus-values, le club perdrait ${money(-horsPV)} (comptes ${DNCG.exercice}). Le modèle économique repose sur la formation et la revente : il faut le planifier, pas le subir.` });
    }
    const pr = predict(c.league);
    const me = pr && pr.rows.find((r) => r.club === c.id);
    if (me && me.valueRank - me.projRank >= 3) out.push({ prio: "Moyenne", title: "Sécuriser les cadres qui font surperformer l'équipe",
      why: `L'effectif n'est que le ${ord(me.valueRank)} plus cher, mais la prévision le place ${ord(me.projRank)}. Les autres clubs vont cibler les joueurs clés : prolonger avant les offres.` });
    if (me && me.projRank - me.valueRank >= 3) out.push({ prio: "Haute", title: "Ne pas recruter à tout prix : le problème n'est pas l'effectif",
      why: `L'effectif est le ${ord(me.valueRank)} plus cher mais la prévision le place ${ord(me.projRank)}. Revoir d'abord le jeu, le staff et la répartition du temps de jeu.` });
    const old = sum(all.filter((p) => (p.age || 0) >= 30), (p) => p.value), tot = sum(all, (p) => p.value) || 1;
    if (old / tot > 0.25) out.push({ prio: "Moyenne", title: "Rajeunir l'effectif",
      why: `${pct(old / tot)} de la valeur est portée par des joueurs de 30 ans et plus : cette valeur va fondre dans les deux ans.` });
    const posTop = POSITIONS.map((pos) => [pos, sum(all.filter((p) => p.pos_group === pos), (p) => p.value) / tot]).sort((a, b) => b[1] - a[1])[0];
    if (posTop && posTop[1] > 0.45) out.push({ prio: "Moyenne", title: `Moins dépendre des ${POS_PLURAL[posTop[0]]}`,
      why: `${pct(posTop[1])} de la valeur est concentrée sur un seul poste : une blessure ou une vente déséquilibre tout l'effectif.` });
    const order = { Haute: 0, Moyenne: 1 };
    return out.sort((a, b) => order[a.prio] - order[b.prio]).slice(0, 6);
  }
  const defaultClub = () => {
    if (state.club && D.clubById.get(state.club)) return state.club;
    const lg = state.league === "ALL" ? "FR1" : state.league;
    if (lg === "FR1" && D.clubById.get(826)) return 826;
    return D.clubs.filter((c) => c.league === lg).sort((a, b) => b._value - a._value)[0]?.id;
  };

  // ---------- conseil au niveau d'un championnat ----------
  function leagueAdvice(lg) {
    const lf = LFIN ? LFIN.championnats.find((r) => r.code === lg) : null;
    const name = D.leagueName[lg];
    const endYear = D.season + 1;
    const exp = D.players.filter((p) => p.league === lg && p.value && yearOf(p.contract) && yearOf(p.contract) <= endYear);
    const expV = sum(exp, (p) => p.value);
    const fins = D.finances.filter((f) => f.league === lg), bal = sum(fins, (f) => f.balance);
    const out = [];
    if (lf && lf.ratio_salaires_recettes > 0.7) {
      const cut = lf.masse_salariale_eur - 0.7 * lf.recettes_eur;
      out.push({ title: `Baisser les salaires de ${money(cut)} sur l'ensemble du championnat`, why: `C'est ce qu'il faudrait pour revenir à 70 % des recettes, contre ${pct(lf.ratio_salaires_recettes)} aujourd'hui. Premier levier : ne pas remplacer les gros salaires qui arrivent en fin de contrat.` });
    }
    const opRes = lf ? lf.resultat_exploitation_eur : 0;
    if (bal < -100e6 && opRes < -bal) out.push({ title: `Freiner les achats : ${money(-bal)} de déficit sur les transferts`, why: `Les clubs de ${name} ont acheté pour ${money(-bal)} de plus qu'ils n'ont vendu cette saison. ${opRes > 0 ? `Le bénéfice d'exploitation (${money(opRes)}, ${LFIN.exercice}) ne suffit pas à le couvrir : la différence se finance par la dette ou les actionnaires.` : "Sans bénéfice d'exploitation pour le couvrir, c'est la dette ou les actionnaires qui financent."}` });
    if (expV > 0) out.push({ title: `Décider avant l'été du sort de ${exp.length} joueurs en fin de contrat`, why: `Ils valent ${money(expV)} au total. Sans prolongation ni vente avant juin ${endYear}, ils partiront gratuitement.` });
    if (lf && lf.droits_tv_eur / lf.recettes_eur > 0.45) out.push({ title: "Moins dépendre des droits TV", why: `Ils représentent ${pct(lf.droits_tv_eur / lf.recettes_eur)} des recettes : une baisse au prochain appel d'offres toucherait tous les clubs. Le levier : billetterie et sponsoring.` });
    return out;
  }

  // ---------- fil narratif de l'accueil : une question, deux preuves, un conseil ----------
  function storyBlock() {
    const lg = state.league === "ALL" ? null : state.league;
    const club = state.club ? D.clubById.get(state.club) : null;
    const FL = LFIN ? LFIN.championnats.map((r) => ({ ...r, name: D.leagueName[r.code] })) : [];
    let q, p1, p2, p3, label3;
    if (club) {
      // ----- un club choisi -----
      const pr = predict(club.league), me = pr && pr.rows.find((r) => r.club === club.id);
      const fin = D.financeByClub.get(club.id);
      const acc = DNCG ? DNCG.clubs.find((x) => x.club_id === club.id) : null;
      const acts = actions(club.id);
      q = `${club.name} fait-il mieux ou moins bien que ses moyens, et que doit-il faire ?`;
      p1 = me ? { big: `${ord(me.valueRank)} budget, ${ord(D.standingByClub.get(club.id)?.rank)} au classement`, txt: `L'effectif est le ${ord(me.valueRank)} plus cher de ${D.leagueName[club.league]}. ${me.valueRank > me.projRank ? `Au rythme actuel, le club finirait ${ord(me.projRank)} : il fait mieux que ses moyens.` : me.valueRank < me.projRank ? `Au rythme actuel, il finirait ${ord(me.projRank)} : il fait moins bien que ses moyens.` : "Le classement prévu correspond à ses moyens."}`, link: ["decider", "Voir la prévision"] }
        : { big: money(club._value), txt: "Valeur de l'effectif.", link: ["clubs", "Voir la fiche du club"] };
      p2 = acc ? { big: `${pct(acc.masse_salariale_eur / acc.recettes_hors_mutations_eur)} en salaires`, txt: `Part des recettes consacrée aux salaires (comptes ${DNCG.exercice}), pour un résultat net de ${money(acc.resultat_net_eur)}. Le repère UEFA est de 70 %.`, link: ["finances", "Voir les finances"] }
        : fin ? { big: `${fin.balance > 0 ? "+" : ""}${money(fin.balance)} de transferts`, txt: `C'est le solde des transferts du club cette saison : ${money(fin.received)} de ventes pour ${money(fin.spent)} d'achats.`, link: ["mercato", "Voir le mercato"] }
        : { big: "—", txt: "Pas de données financières.", link: ["finances", "Voir les finances"] };
      p3 = acts[0] ? { big: acts[0].title, txt: acts[0].why, link: ["decider", acts.length > 1 ? `Les ${acts.length} actions conseillées` : "Voir le détail du conseil"] } : { big: "Pas d'alerte", txt: "Aucune action prioritaire détectée.", link: ["decider", "Ouvrir Décider"] };
      label3 = `Notre conseil à ${club.name}`;
    } else if (lg) {
      // ----- un championnat choisi -----
      const name = D.leagueName[lg];
      const lf = FL.find((r) => r.code === lg);
      const fins = D.finances.filter((f) => f.league === lg), bal = sum(fins, (f) => f.balance), sold = sum(fins, (f) => f.received);
      const adv = leagueAdvice(lg);
      if (lg === "FR1" && DNCG) {
        const rn = sum(DNCG.clubs, (r) => r.resultat_net_eur), pv = sum(DNCG.clubs, (r) => r.plus_values_cessions_eur);
        const over = DNCG.clubs.filter((r) => r.masse_salariale_eur / r.recettes_hors_mutations_eur > 0.7).length;
        q = "Les clubs de Ligue 1 gagnent-ils de l'argent ? Non : c'est la vente de joueurs qui les maintient à flot.";
        p1 = { big: `${money(-rn)} de perte`, txt: `C'est ce qu'ont perdu, ensemble, les clubs de Ligue 1 en ${DNCG.exercice}. En cause : les salaires. ${over} clubs sur ${DNCG.clubs.length} leur consacrent plus de 70 % de leurs recettes, le maximum conseillé par l'UEFA.`, link: ["finances", "Voir les comptes des clubs"] };
        p2 = { big: `${money(pv)} de ventes`, txt: `C'est ce que les clubs ont gagné en vendant des joueurs. Sans ces ventes, la perte aurait atteint ${money(-(rn - pv))}.`, link: ["mercato", "Voir le mercato"] };
      } else if (lf) {
        const rank = FL.slice().sort((a, b) => b.recettes_eur - a.recettes_eur).findIndex((r) => r.code === lg) + 1;
        q = lf.ratio_salaires_recettes > 0.7 ? `Les clubs de ${name} vivent-ils au-dessus de leurs moyens ?`
          : bal < -100e6 && lf.resultat_exploitation_eur < -bal ? `Les clubs de ${name} peuvent-ils continuer à acheter plus qu'ils ne vendent ?`
          : bal < 0 ? `Les clubs de ${name} ont-ils les moyens de leurs achats ?`
          : `Les clubs de ${name} sont-ils solides financièrement ?`;
        p1 = { big: `${pct(lf.ratio_salaires_recettes)} en salaires`, txt: `Part des recettes des clubs de ${name} qui part en salaires (${LFIN.exercice}), ${lf.ratio_salaires_recettes > 0.7 ? "au-dessus" : "en dessous"} du repère UEFA de 70 %. Recettes : ${money(lf.recettes_eur)}, ${ord(rank)} des 5 championnats. Résultat d'exploitation : ${(lf.resultat_exploitation_eur > 0 ? "+" : "") + money(lf.resultat_exploitation_eur)}.`, link: ["finances", "Voir les finances"] };
        p2 = { big: `${bal > 0 ? "+" : ""}${money(bal)} de transferts`, txt: `C'est le solde des transferts des clubs de ${name} cette saison (${money(sold)} de ventes). ${bal < 0 ? (lf.resultat_exploitation_eur >= -bal ? `Ils achètent plus qu'ils ne vendent, mais leur bénéfice d'exploitation (${money(lf.resultat_exploitation_eur)}) couvre ce déficit.` : "Les clubs achètent plus qu'ils ne vendent, sans bénéfice suffisant pour le couvrir.") : "Les clubs vendent plus qu'ils n'achètent : la revente fait partie de leur modèle."}`, link: ["mercato", "Voir le mercato"] };
      }
      p3 = adv[0] ? { big: adv[0].title, txt: adv[0].why, link: ["decider", "Voir les conseils club par club"] } : { big: "Pas d'alerte", txt: "Aucun point d'attention majeur.", link: ["decider", "Ouvrir Décider"] };
      label3 = `Notre conseil pour la ${name}`;
    } else {
      // ----- les 5 championnats -----
      const byRev = FL.slice().sort((a, b) => b.recettes_eur - a.recettes_eur);
      const over = FL.filter((r) => r.ratio_salaires_recettes > 0.7);
      const pl = FL.find((r) => r.code === "GB1"), last = byRev[byRev.length - 1];
      const worst = FL.slice().sort((a, b) => b.ratio_salaires_recettes - a.ratio_salaires_recettes)[0];
      const best = FL.slice().sort((a, b) => a.ratio_salaires_recettes - b.ratio_salaires_recettes)[0];
      q = "Quel championnat a le modèle économique le plus solide, et lequel est en danger ?";
      p1 = pl && last ? { big: `${nf1.format(pl.recettes_eur / last.recettes_eur)} fois plus de recettes`, txt: `Les clubs de Premier League encaissent ${money(pl.recettes_eur)}, contre ${money(last.recettes_eur)} pour la ${last.name}, le plus petit des 5 (${LFIN.exercice}).`, link: ["finances", "Comparer les finances"] } : { big: "—", txt: "", link: ["finances", "Finances"] };
      p2 = worst ? { big: `${pct(worst.ratio_salaires_recettes)} en salaires`, txt: `${over.length === 1 ? `La ${worst.name} est le seul championnat` : `${over.length} championnats sont`} au-dessus du repère UEFA de 70 %. À l'opposé, la ${best.name} n'y consacre que ${pct(best.ratio_salaires_recettes)}.`, link: ["finances", "Voir les finances"] } : { big: "—", txt: "", link: ["finances", "Finances"] };
      const adv = worst ? leagueAdvice(worst.code) : [];
      p3 = adv[0] ? { big: `${worst.name} : ${adv[0].title.charAt(0).toLowerCase() + adv[0].title.slice(1)}`, txt: adv[0].why, link: ["finances", "Voir le détail"] } : { big: "Pas d'alerte", txt: "", link: ["finances", "Finances"] };
      label3 = "Notre conseil pour le championnat le plus fragile";
    }
    const step = (n, label, x, cls = "") => `<div class="step ${cls}"><div class="step-n">${n} · ${esc(label)}</div><div class="step-big">${esc(x.big)}</div><p>${esc(x.txt)}</p><a href="#${x.link[0]}" data-goto="${x.link[0]}">${esc(x.link[1])} →</a></div>`;
    const chips = [["ALL", "Les 5 championnats"], ...D.leagues.map((l) => [l.code, l.name])];
    return `<section class="story-wrap" aria-labelledby="story-q">
      <div class="story-head"><span class="story-tag">L'essentiel en 30 secondes</span>
        <div class="chips" role="group" aria-label="Sujet du résumé">${chips.map(([code, label]) => `<button type="button" data-story="${code}" class="${!club && (state.league === code) ? "on" : ""}" aria-pressed="${!club && state.league === code}">${esc(label)}</button>`).join("")}${club ? `<button type="button" class="on" data-story="club" aria-pressed="true">${esc(club.name)} ✕</button>` : ""}</div>
        <h2 id="story-q">${esc(q)}</h2></div>
      <div class="story">
        ${step(1, club ? "Les résultats" : "Le constat", p1)}
        ${step(2, "Ce que montrent les chiffres", p2)}
        ${step(3, label3, p3, "reco")}
      </div>
    </section>`;
  }

  // =========================================================
  //  ONGLET — DÉCIDER (prévoir, simuler, recommander)
  // =========================================================
  function tabDecider() {
    const cid = defaultClub(), c = D.clubById.get(cid);
    if (!c) { app().innerHTML = `${head("Décider", "")}<div class="empty">Aucun club disponible.</div>`; return; }
    const pr = predict(c.league), me = pr && pr.rows.find((r) => r.club === c.id);
    const acts = actions(c.id);
    const hasAcc = !!(DNCG && DNCG.clubs.find((x) => x.club_id === c.id));
    app().innerHTML = `
      ${head("Décider", `${c.name} · ${D.leagueName[c.league]} · saison ${D.label} · ce qui va se passer, et ce qu'il faut faire`)}
      <div class="toolbar"><label class="field"><span>Club analysé</span><select id="d-club">${D.leagues.map((l) => `<optgroup label="${esc(l.name)}">${D.clubs.filter((x) => x.league === l.code).sort((a, b) => a.name.localeCompare(b.name, "fr")).map((x) => `<option value="${x.id}" ${x.id === c.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</optgroup>`).join("")}</select></label></div>
      <div class="grid kpis">
        ${kpi("Classement actuel", me ? ord(D.standingByClub.get(c.id)?.rank) : "—", me ? `${me.pts} pts après ${me.played} matchs` : "")}
        ${kpi("Classement prévu en fin de saison", me ? ord(me.projRank) : "—", me ? `${me.proj} points prévus sur ${pr.games} matchs` : "classement non disponible")}
        ${kpi("Rang selon la valeur de l'effectif", me ? ord(me.valueRank) : "—", me ? (me.valueRank > me.projRank ? "le club fait mieux que ses moyens" : me.valueRank < me.projRank ? "le club fait moins bien que ses moyens" : "conforme à ses moyens") : "")}
        ${kpi("Actions conseillées", String(acts.length), `${acts.filter((a) => a.prio === "Haute").length} prioritaires`)}
      </div>
      <h2 class="sub-title">1 · Prévoir</h2>
      <div class="grid cols-2">
        ${card("c-proj", me ? `Au rythme actuel, ${c.name} finirait ${ord(me.projRank)} avec ${me.proj} points` : "Classement prévu en fin de saison", "Points prévus en fin de saison · barre claire = points déjà pris")}
        <div class="card detail"><h2>Comment la prévision est calculée</h2><div class="hint">Méthode simple et transparente, pas une boule de cristal</div>
          <div class="prose" style="max-width:none">
            <ol>
              <li>On mesure le lien entre la valeur de l'effectif et les points pris par match dans ce championnat (régression linéaire sur le logarithme de la valeur).</li>
              <li>Pour les ${pr ? pr.games - pr.played : "?"} matchs restants environ, on compte pour moitié le rythme actuel du club et pour moitié le rythme « attendu » compte tenu de sa valeur.</li>
              <li>Fiabilité : la valeur de l'effectif explique ${pr ? pct(pr.r2) : "—"} des écarts de points cette saison (R²). ${pr && pr.r2 < 0.4 ? "C'est faible : la prévision reste indicative." : "C'est un lien solide, mais le résultat reste une estimation."}</li>
            </ol>
          </div>
        </div>
      </div>
      <h2 class="sub-title">2 · Simuler</h2>
      <section class="card" aria-labelledby="h-c-simu"><div class="card-head"><h2 id="h-c-simu">${hasAcc ? "Que se passe-t-il si on vend les fins de contrat et qu'on baisse les salaires ?" : "Que se passe-t-il si on vend les joueurs en fin de contrat et qu'on baisse les salaires ?"}</h2></div>
        <div class="hint">Bouge les curseurs : le résultat se recalcule tout de suite</div>
        <div class="sim-controls">
          <label class="slider"><span>Prix de vente des joueurs en fin de contrat : <b id="v-sale">${state.simSale} %</b> de leur valeur</span>
            <input type="range" id="s-sale" min="0" max="100" step="5" value="${state.simSale}" aria-describedby="v-sale"></label>
          <label class="slider"><span>Baisse de la masse salariale : <b id="v-wage">${state.simWage} %</b></span>
            <input type="range" id="s-wage" min="0" max="30" step="1" value="${state.simWage}" aria-describedby="v-wage"></label>
        </div>
        <div id="sim-out"></div>
        ${whoLine("c-simu")}
      </section>
      <h2 class="sub-title">3 · Recommander</h2>
      <div class="actions">${acts.length ? acts.map((a, i) => `<article class="action ${a.prio === "Haute" ? "high" : ""}"><div class="a-head"><span class="a-n">${i + 1}</span><span class="badge ${a.prio === "Haute" ? "high" : ""}">Priorité ${a.prio.toLowerCase()}</span></div><h3>${esc(a.title)}</h3><p>${esc(a.why)}</p></article>`).join("") : `<div class="empty small">Pas d'action particulière détectée pour ce club.</div>`}</div>
      <div class="hint" style="margin-top:10px">Les recommandations sont produites par des règles simples à partir des deux sources (contrats, âge, valeur, comptes DNCG, classement prévu). Elles servent à ouvrir la discussion, pas à la remplacer.</div>`;

    $("d-club").addEventListener("change", (e) => { const x = D.clubById.get(+e.target.value); set({ club: x.id, league: x.league }); });
    if (pr) {
      const rows = pr.rows;
      const el = $("c-proj");
      hbar(el, rows.map((r) => ({ id: r.club, label: r.club_name, sub: `${ord(r.projRank)}`, value: r.proj, selected: r.club === c.id, tip: `${r.pts} pts aujourd'hui (${ord(D.standingByClub.get(r.club)?.rank)}) → ${r.proj} pts prévus · ${ord(r.valueRank)} valeur d'effectif` })),
        { fmt: (v) => v + " pts", colLabel: "Club (rang prévu)", valueLabel: "Points prévus", onClick: (d) => set({ club: d.id }) });
      // repère des points déjà acquis, dessiné dans chaque barre
      el.querySelectorAll(".hbar-row").forEach((row, i) => {
        const fill = row.querySelector(".hbar-fill"), r = rows[i];
        if (fill && r.proj) { const d = document.createElement("div"); d.className = "hbar-done"; d.style.width = (100 * r.pts / r.proj) + "%"; fill.appendChild(d); }
      });
    } else emptyIn($("c-proj"), "Classement non disponible pour ce championnat.");
    const update = () => renderSimu(c);
    $("s-sale").addEventListener("input", (e) => { state.simSale = +e.target.value; $("v-sale").textContent = state.simSale + " %"; update(); });
    $("s-wage").addEventListener("input", (e) => { state.simWage = +e.target.value; $("v-wage").textContent = state.simWage + " %"; update(); });
    update();
    app().querySelectorAll("[data-goto]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); set({}, { goto: a.dataset.goto }); }));
  }
  const emptyIn = (el, msg) => { el.innerHTML = `<div class="empty small">${esc(msg)}</div>`; };

  // simulateur : effet des curseurs sur le résultat net (comptes DNCG)
  function renderSimu(c) {
    const out = $("sim-out"); if (!out) return;
    const all = D.playersByClub.get(c.id) || [];
    const endYear = D.season + 1;
    const exp = all.filter((p) => p.value && yearOf(p.contract) && yearOf(p.contract) <= endYear);
    const sale = sum(exp, (p) => p.value) * state.simSale / 100;
    const acc = DNCG ? DNCG.clubs.find((x) => x.club_id === c.id) : null;
    if (!acc) {
      const fin = D.financeByClub.get(c.id);
      const lf = LFIN ? LFIN.championnats.find((r) => r.code === c.league) : null;
      const lgValue = sum(D.clubs.filter((x) => x.league === c.league), (x) => x._value) || 1;
      const estMS = lf ? lf.masse_salariale_eur * (c._value / lgValue) : null; // estimation : part du club dans la valeur du championnat
      const wageSave = estMS ? estMS * state.simWage / 100 : 0;
      const base = fin ? fin.balance : 0, total = base + sale + wageSave;
      out.innerHTML = `<div class="grid kpis">
          ${kpi("Solde des transferts actuel", (base > 0 ? "+" : "") + money(base), fin ? `ventes ${money(fin.received)} · achats ${money(fin.spent)}` : "non disponible")}
          ${kpi("Ventes des fins de contrat", money(sale), `${exp.length} joueurs en fin de contrat d'ici juin ${endYear}`)}
          ${kpi("Économie de salaires (estimation)", money(wageSave), estMS ? `sur une masse salariale estimée à ${money(estMS)}` : "non disponible")}
          ${kpi("Argent dégagé sur la saison", (total > 0 ? "+" : "") + money(total), total >= 0 ? "le club dégage des moyens" : `il manque encore ${money(-total)}`)}
        </div>
        <div class="chart" id="c-simu"></div>
        <div class="hint">Hors Ligue 1, aucun organisme ne publie les comptes de chaque club de façon harmonisée. La simulation part donc du solde des transferts de la saison (Transfermarkt). La masse salariale du club est estimée : salaires de tout le championnat (Deloitte, ${LFIN ? LFIN.exercice : ""}) × part du club dans la valeur des effectifs du championnat.</div>`;
      Charts.waterfall($("c-simu"), [{ label: "Solde des transferts", value: base, base: true }, { label: "Ventes fins de contrat", value: sale }, { label: "Économie de salaires", value: wageSave }], { fmt: money, axisFmt: axisMoney, totalLabel: "Argent dégagé", height: 240 });
      return;
    }
    const wageSave = acc.masse_salariale_eur * state.simWage / 100;
    const newRN = acc.resultat_net_eur + sale + wageSave;
    const newRatio = (acc.masse_salariale_eur - wageSave) / acc.recettes_hors_mutations_eur;
    out.innerHTML = `<div class="grid kpis">
        ${kpi("Résultat net de départ", money(acc.resultat_net_eur), `comptes ${DNCG.exercice}`)}
        ${kpi("Résultat net simulé", (newRN > 0 ? "+" : "") + money(newRN), newRN >= 0 ? "le club revient à l'équilibre" : `il manque encore ${money(-newRN)}`)}
        ${kpi("Salaires / recettes simulé", pct(newRatio), newRatio <= 0.7 ? "sous le repère de 70 %" : "toujours au-dessus de 70 %")}
      </div>
      <div class="chart" id="c-simu"></div>
      <div class="hint">Hypothèses : un joueur en fin de contrat a une valeur comptable proche de zéro, donc le prix de vente devient presque entièrement une plus-value. Les autres postes du compte de résultat restent ceux de ${DNCG.exercice}.</div>`;
    Charts.waterfall($("c-simu"), [{ label: "Résultat de départ", value: acc.resultat_net_eur, base: true }, { label: "Ventes fins de contrat", value: sale }, { label: "Économie de salaires", value: wageSave }],
      { fmt: money, axisFmt: axisMoney, totalLabel: "Résultat simulé", height: 240 });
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
        <p><b>Source 2 (financière) :</b> les <a href="https://www.lfp.fr/reports-dncg" target="_blank" rel="noopener">comptes individuels des clubs publiés par la DNCG</a> pour l'exercice 2024/25 : recettes, masse salariale, plus-values de cessions, résultat net. Pour comparer les 5 championnats, on utilise aussi les chiffres par championnat du <a href="https://www.deloitte.com/uk/en/services/consulting/research/annual-review-of-football-finance-europe-premier-league..html" target="_blank" rel="noopener">rapport annuel de Deloitte</a> (même exercice), car seule la France publie les comptes de chaque club de façon harmonisée.</p>
        <h2>Comment lire les graphiques ?</h2>
        <ul>
          <li>Chaque titre donne la conclusion du graphique ; la ligne grise en dessous dit ce qui est mesuré.</li>
          <li>Les barres sont triées et partent de zéro. Bleu = valeur positive ou club neutre, orange = valeur négative ou club sélectionné.</li>
          <li>L'évolution sur un an compare <b>les mêmes joueurs</b> d'une saison à l'autre : les effectifs d'une saison terminée comptent aussi les joueurs partis en cours de route.</li>
        </ul>
        <h2>Deux niveaux de lecture</h2>
        <p>Le bouton <b>Direction / Analyste</b> en haut de page change le niveau de détail. La vue <b>Direction</b> garde les chiffres clés, les graphiques qui portent une décision et les recommandations. La vue <b>Analyste</b> montre tout : tableaux détaillés, distributions, nuages de points.</p>
        <h2>Trois types d'analyse</h2>
        <ul>
          <li><b>Ce qui s'est passé</b> (analyse descriptive) : les onglets Championnats, Clubs, Joueurs, Mercato, Finances et Performance.</li>
          <li><b>Ce qui va se passer</b> (analyse prédictive) : le classement prévu en fin de saison, dans l'onglet Décider.</li>
          <li><b>Ce qu'il faut faire</b> (analyse prescriptive) : le simulateur et la liste d'actions conseillées, dans l'onglet Décider.</li>
        </ul>
        <h2>Comment ça marche ?</h2>
        <ol>
          <li><b>Collecte</b> : un script Python (<code>scraper/scrape.py</code>) lit les pages de Transfermarkt avec les bibliothèques <code>requests</code> et <code>BeautifulSoup</code>, en attendant quelques secondes entre chaque page.</li>
          <li><b>Stockage</b> : les données sont enregistrées dans des fichiers JSON (<code>data/</code>), un par saison.</li>
          <li><b>Affichage</b> : cette page, en HTML, CSS et JavaScript, lit les fichiers JSON et dessine les graphiques. Tous les filtres sont reliés entre eux.</li>
          <li><b>Mise à jour automatique</b> : GitHub Actions relance le script chaque semaine, puis GitHub Pages publie la nouvelle version du site.</li>
        </ol>
        <h2>Dictionnaire des données</h2>
        <p>Ce que veut dire chaque information affichée, et d'où elle vient. Sous chaque graphique, le bouton « Voir les données » affiche les chiffres exacts.</p>
        <div class="table-wrap"><table class="data dict"><thead><tr><th>Donnée</th><th>Définition</th><th>Source</th><th>Fréquence</th></tr></thead><tbody>
          ${DICT.map((r) => `<tr><td><b>${esc(r[0])}</b></td><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td></tr>`).join("")}
        </tbody></table></div>
        <h2>Limites</h2>
        <ul>
          <li>Les valeurs marchandes sont des estimations et changent quelques fois par saison.</li>
          <li>Les montants de transferts non dévoilés n'apparaissent pas (« ? » ou « non communiqué »).</li>
          <li>Les données dépendent de la structure du site source : si elle change, le script doit être adapté.</li>
        </ul>
      </div>`;
  }

  const DICT = [
    ["Valeur marchande", "Estimation du prix d'un joueur sur le marché des transferts, en euros. Ce n'est pas un prix payé.", "Transfermarkt", "Hebdomadaire (script)"],
    ["Valeur de l'effectif", "Somme des valeurs marchandes des joueurs du club.", "Calcul à partir de Transfermarkt", "Hebdomadaire"],
    ["Évolution sur un an", "Variation de la valeur des joueurs présents les deux saisons (mêmes joueurs).", "Calcul à partir de Transfermarkt", "Hebdomadaire"],
    ["Fin de contrat", "Date de fin du contrat du joueur avec son club.", "Transfermarkt", "Hebdomadaire"],
    ["Montant du transfert", "Prix payé par le club acheteur. Les montants non dévoilés sont exclus.", "Transfermarkt", "Hebdomadaire"],
    ["Solde mercato", "Ventes − achats de la saison, en euros.", "Transfermarkt", "Hebdomadaire"],
    ["Points, classement", "Classement du championnat au moment de la collecte.", "Transfermarkt", "Hebdomadaire"],
    ["Recettes hors mutations", "Chiffre d'affaires du club hors ventes de joueurs (billetterie, droits TV, sponsoring…).", "DNCG (comptes individuels)", "Annuelle (clôture au 30 juin)"],
    ["Masse salariale", "Salaires et charges sociales des joueurs et du personnel.", "DNCG", "Annuelle"],
    ["Ratio salaires / recettes", "Masse salariale ÷ recettes hors mutations. Repère : 70 % (ratio de coût d'effectif UEFA).", "Calcul à partir de la DNCG", "Annuelle"],
    ["Plus-values de cessions", "Gain réalisé en vendant des joueurs (prix de vente − valeur restant au bilan).", "DNCG", "Annuelle"],
    ["Résultat net", "Bénéfice (+) ou perte (−) de l'exercice.", "DNCG", "Annuelle"],
    ["Recettes d'un championnat", "Total des recettes des clubs du championnat (billetterie, droits TV, commercial), hors ventes de joueurs.", "Deloitte, Annual Review of Football Finance", "Annuelle"],
    ["Résultat d'exploitation", "Recettes − salaires − autres charges, avant ventes de joueurs, pour l'ensemble des clubs d'un championnat.", "Deloitte", "Annuelle"],
    ["Classement prévu", "Points prévus en fin de saison : moitié rythme actuel, moitié rythme attendu selon la valeur de l'effectif.", "Calcul (onglet Décider)", "Hebdomadaire"],
  ];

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
  const VIEWS = { accueil: tabAccueil, championnats: tabChampionnats, clubs: tabClubs, joueurs: tabJoueurs, mercato: tabMercato, finances: tabFinances, performance: tabPerformance, decider: tabDecider, apropos: tabAPropos };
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
      try { LFIN = await loadJSON("data/finances_championnats.json"); } catch (e) { LFIN = null; }
      if (state.league !== "ALL" && !D.leagueCodes.includes(state.league)) state.league = "ALL";
      if (state.club && !D.clubById.get(state.club)) state.club = null;
      document.getElementById("updated").textContent = META.updated_at ? new Date(META.updated_at).toLocaleDateString("fr-FR") : "—";
      render();
    } catch (err) { fail(err); }
  }
  init();
})();
