import { createElement as e, useEffect, useMemo, useState, Component, useRef } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import { sortedCountries, detectCountry, flagUrl, buildPhone } from "./phoneCountries.js";
import { courseStatusLabel, statusChipShort } from "./courseStatusLabel.js?v=r2";

function showSecErr(host, err, retry) {
  if (!host) return;
  const msg = String((err && (err.message || err.code)) || err || "error");
  host.innerHTML = '<div style="margin:16px;padding:16px;background:#fff;border:1px solid #E5EAF1;border-radius:14px;max-width:480px;font-family:system-ui,sans-serif"><p style="margin:0 0 8px;font-weight:650">This section could not load</p><p style="margin:0 0 12px;color:#64748B;font-size:14px"></p><button type="button" style="height:36px;padding:0 14px;border:0;border-radius:10px;background:#2563EB;color:#fff;font-weight:600;cursor:pointer">Retry</button></div>';
  const p = host.querySelector("p:nth-of-type(2)");
  if (p) p.textContent = msg;
  const b = host.querySelector("button");
  if (b) b.onclick = () => { try { retry(); } catch (e2) { showSecErr(host, e2, retry); } };
}

class Boundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error("TrainerFormV2", err); }
  render() {
    if (this.state.err) {
      return e("div", { className: "tfv2-dim" },
        e("div", { className: "tfv2", style: { padding: 24 } },
          e("p", null, "Form could not load"),)
      );
    }
    return this.props.children;
  }
}

const SPECS = ["Wireless Communications", "RAN Planning", "Core Network", "Antenna Design", "Fiber Optics", "RF Engineering", "5G", "6G"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ico(d) {
  return e("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "#94A3B8", strokeWidth: "2" }, e("path", { d }));
}
function stClass(s) {
  if (s === "Open") return "open";
  if (s === "Coming soon") return "soon";
  return "gray";
}
function trainerNote(c, users, selfId) {
  const ids = (c.trainerIds || []).filter((id) => id && id !== selfId);
  if (!ids.length) return "";
  const names = ids.map((id) => (users.find((u) => u.id === id || u.uid === id) || {}).name).filter(Boolean);
  return names.length ? "Trainer: " + names.join(", ") : "";
}

function PhoneField({ iso, local, onIso, onLocal }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const all = sortedCountries();
    const s = q.trim().toLowerCase();
    if (!s) return all;
    return all.filter((c) => c.name.toLowerCase().includes(s) || c.dial.includes(s) || c.iso.toLowerCase().includes(s));
  }, [q]);
  const cur = sortedCountries().find((c) => c.iso === iso) || sortedCountries()[0];
  useEffect(() => {
    if (!open) return;
    const onKey = (ev) => { if (ev.key === "Escape") setOpen(false); };
    const onDoc = (ev) => { if (!ev.target.closest?.(".tfv2-ph")) setOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDoc);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onDoc); };
  }, [open]);
  return e("div", { className: "tfv2-ph", style: { position: "relative" } },
    e("label", null, "Phone number",
      e("div", { className: "tfv2-phone" },
        e("button", { type: "button", className: "tfv2-cc", "aria-expanded": open, onClick: () => setOpen((v) => !v) },
          e("img", { src: flagUrl(cur.iso), width: 22, height: 16, alt: cur.name + " flag" }),
          e("span", null, cur.dial)
        ),
        e("input", { value: local, inputMode: "tel", placeholder: "Optional", "aria-label": "Phone number", onChange: (ev) => onLocal(ev.target.value) })
      )
    ),
    open ? e("div", { className: "tfv2-dd", role: "listbox" },
      e("input", { autoFocus: true, placeholder: "Search country or code", value: q, onChange: (ev) => setQ(ev.target.value) }),
      list.map((c) => e("button", { type: "button", key: c.iso, onClick: () => { onIso(c.iso); setOpen(false); } },
        e("img", { src: flagUrl(c.iso), width: 22, height: 16, alt: c.name + " flag" }),
        e("span", { style: { flex: 1 } }, c.name),
        e("span", { style: { color: "#64748B" } }, c.dial)
      ))
    ) : null
  );
}

