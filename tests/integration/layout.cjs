// Runs against a disposable loopback server. Browser fixtures never write to the local database.
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const server = require("../../server/local-server");
const {validateProfile} = require("../../server/handlers/_shared/profile");
const sizes = [[320,568],[360,740],[390,844],[412,915],[740,360],[844,390],[915,412],[932,430],
  [768,1024],[880,720],[881,720],[1024,768],[1366,768],[1920,1080]];
const errors = [];
const fixtures = {
  profile: require("../../_public/assets/profile.json"),
  github: { languages: [{ name: "C++", size: 1 },{ name: "Python", size: 5 }], monthly: Array(12).fill(2) },
  leetcode: { totalSolved: 9, easySolved: 6, mediumSolved: 2, hardSolved: 1, submissionCalendar: { [Math.floor(Date.now()/1000)]: 1 } },
  projects: [{ title: "Sample project", summary: "Mobile application", tech_stack: ["JavaScript"] }],
  certificates: [{ title: "Sample certificate", issuer: "College" }]
};

async function checkWidth(page, name) {
  const overflows = await page.evaluate(() => {
    const nodes = document.querySelectorAll("#introScreen,.masthead,.dock,.hero-copy,.modal.active > div,.game-modal.active > div,.page,.simple-paper,.modal-top,.feedback-form,.admin-shell,.dashboard-main,#profileFields,#profileForm,body");
    return [...nodes].filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
      .map(el => [el.id || el.className || el.tagName, el.scrollWidth, el.clientWidth]);
  });
  if (overflows.length) errors.push([name,overflows]);
  if (process.env.SNAPSHOT_DIR && /^(360|740|1366)-/.test(name)) {
    await page.screenshot({path:require("node:path").join(process.env.SNAPSHOT_DIR, name + ".png")});
  }
}

