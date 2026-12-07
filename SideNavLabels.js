(function () {
  var map = { dash: "Learn", homework: "Track", announcements: "More" };
  function run() {
    document.querySelectorAll(".side nav[data-student-nav]").forEach(function (nav) {
      if (nav.querySelector(".side-lab")) return;
      Object.keys(map).forEach(function (k) {
        var a = nav.querySelector('a[data-view="' + k + '"]');
        if (!a) return;
        var d = document.createElement("div");
        d.className = "side-lab"; d.setAttribute("aria-hidden", "true"); d.textContent = map[k];
        nav.insertBefore(d, a);
      });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
})();
