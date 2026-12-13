import { createElement as e, useEffect, useMemo, useState, Component } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import { sortedCountries, detectCountry, flagUrl, digitsOnly, buildPhone, validLocal } from "./phoneCountries.js";
import { db } from "./firebase-config.js?v=auth10";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { courseStatusLabel } from "./courseStatusLabel.js?v=r2";

class Boundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error("AuthPageV2", err); }
  render() {
    if (this.state.err) {
      return e("div", { className: "ap2-formcol" },
        e("p", null, "Could not load the new login page."),);
    }
    return this.props.children;
  }
}

const ico = (d) => e("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "#94A3B8", strokeWidth: 2 }, e("path", { d }));

function BrandMark() {
  return e("a", { className: "ghz-brand", href: "./index.html", "aria-label": "GHz Academy" },
    e("svg", { viewBox: "0 0 40 22", fill: "none", "aria-hidden": "true" },
      e("path", { d: "M2 11c3-8 7-8 10 0s7 8 10 0 7-8 10 0 4 6 6 0", stroke: "#38BDF8", strokeWidth: "2.6", strokeLinecap: "round" })
    ),
    e("span", { className: "ghz" }, "GHz"),
    " ",
    e("span", { className: "acad" }, "Academy")
  );
}
function AuthBanner() {
  return e("div", { className: "ap2-banner" },
    BrandMark(),
    e("a", { className: "ap2-back", href: "./index.html" }, "\u2190 Back to website")
  );
}

const ALERT_ICO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 7.5v5.5M12 16.5h.01"/></svg>';
function alertTitle(msg) {
  const m = String(msg || "").toLowerCase();
  if (/password|credential|not correct|incorrect/.test(m)) return "Couldn't log you in";
  if (/network|connection/.test(m)) return "Connection problem";
  if (/disabled/.test(m)) return "Account disabled";
  if (/too many/.test(m)) return "Too many attempts";
  return "Something went wrong";
}
function alertBox(msg) {
  return e("div", { id: "ap2-alert", className: "ap2-alert ap2-alert-x", role: "alert", key: String(msg) },
    e("span", { className: "ap2-alert-ico", dangerouslySetInnerHTML: { __html: ALERT_ICO } }),
    e("span", { className: "ap2-alert-txt" }, e("strong", null, alertTitle(msg)), e("span", null, msg)));
}
function PhoneField({ iso, local, onIso, onLocal, err }) {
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
    const onDoc = (ev) => { if (!ev.target.closest?.(".ap2-phonewrap")) setOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDoc);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onDoc); };
  }, [open]);
  return e("div", { className: "ap2-field ap2-phonewrap", style: { position: "relative" } },
    e("label", null, "Mobile number"),
    e("div", { className: "ap2-phone" },
      e("button", { type: "button", className: "ap2-cc", "aria-expanded": open, onClick: () => setOpen((v) => !v) },
        e("img", { src: flagUrl(cur.iso), width: 22, height: 16, alt: cur.name + " flag" }),
        e("span", { style: { whiteSpace: "nowrap" } }, cur.dial),
        e("span", null, "▾")
      ),
      e("input", { type: "tel", value: local, inputMode: "tel", autoComplete: "tel-national", placeholder: "71 123 456", onChange: (ev) => onLocal(ev.target.value) })
    ),
    open ? e("div", { className: "ap2-dd ap2-sheet", role: "listbox" },
      e("input", { autoFocus: true, placeholder: "Search country or code", value: q, onChange: (ev) => setQ(ev.target.value) }),
      list.map((c) => e("button", { type: "button", key: c.iso, className: c.iso === iso ? "on" : "", onClick: () => { onIso(c.iso); setOpen(false); } },
        e("img", { src: flagUrl(c.iso), width: 22, height: 16, alt: c.name + " flag" }),
        e("span", { style: { flex: 1 } }, c.name),
        e("span", { style: { color: "#64748B" } }, c.dial)
      ))
    ) : null,
    err ? e("div", { className: "ap2-err" }, err) : null
  );
}

