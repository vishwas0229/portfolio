window.profileEditor = (() => {
  const form = $("profileForm");
  const fields = $("profileFields");
  const nav = $("profileSections");
  const status = $("profileStatus");
  const save = $("profileSave");
  const reload = $("profileReload");
  const groups = {
    Home: [
      ["name", "Name", 54], ["role", "Role", 60], ["location", "Location", 80],
      ["cover", "Cover image path or HTTPS URL", 500], ["intro", "Introduction", 420, "area"],
      ["photo", "Photo path or HTTPS URL", 500], ["finalTitle", "Closing title", 100],
      ["finalNote", "Closing message", 1000, "area"]
    ],
    Resume: [
      ["degree", "Degree", 80], ["headline", "Headline", 90], ["summary", "Summary", 1500, "area"],
      ["about", "About me", 3000, "area"], ["objective", "Career objective", 2000, "area"],
      ["preference", "Work preferences", 1200, "area"], ["interests", "Interests (one per line)", 1200, "area"],
      ["declaration", "Declaration", 1200, "area"], ["highlights", "Profile highlights on page two (one per line)", 2400, "area"]
    ],
    Skills: [["tools", "Tools (comma separated)", 600], "skills"],
    Education: ["education"],
    "Custom sections": ["extra"],
    "Contact & social": [
      ["phone", "Displayed phone", 40], ["email", "Public email", 160, "email"],
      ["emailLabel", "Email display text (optional)", 160], ["github", "GitHub username", 39],
      ["leetcode", "LeetCode username", 40], ["linkedin", "LinkedIn URL", 250, "url"],
      ["instagram", "Instagram URL", 250, "url"], ["x", "X URL", 250, "url"],
      ["contactIntro", "Contact form introduction", 250, "area"], ["greeting", "Welcome message", 450, "area"]
    ],
    Visibility: [
      ["showDesk", "3D desk"], ["showGame", "Tic-tac-toe"], ["showContact", "Contact form"],
      ["showGitHub", "GitHub activity"], ["showLeetCode", "LeetCode stats"],
      ["showProjects", "Projects"], ["showCertificates", "Certificates"]
    ]
  };
  const lists = {
    skills: ["skill", ["name", "Skill", 90], ["level", "Level", 40], ["percent", "Progress (%)", 100, "number"]],
    education: ["qualification", ["title", "Qualification", 160], ["period", "Period", 60], ["description", "Details", 600, "area"]],
    extra: ["section", ["title", "Section heading", 80], ["description", "Content", 2000, "area"]]
  };
  let current = "Home", data, revision, dirty = false, generation = 0;
  const node = (tag, cls, text = "") => {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    return el;
  };
  function button(text, action) {
    const el = node("button", "ghost", text);
    el.type = "button";
    el.addEventListener("click", action);
    return el;
  }
  function note(message, error = false) {
    status.textContent = message;
    status.classList.toggle("editor-error", error);
  }
  function busy(value) {
    fields.disabled = value || revision == null;
    save.disabled = fields.disabled;
    reload.disabled = value;
  }
  function changed() {
    dirty = true;
    note("Unsaved changes");
  }
  function select(name) {
    current = name;
    for (const item of nav.children) item.setAttribute("aria-pressed", item.textContent === name);
    for (const panel of fields.children) panel.hidden = panel.dataset.group !== name;
  }
  function inputFor(record, [key, title, max, type = "text"]) {
    const check = typeof record[key] === "boolean";
    const label = node("label", check ? "editor-toggle" : type === "area" ? "wide" : "", title);
    const input = node(type === "area" ? "textarea" : "input", "");
    if (type !== "area") input.type = check ? "checkbox" : type;
    if (record === data) input.name = key;
    input.required = record === data ? ["name","intro","role","github","leetcode"].includes(key)
      : ["title","name","percent"].includes(key);
    if (check) {
      input.checked = record[key];
      label.prepend(input);
    } else {
      if (type === "number") {
        input.min = 0;
        input.max = max;
      } else input.maxLength = max;
      input.value = key === "photo" && record[key].startsWith("data:") ? "" : record[key] ?? "";
      label.append(input);
    }
    input.addEventListener("input", () => {
      record[key] = check ? input.checked : type === "number" ? input.valueAsNumber : input.value;
      changed();
    });
    return label;
  }
  function renderList(key) {
    const [title, ...schema] = lists[key];
    const rows = data[key];
    const box = node("div", "editor-list wide");
    const add = button("+ Add " + title, () => {
      rows.push(key === "skills" ? {name:"", level:"", percent:50} :
        key === "extra" ? {title:"", description:""} : {title:"", period:"", description:""});
      refresh(rows.length - 1);
    });
    function refresh(focus) {
      box.replaceChildren();
      rows.forEach((item, index) => {
        const card = node("div", "editor-row");
        const controls = node("div", "editor-controls");
        controls.append(node("strong", "", title + " " + (index + 1)));
        for (const [direction, text] of [[-1,"↑"],[1,"↓"]]) {
          const next = index + direction;
          const move = button(text, () => {
            [rows[next], rows[index]] = [rows[index], rows[next]];
            refresh(next);
          });
          move.disabled = !rows[next];
          move.setAttribute("aria-label", "Move " + title + " " + (index + 1) + (direction === 1 ? " down" : " up"));
          controls.append(move);
        }
        controls.append(button("Remove", () => { rows.splice(index, 1); refresh(index); }));
        const grid = node("div", "form-grid " + key);
        schema.forEach(entry => grid.append(inputFor(item, entry)));
        card.append(controls, grid);
        box.append(card);
      });
      add.disabled = rows.length >= 30;
      box.append(add);
      if (focus != null) {
        changed();
        (box.children[focus]?.querySelector("input") || add).focus();
      }
    }
    refresh();
    return box;
  }
  function photoControl() {
    const row = node("div", "wide photo-control");
    const preview = node("img", "");
    preview.alt = "Profile preview";
    const path = row.appendChild(inputFor(data, groups.Home.find(entry => entry[0] === "photo"))).querySelector("input");
    const label = node("label", "", "Or upload a photo (up to 8 MB)");
    const upload = node("input", "");
    upload.type = "file";
    upload.accept = "image/png,image/jpeg,image/webp";
    label.append(upload);
    function update() {
      preview.hidden = !data.photo;
      if (data.photo) preview.src = data.photo;
      else preview.removeAttribute("src");
      path.placeholder = data.photo.startsWith("data:") ? "Uploaded photo" : "/assets/images/profile.jpg";
    }
    path.addEventListener("change", update);
    upload.addEventListener("change", async () => {
      const file = upload.files[0];
      if (!file) return;
      const request = generation;
      busy(true);
      try {
        if (file.size > 8388608 || !upload.accept.split(",").includes(file.type)) throw Error();
        const image = new Image();
        const url = URL.createObjectURL(file);
        image.src = url;
        try { await image.decode(); } finally { URL.revokeObjectURL(url); }
        if (generation !== request) return;
        const canvas = node("canvas", "");
        const scale = Math.min(1, 440 / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        const jpeg = canvas.toDataURL("image/jpeg", 0.85);
        if (jpeg.length > 280000) throw Error();
        data.photo = jpeg;
        path.value = "";
        changed();
        update();
      } catch {
        if (generation === request) note("Choose a smaller JPEG, PNG or WebP photo.", true);
      } finally {
        upload.value = "";
        if (generation === request) busy(false);
      }
    });
    row.prepend(preview);
    row.append(label, button("Remove photo", () => {
      path.value = data.photo = "";
      update();
      changed();
    }));
    update();
    return row;
  }
  function render(result) {
    data = result.data;
    revision = result.revision;
    dirty = false;
    nav.replaceChildren();
    fields.replaceChildren();
    for (const [name, items] of Object.entries(groups)) {
      nav.append(button(name, () => select(name)));
      const panel = node("section", "form-panel form-grid");
      panel.dataset.group = name;
      panel.setAttribute("aria-label", name);
      for (const entry of items) {
        if (typeof entry === "string") panel.append(renderList(entry));
        else if (entry[0] === "photo") panel.append(photoControl());
        else panel.append(inputFor(data, entry));
      }
      fields.append(panel);
    }
    select(current);
  }
  async function load(force = false) {
    if (!force && (data || reload.disabled)) return;
    if (dirty && !confirm("Discard unsaved changes and reload the profile?")) return;
    const request = ++generation;
    busy(true);
    note("Loading profile…");
    try {
      const result = await api("/api/profile");
      if (generation !== request) return;
      render(result);
      if (revision == null) note("Run npm run db:setup, then reload the profile.", true);
      else note("Ready to edit");
    } catch (error) {
      if (generation === request) note(error.message, true);
    } finally {
      if (generation === request) busy(false);
    }
  }
  form.addEventListener("invalid", event => {
    const panel = event.target.closest("[data-group]");
    if (panel?.hidden && !form.querySelector("[data-group]:not([hidden]) :invalid")) select(panel.dataset.group);
  }, true);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (save.disabled) return;
    const request = generation;
    busy(true);
    note("Saving…");
    try {
      const result = await api("/api/profile", {method:"PUT", csrf:true, body:JSON.stringify({data, revision})});
      if (generation !== request) return;
      render(result);
      note("Profile saved. Refresh the portfolio to see your changes.");
    } catch (error) {
      if (generation === request) note(error.message, true);
    } finally {
      if (generation === request) busy(false);
    }
  });
  reload.addEventListener("click", () => load(true));
  function reset() {
    generation++;
    dirty = false;
    data = revision = null;
    fields.replaceChildren();
    nav.replaceChildren();
    busy(false);
    note("");
  }
  return {load, reset};
})();
