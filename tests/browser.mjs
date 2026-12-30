// Works the module in a real FOSSBilling in a real browser. The calls to Automatio end at tests/fake-api.mjs.
//   node browser.mjs [address] [address of the stand-in]
// FOSSBilling is a fresh one from tests/install.sh, with the module's zip unpacked in modules/Automatio.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://127.0.0.1:8021";
const api = process.argv[3] ?? "http://127.0.0.1:8099";
const password = "Automatio-demo-1";
mkdirSync("shots", { recursive: true });
const browser = await chromium.launch();
const problems = [];

async function signIn(email) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  page.on("pageerror", (e) => problems.push(`${email}: ${e.message}`));
  await page.goto(`${base}/admin/staff/login`);
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(password);
  await page.locator("[name=password]").press("Enter");
  await page.waitForURL((url) => !url.href.includes("/login"));
  return page;
}
/** FOSSBilling's own admin API, as its pages call it. */
const call = (page, method, data = {}, token = true) =>
  page.evaluate(
    async ([url, body, withToken]) => {
      const csrf = decodeURIComponent(document.cookie.match(/fossbilling_csrf=([^;]+)/)?.[1] ?? "");
      const headers = { "Content-Type": "application/json", ...(withToken ? { "X-CSRF-TOKEN": csrf } : {}) };
      return (await fetch(url, { method: "POST", headers, body: JSON.stringify(body) })).json();
    },
    [`${base}/api/admin/${method}`, data, token]
  );
const ok = async (page, method, data) => {
  const answer = await call(page, method, data);
  assert.equal(answer.error, null, `${method}: ${JSON.stringify(answer.error)}`);
  return answer.result;
};
const refused = async (page, method, data, what, token) => {
  const answer = await call(page, method, data, token);
  assert.match(answer.error?.message ?? "answered", /permission|token|do not have access/i, what);
};
const ticket = (page, id) => page.goto(`${base}/admin/support/ticket/${id}`);
const panel = (page) => page.locator("#automatio-panel");
const box = (page) => page.locator(".automatio-desk__text");
const ask = (page) => page.getByRole("button", { name: "Ask", exact: true }).click();
/** Only the calls of the module: other programs of this computer may open the port too. */
const calls = async () => (await (await fetch(`${api}/calls`)).json()).filter((one) => /fossbilling-automatio/.test(one.agent));
const question = (id) => ({ ticket_id: id, do: "ask", kind: "research", text: "x", intent: "0123456789abcdef0123456789abcdef" });