async function run() {
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:"chrome"}),
    args:["--enable-unsafe-swiftshader"]
  });
  try {
    const page = await browser.newPage({reducedMotion:"reduce",hasTouch:true,deviceScaleFactor:1});
    page.setDefaultTimeout(6500);
    page.on("pageerror", err => errors.push(err.stack));
    let authenticated = false;
    let revision = 0;
    let contacts = 0;
    let sceneRequests = 0;
    page.on("response", res => {
      if (res.url().startsWith(base) && res.status() >= 400) errors.push([res.status(),res.url()]);
    });
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== base) return route.abort();
      if (url.pathname.endsWith("three.min.js") || url.pathname.endsWith("desk.mjs")) sceneRequests++;
      if (!url.pathname.startsWith("/api/")) return route.continue();
      const key = url.pathname.slice(5);
      if (key === "contact") contacts++;
      if (key === "profile" && route.request().method() === "PUT") {
        const body = route.request().postDataJSON();
        assert.equal(route.request().headers()["x-csrf-token"], "fixture");
        assert.equal(body.revision, revision);
        fixtures.profile = validateProfile(body.data);
        revision++;
      }
      const json = key === "admin/session" ? { authenticated, csrfToken:"fixture", expiresAt:Date.now()+1800000, user:{email:"browser-test@example.org"} }
        : { ok:true, data:fixtures[key] || [], revision, source:"fixture" };
      return route.fulfill({json});
    });
    await page.goto(base);
    await page.locator("#projectsApiStatus").filter({hasText:"Loading"}).waitFor({state:"hidden"});
    for (const [width,height] of sizes) {
      await page.setViewportSize({width,height});
      await checkWidth(page,width+"-home");
      for (const [button,id] of Object.entries({profileBtn:"portfolioModal",resumeBtn:"simpleViewModal",
        contactBtn:"feedbackModal",gitBtn:"snakeModal",codeBtn:"leetcodeModal",playBtn:"gameModal"})) {
        await page.locator("#"+button).click();
        await page.locator("#"+id+".active").waitFor();
        if (id === "portfolioModal" || id === "simpleViewModal") {
          const codes = page.locator("#"+id+" .social-qr img[src]");
          await codes.last().waitFor();
          assert.equal(await codes.count(),4);
          assert.equal(await codes.first().evaluate(img => img.parentElement.href), "https://www.instagram.com/__vishwas29/");
        }
        if (id === "portfolioModal") {
          assert.equal(await page.locator("#resumeBookPage").isVisible(),true);
          if (width <= 880 || (width <= 1024 && height <= 520)) {
            assert.equal(await page.locator("#projectsBookPage").isVisible(),false);
            await page.locator("#nextPageBtn").click();
            assert.equal(await page.locator("#projectsBookPage").isVisible(),true);
            await checkWidth(page,width+"-work");
            await page.locator("#prevPageBtn").click();
          } else {
            assert.equal(await page.locator("#projectsBookPage").isVisible(),true);
            const [left,right] = await page.locator(".page").evaluateAll(pages => pages.map(p => p.clientWidth));
            assert.ok(Math.abs(left-right) < 24 && left > width * 0.34);
          }
        }
        if (id === "simpleViewModal") {
          assert.match(await page.locator("#simplePaper").innerText(),/Sample project/);
          await page.locator("#collapseResume").click();
          assert.equal(await page.locator("#simplePaper details[open]").count(),0);
          await page.locator("#expandResume").click();
        }
        if (id === "snakeModal") await page.locator("#githubLanguages").getByText("Python",{exact:true}).waitFor();
        if (id === "leetcodeModal") await page.locator(".lc-cell").first().waitFor();
        await checkWidth(page,width+"-"+id);
        if (id === "feedbackModal" && width === 360) {
          await page.locator("#feedbackName").fill("Test visitor");
          await page.locator("#feedbackEmail").fill("test@example.org");
          await page.locator("#feedbackText").fill("Mobile contact form");
          await page.locator("#saveFeedbackBtn").click();
          await page.getByText(/message has been saved/).waitFor();
        }
        if (id === "gameModal" && width === 360) {
          await page.locator(".cell").first().click();
          await page.locator("#resetGameBtn").click();
          await page.waitForTimeout(700);
          assert.equal(await page.locator(".cell.o").count(),0);
        }
        await page.keyboard.press("Escape");
        assert.equal(await page.locator(".modal.active,.game-modal.active").count(),0);
        assert.equal(await page.evaluate(()=>document.activeElement.id),button);
      }
      console.log("Checked",width,height);
    }
    assert.equal(contacts,1);
    assert.equal(sceneRequests,0);
    for (authenticated of [false,true]) {
      await page.goto(base+"/admin/");
      await page.locator(authenticated ? "#appView" : "#loginView").waitFor();
      for (const [width,height] of sizes) {
        await page.setViewportSize({width,height});
        if (!authenticated) await checkWidth(page,width+"-login");
        else for (const tab of await page.locator("[data-tab]").all()) {
          if (await page.locator("#mobileNavToggle").isVisible()) await page.locator("#mobileNavToggle").click();
          await tab.click();
          const name = await tab.getAttribute("data-tab");
          if (name === "profile") {
            await page.waitForSelector("#profileFields input[name=name]");
            assert.deepEqual(await page.locator("#appView").evaluate(el => [el.clientWidth,el.clientHeight]), [width,height]);
            if (width === 360 || width === 1366) {
              for (const section of await page.locator("#profileSections button").all()) {
                await section.click();
                await checkWidth(page,width+"-editor-"+await section.innerText());
              }
              await page.locator("#profileSections button").first().click();
            }
            if (width === 360) {
              await page.locator("#profileForm [name=name]").fill("Test author");
              await page.locator("#profileForm input[type=file]").setInputFiles("_public/assets/images/profile.jpg");
              await page.locator(".photo-control img[src^='data:image/jpeg']").waitFor();
              await page.locator("#profileSections").getByText("Custom sections").click();
              await page.getByText("+ Add section").click();
              await page.locator(".form-grid.extra input").fill("Languages");
              await page.locator(".form-grid.extra textarea").fill("English and Hindi");
              await page.locator("#profileSections").getByText("Skills").click();
              await page.getByLabel("Move skill 1 down").click();
              await page.locator("#profileSections").getByText("Home").click();
              await page.locator("#profileSave").click();
              await page.getByText(/Profile saved/).waitFor();
              assert.equal(revision, 1);
              assert.equal(fixtures.profile.skills[0].name,"Python");
              assert.match(fixtures.profile.photo,/^data:image\/jpeg/);
            }
          }
          await checkWidth(page,width+"-admin-"+name);
        }
      }
    }
    await page.goto(base);
    await page.locator("#heroName").filter({hasText:"Test author"}).waitFor();
    assert.equal(await page.locator("#profileContent h2").innerText(), "Test author");
    assert.match(await page.locator("#profileContent").textContent(),/English and Hindi/);
    await page.click("#resumeBtn");
    await page.locator("#simplePaper").getByText("English and Hindi").waitFor();
    await page.keyboard.press("Escape");
    if (process.env.CHECK_WEBGL === "1") {
      await page.setViewportSize({width:360, height:740});
      await page.click("#beginBtn");
      await page.waitForSelector("#globeTarget.active", { timeout:30000 });
      await page.click("#globeTarget");
      await page.click("#exitGlobe");
      for (const [target, modal] of [["file","portfolio"],["pen","feedback"],["controller","game"]]) {
        await page.click("#mobileNavRight");
        await page.click("#"+target+"Target");
        await page.waitForSelector("#"+modal+"Modal.active");
        await page.keyboard.press("Escape");
      }
      await page.setViewportSize({width:915,height:412});
      await page.waitForSelector("#controllerTarget.active");
      await page.setViewportSize({width:1280,height:780});
      await page.waitForSelector("#globeTarget.active");
      assert.equal(await page.locator(".click-target.active").count(),4);
      await page.click("#restartBtn");
      await page.reload();
    }
    await page.evaluate(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await page.locator("#beginBtn").click();
    await page.getByText(/3D is unavailable/).waitFor();
    await page.locator("#resumeBtn").click();
    await page.locator("#simpleViewModal.active").waitFor();
    await page.keyboard.press("Escape");
    Object.assign(fixtures.profile, {showGitHub:false, showDesk:false, showProjects:false, showCertificates:false, showGame:false, showContact:false, instagram:""});
    await page.reload();
    await page.locator("#heroName").filter({hasText:"Test author"}).waitFor();
    for (const id of ["gitBtn","beginBtn","playBtn","contactBtn"]) assert.equal(await page.locator("#"+id).isVisible(),false);
    await page.click("#resumeBtn");
    assert.equal(await page.locator("#simplePaper .social-qr").count(),3);
    assert.doesNotMatch(await page.locator("#simplePaper").innerText(), /Sample project|Sample certificate/);
    assert.deepEqual(errors,[]);
    console.log("Layouts, admin tabs, game reset, contact and WebGL fallback passed.");
  } finally { await browser.close(); }
}
run().catch(err=>{console.error(JSON.stringify(errors),err);process.exitCode=1;}).finally(()=>server.close());