function Form(props) {
  const { trainer = {}, courses = [], users = [], onClose, onSave, welcome } = props;
  const edit = Boolean(trainer.id);
  const first = useRef(null);
  const [name, setName] = useState(trainer.name || "");
  const [email, setEmail] = useState(trainer.email || "");
  const [specialty, setSpecialty] = useState(trainer.specialty || "");
  const [iso, setIso] = useState(trainer.phoneCountry || detectCountry().iso);
  const [local, setLocal] = useState(trainer.phone ? String(trainer.phone).replace(/^\+\d+/, "") : "");
  const [bio, setBio] = useState(trainer.bio || "");
  const [assigned, setAssigned] = useState(() => courses.filter((c) => (c.trainerIds || []).includes(trainer.id)).map((c) => c.id));
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const [errs, setErrs] = useState({});
  const [fail, setFail] = useState("");
  const [ok, setOk] = useState(null);

  useEffect(() => {
    const onKey = (ev) => { if (ev.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    first.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const emailTaken = useMemo(() => {
    const em = email.trim().toLowerCase();
    if (!em || edit) return false;
    return users.some((u) => String(u.email || "").toLowerCase() === em);
  }, [email, users, edit]);

  const validName = name.trim().length >= 2;
  const validEmail = EMAIL_RE.test(email.trim());
  const canSave = validName && validEmail && !emailTaken && !saving;

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return courses.filter((c) => !s || String(c.title || "").toLowerCase().includes(s));
  }, [courses, q]);

  const toggle = (id) => setAssigned((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  const submit = async () => {
    const nextErr = {};
    if (!validName) nextErr.name = "Enter at least 2 characters";
    if (!validEmail) nextErr.email = "Enter a valid email";
    if (emailTaken) nextErr.email = "This email is already registered";
    setErrs(nextErr);
    if (Object.keys(nextErr).length) return;
    setSaving(true);
    setFail("");
    const phone = buildPhone(iso, local);
    const res = await onSave({
      trainer,
      name: name.trim(),
      email: email.trim(),
      specialty: specialty.trim(),
      bio: bio.trim().slice(0, 300),
      assigned,
      phone: phone.phone || "",
      phoneCountry: phone.phoneCountry || iso,
      phoneDial: phone.phoneDial || ""
    });
    setSaving(false);
    if (res?.ok === false) {
      if (res.duplicate) setErrs({ email: "This email is already registered" });
      setFail(res.error || "");
      return;
    }
    if (!edit && res?.welcome) setOk(res);
    else onClose();
  };

  if (ok) {
    return e("div", { className: "tfv2-dim", onClick: onClose },
      e("div", { className: "tfv2", onClick: (ev) => ev.stopPropagation() },
        e("div", { className: "tfv2-h" },
          e("div", null, e("h2", null, "Trainer created"), e("p", null, ok.name)),
          e("button", { type: "button", className: "tfv2-x", "aria-label": "Close", onClick: onClose }, "×")
        ),
        e("div", { className: "tfv2-b" },
          e("div", { className: "tfv2-ok" },
            e("div", { className: "tfv2-ok-ic", "aria-hidden": "true" }, "✓"),
            e("strong", null, ok.name),
            e("span", null, ok.email),
            e("pre", null, ok.welcome),
            e("button", { type: "button", className: "tfv2-save", onClick: async () => { try { await navigator.clipboard.writeText(ok.welcome); } catch (_) {} } }, "Copy welcome message"),
            e("button", { type: "button", className: "tfv2-can", onClick: onClose }, "Done")
          )
        )
      )
    );
  }

  const ini = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
  const hueBg = (n) => { let h = 0; String(n || "").split("").forEach((ch) => { h = (h * 17 + ch.charCodeAt(0)) % 360; }); return `linear-gradient(135deg,hsl(${h},62%,42%),hsl(${(h + 40) % 360},70%,56%))`; };
  const go = (id) => document.getElementById("tf3-" + id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const done = { profile: validName && validEmail && !emailTaken, about: !!bio.trim() || !!specialty.trim(), courses: assigned.length > 0 };
  const NAV = [["profile", "Profile"], ["about", "Specialty & bio"], ["courses", "Courses"]];
  const assignedCourses = courses.filter((c) => assigned.includes(c.id));
  const liveN = assignedCourses.filter((c) => c.status === "Open" || c.status === "Coming soon" || c.status === "Closed").length;
  const sec = (id, ttl, hint, ...kids) => e("section", { className: "cf3-sec", id: "tf3-" + id, key: id }, e("div", { className: "cf3-sec-h" }, e("h3", null, ttl), hint ? e("p", null, hint) : null), ...kids);
  const phoneShown = (() => { const p = buildPhone(iso, local); return p.phone || ""; })();

  return e("div", { className: "cfv2-dim cf3-dim tf3-dim" },
    e("div", { className: "cfv2 cf3 tf3", role: "dialog", "aria-labelledby": "tfv2t", onClick: (ev) => ev.stopPropagation() },
      e("header", { className: "cf3-h" },
        e("div", { className: "cf3-h-t" }, e("small", null, edit ? "Edit trainer" : "New trainer"), e("h2", { id: "tfv2t" }, name.trim() || (edit ? "Trainer" : "Add a trainer"))),
        e("div", { className: "cf3-h-acts" },
          fail ? e("span", { className: "cfv2-err cf3-herr" }, fail) : null,
          e("button", { type: "button", className: "cf3-btn ghost", onClick: onClose, disabled: saving }, "Cancel"),
          e("button", { type: "button", className: "cf3-btn pri", disabled: !canSave, onClick: submit }, saving ? (edit ? "Saving…" : "Creating…") : (edit ? "Save changes" : "Create trainer")),
          e("button", { type: "button", className: "cfv2-x cf3-x", "aria-label": "Close", onClick: onClose }, "×")
        )
      ),
      e("div", { className: "cf3-body" },
        e("nav", { className: "cf3-nav", "aria-label": "Sections" }, NAV.map(([id, lab]) => e("button", { type: "button", key: id, onClick: () => go(id) }, e("span", { className: "cf3-dot" + (done[id] ? " ok" : "") }, done[id] ? "✓" : ""), lab))),
        e("div", { className: "cf3-main cfv2-b" },
          sec("profile", "Profile", edit ? "The trainer signs in with this email." : "We'll email them a link to set their password.",
            e("div", { className: "cf3-grid2" },
              e("label", null, "Full name", e("input", { ref: first, value: name, placeholder: "e.g. Hadi Othman", onChange: (ev) => setName(ev.target.value) }), errs.name ? e("span", { className: "cfv2-err" }, errs.name) : null),
              e("label", null, "Email", e("input", { type: "email", value: email, disabled: edit, readOnly: edit, placeholder: "name@example.com", onChange: (ev) => setEmail(ev.target.value) }),
                errs.email ? e("span", { className: "cfv2-err" }, errs.email) : (edit ? e("span", { className: "cfv2-help" }, "Email can't be changed here") : (emailTaken ? e("span", { className: "cfv2-err" }, "This email is already registered") : null)))
            ),
            e("div", { className: "tf3-phone" }, e(PhoneField, { iso, local, onIso: setIso, onLocal: setLocal }))
          ),
          sec("about", "Specialty & bio", "Shown to students on course pages.",
            e("label", null, "Specialty", e("input", { value: specialty, list: "tfv2spec", placeholder: "e.g. RAN Planning", onChange: (ev) => setSpecialty(ev.target.value) }), e("datalist", { id: "tfv2spec" }, SPECS.map((x) => e("option", { key: x, value: x })))),
            e("div", { className: "tf3-specs" }, SPECS.map((x) => e("button", { type: "button", key: x, className: specialty === x ? "on" : "", onClick: () => setSpecialty(x) }, x))),
            e("label", null, "Short bio", e("textarea", { value: bio, maxLength: 300, placeholder: "Experience, background and what they teach…", onChange: (ev) => setBio(ev.target.value.slice(0, 300)) }), e("span", { className: "cfv2-help" }, bio.length + " / 300"))
          ),
          sec("courses", "Courses", "Pick the courses this trainer teaches. They will see them in their portal.",
            e("div", { className: "tf3-ctools" },
              e("label", { className: "tf3-csearch" }, e("svg", { viewBox: "0 0 24 24", width: 16, height: 16, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", "aria-hidden": "true" }, e("circle", { cx: 11, cy: 11, r: 7 }), e("path", { d: "m20 20-3.5-3.5" })), e("input", { placeholder: "Search courses", "aria-label": "Search courses", value: q, onChange: (ev) => setQ(ev.target.value) })),
              e("span", { className: "tf3-ccount" }, assigned.length + " selected"),
              assigned.length ? e("button", { type: "button", className: "cf3-btn ghost sm", onClick: () => setAssigned([]) }, "Clear") : null
            ),
            e("div", { className: "tf3-clist" },
              filtered.length ? [...filtered].sort((x, y) => (assigned.includes(y.id) - assigned.includes(x.id)) || String(x.title || "").localeCompare(String(y.title || ""))).map((c) => {
                const on = assigned.includes(c.id);
                const note = trainerNote(c, users, trainer.id);
                return e("button", { type: "button", key: c.id, className: "tf3-co" + (on ? " on" : ""), "aria-pressed": on, onClick: () => toggle(c.id) },
                  e("span", { className: "cf3-chk" }, on ? "✓" : ""),
                  e("span", { className: "tf3-co-t" }, e("b", null, c.title || c.id), e("small", null, [c.level, note].filter(Boolean).join(" · ") || "No other trainer")),
                  e("span", { className: "tf3-st " + stClass(c.status) }, statusChipShort(c)));
              }) : e("p", { className: "cfv2-help", style: { padding: 12 } }, "No courses match")
            )
          )
        ),
        e("aside", { className: "cf3-side" },
          e("div", { className: "cf3-card tf3-prev" },
            e("div", { className: "cf3-card-h" }, e("h4", null, "Preview"), e("span", null, "trainer card")),
            e("div", { className: "tf3-pcard" },
              e("span", { className: "tf3-pav", style: { background: hueBg(name) } }, ini(name)),
              e("b", null, name.trim() || "Trainer name"),
              e("span", { className: "tf3-pspec" }, specialty.trim() || "Specialty"),
              e("p", null, bio.trim() || "A short bio will appear here.")
            ),
            e("ul", { className: "tf3-pinfo" },
              e("li", null, e("span", null, "Email"), e("b", null, email.trim() || "—")),
              e("li", null, e("span", null, "Phone"), e("b", null, phoneShown || "—")),
              e("li", null, e("span", null, "Courses"), e("b", null, assigned.length + (liveN ? " (" + liveN + " live)" : "")))
            )
          ),
          !edit ? e("div", { className: "cf3-card" }, e("h4", { style: { margin: "0 0 6px", font: "700 15px 'Space Grotesk',sans-serif", color: "#0F2747" } }, "What happens next"), e("p", { className: "cfv2-help", style: { margin: 0, lineHeight: 1.5 } }, "We create their account and send a password setup email. You'll also get a welcome message you can copy and send on WhatsApp.")) : null
        )
      )
    )
  );
}

let root;
export function unmountTrainerFormV2() {
  try { if (root) root.unmount(); } catch (_) {}
  root = null;
}
export function bootTrainerFormV2(host, opts = {}) {
  if (!host) return false;
  try {
    unmountTrainerFormV2();
    host.replaceChildren();
    root = createRoot(host);
    const close = () => { unmountTrainerFormV2(); opts?.onClose?.(); };
    root.render(e(Boundary, null, e(Form, { ...(opts || {}), onClose: close })));
    return true;
  } catch (err) {
    console.error("TrainerFormV2 boot", err);
    unmountTrainerFormV2();
    return false;
  }
}
