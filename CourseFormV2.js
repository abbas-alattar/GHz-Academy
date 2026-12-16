import { createElement as e, useEffect, useMemo, useRef, useState, Component } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import { db } from "./firebase-config.js?v=auth10";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { coverFor, cropCoverFile, loadCourseCover } from "./coverFor.js?v=stu11-r7";

class Boundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error("CourseFormV2", err); }
  render() {
    if (this.state.err) {
      return e("div", { className: "cfv2-dim" },
        e("div", { className: "cfv2", style: { padding: 24 } },
          e("p", null, "Form could not load"),)
      );
    }
    return this.props.children;
  }
}

function compressCover(file) {
  return cropCoverFile(file).then((r) => r.dataUrl);
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LEVELS = ["Foundation", "Intermediate", "Advanced"];
const STATUSES = ["Draft", "Open", "Coming soon", "Closed", "Completed", "Archived"];
const ZONES = [
  { id: "Asia/Beirut", label: "Beirut time" },
  { id: "UTC", label: "UTC" },
  { id: "Europe/London", label: "London" },
  { id: "America/New_York", label: "New York" }
];

function parseTime(raw) {
  const s = String(raw || "");
  const m = s.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)\s*[-–]\s*(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
  if (m) return { from: to24(m[1]), to: to24(m[2]), zone: /beirut/i.test(s) ? "Asia/Beirut" : "Asia/Beirut" };
  return { from: "18:00", to: "20:00", zone: "Asia/Beirut" };
}
function to24(t) {
  const x = String(t).trim();
  const am = /am/i.test(x), pm = /pm/i.test(x);
  const [h0, m0] = x.replace(/[^\d:]/g, "").split(":");
  let h = Number(h0) || 0;
  const mm = String(m0 || "00").padStart(2, "0");
  if (pm && h < 12) h += 12;
  if (am && h === 12) h = 0;
  return String(h).padStart(2, "0") + ":" + mm;
}
function pretty(hhmm) {
  const [h, m] = String(hhmm || "00:00").split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  const hr = ((h + 11) % 12) + 1;
  return hr + ":" + String(m || 0).padStart(2, "0") + " " + ap;
}

function Field({ label, children, help, err, htmlFor }) {
  return e("label", { htmlFor }, label, children, err ? e("span", { className: "cfv2-err" }, err) : help ? e("span", { className: "cfv2-help" }, help) : null);
}

function TrainerPicker({ trainers, selected, onToggle, ini, hueBg }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const boxRef = useRef(null), inRef = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (ev) => { if (boxRef.current && !boxRef.current.contains(ev.target)) setOpen(false); };
    const onKey = (ev) => { if (ev.key === "Escape") { ev.stopPropagation(); setOpen(false); } };
    document.addEventListener("mousedown", onDown); document.addEventListener("keydown", onKey, true);
    setTimeout(() => inRef.current?.focus(), 20);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey, true); };
  }, [open]);
  const sel = selected.map((id) => trainers.find((t) => t.id === id)).filter(Boolean);
  const qq = q.trim().toLowerCase();
  const list = trainers.filter((t) => !qq || String(t.name || "").toLowerCase().includes(qq) || String(t.email || "").toLowerCase().includes(qq))
    .sort((a, b) => (selected.includes(b.id) - selected.includes(a.id)) || String(a.name).localeCompare(String(b.name)));
  return e("div", { className: "cf3-tp", ref: boxRef, id: "ctrain" },
    e("button", { type: "button", className: "cf3-tp-field" + (open ? " open" : ""), "aria-haspopup": "listbox", "aria-expanded": open, onClick: () => setOpen((o) => !o) },
      sel.length
        ? e("span", { className: "cf3-tp-chips" }, sel.map((t) => e("span", { key: t.id, className: "cf3-tp-chip" },
            e("span", { className: "cf3-av sm", style: { background: hueBg(t.name) } }, ini(t.name)), t.name,
            e("span", { role: "button", tabIndex: 0, className: "cf3-tp-x", "aria-label": "Remove " + t.name, onClick: (ev) => { ev.stopPropagation(); onToggle(t.id); }, onKeyDown: (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); onToggle(t.id); } } }, "×"))))
        : e("span", { className: "cf3-tp-ph" }, "Select trainers…"),
      e("span", { className: "cf3-tp-caret", "aria-hidden": "true" }, "▾")
    ),
    open ? e("div", { className: "cf3-tp-pop", role: "listbox", "aria-multiselectable": "true" },
      e("div", { className: "cf3-tp-search" }, e("input", { ref: inRef, value: q, placeholder: "Search trainers by name or email", onChange: (ev) => setQ(ev.target.value), "aria-label": "Search trainers" })),
      e("div", { className: "cf3-tp-list" },
        list.length ? list.map((t) => {
          const on = selected.includes(t.id);
          return e("button", { type: "button", key: t.id, role: "option", "aria-selected": on, className: "cf3-tp-opt" + (on ? " on" : ""), onClick: () => onToggle(t.id) },
            e("span", { className: "cf3-chk" }, on ? "✓" : ""),
            e("span", { className: "cf3-av", style: { background: hueBg(t.name) } }, ini(t.name)),
            e("span", { className: "cf3-tr-t" }, e("b", null, t.name), t.email ? e("small", null, t.email) : null));
        }) : e("p", { className: "cf3-tp-none" }, "No trainers match “" + q + "”")
      ),
      e("div", { className: "cf3-tp-foot" }, e("span", null, selected.length + " selected"), e("button", { type: "button", className: "cf3-btn pri sm", onClick: () => setOpen(false) }, "Done"))
    ) : null
  );
}

