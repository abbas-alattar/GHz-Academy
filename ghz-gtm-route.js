// Sends a page_view to GTM's dataLayer whenever the portal changes view
// (admin / student / trainer use hash routes + history.pushState).
(function () {
  var last = "";
  function send() {
    var path = location.pathname + location.search + location.hash;
    if (path === last) return;
    last = path;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: "page_view",
      page_path: path,
      page_location: location.href,
      page_title: document.title,
    });
  }
  window.addEventListener("hashchange", send);
  window.addEventListener("popstate", send);
  ["pushState", "replaceState"].forEach(function (k) {
    var orig = history[k];
    history[k] = function () {
      var r = orig.apply(this, arguments);
      setTimeout(send, 0);
      return r;
    };
  });
  // initial load is covered by the GTM snippet; record it once the page is ready
  if (document.readyState === "complete") send();
  else window.addEventListener("load", send);
})();
