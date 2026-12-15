(() => {
  "use strict";

  /* ---------- tiny syntax highlighter ---------- */
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const mk = (list, flags) => ({
    re: new RegExp(list.map((r) => `(${r[0]})`).join("|"), flags),
    cls: list.map((r) => r[1]),
  });

  const STR = '"(?:[^"\\\\\\n]|\\\\.)*"';
  const rules = {
    sh: mk([
      ["#[^\\n]*", "c"],
      [`${STR}|'[^'\\n]*'`, "s"],
      ["^\\$(?= )", "p"],
      ["\\b(?:dotnet|curl|helm|kubectl|aspire)\\b", "cmd"],
      ["(?<![\\w-])--?[A-Za-z?][\\w-]*", "flag"],
    ], "gm"),
    cs: mk([
      ["\\/\\/[^\\n]*", "c"],
      [`\\$?${STR}`, "s"],
      ["\\b(?:using|var|new|await|async|if|else|sealed|class|public|static|return|null|true|false|namespace|is|string|int|bool|void|out|in)\\b", "k"],
      ["\\b(?:IHealthCheck|HealthCheckResult|HealthCheckContext|HealthCheckOptions|HealthStatus|Constants|WebApplication|DistributedApplication|HealthProbeConfiguration|StatusCodes|IConfiguration|Task|CancellationToken|ProbeType|ExternalServiceResource|IApplicationBuilder|IResourceBuilder|IResourceWithEndpoints|IResourceWithProbes)\\b", "t"],
      ["\\b[A-Za-z_]\\w*(?=\\s*[(<])", "fn"],
      ["\\b\\d+\\b", "n"],
    ], "g"),
    yaml: mk([
      ["#[^\\n]*", "c"],
      ["\\{\\{[^}\\n]*\\}\\}", "var"],
      ["^[ \\t]*(?:- )?[A-Za-z_][\\w.-]*(?=:)", "key"],
      [`${STR}|'[^'\\n]*'`, "s"],
      ["\\b\\d+\\b", "n"],
    ], "gm"),
    xml: mk([
      ["<!--[\\s\\S]*?-->", "c"],
      ["<\\/?[A-Za-z][\\w.-]*", "tag"],
      ["\\s[A-Za-z][\\w.:-]*(?==)", "attr"],
      ['"[^"\\n]*"', "s"],
      ["\\/?>", "tag"],
    ], "g"),
    http: mk([
      ["^HTTP\\/\\d(?:\\.\\d)? 2\\d\\d.*$", "ok"],
      ["^HTTP\\/\\d(?:\\.\\d)? [45]\\d\\d.*$", "bad"],
      ["^[A-Za-z][\\w-]*(?=:)", "key"],
      ["^(?:Healthy|Degraded)$", "ok"],
      ["^Unhealthy$", "bad"],
    ], "gm"),
    dash: mk([
      ["^#.*$", "c"],
      ["^[a-z][\\w-]*(?=  )", "hd"],
      ["\\bUnhealthy\\b", "bad"],
      ["\\bHealthy\\b", "ok"],
      ["^  [a-z][\\w-]*_\\w+_\\/health\\/\\w+_200_check", "key"],
      ["\\b(?:ExternalService|Project)\\b", "t"],
    ], "gm"),
  };

  function run(code, lang) {
    const r = rules[lang];
    if (!r) return esc(code);
    r.re.lastIndex = 0;
    let out = "", last = 0, m;
    while ((m = r.re.exec(code))) {
      if (m[0] === "") { r.re.lastIndex++; continue; }
      out += esc(code.slice(last, m.index));
      let i = 1;
      while (i < m.length && m[i] === undefined) i++;
      out += `<span class="tk-${r.cls[i - 1]}">${esc(m[0])}</span>`;
      last = m.index + m[0].length;
    }
    return out + esc(code.slice(last));
  }

  // "http" and "dash" blocks mix prompt lines (shell highlighting) with output
  function highlight(code, lang) {
    if (lang !== "http" && lang !== "dash") return run(code, lang);
    return code
      .split("\n")
      .map((line) => (line.startsWith("$ ") ? run(line, "sh") : run(line, lang)))
      .join("\n");
  }

  const sources = new WeakMap();
  document.querySelectorAll(".code[data-lang]").forEach((el) => {
    const src = el.querySelector("script[type='text/plain']");
    if (!src) return;
    const code = src.textContent.replace(/^\n/, "").replace(/\s+$/, "");
    sources.set(el, code);
    el.innerHTML = `<pre tabindex="0"><code>${highlight(code, el.dataset.lang)}</code></pre>`;
  });

  /* ---------- copy buttons ---------- */
  const flash = (btn, text) => {
    const old = btn.dataset.label || btn.textContent;
    btn.dataset.label = old;
    btn.textContent = text;
    setTimeout(() => (btn.textContent = old), 1500);
  };
  const toClipboard = async (btn, text) => {
    try { await navigator.clipboard.writeText(text); flash(btn, "COPIED"); }
    catch { flash(btn, "CTRL+C"); }
  };
  document.querySelectorAll("[data-copy]").forEach((btn) =>
    btn.addEventListener("click", () => toClipboard(btn, document.querySelector(btn.dataset.copy)?.textContent ?? "")));
  document.querySelectorAll("[data-copy-code]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const code = btn.closest(".win")?.querySelector(".code");
      let text = (code && sources.get(code)) || "";
      if (btn.dataset.copyCode === "cmds")
        text = text.split("\n").filter((l) => l.startsWith("$ ")).map((l) => l.slice(2)).join("\n");
      toClipboard(btn, text);
    }));

  /* ---------- content tabs ---------- */
  document.querySelectorAll("[data-tabs]").forEach((group) => {
    const buttons = [...group.querySelectorAll("[data-tab]")];
    buttons.forEach((b) =>
      b.addEventListener("click", () => {
        buttons.forEach((x) => {
          const on = x === b;
          x.classList.toggle("active", on);
          x.setAttribute("aria-selected", on);
          document.getElementById(x.dataset.tab)?.classList.toggle("active", on);
        });
      }));
  });

  /* ---------- hero probe monitor ---------- */
  const monitor = document.getElementById("monitor");
  if (monitor) {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const NS = "http://www.w3.org/2000/svg";
    const live = "M0 24" + "h36l10-6l10 6h14l10-20l14 40l12-20h54".repeat(10);
    monitor.querySelectorAll(".ecg").forEach((svg) => {
      svg.innerHTML =
        `<g class="run"><path class="flat" d="M0 24h1800" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="2 9" vector-effect="non-scaling-stroke"/>` +
        `<path class="live" d="${live}" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></g>`;
    });

    const lanes = [...monitor.querySelectorAll(".lane")];
    const bar = monitor.querySelector(".tabbar");
    const scenes = [
      { name: "Warm-up", codes: [503, 200, 200] },
      { name: "Running", codes: [200, 200, 200] },
      { name: "Database down", codes: [200, 200, 503] },
    ];
    const label = (c) => (c === 200 ? "200 Healthy" : "503 Unhealthy");
    let cur = 0, auto = !reduced, visible = true, timer = 0;

    const tabs = scenes.map((s, i) => {
      const b = document.createElement("button");
      b.className = "tab";
      b.type = "button";
      b.textContent = s.name;
      b.addEventListener("click", () => { auto = false; clearTimeout(timer); show(i); });
      bar.appendChild(b);
      return b;
    });

    function show(i) {
      cur = i;
      tabs.forEach((t, k) => { t.classList.toggle("active", k === i); t.setAttribute("aria-pressed", k === i); });
      lanes.forEach((lane, k) => {
        const ok = scenes[i].codes[k] === 200;
        lane.classList.toggle("ok", ok);
        lane.classList.toggle("bad", !ok);
        lane.querySelector(".chip").textContent = label(scenes[i].codes[k]);
      });
    }

    function tick() {
      timer = setTimeout(() => {
        if (auto && visible && document.visibilityState === "visible") show((cur + 1) % scenes.length);
        if (auto) tick();
      }, 4500);
    }

    show(0);
    if (auto) {
      new IntersectionObserver((e) => { visible = e[0].isIntersecting; }, { threshold: 0.2 }).observe(monitor);
      tick();
    }
  }

  /* ---------- nav scrollspy ---------- */
  const links = [...document.querySelectorAll(".links a[href^='#']")];
  const byId = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      links.forEach((l) => l.classList.toggle("on", l === byId.get(en.target.id)));
      const a = byId.get(en.target.id);
      const list = a?.parentElement;
      if (a && list && list.scrollWidth > list.clientWidth) {
        list.scrollTo({ left: a.offsetLeft - (list.clientWidth - a.offsetWidth) / 2, behavior: "auto" });
      }
    });
  }, { rootMargin: "-30% 0px -65% 0px" });
  byId.forEach((_, id) => { const s = document.getElementById(id); if (s) spy.observe(s); });

  /* ---------- reveal on scroll ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
  }, { threshold: 0.08 });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

  /* ---------- logo in the top bar and footer: still, animated while hovered ---------- */
  (() => {
    const hosts = document.querySelectorAll("[data-hover-logo]");
    if (!hosts.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    hosts.forEach((host) => {
      const img = host.querySelector("img");
      const url = host.dataset.hoverLogo;
      const still = img.getAttribute("src");
      let text = null;
      let blob = null;
      const release = () => { if (blob) { URL.revokeObjectURL(blob); blob = null; } };
      // Keep the SVG text for a flicker-free start. Without it (for example when the page is opened from a file),
      // the image URL gets a unique query string instead. Either way each hover starts the animation at the beginning.
      if (location.protocol !== "file:") {
        fetch(url).then((r) => (r.ok ? r.text() : null)).then((t) => { text = t; }).catch(() => {});
      }
      host.addEventListener("mouseenter", () => {
        release();
        if (text) {
          blob = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
          img.src = blob;
        } else {
          img.src = url + "?t=" + Date.now();
        }
      });
      host.addEventListener("mouseleave", () => { img.src = still; release(); });
    });
  })();})();
