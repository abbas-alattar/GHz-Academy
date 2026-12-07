import { formatDuration, formatSchedule } from "./DeliveryDays.js";
import { formatBeirutTimeLine, timeInfoButton, bindTimePopovers } from "./courseTimeFacts.js";
import { formatCourseDate } from "./courseDates.js";
import { coverMarkup, hydrateCovers } from "./coverFor.js?v=stu11-r7";
import { courseStatusLabel, statusChipKind, canRegisterForCourse } from "./courseStatusLabel.js?v=r2";
import { icon } from "./ghz-icons.js";

const asArray = (x) => Array.isArray(x) ? x : [];
const esc = (s) => String(s ?? "").replace(/&/g,"&"+"amp;").replace(/</g,"&"+"lt;").replace(/"/g,"&"+"quot;");

const state = { search: "", status: "all", trainer: "", tpOpen: false, tpQ: "" };
const STATUSES = ["Coming soon", "Open", "Closed"];

function visibleOf(catalog) {
  return asArray(catalog).filter((c) => {
    const st = c?.status ?? "";
    return st === "Open" || st === "Coming soon" || st === "Closed";
  });
}

function filtered(visible) {
  const q = String(state.search ?? "").trim().toLowerCase();
  const status = state.status || "all";
  return visible.filter((c) => {
    const title = c?.title ?? "";
    const desc = c?.short ?? c?.description ?? "";
    if (status !== "all" && (c?.status ?? "") !== status) return false;
    if (!matchesTrainer(c)) return false;
    const who = (Array.isArray(c?.trainerNames) ? c.trainerNames.join(" ") : String(c?.trainerName || "")).toLowerCase();
    if (q && !title.toLowerCase().includes(q) && !desc.toLowerCase().includes(q) && !who.includes(q)) return false;
    return true;
  }).slice().sort((a, b) => (rankOf(a) - rankOf(b))
    || (startMs(a) - startMs(b))
    || String(a?.title ?? "").localeCompare(String(b?.title ?? "")));
}

// Order: open for registration first (scheduled, then ongoing), then registration closed.
function rankOf(c) {
  let kind = "";
  try { kind = statusChipKind(c); } catch (_) {}
  if (canRegisterForCourse(c)) return kind === "ongoing" ? 1 : 0;
  return 2;
}
function startMs(c) {
  const v = c?.startDate;
  const t = v && typeof v.toDate === "function" ? v.toDate().getTime() : (v ? Date.parse(v) : NaN);
  return Number.isFinite(t) ? t : 8.64e15;
}
function matchesTrainer(c) {
  const t = String(state.trainer || "").toLowerCase();
  if (!t) return true;
  return trainersOf(c).some((n) => n.toLowerCase() === t);
}
function trainerList(visible) {
  const map = new Map();
  visible.forEach((c) => trainersOf(c).forEach((n) => {
    const k = n.toLowerCase();
    const cur = map.get(k) || { name: n, count: 0 };
    cur.count++; map.set(k, cur);
  }));
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}
function avColor(n) { let h = 0; String(n).split("").forEach((ch) => { h = (h * 31 + ch.charCodeAt(0)) >>> 0; }); return AV[h % AV.length]; }
const CHEV = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 10 17l9-10"/></svg>';
const PEOPLE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/></svg>';
function trainerPickerHtml(visible) {
  const list = trainerList(visible);
  if (!list.length) return "";
  const cur = list.find((t) => t.name.toLowerCase() === String(state.trainer || "").toLowerCase());
  const q = String(state.tpQ || "").trim().toLowerCase();
  const shown = q ? list.filter((t) => t.name.toLowerCase().includes(q)) : list;
  const colorOf = (n) => { const i = list.findIndex((t) => t.name.toLowerCase() === String(n).toLowerCase()); return i >= 0 ? AV[i % AV.length] : avColor(n); };
  const av = (n, big) => `<span class="sbr-tp-av${big ? " big" : ""}" style="background:${colorOf(n)}">${esc(initials(n))}</span>`;
  const btnInner = cur
    ? `${av(cur.name)}<span class="sbr-tp-lbl"><small>Trainer</small>${esc(cur.name)}</span>`
    : `<span class="sbr-tp-ico">${PEOPLE}</span><span class="sbr-tp-lbl"><small>Trainer</small>All trainers</span>`;
  const row = (val, label, count, avatar) => {
    const on = String(state.trainer || "").toLowerCase() === String(val).toLowerCase();
    return `<button type="button" class="sbr-tp-opt${on ? " on" : ""}" role="option" aria-selected="${on}" data-v2="trainer" data-val="${esc(val)}">${avatar}<span class="sbr-tp-nm">${esc(label)}<small>${count} course${count === 1 ? "" : "s"}</small></span><span class="sbr-tp-ck">${on ? CHECK : ""}</span></button>`;
  };
  const opts = [row("", "All trainers", visible.length, `<span class="sbr-tp-av all">${PEOPLE}</span>`)]
    .concat(shown.map((t) => row(t.name, t.name, t.count, av(t.name, true)))).join("");
  return `<div class="sbr-tp${state.tpOpen ? " open" : ""}${cur ? " picked" : ""}">
    <button type="button" class="sbr-tp-btn" data-v2="tp-toggle" aria-haspopup="listbox" aria-expanded="${state.tpOpen}">${btnInner}<span class="sbr-tp-chev">${CHEV}</span></button>
    ${cur ? `<button type="button" class="sbr-tp-x" data-v2="trainer" data-val="" aria-label="Clear trainer filter">×</button>` : ""}
    <div class="sbr-tp-pop" role="listbox" aria-label="Filter by trainer"${state.tpOpen ? "" : " hidden"}>
      <div class="sbr-tp-h">Filter by trainer</div>
      ${list.length > 6 ? `<input type="search" class="sbr-tp-q" placeholder="Find a trainer…" data-v2="tp-q" value="${esc(state.tpQ)}" autocomplete="off" />` : ""}
      <div class="sbr-tp-list">${opts}${shown.length ? "" : `<p class="sbr-tp-none">No trainer matches</p>`}</div>
    </div></div>`;
}

function startLine(c) {
  return formatCourseDate(c?.startDate) || "To be announced";
}
function timeLine(c) {
  const sch = formatSchedule(c);
  const days = (sch.daysLine || "").replace(/ \u00b7 /g, ", ");
  const time = formatBeirutTimeLine(sch.timeLine || c?.sessionTime) || (sch.timeLine || "").replace(/\s*[–-]\s*/g, "–");
  if (!days && !time) return "To be announced";
  return days + (time ? " · " + time : "");
}
function cardsHtml(rows, opts) {
  return rows.map((c) => {
    try {
      const title = c?.title ?? "";
      const desc = c?.short ?? c?.description ?? "";
      const lv = String(c?.level || "").trim() || "Level TBC";
      const dur = formatDuration(c) || String(c?.duration || "").trim() || "Duration TBC";
      const kind = statusChipKind(c);
      const lab = showLab(c);
      const price = opts.money?.({ ...c, price: c?.price ?? null }) || "Price on request";
      const cover = coverMarkup(c, "cc1-cover");
      let acts = "";
      try { acts = String(opts.cardActions?.(c) || ""); } catch {}
      const chip = (acts.match(/<span class="v2-enrolled"[^>]*>[\s\S]*?<\/span>/) || [""])[0];
      const btns = acts.replace(/<span class="v2-enrolled"[^>]*>[\s\S]*?<\/span>/, "");
      const badges = (lab === "Ongoing · Registration closed" || kind === "closed")
        ? `<span class="v2-stchip ongoing"><i class="v2-dot green"></i>Ongoing</span><span class="v2-stchip closed"><i class="v2-dot amber"></i>Closed</span>`
        : `<span class="v2-stchip ${esc(kind)}"><i class="v2-dot ${lab.indexOf("Scheduled") === 0 ? "blue" : (kind === "ongoing" ? "green" : "amber")}"></i>${esc(lab.indexOf("Scheduled") === 0 ? schedTxt(c) : (lab.indexOf("Ongoing") === 0 ? "Ongoing" : lab))}</span>`;
      let clock = "To be announced";
      try { clock = timeLine(c); } catch { clock = "To be announced"; }
      const clockMain = String(clock).replace(/ Beirut time$/i, "");
      return `<article class="v2-card" data-cid="${esc(c.id)}">
        <div class="v2-coverwrap">${cover}<div class="v2-badges">${badges}</div>${chip}</div>
        <div class="v2-body">
          <h3>${esc(title)}</h3>
          <p class="v2-desc">${esc(desc || "\u00a0")}</p>
          <div class="v2-facts">
            <p class="v2-fact">${icon("level")}<span>${esc(lv)}${dur && dur !== "Duration TBC" ? " · " + esc(dur) : ""}</span></p>
            <p class="v2-fact">${icon("calendar")}<span>${esc(startLine(c))}</span></p>
            <p class="v2-fact ghz-tz-wrap">${icon("clock")}<span class="ghz-tz-stack"><span class="ghz-tz-main">${esc(clockMain)}</span><span class="ghz-tz-sub">Beirut time</span></span>${timeInfoButton((() => { try { return formatSchedule(c).timeLine || c.sessionTime; } catch { return ""; } })())}</p>
          </div>
        </div>
        <div class="v2-foot"><span class="v2-price">${esc(price)}</span><div class="v2-acts">${btns}</div></div>
      </article>`;
    } catch (err) {
      try { console.warn("[ghz-courses] card", c?.id, err?.message || err); } catch {}
      return `<article class="v2-card" data-cid="${esc(c?.id || "")}"><div class="v2-body"><h3>${esc(c?.title || "Course")}</h3><p class="v2-desc">Details to be announced</p></div></article>`;
    }
  }).join("");
}

// ---- Student portal layout ("sbr"): simple cards with icons, used only when opts.layout === "portal" ----
function initials(n) { return String(n || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase(); }
const AV = ["#0EA5E9", "#2563EB", "#7C3AED", "#0D9488", "#DB2777"];
function trainersOf(c) {
  const raw = Array.isArray(c?.trainerNames) && c.trainerNames.length ? c.trainerNames : [c?.trainerName || c?.instructor];
  const seen = new Set();
  return raw.map((n) => String(n || "").trim()).filter((n) => { const k = n.toLowerCase(); if (!n || seen.has(k)) return false; seen.add(k); return true; });
}
function sessionsOf(c) {
  const n = Number(c?.sessionCount ?? c?.totalSessions ?? (typeof c?.sessions === "number" ? c.sessions : NaN));
  return Number.isFinite(n) && n > 0 ? n : 0;
}
function noDate(c) {
  const v = c?.startDate; if (!v) return true;
  try { if (typeof v.toDate === "function") return false; } catch {}
  return !Number.isFinite(Date.parse(String(v).slice(0, 10) + "T00:00:00"));
}
/** Open courses with no start date yet are shown as Scheduled, not Ongoing. */
function showLab(c) {
  const lab = courseStatusLabel(c);
  return lab === "Ongoing" && noDate(c) ? "Scheduled · Open for registration" : lab;
}
function schedTxt(c) {
  const v = c?.startDate; let t = NaN;
  try { t = v && typeof v.toDate === "function" ? v.toDate().getTime() : Date.parse(String(v || "").slice(0, 10) + "T00:00:00"); } catch {}
  if (!Number.isFinite(t)) return "Scheduled";
  const a = new Date(t); a.setHours(0, 0, 0, 0); const b = new Date(); b.setHours(0, 0, 0, 0);
  const d = Math.round((a - b) / 86400000);
  if (d <= 0) return d === 0 ? "Scheduled · Starts today" : "Scheduled";
  return d === 1 ? "Scheduled · Starts tomorrow" : "Scheduled · Starts in " + d + " days";
}
function portalCardsHtml(rows, opts) {
  return rows.map((c) => {
    try {
      const title = c?.title ?? "Course";
      const desc = String(c?.short ?? c?.description ?? "").trim();
      const lv = String(c?.level || "").trim();
      const kind = statusChipKind(c);
      const lab = showLab(c);
      const pillTxt = lab.indexOf("Scheduled") === 0 ? schedTxt(c) : (lab === "Ongoing" ? "Ongoing" : (kind === "closed" ? "Registration closed" : lab));
      const pillCls = pillTxt === "Ongoing" ? "on" : (pillTxt.indexOf("Scheduled") === 0 ? "open" : (/closed/i.test(pillTxt) ? "closed" : "soon"));
      let acts = "";
      try { acts = String(opts.cardActions?.(c) || ""); } catch {}
      const chipM = acts.match(/<span class="v2-enrolled"[^>]*>([\s\S]*?)<\/span>/);
      const chipTxt = chipM ? chipM[1].replace(/<[^>]+>/g, "").trim() : "";
      let rest = acts.replace(/<span class="v2-enrolled"[^>]*>[\s\S]*?<\/span>/, "");
      const detailsM = rest.match(/<a class="v2-details"[^>]*>[\s\S]*?<\/a>/);
      const detailsHref = detailsM ? (detailsM[0].match(/href="([^"]*)"/) || [])[1] || "" : "";
      rest = rest.replace(/<a class="v2-details"[^>]*>[\s\S]*?<\/a>/, "").trim();
      const action = rest || (detailsM ? detailsM[0].replace('class="v2-details"', 'class="v2-details sbr-ghost"') : "");
      const enrolled = /enrolled/i.test(chipTxt);
      const pending = /pending/i.test(chipTxt);
      const price = opts.money?.({ ...c, price: c?.price ?? null }) || "Price on request";
      const left = enrolled ? "You're enrolled" : (pending ? "Registration pending" : (/completed/i.test(chipTxt) ? "Completed" : price));
      const start = formatCourseDate(c?.startDate);
      const nS = sessionsOf(c);
      const dateLine = (start ? (pillCls === "on" || pillCls === "closed" ? "Started " : "Starts ") + start : "Dates to be announced") + (nS ? " · " + nS + " sessions" : "");
      let clock = "";
      try { clock = timeLine(c); } catch { clock = ""; }
      clock = String(clock || "").replace(/ Beirut time$/i, "");
      const tr = trainersOf(c);
      return `<article class="sbr-c" data-cid="${esc(c.id)}">
        <div class="sbr-im">${coverMarkup(c, "sbr-cover")}<span class="sbr-pill ${pillCls}">● ${esc(pillTxt)}</span>${chipTxt ? `<span class="sbr-mine${enrolled ? "" : " alt"}">${enrolled ? "✓ " : ""}${esc(chipTxt)}</span>` : ""}</div>
        <div class="sbr-b">
          ${lv ? `<span class="sbr-lvl">${esc(lv)}</span>` : ""}
          <h3>${detailsHref ? `<a class="v2-details" href="${esc(detailsHref)}">${esc(title)}</a>` : esc(title)}</h3>
          ${desc ? `<p class="sbr-desc">${esc(desc)}</p>` : ""}
          <div class="sbr-meta">
            <div><span class="sbr-i" aria-hidden="true">📅</span>${esc(dateLine)}</div>
            ${clock && clock !== "To be announced" ? `<div><span class="sbr-i" aria-hidden="true">🕕</span>${esc(clock)} <span class="sbr-mut">(Beirut)</span></div>` : ""}
          </div>
          ${tr.length ? `<div class="sbr-tr"><span class="sbr-avs">${tr.slice(0, 3).map((n, i) => `<i style="background:${AV[i % AV.length]}">${esc(initials(n))}</i>`).join("")}</span><span>${esc(tr.join(", "))}</span></div>` : ""}
        </div>
        <div class="sbr-foot"><span class="${enrolled || pending ? "sbr-state" : "sbr-price"}">${esc(left)}</span><div class="sbr-acts">${action}</div></div>
      </article>`;
    } catch (err) {
      try { console.warn("[ghz-courses] card", c?.id, err?.message || err); } catch {}
      return `<article class="sbr-c" data-cid="${esc(c?.id || "")}"><div class="sbr-b"><h3>${esc(c?.title || "Course")}</h3><p class="sbr-desc">Details to be announced</p></div></article>`;
    }
  }).join("");
}
function hiTitle(title, q) {
  const t = String(title || ""); const i = q ? t.toLowerCase().indexOf(q) : -1;
  if (i < 0) return esc(t);
  return esc(t.slice(0, i)) + "<mark>" + esc(t.slice(i, i + q.length)) + "</mark>" + esc(t.slice(i + q.length));
}
function suggRows(visible, q) {
  const who = (c) => (Array.isArray(c?.trainerNames) ? c.trainerNames.join(", ") : String(c?.trainerName || ""));
  const score = (c) => {
    const t = String(c?.title || "").toLowerCase();
    if (t.startsWith(q)) return 0;
    if (t.split(/[\s:&,()-]+/).some((w) => w.startsWith(q))) return 1;
    if (t.includes(q)) return 2;
    if (who(c).toLowerCase().includes(q)) return 3;
    if (String(c?.short || c?.description || "").toLowerCase().includes(q)) return 4;
    return 9;
  };
  return visible.map((c) => ({ c, s: score(c) })).filter((r) => r.s < 9)
    .sort((a, b) => a.s - b.s || String(a.c.title || "").localeCompare(String(b.c.title || ""))).slice(0, 6)
    .map((r) => ({ c: r.c, sub: [showLab(r.c).indexOf("Scheduled") === 0 ? schedTxt(r.c) : (showLab(r.c).indexOf("Ongoing") === 0 && /closed/i.test(showLab(r.c)) ? "Registration closed" : showLab(r.c)), who(r.c)].filter(Boolean).join(" · ") }));
}
function ensurePortalCss() {
  if (document.getElementById("sbr-css")) return;
  const l = document.createElement("link"); l.id = "sbr-css"; l.rel = "stylesheet"; l.href = "./StudentBrowse.css?v=r4"; document.head.appendChild(l);
}

export function renderBrowseCoursesV2(opts) {
  const host = opts?.host;
  if (!host) return false;
  const phone = typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
  const t0 = phone ? performance.now() : 0;
  if (phone) {
    try { console.log("[ghz-perf] page browse start"); } catch {}
  }
  try {
    const visible = visibleOf(opts.catalog);
    if (phone) {
      try { console.log("[ghz-courses-phone] loaded", visible.length, Math.round(performance.now() - t0) + "ms"); } catch {}
    }
    const confirmed = opts.catalogConfirmed === true;
    const byTrainer = visible.filter(matchesTrainer);
    const counts = { all: byTrainer.length };
    STATUSES.forEach((s) => { counts[s] = byTrainer.filter((c) => (c?.status ?? "") === s).length; });
    const status = state.status || "all";
    const chips = ["all", ...STATUSES].map((s) =>
      `<button type="button" class="v2-chip${status===s?" on":""}" data-v2="status" data-val="${esc(s)}">${s === "all" ? "All" : (s === "Closed" ? "Registration closed" : courseStatusLabel(s))}${confirmed || visible.length ? " " + (counts[s] || 0) : ""}</button>`
    ).join("");

    const portal = opts.layout === "portal";
    if (portal) {
      ensurePortalCss();
      const tabs = ["all", ...STATUSES].map((s) =>
        `<button type="button" class="sbr-tab${status===s?" on":""}" data-v2="status" data-val="${esc(s)}">${s === "all" ? "All" : (s === "Closed" ? "Registration closed" : (s === "Coming soon" ? "Scheduled" : "Ongoing"))}${confirmed || visible.length ? `<b>${counts[s] || 0}</b>` : ""}</button>`).join("");
      if (!host.querySelector(".sbr")) {
        host.innerHTML = `<div class="sbr v2-wrap">
          <div class="sbr-head"><div><h2>Explore courses</h2></div>
            <div class="sbr-tools"><div class="sbr-sbox"><label class="sbr-search"><svg class="sbr-mag" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" placeholder="Search courses or trainers…" autocomplete="off" data-v2="search" aria-label="Search courses" role="combobox" aria-expanded="false" aria-controls="sbrSugg" aria-autocomplete="list" /></label><div class="sbr-sugg" id="sbrSugg" role="listbox" hidden></div></div><div data-sbr-tp></div></div></div>
          <div class="sbr-tabs" role="tablist" data-sbr-tabs></div>
          <div data-v2-results></div></div>`;
      }
      const tb = host.querySelector("[data-sbr-tabs]");
      if (tb) tb.innerHTML = tabs;
      const tpSlot = host.querySelector("[data-sbr-tp]");
      if (tpSlot) {
        const hadFocus = document.activeElement && document.activeElement.classList.contains("sbr-tp-q");
        tpSlot.innerHTML = trainerPickerHtml(visible);
        if (hadFocus) { const qi = tpSlot.querySelector(".sbr-tp-q"); if (qi) { qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); } }
      }
    } else if (phone || !host.querySelector(".v2-wrap")) {
      host.innerHTML = opts.bare
        ? `<div class="v2-wrap v2-bare"><div data-v2-results></div></div>`
        : (phone
        ? `<div class="v2-wrap v2-phone">
      <div class="v2-search"><input type="search" placeholder="Search courses" autocomplete="off" data-v2="search" /></div>
      <div class="v2-bar" data-v2-bar></div>
      <div data-v2-results></div>
    </div>`
        : `<div class="v2-wrap">
      <h2>Explore our courses</h2>
      <p class="v2-sub">Learn wireless communications from LTE to 6G with industry experts</p>
      <div class="v2-search"><input type="search" placeholder="Search courses" autocomplete="off" data-v2="search" /></div>
      <div class="v2-bar" data-v2-bar></div>
      <div data-v2-results></div>
    </div>`);
    }

    const searchEl = host.querySelector("[data-v2=search]");
    if (searchEl && searchEl.value !== state.search) searchEl.value = state.search;

    const bar = host.querySelector("[data-v2-bar]");
    if (bar) bar.innerHTML = chips;

    const paintResults = () => {
      const box = host.querySelector("[data-v2-results]");
      if (!box) return;
      const rows = filtered(visible);
      const confirmed = opts.catalogConfirmed === true;
      if (!visible.length && !confirmed) {
        box.innerHTML = portal ? `<div class="sbr-grid"><div class="sbr-sk"></div><div class="sbr-sk"></div><div class="sbr-sk"></div></div>` : `<div class="v2-grid"><div class="v2-skel"></div><div class="v2-skel"></div></div>`;
        if (phone) { try { console.log("[ghz-perf] page browse skeleton", Math.round(performance.now() - t0) + "ms"); } catch {} }
      } else if (!visible.length && confirmed) {
        box.innerHTML = `<div class="v2-empty"><p>No courses available yet</p></div>`;
      } else {
      box.innerHTML = rows.length
        ? (portal ? `<div class="sbr-grid">${portalCardsHtml(rows, opts)}</div>` : `<div class="v2-grid">${cardsHtml(rows, opts)}</div>`)
        : `<div class="v2-empty"><p>No courses match your search</p><button class="btn btn-sm" type="button" data-v2="clear">Clear filters</button></div>`;
      }
      if (phone) {
        try { console.log("[ghz-courses-phone] first card", Math.round(performance.now() - t0) + "ms", rows.length); } catch {}
      }
      try { opts.bind?.(); } catch {}
      hydrateCovers(box, { thumb: true, eager: 3 });
      if (phone && rows.length) {
        try { window.__ghzPageMark && null; console.log("[ghz-perf] page browse first-card", Math.round(performance.now() - t0) + "ms"); } catch {}
      }
    };
    host.__sbrPaint = paintResults; // search always uses the latest course list
    host.__sbrVisible = visible;
    paintResults();
    hydrateCovers(host, { thumb: true, eager: 3 });

    host.__sbrOpts = opts;
    if (!host.__sbrBound) {
      host.__sbrBound = true;
      // addEventListener (not onclick) so other code setting host.onclick cannot break the tabs/filters
      host.addEventListener("click", (e) => {
        const t = e.target?.closest?.("[data-v2]");
        if (!t || !host.contains(t)) return;
        const kind = t.getAttribute("data-v2");
        const o = host.__sbrOpts;
        if (kind === "status") {
          state.status = t.getAttribute("data-val") || "all";
          renderBrowseCoursesV2(o);
        } else if (kind === "tp-toggle") {
          state.tpOpen = !state.tpOpen;
          if (!state.tpOpen) state.tpQ = "";
          renderBrowseCoursesV2(o);
          if (state.tpOpen) host.querySelector(".sbr-tp-q")?.focus();
        } else if (kind === "trainer") {
          state.trainer = t.getAttribute("data-val") || "";
          state.tpOpen = false; state.tpQ = "";
          renderBrowseCoursesV2(o);
        } else if (kind === "clear" || kind === "retry") {
          state.search = ""; state.status = "all"; state.trainer = ""; state.tpOpen = false; state.tpQ = "";
          const se = host.querySelector("[data-v2=search]"); if (se) se.value = "";
          renderBrowseCoursesV2(o);
        }
      });
      host.addEventListener("input", (e) => {
        if (e.target?.getAttribute?.("data-v2") === "tp-q") { state.tpQ = e.target.value || ""; renderBrowseCoursesV2(host.__sbrOpts); }
      });
      document.addEventListener("click", (e) => {
        if (!state.tpOpen) return;
        if (e.target?.closest?.(".sbr-tp")) return;
        state.tpOpen = false; state.tpQ = "";
        if (host.isConnected) renderBrowseCoursesV2(host.__sbrOpts);
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && state.tpOpen) { state.tpOpen = false; state.tpQ = ""; if (host.isConnected) renderBrowseCoursesV2(host.__sbrOpts); host.querySelector(".sbr-tp-btn")?.focus(); }
      });
    }
    if (searchEl && searchEl.dataset.bound !== "1") {
      searchEl.dataset.bound = "1";
      const sugg = host.querySelector(".sbr-sugg");
      let items = [], act = -1;
      const close = () => { if (!sugg) return; sugg.hidden = true; sugg.innerHTML = ""; items = []; act = -1; searchEl.setAttribute("aria-expanded", "false"); };
      const mark = () => sugg?.querySelectorAll(".sbr-sg").forEach((el, i) => { el.classList.toggle("on", i === act); el.setAttribute("aria-selected", i === act ? "true" : "false"); if (i === act) el.scrollIntoView({ block: "nearest" }); });
      const open = () => {
        if (!sugg) return;
        const q = String(searchEl.value || "").trim().toLowerCase();
        if (!q) return close();
        items = suggRows(host.__sbrVisible || [], q); act = items.length ? 0 : -1;
        sugg.innerHTML = `<div class="sbr-sg-h">Courses</div>` + (items.length
          ? items.map((r, i) => `<button type="button" class="sbr-sg${i === 0 ? " on" : ""}" role="option" data-sg="${i}"><span class="sbr-sg-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/></svg></span><span class="sbr-sg-t"><b>${hiTitle(r.c.title || "Course", q)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ""}</span><span class="sbr-sg-k" aria-hidden="true">↵</span></button>`).join("")
          : `<div class="sbr-sg-none">No courses match “${esc(searchEl.value.trim())}”</div>`);
        sugg.hidden = false; searchEl.setAttribute("aria-expanded", "true");
      };
      const pick = (i) => {
        const r = items[i]; if (!r) return;
        close();
        const card = host.querySelector(`.sbr-c[data-cid="${(window.CSS && CSS.escape) ? CSS.escape(r.c.id) : r.c.id}"]`);
        const link = card?.querySelector("a.v2-details");
        if (link) { link.click(); return; }
        if (card) { card.scrollIntoView({ behavior: "smooth", block: "center" }); card.classList.add("sbr-flash"); setTimeout(() => card.classList.remove("sbr-flash"), 1600); }
      };
      searchEl.addEventListener("input", () => {
        state.search = searchEl.value ?? "";
        (host.__sbrPaint || paintResults)();
        open();
      });
      searchEl.addEventListener("focus", open);
      searchEl.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { close(); return; }
        if (!items.length || sugg?.hidden) return;
        if (e.key === "ArrowDown") { e.preventDefault(); act = (act + 1) % items.length; mark(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); act = (act - 1 + items.length) % items.length; mark(); }
        else if (e.key === "Enter" && act >= 0) { e.preventDefault(); pick(act); }
      });
      sugg?.addEventListener("mousedown", (e) => e.preventDefault());
      sugg?.addEventListener("click", (e) => { const b = e.target.closest?.("[data-sg]"); if (b) pick(Number(b.dataset.sg)); });
      sugg?.addEventListener("mousemove", (e) => { const b = e.target.closest?.("[data-sg]"); if (b && Number(b.dataset.sg) !== act) { act = Number(b.dataset.sg); mark(); } });
      searchEl.addEventListener("blur", () => setTimeout(close, 120));
    }
    bindTimePopovers(host);
    opts.onReady?.();
    return true;
  } catch (e) {
    if (phone) {
      try { console.log("[ghz-courses-phone] error", e?.code || e?.message || e); } catch {}
      host.innerHTML = `<div class="v2-fail"><p>Could not load courses</p><button class="btn btn-sm" type="button" data-v2="retry">Retry</button></div>`;
      host.onclick = () => renderBrowseCoursesV2(opts);
      return false;
    }
    host.innerHTML = `<div class="v2-fail"><p>Could not load courses (${esc(e?.code || e?.message || e)})</p><button class="btn btn-sm" type="button" data-classic>Use classic view</button></div>`;
    host.onclick = (ev) => { if (ev.target?.getAttribute?.("data-classic") != null) opts.onClassic?.(); };
    return false;
  }
}
