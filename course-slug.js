// Course links follow the course name. The database id never changes; the slug does.
export function slugify(t) {
  return String(t || "").trim().toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
export function courseKey(c) { return String((c && (c.slug || c.id)) || ""); }
export function courseHref(c) { return "./course.html?id=" + encodeURIComponent(courseKey(c)); }
// True when `slug` is what the course title would produce (optionally with a -2, -3 ... suffix).
export function slugMatchesTitle(slug, title) {
  const b = slugify(title);
  if (!b) return true;
  return slug === b || new RegExp("^" + b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "-\\d+$").test(slug || "");
}
