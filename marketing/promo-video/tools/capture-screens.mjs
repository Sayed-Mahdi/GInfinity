// Take fresh screenshots of YOUR running StalkMoney app for the videos.
//
//   1. Start the app (backend + `npm run dev` in web/), open it once and make sure you're signed in.
//   2. From marketing/promo-video:  npm run capture
//   3. A browser window opens. Sign in there if asked, then press Enter in this terminal.
//
// It saves every page (Midnight Blue dark), the Overview in other designs, and phone views to
// public/shots/ with the file names the videos use. Your login stays in .capture-profile/ (git-ignored).
import { chromium } from "playwright";
import readline from "node:readline/promises";

const APP = process.env.APP_URL || "http://127.0.0.1:3001";
const OUT = "public/shots";
const PAGES = {
  overview: "/", accounts: "/accounts", transactions: "/transactions", analytics: "/analytics", budgets: "/budgets",
  goals: "/goals", investments: "/investments", subscriptions: "/subscriptions", gsuite: "/g-suite", imports: "/imports",
  receipts: "/g-suite/receipts", split: "/g-suite/split", vault: "/g-suite/vault", reimbursements: "/g-suite/reimbursements", settings: "/settings",
};
const THEMES = [["midnight-blue", "light"], ["carbon-signal", "dark"], ["cobalt-pop", "dark"], ["classic-silver", "light"]];
const PHONE = { overview: "/", transactions: "/transactions", subscriptions: "/subscriptions", split: "/g-suite/split", budgets: "/budgets" };

const ctx = await chromium.launchPersistentContext(".capture-profile", {
  headless: false, viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2,
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
await page.goto(APP);
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
await rl.question("\nSign in inside the browser window if needed, then press Enter here to start capturing… ");
rl.close();

async function theme(p, style, mode) {
  await p.evaluate(([s, m]) => { localStorage.setItem("ginfinity-v2-appearance", s); localStorage.setItem("ginfinity-theme", m); }, [style, mode]);
}
async function shoot(p, path, file) {
  await p.goto(APP + path, { waitUntil: "networkidle" }).catch(() => {});
  await p.waitForTimeout(2500); // let charts and logos settle
  await p.screenshot({ path: `${OUT}/${file}.jpg`, type: "jpeg", quality: 90 });
  console.log("  saved", `${OUT}/${file}.jpg`);
}

console.log("Desktop pages (Midnight Blue dark):");
await theme(page, "midnight-blue", "dark");
for (const [name, path] of Object.entries(PAGES)) await shoot(page, path, name);

console.log("Overview in the other designs:");
for (const [style, mode] of THEMES) {
  await theme(page, style, mode);
  await shoot(page, "/", `theme-${style}-${mode}-overview`);
}
await theme(page, "midnight-blue", "dark");

console.log("Phone views:");
// phones get their own context at 3× pixel density, so they stay sharp inside the 3D phone mockups
const phoneCtx = await chromium.launchPersistentContext(".capture-profile-phone", { headless: false, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const phonePage = phoneCtx.pages()[0] ?? (await phoneCtx.newPage());
await phonePage.goto(APP);
const rl2 = readline.createInterface({ input: process.stdin, output: process.stdout });
await rl2.question("Sign in in the phone-sized window too if asked, then press Enter… ");
rl2.close();
await theme(phonePage, "midnight-blue", "dark");
for (const [name, path] of Object.entries(PHONE)) await shoot(phonePage, path, `phone-${name}`);

await phoneCtx.close();
await ctx.close();
console.log("\nDone. Restart `npm run studio` to see the new screenshots in the videos.");