function strength(pw) {
  let n = 0;
  if (pw.length >= 8) n++;
  if (/\d/.test(pw)) n++;
  if (/[A-Za-z]/.test(pw)) n++;
  if (pw.length >= 12 || /[^A-Za-z0-9]/.test(pw)) n++;
  return n;
}

function Field({ label, type, value, onChange, icon, auto, extra, inputMode, autoCapitalize, placeholder, name, id }) {
  return e("div", { className: "ap2-field" },
    e("label", null, label),
    e("div", { className: "ap2-in" },
      icon,
      e("input", {
        type: type || "text",
        value,
        name: name || undefined,
        id: id || undefined,
        autoComplete: auto,
        inputMode: inputMode || undefined,
        autoCapitalize: autoCapitalize || undefined,
        placeholder: placeholder || undefined,
        onChange: (ev) => onChange(ev.target.value)
      }),
      extra
    )
  );
}

function Page({ api }) {
  const params = new URLSearchParams(location.search);
  const courseId = params.get("course") || "";
  const [courseHint, setCourseHint] = useState(null);
  const [tab, setTab] = useState(params.get("tab") === "signup" ? "signup" : "login");
  useEffect(() => {
    if (!courseId) return;
    try { sessionStorage.setItem("ghz-reg-course", courseId); } catch {}
    getDoc(doc(db, "courses", courseId)).then((snap) => {
      if (snap.exists()) setCourseHint({ id: courseId, title: snap.data().title || "this course", status: snap.data().status || "Open" });
    }).catch(() => setCourseHint({ id: courseId, title: "this course", status: "Open" }));
  }, [courseId]);
  const [lemail, setLemail] = useState(() => { try { return localStorage.getItem("ghz-login-email") || ""; } catch { return ""; } });
  const [remember, setRemember] = useState(() => { try { return localStorage.getItem("ghz-login-remember") !== "0"; } catch { return true; } });
  const [lpw, setLpw] = useState("");
  const [showL, setShowL] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [iso, setIso] = useState("LB");
  const [local, setLocal] = useState("");
  const [pw, setPw] = useState("");
  const [showS, setShowS] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [code, setCode] = useState("");
  const [ok, setOk] = useState("");
  const [verify, setVerify] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetSent, setResetSent] = useState(false);
  const [wait, setWait] = useState(0);
  const phoneErr = local && !validLocal(local) ? "Enter 6 to 15 digits." : (!local && tab === "signup" ? "Mobile number is required." : "");
  const st = strength(pw);
  const valid = firstName.trim() && lastName.trim() && email.includes("@") && validLocal(local) && pw.length >= 8 && /\d/.test(pw) && /[A-Za-z]/.test(pw) && agree;
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const phonePack = () => buildPhone(iso, local);

  const onLogin = async (ev) => {
    ev.preventDefault();
    setErr(""); setCode(""); setOk(""); setBusy(true);
    // Save the email BEFORE logging in: a successful login leaves this page straight away.
    try {
      if (remember) { localStorage.setItem("ghz-login-email", lemail.trim()); localStorage.setItem("ghz-login-remember", "1"); }
      else { localStorage.removeItem("ghz-login-email"); localStorage.setItem("ghz-login-remember", "0"); }
    } catch {}
    const r = await api.login(lemail.trim(), lpw, remember);
    setBusy(false);
    if (!r.ok) { setErr(r.message); setCode(r.code || ""); requestAnimationFrame(() => document.getElementById("ap2-alert")?.scrollIntoView({ block: "center", behavior: "smooth" })); }
  };
  const onSignup = async (ev) => {
    ev.preventDefault();
    if (!valid) return;
    setErr(""); setCode(""); setBusy(true);
    const fn = firstName.trim().replace(/\s+/g, " "), ln = lastName.trim().replace(/\s+/g, " ");
    const r = await api.signup({ name: fn + " " + ln, firstName: fn, lastName: ln, email: email.trim(), password: pw, ...phonePack() });
    setBusy(false);
    if (!r.ok) { setErr(r.message); setCode(r.code || ""); requestAnimationFrame(() => document.getElementById("ap2-alert")?.scrollIntoView({ block: "center", behavior: "smooth" })); return; }
    setVerify(true);
  };
  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim());
  const resetFriendly = (c) => {
    if (c === "auth/invalid-email") return "Enter a valid email";
    if (c === "auth/too-many-requests") return "Too many attempts, try again in a few minutes";
    if (c === "auth/network-request-failed") return "Check your connection";
    return "Could not send the reset link. Try again.";
  };
  const openReset = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    setErr(""); setCode(""); setOk("");
    setResetEmail(lemail.trim());
    setResetSent(false);
    setResetOpen(true);
  };
  const sendReset = async () => {
    const em = resetEmail.trim();
    setErr(""); setCode(""); setOk("");
    if (!emailOk(em)) {
      setErr("Enter a valid email");
      setCode("auth/invalid-email");
      return;
    }
    setBusy(true);
    const r = await api.forgot(em);
    setBusy(false);
    const c = r.code || "";
    if (r.ok || c === "auth/user-not-found" || c === "auth/invalid-login-credentials") {
      setResetSent(true);
      setWait(30);
      setOk("If an account exists for this email, we sent a reset link. Check your inbox and spam folder.");
      return;
    }
    setErr(resetFriendly(c));
    setCode(c);
  };

  const art = e("aside", { className: "ap2-art" },
    e("div", { className: "ap2-glow" }),
    e("svg", { className: "ap2-wave", viewBox: "0 0 800 120", preserveAspectRatio: "none" },
      e("path", { d: "M0 60c80-40 160 40 240 0s160-40 240 0 160 40 240 0 80-20 80-20" })
    ),
    e("div", { className: "ap2-artbrand" }, BrandMark()),
    e("div", { className: "ap2-artcopy" },
      e("div", { className: "ap2-kicker" }, "Telecom engineering training academy"),
      e("h1", { className: "ap2-h" }, "Learn wireless, from ", e("span", null, "LTE to 6G")),
      e("ul", { className: "ap2-ben" },
        ["Live online sessions", "Hands-on labs and real scenarios", "Verifiable certificate"].map((t) => e("li", { key: t }, e("span", { className: "ap2-ck" }, "✓"), t))
      )
    )
  );
  const formWrap = (card) => e("div", { className: "ap2-formcol" },
    e("a", { className: "ap2-back ap2-back-desk", href: "./index.html" }, "\u2190 Back to website"),
    card
  );

  if (resetOpen) {
    return e("div", { className: "ap2" }, AuthBanner(), art, formWrap(
        e("div", { className: "ap2-card", role: "dialog", "aria-labelledby": "ap2-reset-title" },
          e("h2", { id: "ap2-reset-title", className: "ap2-title" }, "Reset your password"),
          e("p", { className: "ap2-sub" }, "We will email a link to choose a new password."),
          e(Field, { label: "Email", type: "email", value: resetEmail, onChange: setResetEmail, auto: "email", icon: ico("M4 6h16v12H4z M4 6l8 7 8-7") }),
          resetSent ? e("p", { className: "ap2-okline", role: "status" }, "If an account exists for this email, we sent a reset link. Check your inbox and spam folder.") : null,
          e("button", {
            type: "button",
            className: "ap2-btn",
            disabled: busy || (resetSent && wait > 0),
            onClick: sendReset
          }, busy ? "Sending…" : (resetSent ? (wait > 0 ? ("Resend (" + wait + "s)") : "Resend") : "Send reset link")),
          err ? e("p", { className: "ap2-err", role: "alert" }, err) : null,
          code ? e("p", { className: "ap2-code" }, code) : null,
          e("button", { type: "button", className: "ap2-classic", onClick: () => { setResetOpen(false); setResetSent(false); setErr(""); setCode(""); setOk(""); setTab("login"); } }, "Back to log in")
        )
      ));
  }

  if (verify) {
    return e("div", { className: "ap2" }, AuthBanner(), art, formWrap(
        e("div", { className: "ap2-card ap2-ok ap2-verify" },
          e("div", { className: "ap2-vicon", "aria-hidden": "true" },
            e("svg", { width: 34, height: 34, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" },
              e("rect", { x: 3, y: 5, width: 18, height: 14, rx: 2.5 }), e("path", { d: "M3.5 7l8.5 6 8.5-6" })),
            e("span", { className: "ap2-vbadge" }, "✓")),
          e("h2", null, "Check your inbox"),
          e("p", { className: "ap2-vlead" }, "We sent a verification link to"),
          e("p", { className: "ap2-vmail" }, email || lemail),
          e("p", { className: "ap2-vhelp" }, "Open the email, tap the link, then come back here. ", e("strong", { className: "ap2-vspam" }, "If you can't find it, check your spam or junk folder.")),
          err ? alertBox(err) : null,
          e("button", { type: "button", className: "ap2-btn", disabled: busy, onClick: async () => {
            setErr(""); setBusy(true);
            const r = await (api.continueVerified ? api.continueVerified() : api.resend());
            setBusy(false);
            if (r && !r.ok) { setErr(r.message || "Please verify your email, then try again."); }
          } }, busy ? "Checking…" : "I verified, continue"),
          e("button", { type: "button", className: "ap2-btn-ghost", disabled: wait > 0 || busy, onClick: async () => {
            setErr(""); setWait(30);
            const r = await api.resend();
            if (!r.ok) { setErr(r.message); setCode(r.code || ""); }
          } }, wait > 0 ? ("Resend email in " + wait + "s") : "Resend email"),
          e("p", { className: "ap2-vwrong" }, "Wrong address? ", e("button", { type: "button", onClick: () => { setErr(""); setCode(""); setVerify(false); setTab("signup"); } }, "Start again"))
        )
      ));
  }

  return e("div", { className: "ap2" }, AuthBanner(), art, formWrap(
      e("div", { className: "ap2-card" },
        params.get("welcome") === "trainer" ? e("p", { className: "ap2-sub" }, "Welcome to GHz Academy! Your password is set. Log in to access your trainer portal.") : null,
        e("div", { className: "ap2-tabs" },
          e("div", { className: "ap2-slide" + (tab === "signup" ? " signup" : "") }),
          e("button", { type: "button", className: tab === "login" ? "on" : "", onClick: () => setTab("login") }, "Log in"),
          e("button", { type: "button", className: tab === "signup" ? "on" : "", onClick: () => setTab("signup") }, "Create account")
        ),
        courseHint ? e("p", { className: "ap2-sub", style: { marginBottom: 10 } }, "Create your account to register for ", e("strong", null, courseHint.title), " ", e("span", { className: "pc1-badge " + (courseHint.status === "Open" ? "open" : courseHint.status === "Coming soon" ? "soon" : "closed"), style: { display: "inline-flex", fontSize: 11, padding: "2px 8px", borderRadius: 999, background: "#dcfce7", color: "#166534" } }, courseStatusLabel(courseHint.status || "Open"))) : null,
        tab === "signup" ? e("div", null, e("h2", { className: "ap2-title" }, "Create your account"), e("p", { className: "ap2-sub" }, "Join GHz Academy in a minute")) : e("div", null, e("h2", { className: "ap2-title" }, "Welcome back"), e("p", { className: "ap2-sub" }, "Log in to your GHz Academy account")),
        tab === "login" ? e("form", { onSubmit: onLogin, method: "post", autoComplete: "on" },
          e(Field, { label: "Email", type: "email", name: "email", id: "login-email", value: lemail, onChange: setLemail, auto: "username", placeholder: "you@example.com", inputMode: "email", autoCapitalize: "none", icon: ico("M4 6h16v12H4z M4 6l8 7 8-7") }),
          e(Field, { label: "Password", type: showL ? "text" : "password", name: "password", id: "login-password", value: lpw, onChange: setLpw, auto: "current-password", placeholder: "Your password", icon: ico("M12 17a2 2 0 100-4 2 2 0 000 4z M6 10V8a6 6 0 1112 0v2"), extra: e("button", { type: "button", className: "ap2-eye", onClick: () => setShowL((v) => !v) }, showL ? "Hide" : "Show") }),
          e("label", { className: "ap2-remember", style: { display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#475569", margin: "2px 0 8px", cursor: "pointer" } },
            e("input", { type: "checkbox", checked: remember, onChange: (ev) => setRemember(ev.target.checked), style: { width: 16, height: 16, margin: 0 } }), "Remember my email on this device"),
          e("button", { type: "button", className: "ap2-forgot", onClick: openReset }, "Forgot password?"),
          err ? alertBox(err) : null,
          e("button", { className: "ap2-btn", type: "submit", disabled: busy }, busy ? e("span", { className: "ap2-spin" }, "Logging in…") : "Log in"),
          e("p", { className: "ap2-switch" }, "New to GHz Academy? ", e("button", { type: "button", onClick: () => { setErr(""); setTab("signup"); } }, "Create an account"))
        ) : e("form", { onSubmit: onSignup },
          e("div", { className: "ap2-row2" },
            e(Field, { label: "First name", type: "text", value: firstName, onChange: setFirstName, auto: "given-name", placeholder: "e.g. Rami", icon: ico("M12 12a4 4 0 100-8 4 4 0 000 8z M4 20a8 8 0 0116 0") }),
            e(Field, { label: "Last name", type: "text", value: lastName, onChange: setLastName, auto: "family-name", placeholder: "e.g. Khoury", icon: ico("M12 12a4 4 0 100-8 4 4 0 000 8z M4 20a8 8 0 0116 0") })
          ),
          e(Field, { label: "Email", type: "email", value: email, onChange: setEmail, auto: "email", inputMode: "email", autoCapitalize: "none", placeholder: "you@example.com", icon: ico("M4 6h16v12H4z M4 6l8 7 8-7") }),
          e(PhoneField, { iso, local, onIso: setIso, onLocal: setLocal, err: local || busy ? phoneErr : "" }),
          e("div", { className: "ap2-field" },
            e("label", null, "Password"),
            e("div", { className: "ap2-in" },
              ico("M12 17a2 2 0 100-4 2 2 0 000 4z M6 10V8a6 6 0 1112 0v2"),
              e("input", { type: showS ? "text" : "password", value: pw, autoComplete: "new-password", placeholder: "At least 8 characters", onChange: (ev) => setPw(ev.target.value) }),
              e("button", { type: "button", className: "ap2-eye", onClick: () => setShowS((v) => !v) }, showS ? "Hide" : "Show")
            ),
            e("div", { className: "ap2-pwbar", "aria-hidden": "true" }, e("i", { className: "lv" + (pw ? Math.max(st, 1) : 0), style: { width: (pw ? Math.max(st, 1) * 25 : 0) + "%" } })),
            e("p", { className: "ap2-pwhint lv" + (pw ? Math.max(st, 1) : 0), "aria-live": "polite" }, (() => {
              if (!pw) return "Use 8+ characters with a letter and a number.";
              const miss = [];
              if (pw.length < 8) miss.push("8+ characters");
              if (!/[A-Za-z]/.test(pw)) miss.push("a letter");
              if (!/\d/.test(pw)) miss.push("a number");
              if (miss.length) return "Still needed: " + miss.join(", ") + ".";
              return st >= 4 ? "Strong password. Nice." : "Good. A longer password or a symbol makes it stronger.";
            })())
          ),
          e("label", { className: "ap2-agree" },
            e("input", { type: "checkbox", checked: agree, onChange: (ev) => setAgree(ev.target.checked) }),
            e("span", null, "I agree to the ", e("a", { href: "./terms/", target: "_blank", rel: "noopener noreferrer" }, "Terms & Conditions"), " and ", e("a", { href: "./privacy/", target: "_blank", rel: "noopener noreferrer" }, "Privacy Policy"))
          ),
          err ? alertBox(err) : null,
          e("button", { className: "ap2-btn", type: "submit", disabled: !valid || busy }, busy ? e("span", { className: "ap2-spin" }, "Creating account…") : "Create student account"),
          e("p", { className: "ap2-note" }, "We will email you a verification link to confirm your address."),
          e("p", { className: "ap2-switch" }, "Already have an account? ", e("button", { type: "button", onClick: () => { setErr(""); setCode(""); setTab("login"); } }, "Log in"))
        )
      )
    )
  );
}

let root;
export function renderAuthPageV2(host, api) {
  if (!host) return false;
  try {
    if (!root) root = createRoot(host);
    root.render(e(Boundary, { onClassic: api.onClassic }, e(Page, { api })));
    return true;
  } catch (err) {
    console.error("AuthPageV2", err);
    return false;
  }
}
