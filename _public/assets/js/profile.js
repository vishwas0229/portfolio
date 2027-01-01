// Both views use the same content. Treat every value from the editor as text.
function renderPublicProfile(p) {
  const find = selector => document.querySelector(selector);
  const el = (tag, cls = "", value = "") => {
    const node = document.createElement(tag);
    node.className = cls;
    node.textContent = value;
    return node;
  };
  const lines = value => value.split("\n").map(x => x.trim()).filter(Boolean);
  const list = (value, cls = "") => {
    const ul = el("ul", cls);
    lines(value).forEach(line => ul.append(el("li", "", line)));
    return ul;
  };
  const social = {
    Instagram: p.instagram, LinkedIn: p.linkedin, GitHub: "https://github.com/" + p.github, X: p.x
  };
  document.title = p.name + " | Portfolio";
  find('meta[name="description"]').content = p.intro;
  find('meta[name="author"]').content = p.name;
  const brand = find(".wordmark");
  brand.lastChild.textContent = " " + p.name;
  brand.setAttribute("aria-label", p.name + (brand.pathname === "/admin/" ? ", open admin console" : ", portfolio home"));
  find(".brand-chip").textContent = p.name;
  find(".hero-role").replaceChildren(el("span"), " " + p.role);
  if (p.location) find(".hero-role").append(" ", el("b", "", "•"), " " + p.location);
  find("#heroName em").textContent = p.name + ".";
  find("#heroName").classList.toggle("long-name", p.name.length > 8);
  find(".hero-copy p").textContent = p.intro;
  const cover = find(".hero-art img");
  if (p.cover) {
    cover.onerror = () => { cover.onerror = null; cover.src = "/assets/images/desk.webp"; };
    cover.src = p.cover;
  }
  find(".goodday-title").textContent = p.finalTitle;
  find(".goodday-subtitle").textContent = p.finalNote;
  find(".feedback-title-wrap p").textContent = p.contactIntro;
  find(".feedback-avatar").textContent = Array.from(p.name)[0];
  find(".feedback-bubble").textContent = p.greeting;
  find("#simpleViewModalTitle").textContent = p.name + "’s resume";
  document.querySelectorAll(".hud-social-icon").forEach(link => {
    const url = social[link.title];
    link.hidden = !url;
    if (url) link.href = url;
    else link.removeAttribute("href");
  });
  find("#githubExternal").href = social.GitHub;
  find("#leetcodeExternal").href = "https://leetcode.com/u/" + p.leetcode + "/";
  find("#leetcodeUsername").textContent = p.leetcode;
  for (const [enabled, selector] of [
    [p.showDesk, "#beginBtn"], [p.showGame, "#playBtn, #controllerTarget"],
    [p.showContact, "#contactBtn, #penTarget"], [p.showGitHub, "#gitBtn, #snakeViewBtn"],
    [p.showLeetCode, "#codeBtn, #leetcodeViewBtn"], [p.showProjects, "#dynamicShowcaseGrid"]
  ]) document.querySelectorAll(selector).forEach(node => { node.hidden = !enabled; });
  find("#dynamicProjectGrid").closest(".section-card").hidden = !p.showProjects;
  find("#dynamicCertificateList").closest(".section-card").hidden = !p.showCertificates;
  const highlights = find("#profileHighlights");
  highlights.hidden = !p.highlights;
  highlights.querySelector("ul").replaceWith(list(p.highlights));
  if (!p.showProjects && !p.showCertificates && !p.highlights) {
    find("#projectsBookPage .page-inner").append(el("p", "work-empty", "No work published yet."));
  }

  const content = find("#profileContent");
  const hero = el("div", "resume-hero");
  if (p.photo) {
    const frame = el("div", "resume-profile-photo");
    const photo = el("img");
    photo.width = photo.height = 94;
    photo.alt = p.name;
    photo.loading = "lazy";
    photo.src = p.photo;
    frame.append(photo);
    hero.append(frame);
  }
  hero.append(el("h2", "", p.name), el("p", "profile-text", p.summary));
  const pills = el("div", "resume-pills");
  [p.degree, p.headline].filter(Boolean).forEach(value => pills.append(el("span", "resume-pill", value)));
  hero.append(pills);
  content.replaceChildren(hero);
  const section = (title, icon, ...items) => {
    const card = el("section", "section-card");
    const head = el("div", "section-title");
    const symbol = el("i", "icon fa-solid fa-" + icon);
    symbol.setAttribute("aria-hidden", "true");
    head.append(symbol, title);
    card.append(head, ...items);
    content.append(card);
    return card;
  };
  const paragraph = (title, icon, text) => {
    if (text) section(title, icon, el("p", "profile-text", text));
  };
  const info = el("div", "info-grid");
  for (const [title, value] of [["Mobile", p.phone], ["Email", p.emailLabel || p.email], ["Location", p.location]]) {
    if (!value) continue;
    const tile = el("div", "info-tile");
    const label = el("span", "", value);
    if (title === "Email" && p.email) {
      const mail = el("a", "", value);
      mail.href = "mailto:" + p.email;
      label.replaceChildren(mail);
    }
    tile.append(el("strong", "", title), label);
    info.append(tile);
  }
  const grid = el("div", "social-qr-grid");
  for (const [platform, url] of Object.entries(social)) {
    if (!url) continue;
    const link = el("a", "social-qr");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", "Open " + platform + " profile");
    const image = el("img");
    image.alt = platform + " QR code";
    image.width = image.height = 120;
    link.append(image, el("span", "", platform));
    grid.append(link);
  }
  section("Contact & social profiles", "address-card", info, grid);
  paragraph("About me", "user", p.about);
  paragraph("Career objective", "bullseye", p.objective);
  const skills = el("div", "book-skills");
  for (const skill of p.skills) {
    const row = el("div", "skill-bar-row");
    const head = el("div", "skill-bar-head");
    head.append(el("span", "skill-name", skill.name), el("span", "skill-level", skill.level));
    const bar = el("div", "skill-bar");
    const fill = el("span");
    fill.style.setProperty("--level", skill.percent + "%");
    bar.append(fill);
    row.append(head, bar);
    skills.append(row);
  }
  const tools = el("div", "project-meta");
  p.tools.split(",").map(x => x.trim()).filter(Boolean).forEach(item => tools.append(el("span", "", item)));
  if (p.skills.length || p.tools) section("Skills & tools", "code", skills, tools);
  if (p.education.length) section("Education", "graduation-cap", ...p.education.map(item => {
    const entry = el("div", "timeline-item");
    const title = el("h4", "", item.title);
    if (item.period) title.append(" ", el("span", "mini-tag", item.period));
    entry.append(title, el("p", "profile-text", item.description));
    return entry;
  }));
  paragraph("Work preferences", "briefcase", p.preference);
  if (p.interests) section("Interests", "heart", list(p.interests, "interest-list"));
  for (const item of p.extra) section(item.title, "plus", el("p", "profile-text", item.description));
  if (p.declaration) {
    const signature = section("Declaration", "check", el("p", "profile-text", p.declaration), el("strong", "", p.name));
    signature.classList.add("signature");
  }
}

// Generate on first use only. A four-module white margin survives dark mode and printing.
function renderProfileCodes() {
  if (!window.qrcode) return;
  const codes = new Map();
  for (const image of document.querySelectorAll(".social-qr img:not([src])")) {
    const href = image.parentElement.href;
    if (!codes.has(href)) {
      const qr = window.qrcode(0, "M");
      qr.addData(href);
      qr.make();
      codes.set(href, qr.createDataURL(6, 24));
    }
    image.src = codes.get(href);
  }
}