const admin = await signIn("admin@example.com");
try {
  // FOSSBilling lists the unpacked module and switches it on.
  await admin.goto(`${base}/admin/extension`);
  await admin.locator('a[href*="extension/activate"][href*="id=automatio"]').click();
  await admin.getByRole("button", { name: "Activate" }).click();
  await admin.waitForURL(/extension\/settings\/automatio/);

  const client = await ok(admin, "client/create", { email: "client@automatio.ai", first_name: "Ana", last_name: "Demo", password });
  const open = (subject) => ok(admin, "support/ticket_create", { client_id: client, support_helpdesk_id: 1, subject, content: "Hello, I moved my mail. Which records do I add to my domain? My phone is 555 0100." });
  const first = await open('Which DNS records does "Google Workspace" need? <b>');
  const second = await open("The invoice");

  // Without a key the panel says so.
  await ticket(admin, first);
  await panel(admin).getByText("An API key is missing.").waitFor();
  await panel(admin).getByRole("link", { name: "Set it up" }).click();

  // A wrong key is refused, the right one is kept and never sent back.
  await admin.locator("#automatio-key").fill("wrong-key");
  await admin.getByRole("button", { name: "Check and save" }).click();
  await admin.getByText(/not valid/).first().waitFor();
  assert.equal(await ok(admin, "automatio/key_exists"), false);
  await admin.goto(`${base}/admin/extension/settings/automatio`);
  await admin.locator("#automatio-key").fill("test-key");
  await admin.getByRole("button", { name: "Check and save" }).click();
  await admin.getByText("A key is stored").waitFor();
  assert.ok(!(await admin.content()).includes("test-key"), "the key is in the settings page");
  assert.ok(!JSON.stringify(await ok(admin, "extension/config_get", { ext: "mod_automatio" })).includes("test-key"), "the key is in the settings of the extension");
  await admin.screenshot({ path: "shots/settings.png" });

  // Ask beside the ticket. The button adds the subject, and nothing else of the ticket leaves.
  await ticket(admin, first);
  assert.ok(!(await admin.content()).includes("test-key"), "the key is in the ticket page");
  await box(admin).fill("Answer in five lines. [hostile]");
  await admin.getByRole("button", { name: "Add the subject" }).click();
  assert.match(await box(admin).inputValue(), /\n\nWhich DNS records does "Google Workspace" need\? <b>$|\n\nWhich DNS records does "Google Workspace" need\?$/);
  await ask(admin);
  await panel(admin).getByText("A heat pump moves heat").waitFor({ timeout: 30000 });
  const goal = (await calls()).filter((one) => one.method === "POST" && one.path.endsWith("/agent")).at(-1).body.goal;
  assert.match(goal, /Google Workspace/);
  assert.doesNotMatch(goal, /Ana|automatio\.ai|555/);
  assert.equal(await admin.evaluate(() => window.automatioInjected), undefined);
  assert.equal(await admin.locator('.automatio-desk__answer script, .automatio-desk__answer img, .automatio-desk__answer a[href^="javascript"]').count(), 0);
  await panel(admin).screenshot({ path: "shots/answer.png" });

  // The answer becomes an internal note of this ticket. Code in it stays text.
  await admin.getByRole("button", { name: "Save as internal note" }).click();
  await admin.getByText("Saved as an internal note.").waitFor();
  await ticket(admin, first);
  await admin.getByRole("tab", { name: "Notes" }).or(admin.locator('a[href="#tab-notes"]')).first().click();
  const note = admin.locator("#tab-notes td").filter({ hasText: "Heat pumps in short" });
  await note.waitFor();
  const text = await note.innerText();
  assert.match(text, /\n• It takes heat from the air/);
  assert.match(text, /the first source \(https:\/\/example\.com\/one\)/);
  assert.match(text, /onerror=/);
  assert.equal(await note.locator("*").count(), 0);
  assert.equal(await admin.evaluate(() => window.automatioInjected), undefined);
  await admin.screenshot({ path: "shots/note.png" });

  // Read a page.
  await panel(admin).getByRole("button", { name: "Read a page" }).click();
  await box(admin).fill("https://example.com/");
  await ask(admin);
  await panel(admin).getByText("This page is for examples.").waitFor();

  // The panel stands on tickets only.
  for (const path of ["support", "client", "extension"]) {
    await admin.goto(`${base}/admin/${path}`);
    assert.equal(await panel(admin).count(), 0, path);
  }

  // A task belongs to its ticket and its person, and a call needs the form token.
  const mine = await ok(admin, "automatio/ask", question(first));
  assert.equal(mine.ok, true);
  assert.equal((await ok(admin, "automatio/ask", { ticket_id: first, do: "look", ref: mine.ref })).ok, true);
  assert.equal((await ok(admin, "automatio/ask", { ticket_id: second, do: "look", ref: mine.ref })).ok, false);
  const before = (await calls()).length;
  await refused(admin, "automatio/ask", question(first), "without the form token", false);
  assert.ok((await call(admin, "automatio/ask", question(999999))).error, "a ticket that is not there");

  // Three people: one may ask and read tickets, one may read tickets only, one may ask but not read tickets.
  const may = (...names) => Object.fromEntries([["access", true], ...names.map((name) => [name, true])]);
  const person = async (name, permissions) => {
    const group = await ok(admin, "staff/group_create", { name });
    // FOSSBilling's own page layout asks the module "extension" for the languages.
    await ok(admin, "staff/group_update", { id: group, permissions: { ...permissions, extension: may() } });
    const id = await ok(admin, "staff/create", { email: `${name}@automatio.ai`, name, password, group_id: group, status: "active" });
    return signIn(`${name}@automatio.ai`);
  };
  const helper = await person("helper", { support: may("view"), automatio: may("ask") });
  await ticket(helper, first);
  await box(helper).waitFor();
  const theirs = await ok(helper, "automatio/ask", question(first));
  await assertLater(async () => (await ok(helper, "automatio/ask", { ticket_id: first, do: "look", ref: theirs.ref })).status === "completed");
  await refused(helper, "automatio/ask", { ticket_id: first, do: "draft", ref: theirs.ref }, "a note without the right to change tickets");
  assert.equal((await ok(helper, "automatio/ask", { ticket_id: first, do: "look", ref: mine.ref })).ok, false);
  for (const method of ["key_exists", "key_save", "key_remove"]) await refused(helper, `automatio/${method}`, { api_key: "test-key" }, method);
  await helper.goto(`${base}/admin/extension/settings/automatio`);
  assert.equal(await helper.locator("#automatio-key").count(), 0);

  const between = (await calls()).length;
  const reader = await person("reader", { support: may("view") });
  await ticket(reader, first);
  await reader.getByText("Ticket Summary").waitFor();
  assert.equal(await panel(reader).count(), 0);
  await refused(reader, "automatio/ask", question(first), "without the right to ask");
  const outsider = await person("outsider", { automatio: may("ask") });
  await refused(outsider, "automatio/ask", question(first), "without the right to see tickets");
  assert.equal((await calls()).length, between);
  assert.ok(between > before);

  // Remove the key, then the module. The note stays.
  await admin.goto(`${base}/admin/extension/settings/automatio`);
  await admin.getByRole("link", { name: "Remove the key" }).click();
  await admin.locator(".modal.show").getByRole("button").last().click();
  await admin.getByText("A key is stored").waitFor({ state: "detached" });
  assert.equal(await ok(admin, "automatio/key_exists"), false);
  assert.equal((await ok(admin, "automatio/ask", question(first))).ok, false);
  await ok(admin, "automatio/key_save", { api_key: "test-key" });
  await ok(admin, "extension/deactivate", { type: "mod", id: "automatio" });
  await ticket(admin, first);
  await admin.getByText("Ticket Summary").waitFor();
  assert.equal(await panel(admin).count(), 0);
  if (process.env.KEEP !== "1") {
    await ok(admin, "extension/uninstall", { type: "mod", id: "automatio" });
    assert.equal((await ok(admin, "extension/config_get", { ext: "mod_automatio" })).key, undefined, "the key outlives the module");
    await ticket(admin, first);
    await admin.locator("#tab-notes").getByText("Heat pumps in short").waitFor({ state: "attached" });
  }

  assert.deepEqual(problems, []);
  console.log("The module works in FOSSBilling.");
} catch (error) {
  await admin.screenshot({ path: "shots/failed.png", fullPage: true });
  console.log(problems);
  throw error;
} finally {
  await browser.close();
}

async function assertLater(check) {
  for (let i = 0; i < 20; i++) {
    if (await check()) return;
    await new Promise((done) => setTimeout(done, 1000));
  }
  assert.fail("the task did not end");
}