function Form({ course, trainers: trainersProp, onClose, onSave }) {
  const c = course || {};
  const [trainers, setTrainers] = useState(Array.isArray(trainersProp) ? trainersProp : []);
  const [trLoad, setTrLoad] = useState(!Array.isArray(trainersProp));
  const [trErr, setTrErr] = useState("");
  const loadTrainers = async () => {
    setTrLoad(true); setTrErr("");
    try {
      const snap = await getDocs(query(collection(db, "users"), where("role", "==", "trainer")));
      const list = snap.docs.map((d) => {
        const x = d.data() || {};
        return { id: d.id, uid: x.uid || d.id, name: x.name || x.displayName || "Trainer", email: x.email || "" };
      });
      setTrainers(list);
    } catch (er) {
      setTrErr(String(er?.message || er || "error"));
      setTrainers([]);
    } finally { setTrLoad(false); }
  };
  useEffect(() => {
    if (Array.isArray(trainersProp) && trainersProp.length) { setTrainers(trainersProp); setTrLoad(false); return; }
    loadTrainers();
  }, []);
  const parsed = parseTime(c.sessionTime);
  const [title, setTitle] = useState(c.title || "");
  const [short, setShort] = useState(c.short || "");
  const [full, setFull] = useState(c.full || "");
  const [outline, setOutline] = useState(Array.isArray(c.outline) ? c.outline.map((m) => ({ title: m.title || "", description: m.description || "" })) : []);
  const [duration, setDuration] = useState(c.duration || "");
  const [days, setDays] = useState(Array.isArray(c.days) ? [...c.days] : []);
  const [from, setFrom] = useState(parsed.from);
  const [to, setTo] = useState(parsed.to);
  const [zone, setZone] = useState(parsed.zone);
  const [prerequisites, setPrerequisites] = useState(c.prerequisites || "");
  const [level, setLevel] = useState(c.level || "Intermediate");
  const [price, setPrice] = useState(c.price || 0);
  const [currency, setCurrency] = useState(c.currency || "USD");
  const [seats, setSeats] = useState(Number(c.seats) > 0 ? String(c.seats) : "");
  const [startDate, setStartDate] = useState(c.startDate || "");
  const [endDate, setEndDate] = useState(c.endDate || "");
  const [status, setStatus] = useState(c.status || "Draft");
  const [trainerIds, setTrainerIds] = useState(Array.isArray(c.trainerIds) ? c.trainerIds : []);
  const [coverImage, setCoverImage] = useState("");
  // Duration fills itself from the start/end dates and delivery days until the admin types their own.
  const durAuto = useRef(!c.duration);
  useEffect(() => {
    if (!durAuto.current) return;
    const parts = [];
    if (startDate && endDate && endDate >= startDate) {
      const w = Math.max(1, Math.ceil(((new Date(endDate) - new Date(startDate)) / 86400000 + 1) / 7));
      parts.push(w + (w === 1 ? " week" : " weeks"));
    }
    if (days.length) parts.push(days.length + (days.length === 1 ? " session a week" : " sessions a week"));
    setDuration(parts.join(", "));
  }, [startDate, endDate, days]);
  const [coverErr, setCoverErr] = useState("");
  useEffect(() => {
    let alive = true;
    if (c.id) loadCourseCover(c.id).then((rec) => { if (alive && rec?.data) setCoverImage(rec.data); }).catch(() => {});
    else if (c.coverImage) setCoverImage(c.coverImage);
    return () => { alive = false; };
  }, [c.id]);
  const [saving, setSaving] = useState(false);
  const [errs, setErrs] = useState({});
  const [drag, setDrag] = useState(null);

  useEffect(() => {
    const onKey = (ev) => { if (ev.key === "Escape" && !saving) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saving, onClose]);

  const sessionTime = useMemo(() => {
    const z = (ZONES.find((z) => z.id === zone) || ZONES[0]).label;
    return pretty(from) + " – " + pretty(to) + ", " + z;
  }, [from, to, zone]);

  const toggleDay = (d) => setDays((cur) => cur.includes(d) ? cur.filter((x) => x !== d) : DAYS.filter((x) => cur.includes(x) || x === d));
  const toggleTr = (id) => setTrainerIds((cur) => cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
  const move = (i, j) => setOutline((list) => {
    const n = [...list];
    if (j < 0 || j >= n.length) return n;
    const [it] = n.splice(i, 1);
    n.splice(j, 0, it);
    return n;
  });

  // Setup checklist: required items must be done before a Draft can be published (Scheduled or Ongoing).
  const checklist = [
    { k: "title", label: "Title and short description", ok: !!String(title).trim() && !!String(short).trim(), req: true },
    { k: "trainer", label: "Trainer assigned", ok: trainerIds.length > 0, req: true },
    { k: "start", label: "Start date", ok: !!String(startDate).trim(), req: true },
    { k: "sched", label: "Delivery days and time", ok: days.length > 0 && !!from && !!to, req: true },
    { k: "price", label: "Price set (0 means free)", ok: String(price).trim() !== "" && Number(price) >= 0, req: true },
    { k: "outline", label: "Course outline", ok: outline.some((m) => String(m.title || "").trim()), req: false },
    { k: "cover", label: "Custom cover photo", ok: !!coverImage, req: false }
  ];
  const missingReq = checklist.filter((x) => x.req && !x.ok);
  const publishing = (status === "Open" || status === "Coming soon") && !(c.status === "Open" || c.status === "Coming soon" || c.status === "Closed");
  const blocked = publishing && missingReq.length > 0;
  const save = async () => {
    if (blocked) { setErrs({ publish: "Finish the required items before publishing: " + missingReq.map((x) => x.label.toLowerCase()).join(", ") + "." }); return; }
    const next = {};
    if (!String(title).trim()) next.title = "Enter a title";
    if (endDate && startDate && endDate < startDate) next.endDate = "End date must be on or after the start date";
    setErrs(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      await onSave({
        id: c.id,
        title, short, full, outline, duration, days, sessionTime, prerequisites, level,
        price: Number(price || 0), currency, seats: Math.max(0, Math.floor(Number(seats) || 0)), startDate, endDate: String(endDate || "").trim(), status, trainerIds,
        coverImage: coverImage || ""
      });
    } finally { setSaving(false); }
  };

  const ini = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const hueBg = (n) => { let h = 0; String(n || "").split("").forEach((ch) => { h = (h * 17 + ch.charCodeAt(0)) % 360; }); return `linear-gradient(135deg,hsl(${h},62%,42%),hsl(${(h + 40) % 360},70%,56%))`; };
  const zoneLabel = (ZONES.find((z) => z.id === zone) || ZONES[0]).label;
  const trNames = trainerIds.map((id) => (trainers.find((t) => t.id === id) || {}).name).filter(Boolean);
  const STAT_OPTS = [["Draft", "Draft", "Hidden from students"], ["Coming soon", "Scheduled", "Open for registration, not started"], ["Open", "Ongoing", "Running now"], ["Completed", "Completed", "Finished"], ["Archived", "Archived", "Out of the catalogue"]];
  const statKey = status === "Closed" ? "Open" : status;
  const secDone = {
    basics: !!String(title).trim() && !!String(short).trim(),
    content: outline.some((m) => String(m.title || "").trim()) || !!String(full).trim(),
    schedule: days.length > 0 && !!startDate,
    team: trainerIds.length > 0,
    pricing: String(price).trim() !== "" && Number(price) >= 0,
    cover: !!coverImage
  };
  const NAV = [["basics", "Basics"], ["content", "Content & outline"], ["schedule", "Schedule"], ["team", "Trainers"], ["pricing", "Price & status"], ["cover", "Cover photo"]];
  const go = (id) => { const el = document.getElementById("cf3-" + id); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const fmtD = (d) => { if (!d) return ""; const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : d; };
  const done = checklist.filter((x) => x.ok).length;
  const sec = (id, ttl, hint, ...kids) => e("section", { className: "cf3-sec", id: "cf3-" + id, key: id },
    e("div", { className: "cf3-sec-h" }, e("h3", null, ttl), hint ? e("p", null, hint) : null), ...kids);

  return e("div", { className: "cfv2-dim cf3-dim", onClick: (ev) => { if (ev.target === ev.currentTarget && !saving) onClose(); } },
    e("div", { className: "cfv2 cf3", role: "dialog", "aria-modal": "true", "aria-label": c.id ? "Edit course" : "New course" },
      e("header", { className: "cf3-h" },
        e("div", { className: "cf3-h-t" },
          e("small", null, c.id ? "Edit course" : "New course"),
          e("h2", null, title || "Untitled course")
        ),
        e("div", { className: "cf3-h-acts" },
          errs.publish ? e("span", { className: "cfv2-err cf3-herr" }, errs.publish) : null,
          e("button", { type: "button", className: "cf3-btn ghost", onClick: onClose, disabled: saving }, "Cancel"),
          e("button", { type: "button", className: "cf3-btn pri", id: "saveCourse", onClick: save, disabled: saving || blocked, title: blocked ? "Finish the required checklist items first" : "" }, saving ? "Saving…" : (c.id ? "Save changes" : "Create course")),
          e("button", { type: "button", className: "cfv2-x cf3-x", "aria-label": "Close", onClick: onClose }, "×")
        )
      ),
      e("div", { className: "cf3-body" },
        e("nav", { className: "cf3-nav", "aria-label": "Sections" },
          NAV.map(([id, lab]) => e("button", { type: "button", key: id, onClick: () => go(id) }, e("span", { className: "cf3-dot" + (secDone[id] ? " ok" : "") }, secDone[id] ? "✓" : ""), lab))
        ),
        e("div", { className: "cf3-main cfv2-b" },
          sec("basics", "Basics", "What the course is and who it's for.",
            e(Field, { label: "Course title", err: errs.title }, e("input", { id: "ctitle", value: title, placeholder: "e.g. 5G Radio Network Planning", onChange: (ev) => setTitle(ev.target.value) })),
            e(Field, { label: "Short description", help: String(short).length + " / 140 · shown on course cards" }, e("input", { id: "cshort", maxLength: 140, value: short, placeholder: "One sentence that sells the course", onChange: (ev) => setShort(ev.target.value.slice(0, 140)) })),
            e("div", { className: "cf3-grid2" },
              e("div", null, e("span", { className: "cf3-lab" }, "Level"),
                e("div", { className: "cf3-seg" }, LEVELS.map((lv) => e("button", { type: "button", key: lv, className: level === lv ? "on" : "", onClick: () => setLevel(lv) }, lv))),
                e("input", { id: "clev", type: "hidden", value: level }))
            ),
            e(Field, { label: "Prerequisites" }, e("input", { id: "cpre", value: prerequisites, placeholder: "e.g. Basic wireless background", onChange: (ev) => setPrerequisites(ev.target.value) }))
          ),
          sec("content", "Content & outline", "The full description and the modules students will cover.",
            e(Field, { label: "Full description" }, e("textarea", { id: "cfull", value: full, placeholder: "Describe what students will learn and do…", onChange: (ev) => setFull(ev.target.value) })),
            e("div", null, e("span", { className: "cf3-lab" }, "Outline · " + outline.length + " module" + (outline.length === 1 ? "" : "s")),
              e("div", { className: "cf3-mods" }, outline.map((m, i) => e("div", {
                className: "cfv2-mod cf3-mod", key: i, draggable: true,
                onDragStart: () => setDrag(i), onDragOver: (ev) => ev.preventDefault(), onDrop: () => { if (drag != null) move(drag, i); setDrag(null); }
              },
                e("span", { className: "cf3-grip", "aria-hidden": "true" }, "⋮⋮"),
                e("span", { className: "cfv2-num" }, String(i + 1)),
                e("div", { className: "cf3-mod-f" },
                  e("input", { "data-mt": true, placeholder: "Module title", value: m.title, onChange: (ev) => setOutline((list) => list.map((x, j) => j === i ? { ...x, title: ev.target.value } : x)) }),
                  e("input", { "data-md": true, placeholder: "Short description (optional)", value: m.description, onChange: (ev) => setOutline((list) => list.map((x, j) => j === i ? { ...x, description: ev.target.value } : x)) })
                ),
                e("div", { className: "cf3-mod-a" },
                  e("button", { type: "button", className: "cfv2-ib", "aria-label": "Move up", onClick: () => move(i, i - 1) }, "↑"),
                  e("button", { type: "button", className: "cfv2-ib", "aria-label": "Move down", onClick: () => move(i, i + 1) }, "↓"),
                  e("button", { type: "button", className: "cfv2-ib red", "aria-label": "Remove module", onClick: () => setOutline((list) => list.filter((_, j) => j !== i)) }, "✕")
                )
              ))),
              e("button", { type: "button", className: "cfv2-addm", id: "addMod", onClick: () => setOutline((list) => [...list, { title: "", description: "" }]) }, "+ Add module")
            )
          ),
          sec("schedule", "Schedule", "When the course runs. Times are shown to students in their own time too.",
            e("div", null, e("span", { className: "cf3-lab" }, "Delivery days"),
              e("div", { className: "cf3-days", id: "cdays" }, DAYS.map((d) => e("button", { type: "button", key: d, "data-day": d, className: days.includes(d) ? "on" : "", "aria-pressed": days.includes(d), onClick: () => toggleDay(d) }, d)))),
            e("div", { className: "cf3-grid3" },
              e(Field, { label: "From" }, e("input", { type: "time", value: from, onChange: (ev) => setFrom(ev.target.value) })),
              e(Field, { label: "To" }, e("input", { type: "time", value: to, onChange: (ev) => setTo(ev.target.value) })),
              e(Field, { label: "Timezone" }, e("select", { value: zone, onChange: (ev) => setZone(ev.target.value) }, ZONES.map((z) => e("option", { key: z.id, value: z.id }, z.label))))
            ),
            e("input", { id: "ctime", type: "hidden", value: sessionTime }),
            e("div", { className: "cf3-grid2" },
              e(Field, { label: "Start date" }, e("input", { id: "cstart", type: "date", value: startDate, onChange: (ev) => setStartDate(ev.target.value) })),
              e(Field, { label: "End date", err: errs.endDate }, e("input", { id: "cend", type: "date", value: endDate, min: startDate || undefined, onChange: (ev) => setEndDate(ev.target.value) }))
            ),
            e(Field, { label: "Duration", help: "Filled in from the dates and days above. You can edit it." }, e("input", { id: "cdur", value: duration, placeholder: "e.g. 8 weeks, 2 sessions a week", onChange: (ev) => { durAuto.current = !ev.target.value.trim(); setDuration(ev.target.value); } })),
            e("p", { className: "cf3-note" }, (days.length ? days.join(" · ") : "No days selected") + " · " + pretty(from) + " – " + pretty(to) + " (" + zoneLabel + ")")
          ),
          sec("team", "Trainers", "Pick one or more trainers. They will see this course in their portal.",
            trLoad ? e("p", { className: "cfv2-help" }, "Loading trainers…") : null,
            trErr ? e("p", { className: "cfv2-err" }, "Trainers could not load. ", e("button", { type: "button", className: "cfv2-can", onClick: loadTrainers }, "Retry")) : null,
            e(TrainerPicker, { trainers: Array.isArray(trainers) ? trainers : [], selected: trainerIds, onToggle: toggleTr, ini, hueBg }),
            !trLoad && !trErr && !trainers.length ? e("p", { className: "cfv2-help" }, "No trainers yet. Add one from the Trainers page.") : null
          ),
          sec("pricing", "Price & status", "",
            e("div", { className: "cf3-grid2" },
              e(Field, { label: "Price", help: "0 means the course is free" }, e("input", { id: "cprice", type: "number", min: 0, value: price, onChange: (ev) => setPrice(ev.target.value) })),
              e(Field, { label: "Currency" }, e("input", { id: "ccur", value: currency, onChange: (ev) => setCurrency(ev.target.value.toUpperCase()) }))
            ),
            e(Field, { label: "Seats (optional)", help: "Maximum number of students. The website shows N seats left, counted automatically from confirmed enrollments. Leave empty for no limit." }, e("input", { id: "cseats", type: "number", min: 1, step: 1, placeholder: "e.g. 20", value: seats, onChange: (ev) => setSeats(ev.target.value) })),
            e("div", null, e("span", { className: "cf3-lab" }, "Status"),
              e("div", { className: "cf3-stat" }, STAT_OPTS.map(([val, lab, hint]) => e("button", { type: "button", key: val, className: "st-" + val.replace(/\s/g, "") + (statKey === val ? " on" : ""), onClick: () => setStatus(val) }, e("b", null, lab), e("small", null, hint)))),
              e("input", { id: "cstat", type: "hidden", value: status })),
            (status === "Open" || status === "Closed") ? e("label", { className: "cf3-switch" },
              e("input", { type: "checkbox", checked: status === "Open", onChange: (ev) => setStatus(ev.target.checked ? "Open" : "Closed") }),
              e("span", { className: "cf3-sw" }),
              e("span", null, e("b", null, status === "Open" ? "Registration open" : "Registration closed"), e("small", null, "Closing stops new registrations. Enrolled students are not affected."))
            ) : null,
            status === "Coming soon" ? e("p", { className: "cf3-note" }, "Scheduled courses are open for registration until they start.") : null
          ),
          sec("cover", "Cover photo", "Optional. Used on the website and student portal. JPG or PNG, cropped to 16:9.",
            e("input", { id: "ccover", type: "file", accept: "image/jpeg,image/png,.jpg,.jpeg,.png", style: { display: "none" }, onChange: async (ev) => {
              const file = ev.target.files && ev.target.files[0]; ev.target.value = ""; if (!file) return; setCoverErr("");
              try { setCoverImage(await compressCover(file)); } catch (er) { setCoverErr(er && er.message === "too large" ? "That photo could not be made smaller than 150 KB." : "Please choose a JPG or PNG image."); }
            } }),
            e("div", { className: "cf3-cover" },
              coverImage ? e("img", { src: coverImage, alt: "Cover preview" }) : e("div", { className: "cf3-cover-def", dangerouslySetInnerHTML: { __html: coverFor({ title, id: c.id }) } }),
              e("div", { className: "cf3-cover-a" },
                e("button", { type: "button", className: "cf3-btn ghost", onClick: () => document.getElementById("ccover")?.click() }, coverImage ? "Replace photo" : "Upload photo"),
                coverImage ? e("button", { type: "button", className: "cf3-btn ghost", onClick: () => { setCoverImage(""); setCoverErr(""); } }, "Use default cover") : e("small", null, "Using the default cover"))
            ),
            coverErr ? e("span", { className: "cfv2-err" }, coverErr) : null
          )
        ),
        e("aside", { className: "cf3-side" },
          e("div", { className: "cf3-card" + (blocked ? " bad" : "") },
            e("div", { className: "cf3-card-h" }, e("h4", null, "Setup checklist"), e("span", null, done + "/" + checklist.length)),
            e("div", { className: "cfv2-check-bar" }, e("i", { style: { width: Math.round(done / checklist.length * 100) + "%" } })),
            e("ul", { className: "cf3-ck" }, checklist.map((x) => e("li", { key: x.k, className: x.ok ? "ok" : (x.req ? "req" : "opt") },
              e("span", { className: "cfv2-tick" }, x.ok ? "✓" : ""), e("span", null, x.label), !x.ok ? e("small", null, x.req ? "Required" : "Optional") : null))),
            blocked ? e("p", { className: "cfv2-err" }, "Finish the required items to publish. You can still save as Draft.") : null
          ),
          e("div", { className: "cf3-card cf3-prev" },
            e("div", { className: "cf3-card-h" }, e("h4", null, "Preview"), e("span", null, "as students see it")),
            e("div", { className: "cf3-prev-b" },
              e("div", { className: "cf3-prev-top" }, e("span", { className: "cf3-lvl" }, level), e("span", { className: "cf3-pst st-" + statKey.replace(/\s/g, "") }, (STAT_OPTS.find((o) => o[0] === statKey) || [, status])[1])),
              e("b", null, title || "Untitled course"),
              e("p", null, short || "Short description will appear here."),
              e("ul", null,
                e("li", null, "📅 ", startDate ? "Starts " + fmtD(startDate) : "Start date not set"),
                e("li", null, "🕕 ", (days.length ? days.join(" · ") + " · " : "") + pretty(from) + " – " + pretty(to)),
                e("li", null, "👤 ", trNames.length ? trNames.join(", ") : "Trainer to be announced")
              ),
              e("div", { className: "cf3-price" }, Number(price) > 0 ? Number(price).toLocaleString("en-US") + " " + (currency || "USD") : "Free")
            )
          )
        )
      )
    )
  );
}

let root;
export function unmountCourseFormV2() {
  try { if (root) root.unmount(); } catch (_) {}
  root = null;
}
export function bootCourseFormV2(host, opts = {}) {
  if (!host) return false;
  try {
    unmountCourseFormV2();
    host.replaceChildren();
    root = createRoot(host);
    const close = () => { unmountCourseFormV2(); opts?.onClose?.(); };
    root.render(e(Boundary, null, e(Form, { ...(opts || {}), onClose: close })));
    return true;
  } catch (err) {
    console.error("CourseFormV2 boot", err);
    unmountCourseFormV2();
    return false;
  }
}
