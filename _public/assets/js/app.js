"use strict";

(() => {
  const byId = id => document.getElementById(id);
  const isMobileQuery = matchMedia("(max-width: 880px), (max-width: 1024px) and (max-height: 520px)");
  const intro = byId("introScreen");
  const begin = byId("beginBtn");
  const hud = byId("hud");
  const status = byId("sceneStatus");
  const feedbackForm = byId("feedbackForm");
  const feedbackStatus = byId("feedbackStatus");
  const feedbackName = byId("feedbackName");
  const feedbackText = byId("feedbackText");
  const resumeBookPage = byId("resumeBookPage");
  const projectsBookPage = byId("projectsBookPage");
  const simplePaper = byId("simplePaper");
  const pageDots = [...document.querySelectorAll(".page-dot")];
  const prevPageBtn = byId("prevPageBtn");
  const nextPageBtn = byId("nextPageBtn");
  let mobilePage = 0;
  let activeModal = null;
  let returnFocus = null;
  let refreshTimer;
  let desk;
  let profile;
  let qrReady, collectionsReady;
  let loadingScene = false;
  const explored = new Set();
  function markExplored(section) {
    explored.add(section);
    trackEvent("section_view", { section });
  }

  function loadLibrary(src, name) {
    if (window[name]) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => window[name] ? resolve() : reject(new Error(name));
      script.onerror = reject;
      document.head.append(script);
    });
  }

  function home(message = "") {
    desk?.stop();
    hud.classList.remove("active");
    hud.setAttribute("inert", "");
    intro.hidden = false;
    status.textContent = message;
    if (!activeModal) {
      intro.removeAttribute("inert");
      begin.focus({ preventScroll: true });
    }
  }

  begin.addEventListener("click", async () => {
    if (loadingScene) return;
    loadingScene = true;
    begin.disabled = true;
    const label = begin.querySelector("span");
    label.textContent = "Loading desk…";
    status.textContent = "";
    try {
      await profileReady;
      if (!profile.showDesk) return;
      if (!desk) {
        const [, scene] = await Promise.all([
          loadLibrary("/vendor/three.min.js", "THREE"),
          import("./desk.mjs?v=3")
        ]);
        if (activeModal) return;
        desk = scene.createDesk({
          isMobileQuery, openModal, home, profile,
          completed: () => ["file", "simple", ...(profile.showContact ? ["pen", "feedback"] : []),
            ...(profile.showGame ? ["gamepad", "easy", "hard"] : [])].every(k => explored.has(k))
        });
      }
      if (activeModal) return;
      desk.start();
      intro.hidden = true;
      hud.removeAttribute("inert");
      hud.classList.add("active");
      byId("restartBtn").focus({ preventScroll: true });
    } catch {
      home("3D is unavailable on this device. You can still open every section below.");
    } finally {
      loadingScene = false;
      begin.disabled = false;
      label.textContent = "Explore 3D desk";
    }
  });

  byId("restartBtn").onclick = () => home();

  function openModal(id, page = 0) {
    if (activeModal) return;
    const modal = byId(id);
    returnFocus = document.activeElement;
    activeModal = modal;
    desk?.pause(true);
    modal.classList.add("active");
    modal.setAttribute("aria-hidden", "false");
    modal.querySelector(".close-btn-main, .feedback-close, #closeGameBtn")?.focus({ preventScroll: true });
    intro.setAttribute("inert", "");
    hud.setAttribute("inert", "");
    for (const el of document.querySelectorAll('[aria-controls="' + id + '"]')) {
      el.setAttribute("aria-expanded", "true");
    }
    if (id === "portfolioModal" || id === "simpleViewModal") {
      qrReady ??= loadLibrary("/vendor/qrcode.js", "qrcode").catch(() => null);
      Promise.all([profileReady, qrReady]).then(() => renderProfileCodes());
    }
    if (id === "portfolioModal") {
      markExplored("file");
      setMobilePage(page);
      for (const panel of [resumeBookPage, projectsBookPage]) panel.scrollTop = 0;
    } else if (id === "simpleViewModal") {
      markExplored("simple");
      renderResume();
    } else if (id === "gameModal") {
      markExplored("gamepad");
      trackEvent("game_start", { section: "game" });
      resetGame();
    } else if (id === "feedbackModal") {
      markExplored("pen");
      trackEvent("contact_start", { section: "feedback" });
      feedbackForm.scrollTop = 0;
      if (!byId("saveFeedbackBtn").disabled) setFeedbackStatus("");
    } else if (id === "snakeModal" || id === "leetcodeModal") {
      const github = id === "snakeModal";
      const load = github ? loadGitHubData : loadLeetCodeData;
      modal.firstElementChild.scrollTop = 0;
      if (github) loadSnake();
      load();
      refreshTimer = setInterval(() => { if (!document.hidden) load(); }, 600000);
    }
  }

  function closeModal() {
    if (!activeModal) return;
    clearInterval(refreshTimer);
    if (activeModal.id === "gameModal") clearTimeout(gameTimer);
    if (activeModal.id === "snakeModal") {
      byId("snakeLiveImage").removeAttribute("src");
      byId("snakeLiveImage").hidden = true;
    }
    const modal = activeModal;
    activeModal = null;
    if (intro.hidden) hud.removeAttribute("inert");
    else intro.removeAttribute("inert");
    desk?.pause(false);
    modal.classList.remove("active");
    modal.setAttribute("aria-hidden", "true");
    for (const el of document.querySelectorAll('[aria-controls="' + modal.id + '"]')) {
      el.setAttribute("aria-expanded", "false");
    }
    const fallback = intro.hidden ? byId("restartBtn") : begin;
    (returnFocus?.getClientRects().length && returnFocus !== document.body ? returnFocus : fallback).focus({ preventScroll: true });
  }

  for (const [id, modal] of Object.entries({
    contactBtn: "feedbackModal", resumeBtn: "simpleViewModal", simpleViewBtn: "simpleViewModal",
    gitBtn: "snakeModal", snakeViewBtn: "snakeModal", codeBtn: "leetcodeModal",
    leetcodeViewBtn: "leetcodeModal", playBtn: "gameModal", goodDayArrow: "goodDayModal"
  })) {
    const el = byId(id);
    el.setAttribute("aria-controls", modal);
    el.onclick = () => openModal(modal);
  }
  byId("profileBtn").onclick = () => openModal("portfolioModal");
  for (const el of document.querySelectorAll(".close-btn-main, .feedback-close, #closeGameBtn, #closeGoodDayAction")) el.onclick = closeModal;
  document.addEventListener("click", e => { if (e.target === activeModal) closeModal(); });
  document.addEventListener("keydown", e => {
    if (!activeModal) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeModal();
      return;
    }
    if (activeModal.id === "portfolioModal" && isMobileQuery.matches) {
      if (e.key === "ArrowLeft") setMobilePage(0);
      if (e.key === "ArrowRight") setMobilePage(1);
    }
    if (e.key !== "Tab") return;
    const items = [...activeModal.querySelectorAll("a[href], button:enabled, textarea, input, select:enabled, summary, [tabindex='0']")]
      .filter(el => el.getClientRects().length);
    const first = items[0], last = items[items.length - 1];
    if (!items.includes(document.activeElement) || document.activeElement === (e.shiftKey ? first : last)) {
      e.preventDefault();
      (e.shiftKey ? last : first)?.focus();
    }
  });

  prevPageBtn.onclick = () => setMobilePage(0);
  nextPageBtn.onclick = () => setMobilePage(1);
  pageDots.forEach((button, i) => button.onclick = () => setMobilePage(i));
  if (isMobileQuery.addEventListener) isMobileQuery.addEventListener("change", renderBookMode);
  else isMobileQuery.addListener(renderBookMode);

  // Keep the printable view in sync with the same project and certificate records as the desk.
  function renderResume() {
    if (!profile) return;
    const hero = document.querySelector(".resume-hero").cloneNode(true);
    const image = hero.querySelector("img");
    if (image) image.loading = "eager";
    const sections = [...document.querySelectorAll(".page .section-card:not([hidden])")]
      .filter(card => !card.querySelector("#dynamicProjectGrid:empty, #dynamicCertificateList:empty"))
      .map(card => {
        const details = document.createElement("details");
        if (card.closest("#projectsBookPage")) details.classList.add("resume-work");
        if (card.classList.contains("signature")) details.classList.add("signature");
        const summary = document.createElement("summary");
        const copy = card.cloneNode(true);
        summary.textContent = copy.querySelector(".section-title").textContent.trim();
        copy.querySelector(".section-title").remove();
        copy.querySelectorAll("[role=status]").forEach(el => el.remove());
        copy.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
        details.append(summary, ...copy.childNodes);
        details.open = true;
        return details;
      });
    // End the printed resume with the signed declaration, after the work samples.
    simplePaper.replaceChildren(hero, ...sections.filter(el => !el.classList.contains("signature")),
      ...sections.filter(el => el.classList.contains("signature")));
    simplePaper.scrollTop = 0;
  }
  const expand = open => simplePaper.querySelectorAll("details").forEach(section => section.open = open);
  byId("expandResume").onclick = () => expand(true);
  byId("collapseResume").onclick = () => expand(false);
  byId("printResume").onclick = async () => {
    await profileReady;
    await Promise.all([qrReady, collectionsReady]);
    renderProfileCodes();
    expand(true);
    await Promise.all([...simplePaper.querySelectorAll("img")].map(img => img.decode?.().catch(() => {})));
    window.print();
  };
  byId("githubRefreshBtn").onclick = () => { loadGitHubData(); loadSnake(); };
  byId("leetcodeRefreshBtn").onclick = () => loadLeetCodeData();
  async function loadSnake() {
    await profileReady;
    if (activeModal?.id !== "snakeModal") return;
    const img = byId("snakeLiveImage");
    const fallback = byId("snakeFallback");
    fallback.hidden = true;
    img.onerror = () => { img.hidden = true; fallback.hidden = false; };
    img.hidden = false;
    img.src = `https://raw.githubusercontent.com/${profile.github}/${profile.github}/output/github-contribution-grid-snake-dark.svg`;
  }

  feedbackForm.onsubmit = submitFeedback;
  function setFeedbackStatus(message, error = false) {
    feedbackStatus.textContent = message;
    feedbackStatus.classList.toggle("error", error);
  }

  function trackEvent(eventName, dimensions = {}) {
    if (!eventName) return;
    const payload = { event: eventName };
    if (dimensions.section) payload.section = String(dimensions.section).slice(0, 80);
    if (dimensions.projectSlug) payload.projectSlug = String(dimensions.projectSlug).slice(0, 100);
    fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true
    }).catch(() => {});
  }
  function renderBookMode() {
    resumeBookPage.hidden = isMobileQuery.matches && mobilePage !== 0;
    projectsBookPage.hidden = isMobileQuery.matches && mobilePage !== 1;
    prevPageBtn.disabled = mobilePage === 0;
    nextPageBtn.disabled = mobilePage === 1;
    pageDots.forEach((dot, index) => {
      dot.classList.toggle("active", index === mobilePage);
      dot.setAttribute("aria-pressed", String(index === mobilePage));
    });
  }

  function setMobilePage(index) {
    mobilePage = Math.max(0, Math.min(1, index));
    renderBookMode();
  }
  async function submitFeedback(event) {
    event.preventDefault();
    if (!feedbackForm) return;

    const message = (feedbackText && feedbackText.value.trim()) || "";
    const name = (feedbackName && feedbackName.value.trim()) || "";
    const feedbackEmail = document.getElementById("feedbackEmail");
    const email = (feedbackEmail && feedbackEmail.value.trim()) || "";

    if (name.length < 2) {
      setFeedbackStatus("Enter at least two characters for your name.", true);
      if (feedbackName) feedbackName.focus();
      return;
    }

    if (!email || !feedbackEmail || !feedbackEmail.checkValidity()) {
      setFeedbackStatus("Please enter a valid email address.", true);
      if (feedbackEmail) feedbackEmail.focus();
      return;
    }

    if (message.length < 2) {
      setFeedbackStatus("Write at least two characters.", true);
      if (feedbackText) feedbackText.focus();
      return;
    }

    const submitBtn = document.getElementById("saveFeedbackBtn");
    try {
      if (submitBtn) submitBtn.disabled = true;
      setFeedbackStatus("Sending feedback...");

      const response = await fetch("/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({
          name,
          email,
          subject: "Portfolio feedback",
          message,
          pageUrl: window.location.href,
          website: feedbackForm.elements["bot-field"].value
        })
      });

      let payload = null;
      try { payload = await response.json(); } catch (_) {}

      if (!response.ok) {
        throw new Error(Object.values(payload?.fields || {})[0] || payload?.error || "Feedback could not be submitted.");
      }

      markExplored("feedback");
      trackEvent("contact_submit", { section: "feedback" });
      setFeedbackStatus("Thanks, your message has been saved.");
      feedbackForm.reset();
    } catch (error) {
      setFeedbackStatus(error?.message || "Feedback could not be submitted. Please try again.", true);
    } finally {
      if (activeModal?.id === "feedbackModal") feedbackStatus.scrollIntoView({ block: "nearest" });
      if (submitBtn) submitBtn.disabled = false;
    }
  }
  document.addEventListener("click", (event) => {
    const link = event.target.closest && event.target.closest("a");
    if (!link) return;
    const card = link.closest(".project-card, .showcase-project-card");
    if (!card) return;
    const text = String(link.textContent || "").toLowerCase();
    const slug = card.dataset.projectSlug || "";
    if (text.includes("demo")) trackEvent("demo_click", { section: "projects", projectSlug: slug });
    else if (text.includes("github") || text.includes("repository")) trackEvent("repo_click", { section: "projects", projectSlug: slug });
    else trackEvent("project_click", { section: "projects", projectSlug: slug });
  });

  function createSafeLink(label, url) {
    if (!url) return null;
    try {
      const parsed = new URL(url, window.location.origin);
      if (!["http:", "https:"].includes(parsed.protocol)) return null;
      const link = document.createElement("a");
      link.href = parsed.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = label;
      return link;
    } catch (_) {
      return null;
    }
  }

  function renderDynamicProjects(rows) {
    const grid = document.getElementById("dynamicProjectGrid");
    const showcase = document.getElementById("dynamicShowcaseGrid");
    const status = document.getElementById("projectsApiStatus");
    if (!grid) return;
    const list = Array.isArray(rows) ? rows : [];

    if (!list.length) {
      grid.replaceChildren();
      showcase?.replaceChildren();
      if (status) status.textContent = "No published projects yet.";
      return;
    }

    grid.innerHTML = "";
    if (showcase) showcase.innerHTML = "";

    list.forEach((project) => {
      const slug = String(project.slug || "");
      const card = document.createElement("div");
      card.className = "project-card";
      card.dataset.projectSlug = slug;

      const title = document.createElement("h4");
      title.textContent = project.title || "Untitled project";

      const listNode = document.createElement("ul");
      const summary = document.createElement("li");
      summary.textContent = project.summary || "";
      listNode.appendChild(summary);

      if (project.description) {
        const description = document.createElement("li");
        description.textContent = project.description;
        listNode.appendChild(description);
      }

      const meta = document.createElement("div");
      meta.className = "project-meta";
      (Array.isArray(project.tech_stack) ? project.tech_stack : []).slice(0, 8).forEach((item) => {
        const tag = document.createElement("span");
        tag.textContent = item;
        meta.appendChild(tag);
      });

      const links = document.createElement("p");
      links.className = "project-links";
      const repo = createSafeLink("GitHub", project.repository_url);
      const demo = createSafeLink("Live Demo", project.demo_url);
      if (repo) links.appendChild(repo);
      if (demo) links.appendChild(demo);

      const image = createSafeLink("Project image", project.image_url);
      if (image) links.append(image);
      card.append(title, listNode, meta, links);
      grid.appendChild(card);

      if (showcase) {
        const showcaseCard = document.createElement("article");
        showcaseCard.className = "showcase-project-card";
        showcaseCard.dataset.projectSlug = slug;
        const h3 = document.createElement("h3");
        h3.textContent = project.title || "Untitled project";
        const p = document.createElement("p");
        p.textContent = project.summary || project.description || "";
        const showcaseLinks = document.createElement("div");
        showcaseLinks.className = "showcase-links";
        const sr = createSafeLink("GitHub Repository", project.repository_url);
        const sd = createSafeLink("Live Demo", project.demo_url);
        if (sr) showcaseLinks.appendChild(sr);
        if (sr && sd) showcaseLinks.appendChild(document.createTextNode(" "));
        if (sd) showcaseLinks.appendChild(sd);
        if (image) showcaseLinks.append(image.cloneNode(true));
        showcaseCard.append(h3, p, showcaseLinks);
        showcase.appendChild(showcaseCard);
      }
    });

    if (status) status.textContent = "";
  }

  function renderDynamicCertificates(rows) {
    const list = document.getElementById("dynamicCertificateList");
    const status = document.getElementById("certificatesApiStatus");
    if (!list) return;
    const items = Array.isArray(rows) ? rows : [];
    if (!items.length) {
      list.replaceChildren();
      if (status) status.textContent = "No published certificates yet.";
      return;
    }

    list.innerHTML = "";
    items.forEach((certificate) => {
      const li = document.createElement("li");
      const title = document.createElement("strong");
      title.textContent = certificate.title || "Certificate";
      const desc = document.createElement("span");
      desc.className = "cert-desc";
      const detail = [certificate.issuer || "", certificate.issued_on || "", certificate.description || ""].filter(Boolean).join(" · ");
      desc.textContent = detail || "Certificate record";
      li.append(title, desc);
      if (certificate.credential_url) {
        const link = createSafeLink("View credential", certificate.credential_url);
        if (link) {
          link.style.display = "inline-block";
          li.appendChild(link);
        }
      }
      const image = createSafeLink("Certificate image", certificate.image_url);
      if (image) li.append(image);
      list.appendChild(li);
    });

    if (status) status.textContent = "";
  }

  async function loadCollection(name, renderItems) {
    const status = byId(name + "ApiStatus");
    try {
      const payload = await fetchJsonSafely("/api/" + name, { cache: "no-store" });
      if (!payload.ok || !Array.isArray(payload.data)) throw new Error("No records");
      renderItems(payload.data);
      if (activeModal?.id === "simpleViewModal") {
        const scroll = simplePaper.scrollTop;
        const previous = [...simplePaper.querySelectorAll("details")].map(el => el.open);
        renderResume();
        simplePaper.querySelectorAll("details").forEach((el, i) => { el.open = previous[i] ?? true; });
        simplePaper.scrollTop = scroll;
      }
    } catch {
      status.textContent = "Showing local " + name + ". Database unavailable.";
    }
  }

  let githubLoading = false;
  let leetcodeLoading = false;
  function setGitHubText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value == null || value === "" ? "—" : value;
  }

  function renderGitHubLanguages(languages) {
    const root = document.getElementById("githubLanguages");
    if (!root) return;
    const list = (Array.isArray(languages) ? languages : [])
      .map(x => ({ name: String(x.name || "Other"), size: Math.max(0, Number(x.size || 0)) }))
      .filter(x => x.size > 0);
    const total = list.reduce((sum, x) => sum + x.size, 0);
    if (!list.length || !total) {
      root.innerHTML = '<div class="gh-empty">No language data available.</div>';
      return;
    }
    // Largest-remainder rounding keeps the displayed percentages at exactly 100%.
    const raw = list.map((x, i) => ({ ...x, i, exact: x.size / total * 100 }));
    const floors = raw.map(x => Math.floor(x.exact));
    let remaining = 100 - floors.reduce((sum, x) => sum + x, 0);
    raw.sort((a, b) => ((b.exact - Math.floor(b.exact)) - (a.exact - Math.floor(a.exact))) || (b.size - a.size));
    for (let i = 0; i < remaining; i++) floors[raw[i % raw.length].i]++;
    raw.sort((a, b) => a.i - b.i);
    root.innerHTML = raw.map((x, i) => {
      const pct = floors[x.i];
      return `<div class="gh-bar-row"><div><span></span><b>${pct}%</b></div><div class="gh-bar-track"><i style="width:${pct}%;--bar-index:${i}"></i></div></div>`;
    }).join("");
    root.querySelectorAll(".gh-bar-row span").forEach((label, i) => label.textContent = raw[i].name);
  }

  function renderGitHubMonthly(monthly, year) {
    const root = document.getElementById("githubMonthly");
    if (!root) return;
    const values = Array.isArray(monthly) ? monthly.map(Number) : Array(12).fill(0);
    const max = Math.max(...values, 1);
    setGitHubText("ghYearLabel", String(year || new Date().getUTCFullYear()));
    root.innerHTML = values.map((v,i) => `<div class="gh-month-col" title="${["January","February","March","April","May","June","July","August","September","October","November","December"][i]}: ${v} contributions"><div class="gh-month-bar" style="height:${Math.max(5, v/max*100)}%"></div><span>${["J","F","M","A","M","J","J","A","S","O","N","D"][i]}</span></div>`).join("");
  }


  async function fetchJsonSafely(url, options = {}) {
    const response = await fetch(url, options);
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok) throw new Error(`Server ${response.status}`);
    if (!contentType.toLowerCase().includes("application/json")) {
      throw new Error("Expected JSON response");
    }
    return response.json();
  }

  async function loadGitHubData() {
    if (githubLoading) return;
    githubLoading = true;
    const status = document.getElementById("githubStatus");
    const refresh = document.getElementById("githubRefreshBtn");
    if (status) status.textContent = "Fetching live GitHub data…";
    if (refresh) refresh.disabled = true;
    try {
      await profileReady;
      const payload = await fetchJsonSafely("/api/github?username=" + encodeURIComponent(profile.github), { cache: "no-store" });
      if (!payload.ok || !payload.data) throw new Error("No data");
      const d = payload.data;
      setGitHubText("ghRepos", d.publicRepos);
      setGitHubText("ghFollowers", d.followers);
      setGitHubText("ghStars", d.totalStars);
      setGitHubText("ghForks", d.totalForks);
      setGitHubText("ghContributions", d.contributionTotal);
      setGitHubText("ghStreak", `${d.currentStreak || 0} days`);
      renderGitHubLanguages(d.languages);
      renderGitHubMonthly(d.monthly, d.year);
      if (status) status.textContent = `Updated from ${payload.source || "GitHub"}`;
    } catch (_) {
      if (status) status.textContent = "Live GitHub data temporarily unavailable";
    } finally {
      githubLoading = false;
      if (refresh) refresh.disabled = false;
    }
  }

  function setLeetCodeText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value == null || value === "" ? "—" : value;
  }

  function normalizeCalendar(raw) {
    if (!raw) return {};
    if (typeof raw === "string") {
      try { return JSON.parse(raw); } catch (_) { return {}; }
    }
    return raw;
  }

  function calendarEntries(rawCalendar) {
    const calendar = normalizeCalendar(rawCalendar);
    return Object.entries(calendar)
      .map(([ts, count]) => [Number(ts), Number(count) || 0])
      .filter(([ts]) => Number.isFinite(ts))
      .map(([ts, count]) => {
        const d = new Date(ts * 1000);
        const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,"0")}-${String(d.getUTCDate()).padStart(2,"0")}`;
        return { ts, count, key, date: d };
      });
  }

  function renderLeetCodeHeatmap(rawCalendar) {
    const root = document.getElementById("leetcodeHeatmap");
    if (!root) return;
    const entries = calendarEntries(rawCalendar);
    const end = new Date();
    end.setUTCHours(0,0,0,0);
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - 364);
    const period = entries.filter(x => x.date >= start && x.date <= end);
    const byDate = new Map(period.map(x => [x.key, x.count]));
    const max = period.reduce((m, x) => Math.max(m, x.count), 0);
    // Align the first cell to Sunday so the 7-row grid behaves like GitHub/LeetCode.
    start.setUTCDate(start.getUTCDate() - start.getUTCDay());
    const totalDays = Math.ceil((end - start) / 86400000) + 1;
    const cells = [];
    for (let i = 0; i < totalDays; i++) {
      const d = new Date(start);
      d.setUTCDate(start.getUTCDate() + i);
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,"0")}-${String(d.getUTCDate()).padStart(2,"0")}`;
      const count = byDate.get(key) || 0;
      const level = count === 0 ? 0 : max <= 1 ? 4 : count >= max * 0.75 ? 4 : count >= max * 0.5 ? 3 : count >= max * 0.25 ? 2 : 1;
      cells.push(`<span class="lc-cell lv${level}" title="${key}: ${count} submission${count === 1 ? "" : "s"}"></span>`);
    }
    root.innerHTML = cells.join("");
    root.style.setProperty("--lc-columns", Math.ceil(totalDays / 7));
    const active = period.filter(x => x.count > 0).length;
    const meta = document.getElementById("lcHeatmapMeta");
    if (meta) meta.textContent = `${active} active day${active === 1 ? "" : "s"} • max ${max}/day`;
  }

  function setProgress(id, textId, solved, total) {
    const pct = total > 0 ? Math.min(100, (Number(solved || 0) / Number(total)) * 100) : 0;
    const bar = document.getElementById(id);
    const text = document.getElementById(textId);
    if (bar) bar.style.width = `${Math.max(pct, solved ? 2 : 0)}%`;
    if (text) text.textContent = total ? `${Number(solved || 0).toLocaleString()} / ${Number(total).toLocaleString()}` : `${Number(solved || 0).toLocaleString()} solved`;
  }

  function renderLeetCodeCharts(d) {
    const easy = Number(d.easySolved || 0), medium = Number(d.mediumSolved || 0), hard = Number(d.hardSolved || 0);
    const total = easy + medium + hard || Number(d.totalSolved || 0);
    const eTotal = Number(d.totalEasy || 0), mTotal = Number(d.totalMedium || 0), hTotal = Number(d.totalHard || 0);
    const donut = document.getElementById("lcDonut");
    const ePct = total ? easy / total * 100 : 0;
    const mPct = total ? medium / total * 100 : 0;
    if (donut) {
      donut.style.setProperty("--easy", `${ePct}%`);
      donut.style.setProperty("--medium", `${ePct + mPct}%`);
      donut.classList.toggle("empty", !total);
    }
    setLeetCodeText("lcDonutCenter", total); setLeetCodeText("lcDonutTotal", total);
    setLeetCodeText("lcLegendEasy", easy); setLeetCodeText("lcLegendMedium", medium); setLeetCodeText("lcLegendHard", hard);
    setProgress("lcEasyProgress", "lcEasyProgressText", easy, eTotal);
    setProgress("lcMediumProgress", "lcMediumProgressText", medium, mTotal);
    setProgress("lcHardProgress", "lcHardProgressText", hard, hTotal);
    setLeetCodeText("lcActiveDays", d.totalActiveDays || 0);
    setLeetCodeText("lcStreak", `${d.streak || 0} days`);
    const entries = calendarEntries(d.submissionCalendar);
    const monthly = Array.from({length:12}, () => 0);
    const nowYear = new Date().getUTCFullYear();
    entries.forEach(x => { const y = x.date.getUTCFullYear(); const m = x.date.getUTCMonth(); if (y === nowYear) monthly[m] += x.count; });
    const maxMonth = Math.max(...monthly, 1);
    const chart = document.getElementById("lcMonthlyChart");
    if (chart) chart.innerHTML = monthly.map((v,i) => `<div class="lc-month-col" title="${new Date(Date.UTC(nowYear,i,1)).toLocaleString([], {month:"long"})}: ${v} submissions"><div class="lc-month-bar" style="height:${Math.max(4, (v/maxMonth)*100)}%"></div><span>${["J","F","M","A","M","J","J","A","S","O","N","D"][i]}</span></div>`).join("");
    const maxDay = entries.reduce((m,x)=>Math.max(m,x.count),0);
    setLeetCodeText("lcMaxDay", maxDay);
    setLeetCodeText("lcAcceptanceMini", d.acceptance == null ? "—" : `${Number(d.acceptance).toFixed(1)}%`);
    setLeetCodeText("lcYearLabel", nowYear);
  }

  async function loadLeetCodeData() {
    if (leetcodeLoading) return;
    leetcodeLoading = true;
    const status = document.getElementById("leetcodeStatus");
    const refresh = document.getElementById("leetcodeRefreshBtn");
    if (status) status.textContent = "Fetching live data…";
    if (refresh) refresh.disabled = true;
    try {
      await profileReady;
      const payload = await fetchJsonSafely("/api/leetcode?username=" + encodeURIComponent(profile.leetcode), { cache: "no-store" });
      if (!payload.ok || !payload.data) throw new Error("No data");
      const d = payload.data;
      setLeetCodeText("leetcodeUsername", d.username || "LeetCode");
      setLeetCodeText("lcTotal", d.totalSolved);
      setLeetCodeText("lcEasy", d.easySolved);
      setLeetCodeText("lcMedium", d.mediumSolved);
      setLeetCodeText("lcHard", d.hardSolved);
      setLeetCodeText("lcRank", d.ranking ? Number(d.ranking).toLocaleString() : (d.contestRating ? `Rating ${Math.round(d.contestRating)}` : null));
      setLeetCodeText("lcAcceptance", d.acceptance == null ? null : `${Number(d.acceptance).toFixed(1)}%`);
      renderLeetCodeHeatmap(d.submissionCalendar);
      renderLeetCodeCharts(d);
      if (status) status.textContent = `Live data loaded • ${payload.source || "LeetCode"}`;
      const updated = document.getElementById("lcUpdated");
      if (updated) updated.textContent = `Updated ${new Date().toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"})} • streak ${d.streak || 0} days • ${d.totalActiveDays || 0} active days`;
    } catch (_) {
      if (status) status.textContent = "Live data temporarily unavailable";
      const heat = document.getElementById("leetcodeHeatmap");
      if (heat) heat.innerHTML = '<div class="lc-error"><strong>Could not load live LeetCode data.</strong><span>Live API is temporarily unavailable. Tap Refresh to retry.</span></div>';
      const meta = document.getElementById("lcHeatmapMeta");
      if (meta) meta.textContent = "Retry available";
    } finally {
      leetcodeLoading = false;
      if (refresh) refresh.disabled = false;
    }
  }


  let gameTimer;
  let board, gameOver, isAITurn;
  byId("resetGameBtn").onclick = resetGame;
  const winPatterns = [
    [0,1,2],[3,4,5],[6,7,8],
    [0,3,6],[1,4,7],[2,5,8],
    [0,4,8],[2,4,6]
  ];

  function render() {
    const grid = byId("board");
    if (!grid.children.length) {
      board.forEach((_, i) => {
        const cell = document.createElement("button");
        cell.onclick = () => move(i);
        grid.append(cell);
      });
    }
    board.forEach((value, i) => {
      const cell = grid.children[i];
      cell.className = "cell " + value.toLowerCase();
      cell.textContent = value;
      cell.setAttribute("aria-label", "Cell " + (i + 1) + ", " + (value || "empty"));
    });
  }
  function move(i) {
    if (board[i] || gameOver || isAITurn) return;

    markExplored(byId("difficulty").value);
    document.getElementById("difficulty").disabled = true;

    board[i] = "X";
    render();

    if (checkWin()) return;

    isAITurn = true;

    gameTimer = setTimeout(() => {
      aiMove();
    }, 600);
  }

  function aiMove() {
    let empty = board.map((v, i) => v == "" ? i : null).filter(v => v !== null);
    if (empty.length === 0) return;

    let moveIndex;
    const difficulty = document.getElementById("difficulty").value;

    if (difficulty === "easy") {
      moveIndex = empty[Math.floor(Math.random() * empty.length)];
    } else {
      moveIndex = getBestMove();
    }

    board[moveIndex] = "O";
    render();

    if (checkWin()) {
      isAITurn = false;
      return;
    }

    isAITurn = false;
  }

  function getBestMove() {
    let bestScore = -Infinity;
    let moveIndex = 0;

    for (let i = 0; i < 9; i++) {
      if (board[i] === "") {
        board[i] = "O";
        let score = minimax(board, 0, false);
        board[i] = "";
        if (score > bestScore) {
          bestScore = score;
          moveIndex = i;
        }
      }
    }
    return moveIndex;
  }

  function minimax(b, depth, isMaximizing) {
    if (checkWinner(b, "O")) return 10 - depth;
    if (checkWinner(b, "X")) return depth - 10;
    if (!b.includes("")) return 0;

    if (isMaximizing) {
      let best = -Infinity;
      for (let i = 0; i < 9; i++) {
        if (b[i] === "") {
          b[i] = "O";
          let score = minimax(b, depth + 1, false);
          b[i] = "";
          best = Math.max(score, best);
        }
      }
      return best;
    } else {
      let best = Infinity;
      for (let i = 0; i < 9; i++) {
        if (b[i] === "") {
          b[i] = "X";
          let score = minimax(b, depth + 1, true);
          b[i] = "";
          best = Math.min(score, best);
        }
      }
      return best;
    }
  }

  function checkWinner(b, player) {
    return [
      [0,1,2],[3,4,5],[6,7,8],
      [0,3,6],[1,4,7],[2,5,8],
      [0,4,8],[2,4,6]
    ].some(p => p.every(i => b[i] === player));
  }

  function checkWin() {
    for (let p of winPatterns) {
      let [a, b, c] = p;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        gameOver = true;
        trackEvent("game_complete", { section: "game" });
        gameTimer = setTimeout(() => {
          show(board[a] === "X" ? "\uD83C\uDF89 YOU WIN!" : "\uD83E\uDD16 AI WINS");
        }, 800);
        return true;
      }
    }

    if (!board.includes("")) {
      gameOver = true;
      trackEvent("game_complete", { section: "game" });
      gameTimer = setTimeout(() => {
        show("\uD83D\uDE10 DRAW");
      }, 800);
      return true;
    }

    return false;
  }

  function show(text) {
    let w = document.getElementById("winPopup");
    w.style.display = "flex";
    w.innerText = text;
    gameTimer = setTimeout(() => {
      w.style.display = "none";
      resetGame();
    }, 1800);
  }

  function resetGame() {
    clearTimeout(gameTimer);
    board = ["","","","","","","","",""];
    gameOver = false;
    isAITurn = false;
    document.getElementById("difficulty").disabled = false;
    document.getElementById("winPopup").style.display = "none";
    render();
  }

  async function loadProfile() {
    try {
      const response = await fetchJsonSafely("/api/profile", { cache: "no-store" });
      if (!response.ok || !response.data?.name) throw new Error("Unavailable profile");
      profile = response.data;
    } catch {
      profile = await fetchJsonSafely("/assets/profile.json");
    }
    renderPublicProfile(profile);
    if (activeModal?.id === "simpleViewModal") renderResume();
    collectionsReady = Promise.all([
      profile.showProjects && loadCollection("projects", renderDynamicProjects),
      profile.showCertificates && loadCollection("certificates", renderDynamicCertificates)
    ]);
  }
  const profileReady = loadProfile();
  trackEvent("visit", { section: "portfolio" });
})();
