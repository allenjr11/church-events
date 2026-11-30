import { expect, test as base, type Page } from "@playwright/test";

export const PASSWORD = "DemoPass123!";
export const ADMIN = "admin@demo.church-events.local";
export const FINANCE = "finance@demo.church-events.local";

/** Draws a cursor that follows the mouse, so recorded videos show what is being clicked. */
const CURSOR_SCRIPT = `
  window.addEventListener("DOMContentLoaded", () => {
    const dot = document.createElement("div");
    dot.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(220,38,38,.35);border:2px solid rgba(220,38,38,.9);transition:transform .08s;left:-40px;top:-40px";
    document.body.appendChild(dot);
    document.addEventListener("mousemove", (e) => { dot.style.left = e.clientX + "px"; dot.style.top = e.clientY + "px"; }, true);
    document.addEventListener("mousedown", () => (dot.style.transform = "scale(.7)"), true);
    document.addEventListener("mouseup", () => (dot.style.transform = ""), true);
  });
`;

export const test = base.extend({
  page: async ({ page }, provide) => {
    if (process.env.E2E_VIDEO) await page.addInitScript(CURSOR_SCRIPT);
    await provide(page);
  },
});

export { expect };

export async function signIn(page: Page, email = ADMIN) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: "Password" }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

/** Picks an option from a shadcn/Radix select identified by its trigger. */
export async function choose(page: Page, trigger: ReturnType<Page["locator"]>, option: string | RegExp) {
  await trigger.click();
  await page.getByRole("option", { name: option }).click();
}

export function isoDaysFromNow(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
