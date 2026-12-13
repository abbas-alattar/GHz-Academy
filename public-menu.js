// Phone menu for the inner public pages (Courses, course details, Verify).
(function () {
  const btn = document.getElementById("menuBtn");
  const menu = document.getElementById("navLinks");
  if (!btn || !menu) return;
  const phone = () => window.matchMedia("(max-width: 767px)").matches;
  const icoOpen = btn.innerHTML;
  const icoClose = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  btn.setAttribute("aria-controls", "navLinks");
  btn.setAttribute("aria-expanded", "false");
  function setOpen(open) {
    menu.classList.toggle("show", open);
    document.body.classList.toggle("land-menu-open", open && phone());
    btn.innerHTML = open && phone() ? icoClose : icoOpen;
    btn.setAttribute("aria-expanded", open ? "true" : "false");
  }
  btn.addEventListener("click", () => setOpen(!menu.classList.contains("show")));
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && menu.classList.contains("show")) { setOpen(false); btn.focus(); } });
  window.addEventListener("resize", () => { if (menu.classList.contains("show") && !phone()) setOpen(false); });
  // Desktop hover highlight (same pill as the landing page), resting on the current page's link.
  const pill = document.getElementById("navPill");
  if (pill) {
    const items = [...menu.querySelectorAll("li:not(.land-m-auth) a")];
    const place = (el) => {
      if (!el || window.matchMedia("(max-width: 900px)").matches) return;
      const w = menu.getBoundingClientRect(), r = el.getBoundingClientRect();
      pill.style.width = r.width + "px";
      pill.style.transform = "translateX(" + (r.left - w.left) + "px)";
    };
    const rest = () => place(items.find((a) => a.classList.contains("on")));
    items.forEach((a) => { a.addEventListener("mouseenter", () => place(a)); a.addEventListener("focus", () => place(a)); });
    menu.addEventListener("mouseleave", rest);
    window.addEventListener("resize", rest);
    window.addEventListener("load", rest);
    rest();
  }
})();
