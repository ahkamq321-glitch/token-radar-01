// dashboard/app.js — Token Radar page. No network: renders window.RADAR only.
// Sortable board, search, category filter, Pre-token / Live tabs, hash
// routing (#q, #p, #category, #tab) and a detail dialog that recomputes the
// implied value from the row's own figures, breadth included.
(function () {
  "use strict";
  var R = window.RADAR;
  var tbody = document.querySelector("#board tbody");
  var summaryEl = document.getElementById("summary");
  var qEl = document.getElementById("q");
  var catEl = document.getElementById("category");
  var tabPre = document.getElementById("tab-pre");
  var tabLive = document.getElementById("tab-live");
  var setAsideEl = document.getElementById("set-aside");
  var dialog = document.getElementById("detail");
  var card = dialog.querySelector(".dialog-card");
  var valueTh = document.querySelector('th[data-sort="implied_value_usd"]');

  if (!R || !Array.isArray(R.rows)) {
    summaryEl.textContent = "No radar data loaded.";
    return;
  }

  var state = { tab: "pre", q: "", category: "", sort: "rank", dir: 1 };
  var currentSlug = null;

  function money(v) {
    if (v === null || v === undefined) return "-";
    var abs = Math.abs(v);
    if (abs >= 1e9) return "$" + (v / 1e9).toFixed(2) + "B";
    if (abs >= 1e6) return "$" + (v / 1e6).toFixed(1) + "M";
    if (abs >= 1e3) return "$" + (v / 1e3).toFixed(1) + "K";
    return "$" + v;
  }

  function pct(v) {
    if (v === null || v === undefined) return "-";
    return (v > 0 ? "+" : "") + v.toFixed(2) + "%";
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // Recompute a row's implied value from its own figures. The model is
  // TVL x benchmark x growth x maturity x breadth; breadth is the chain
  // count term (1 + 0.02 per chain, capped at 5 chains) and must be in.
  function impliedOf(row) {
    var m = R.model;
    var change = row.change_7d === null ? 0 : clamp(row.change_7d, m.growth_floor, m.growth_cap);
    var growth = 1 + (change / 100) * m.growth_weight;
    var maturity = m.maturity_floor + (Math.min(row.age_days, m.maturity_days) / m.maturity_days) * m.maturity_range;
    var breadth = 1 + m.breadth_per_chain * Math.min(row.chains.length, m.breadth_max_chains);
    return Math.max(1, Math.round(row.tvl_usd * m.benchmark_multiple * growth * maturity * breadth));
  }

  function rowsForTab() {
    return state.tab === "live" ? R.live : R.rows;
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var key = state.sort;
    if (state.tab === "live" && (key === "rank" || key === "implied_value_usd")) key = "mcap_usd";
    var dir = state.dir;
    var list = rowsForTab().filter(function (r) {
      if (state.category && r.category !== state.category) return false;
      if (!q) return true;
      return (r.name + " " + r.slug + " " + (r.category || "")).toLowerCase().indexOf(q) >= 0;
    });
    list.sort(function (a, b) {
      var av = a[key];
      var bv = b[key];
      var aMissing = av === null || av === undefined;
      var bMissing = bv === null || bv === undefined;
      if (aMissing && bMissing) return 0;
      if (aMissing) return 1;
      if (bMissing) return -1;
      if (typeof av === "string") return av.localeCompare(bv) * dir;
      return (av - bv) * dir;
    });
    return list;
  }

  function renderSummary() {
    summaryEl.textContent =
      R.board_size + " pre-token protocols ranked by implied launch value - " +
      R.watchlist_size + " on the watchlist, " + R.early_size + " early finds - " +
      "snapshot " + R.as_of + ", benchmark multiple " + R.model.benchmark_multiple +
      " (n=" + R.model.benchmark_n + ").";
  }

  function renderCategories() {
    var cats = [];
    R.rows.forEach(function (r) {
      if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    });
    cats.sort();
    var html = '<option value="">All categories</option>';
    cats.forEach(function (c) {
      html += '<option value="' + esc(c) + '"' + (state.category === c ? " selected" : "") + ">" + esc(c) + "</option>";
    });
    catEl.innerHTML = html;
  }

  function renderTable() {
    var list = filteredRows();
    var live = state.tab === "live";
    valueTh.textContent = live ? "Market cap" : "Implied value";
    valueTh.setAttribute("data-sort", live ? "mcap_usd" : "implied_value_usd");
    var html = "";
    list.forEach(function (r, i) {
      var value = live ? r.mcap_usd : r.implied_value_usd;
      var chg = r.change_7d;
      var cls = chg === null ? "muted" : chg >= 0 ? "pos" : "neg";
      html += '<tr data-slug="' + esc(r.slug) + '"><td class="num">' + (live ? i + 1 : r.rank) + "</td>" +
        "<td>" + esc(r.name) + "</td>" +
        "<td>" + esc(r.category || "-") + "</td>" +
        '<td class="num">' + money(r.tvl_usd) + "</td>" +
        '<td class="num ' + cls + '">' + pct(chg) + "</td>" +
        '<td class="num">' + (r.age_days === undefined ? "-" : r.age_days + "d") + "</td>" +
        '<td class="num">' + money(value) + "</td></tr>";
    });
    tbody.innerHTML = html || '<tr><td colspan="7" class="muted">No protocols match.</td></tr>';
    tabPre.setAttribute("aria-selected", state.tab === "pre" ? "true" : "false");
    tabLive.setAttribute("aria-selected", state.tab === "live" ? "true" : "false");
  }

  function renderSetAside() {
    if (!R.set_aside || R.set_aside.length === 0) { setAsideEl.innerHTML = ""; return; }
    var items = R.set_aside.map(function (s) {
      return "<li>" + esc(s.name) + ' <span class="why">- ' + esc(s.reason) + "</span></li>";
    }).join("");
    setAsideEl.innerHTML = "<details><summary>Set aside (" + R.set_aside.length +
      ") - no-token protocols the radar does not rank</summary><ul>" + items + "</ul></details>";
  }

  function fact(label, value) {
    return "<div><span>" + esc(label) + "</span>" + esc(value) + "</div>";
  }

  function recomputedText(row) {
    var again = impliedOf(row);
    var ok = again === row.implied_value_usd;
    return money(again) + (ok ? ' <span class="match">matches</span>' : ' <span class="mismatch">stored ' + money(row.implied_value_usd) + "</span>");
  }

  function openDialog(slug) {
    var row = null;
    var i;
    for (i = 0; i < R.rows.length; i++) if (R.rows[i].slug === slug) row = R.rows[i];
    var isLive = false;
    if (!row) {
      for (i = 0; i < R.live.length; i++) if (R.live[i].slug === slug) { row = R.live[i]; isLive = true; }
    }
    if (!row) return;
    var html = "<h2>" + esc(row.name) + "</h2>" +
      '<p class="muted">' + esc(row.category || "-") + " - " + esc(row.chains.join(", ")) + "</p>" +
      '<div class="facts">' +
      fact("TVL", money(row.tvl_usd)) +
      fact("7d change", pct(row.change_7d));
    if (isLive) {
      html += fact("Market cap", money(row.mcap_usd));
    } else {
      html += fact("Age", row.age_days + " days") +
        fact("Implied value", money(row.implied_value_usd)) +
        fact("Benchmark", "x" + R.model.benchmark_multiple + " (n=" + R.model.benchmark_n + ")") +
        fact("Growth", "x" + row.growth_multiplier) +
        fact("Maturity", "x" + row.maturity_multiplier) +
        fact("Breadth", "x" + row.breadth_multiplier + " (" + row.chains.length + " chains)") +
        '<div><span>Recomputed</span>' + recomputedText(row) + "</div>";
    }
    html += "</div>";
    if (!isLive && row.farm_steps) {
      html += "<h3>Farm plan</h3><ol>" + row.farm_steps.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol>";
    }
    html += '<button type="button" class="close">Close</button>';
    card.innerHTML = html;
    card.querySelector(".close").addEventListener("click", function () { dialog.close(); });
    if (!dialog.open) dialog.showModal();
  }

  function readHash() {
    var h = window.location.hash.replace(/^#/, "");
    var out = {};
    h.split("&").forEach(function (part) {
      var kv = part.split("=");
      if (kv.length === 2) out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1]);
    });
    return out;
  }

  function writeHash() {
    var parts = [];
    if (state.tab !== "pre") parts.push("tab=" + state.tab);
    if (state.q) parts.push("q=" + encodeURIComponent(state.q));
    if (state.category) parts.push("category=" + encodeURIComponent(state.category));
    if (currentSlug) parts.push("p=" + encodeURIComponent(currentSlug));
    var hash = parts.length ? "#" + parts.join("&") : "";
    if (window.location.hash !== hash) {
      history.replaceState(null, "", hash || window.location.pathname + window.location.search);
    }
  }

  function setTab(tab) {
    state.tab = tab;
    if (tab === "live") { state.sort = "mcap_usd"; state.dir = -1; }
    else { state.sort = "rank"; state.dir = 1; }
    writeHash();
    renderTable();
  }

  function applyHash() {
    var h = readHash();
    if (h.tab === "live" || h.tab === "pre") state.tab = h.tab;
    if (h.q !== undefined) state.q = h.q;
    if (h.category !== undefined) state.category = h.category;
    if (state.tab === "live") { state.sort = "mcap_usd"; state.dir = -1; }
    qEl.value = state.q;
    renderSummary();
    renderCategories();
    renderTable();
    renderSetAside();
    if (h.p) { currentSlug = h.p; openDialog(h.p); }
  }

  qEl.addEventListener("input", function () { state.q = qEl.value; writeHash(); renderTable(); });
  catEl.addEventListener("change", function () { state.category = catEl.value; writeHash(); renderTable(); });
  tabPre.addEventListener("click", function () { setTab("pre"); });
  tabLive.addEventListener("click", function () { setTab("live"); });
  document.querySelectorAll("#board th[data-sort]").forEach(function (th) {
    th.addEventListener("click", function () {
      var key = th.getAttribute("data-sort");
      if (state.sort === key) state.dir *= -1;
      else { state.sort = key; state.dir = key === "rank" || key === "name" || key === "category" ? 1 : -1; }
      renderTable();
    });
  });
  tbody.addEventListener("click", function (e) {
    var tr = e.target.closest("tr[data-slug]");
    if (!tr) return;
    currentSlug = tr.getAttribute("data-slug");
    writeHash();
    openDialog(currentSlug);
  });
  dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", function () { if (currentSlug) { currentSlug = null; writeHash(); } });
  window.addEventListener("hashchange", applyHash);
  applyHash();
})();
