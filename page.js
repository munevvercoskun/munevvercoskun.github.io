// The page itself: project panels, the demo drawer, and where you are in the story.
const PAGE = { S: 0, active: -1 };
{
  const $ = id => document.getElementById(id), root = document.documentElement, N = PROJECTS.length;
  $("projects").append(...PROJECTS.map((p, i) => {
    const acts = el("div", { className: "acts" });
    if (p.demo) acts.append(button(p.action || "Try it", () => PAGE.openDemo(i)));
    if (p.link) acts.append(el("a", { href: p.link[1], textContent: p.link[0] }));
    return el("section", { className: "proj", id: p.id }, el("div", { className: "stick" }, el("div", { className: "panel" },
      el("h2", { textContent: p.title }), el("p", { className: "lead", textContent: p.lead }), el("ul", {}, ...p.points.map(t => el("li", { textContent: t }))),
      el("p", { className: "facts", textContent: p.facts }), acts)));
  }));
  $("rail").append(...PROJECTS.map(p => el("a", { href: "#" + p.id }, el("span", { textContent: p.title }))));

  const linkedin = el("a", { href: "https://www.linkedin.com/in/munevver-coskun-9b6836251/", textContent: EMAIL ? "LinkedIn" : "Message me on LinkedIn", className: EMAIL ? "" : "main" });
  const links = el("p", { className: "links" });
  if (EMAIL) {
    $("reach").append(el("p", {}, el("a", { className: "mail", href: "mailto:" + EMAIL, textContent: EMAIL })));
    const b = button("Copy email", async () => { try { await navigator.clipboard.writeText(EMAIL); b.textContent = "Copied"; } catch { b.textContent = "Select the address above"; } setTimeout(() => b.textContent = "Copy email", 2200); }, { className: "main" });
    links.append(b);
  }
  links.append(linkedin, el("a", { href: "https://github.com/munevvercoskun", textContent: "GitHub" })); $("reach").append(links);

  const drawer = $("try");
  PAGE.openDemo = i => { const p = PROJECTS[i]; if (!p?.demo || drawer.open) return; $("demo").replaceChildren(); DEMOS[p.demo]($("demo")); drawer.showModal(); drawer.scrollTop = 0; };
  $("shut").onclick = () => drawer.close();
  drawer.onclick = e => { if (e.target === drawer && e.clientX < drawer.getBoundingClientRect().left) drawer.close(); };

  // S is the story position: 0 name, 1 broken stone, 2 to 9 projects, 10 experience and resume, 11 whole again.
  // Experience: one line per role, all on the same years.
  const work = $("experience"), roles = [...work.querySelectorAll("article")], FROM = 2019, SPAN = 8, pct = y => (y - FROM) / SPAN * 100 + "%";
  const row = (name, d, onclick) => {
    const end = +(d.fade || d.to), bar = el("b", { className: d.fade ? "soft" : "" }), r = el("button", { type: "button", onclick, className: "main" in d ? "long" : end - d.from < .2 ? "dot" : "" }, el("span", { textContent: name }), el("i", {}, bar));
    bar.style.cssText = `--a:${pct(+d.from)};--b:${(end - d.from) / SPAN * 100}%;--solid:${d.fade ? (d.to - d.from) / (end - d.from) * 100 : 100}%`; return r;
  };
  const rows = roles.map((a, i) => row(a.dataset.row, a.dataset, () => toRole(i)));
  const degree = row("TMU degree", { from: 2019.67, to: 2025.5 }, () => go("resume"));
  $("years").append(...rows.slice(0, -1), degree, rows.at(-1), el("div", { className: "axis" }, el("span"), el("div", {}, ...Array.from({ length: SPAN }, (_, i) => el("span", { textContent: FROM + i })))));
  const toRole = i => { const t = work.getBoundingClientRect().top + scrollY, run = work.offsetHeight - innerHeight; scrollTo(0, t + run * (i + (i === roles.length - 1 ? .85 : .62)) / roles.length); };
  function showWork() {
    const r = work.getBoundingClientRect(), run = r.height - innerHeight, p = clamp(-r.top / run) * roles.length, live = r.top < innerHeight * .5, at = Math.min(roles.length - 1, Math.floor(p));
    degree.style.setProperty("--g", clamp(p * 3));
    roles.forEach((a, i) => { const x = p - i, o = clamp(Math.min(i ? x * 6 : 1, i < roles.length - 1 ? (1 - x) * 6 : 1)); a.style.setProperty("--o", o); a.inert = o < .3; rows[i].style.setProperty("--g", clamp(x / (i === roles.length - 1 ? .8 : .5))); live && i === at ? rows[i].setAttribute("aria-current", "true") : rows[i].removeAttribute("aria-current"); });
  }

  let keys = [];
  const secs = [...document.querySelectorAll(".proj")], panels = secs.map(s => s.querySelector(".panel")), rail = [...$("rail").children];
  const say = document.querySelector(".say .fade"), end = document.querySelector(".end .fade");
  PAGE.measure = () => {
    const vh = innerHeight, top = e => e.getBoundingClientRect().top + scrollY, about = $("about"), res = $("resume"), fin = $("contact"), mid = top(about) + about.offsetHeight / 2 - vh / 2;
    const k = [[0, 0], [mid - vh * .1, .97], [mid + vh * .1, 1.03]];
    secs.forEach((s, i) => k.push([top(s), i + 1.94], [top(s) + s.offsetHeight - vh, i + 2.1]));
    k.push([top(work), N + 2], [top(work) + work.offsetHeight - vh, N + 2.1], [top(res) + res.offsetHeight - vh, N + 2.12], [top(fin) + fin.offsetHeight - vh, N + 3]);
    keys = k;
  };
  const ease = t => t * t * (3 - 2 * t), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  PAGE.update = () => {
    const y = scrollY; let i = 0; while (i < keys.length - 2 && y > keys[i + 1][0]) i++;
    const [a, A] = keys[i], [b, B] = keys[i + 1], t = clamp((y - a) / Math.max(1, b - a)), S = PAGE.S = A + (B - A) * (B - A > .5 ? ease(t) : t);
    say.style.setProperty("--o", clamp(1.7 - Math.abs(S - 1) * 4.4));
    end.style.setProperty("--o", clamp((S - (N + 2.82)) * 7));
    showWork();
    let act = -1;
    panels.forEach((p, k) => { const o = clamp(1.6 - Math.abs(S - (k + 2.02)) * 4.2); p.style.setProperty("--o", o); p.inert = o < .25; if (o > .5) act = k; });
    if (act !== PAGE.active) { PAGE.active = act; rail.forEach((r, k) => k === act ? r.setAttribute("aria-current", "true") : r.removeAttribute("aria-current")); }
    root.classList.toggle("gone", y > innerHeight * .5); root.classList.toggle("late", S > N + 1.6);
    const r = $("resume").getBoundingClientRect(); root.classList.toggle("inresume", r.top < innerHeight * .55 && r.bottom > 80);
  };
  // Links land where the panel is fully lit, not at its fading edge.
  const go = id => { const s = $(id); if (!s) return false; const t = s.getBoundingClientRect().top + scrollY; scrollTo(0, s.classList.contains("proj") ? t + innerHeight * .12 : id === "resume" ? t + 190 : id === "contact" ? t + s.offsetHeight : t); return true; };
  document.addEventListener("click", e => { const a = e.target.closest('a[href^="#"]'); if (a && go(a.hash.slice(1))) { e.preventDefault(); history.replaceState(null, "", a.hash); } });
  PAGE.measure(); PAGE.update();
  addEventListener("scroll", PAGE.update, { passive: true });
  addEventListener("resize", () => { PAGE.measure(); PAGE.update(); });
  document.fonts?.ready.then(() => { PAGE.measure(); if (location.hash) go(location.hash.slice(1)); PAGE.update(); });

  // The light that follows the mouse.
  const spark = $("spark"); let sx = 0, sy = 0, tx = 0, ty = 0, moving = false;
  const step = () => { sx += (tx - sx) * .2; sy += (ty - sy) * .2; spark.style.transform = `translate(${sx}px,${sy}px)`; if (Math.abs(tx - sx) + Math.abs(ty - sy) > .3) requestAnimationFrame(step); else moving = false; };
  addEventListener("pointermove", e => { if (e.pointerType !== "mouse") return; tx = e.clientX; ty = e.clientY; spark.style.opacity = 1; spark.classList.toggle("over", !!e.target.closest?.("a,button") || !!PAGE.overStone); if (!moving) { moving = true; requestAnimationFrame(step); } }, { passive: true });
}
