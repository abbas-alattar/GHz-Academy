import { friendlyError } from "./friendlyError.js?v=r2";
import { bootUniDash } from "./student-uni-dash.js";
import { bootDashboardV3 } from "./DashboardV3.js?v=stu11-r3";

export function bootStudentDash() {
  const host = document.getElementById("studentDashRoot");
  if (!host) return;
  const classic = () => {
    try { bootUniDash(); } catch (e) {
      host.innerHTML = `<p class="banner">Dashboard could not load<br>${friendlyError(e)}</p>`;
    }
  };
  try {
    const ok = bootDashboardV3(host, classic);
    if (!ok) classic();
  } catch (_) {
    classic();
  }
}
