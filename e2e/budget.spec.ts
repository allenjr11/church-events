import type { Page } from "@playwright/test";

import { choose, expect, FINANCE, isoDaysFromNow, signIn, test } from "./helpers";

async function signOutAndIn(page: Page, email?: string) {
  await page.context().clearCookies();
  await signIn(page, email);
}

async function createRetreat(page: Page, name: string) {
  await page.goto("/events/new");
  await choose(page, page.getByLabel("Template"), "Retreat");
  await expect(page.getByText(/Applied “Retreat”/)).toBeVisible();
  await page.getByLabel("Event name").fill(name);
  await page.getByLabel("Start date").fill(isoDaysFromNow(150));
  await page.getByLabel("End date").fill(isoDaysFromNow(152));
  await page.getByLabel("Venue / location").fill("Bagamoyo Retreat Centre");
  await page.getByLabel("Expected attendees").fill("40");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Create event" }).click();
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
  return page.url();
}

test("build a budget from a template, price it, and get it approved", async ({ page }) => {
  test.setTimeout(240_000);
  const stamp = Date.now().toString(36);
  const eventName = `E2E Budget Retreat ${stamp}`;
  const coach = `E2E coach hire ${stamp}`;

  await signIn(page);

  // A catalog price the budget will use.
  await page.getByRole("link", { name: "Price Catalog" }).click();
  await page.getByRole("button", { name: "Add price" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Item").fill(coach);
  await dialog.getByLabel("Unit", { exact: true }).fill("vehicle-days");
  await dialog.getByLabel("Unit price").fill("300000");
  await choose(page, dialog.getByLabel("Category"), "Transport");
  await dialog.getByRole("button", { name: "Add price" }).click();
  await expect(page.getByText(`Added “${coach}” to the catalog.`)).toBeVisible();
  await expect(page.getByTestId("catalog-row").filter({ hasText: coach })).toContainText("TZS 300,000");

  // New event from the Retreat template: its budget categories are applied in order, without a contingency line.
  const eventUrl = await createRetreat(page, eventName);
  await page.getByRole("navigation", { name: "Event sections" }).getByRole("link", { name: "Budget" }).click();
  await expect(page).toHaveURL(/\/budget$/);
  const sections = page.getByTestId("budget-category");
  await expect(sections.first()).toContainText("Transport");
  await expect(sections.nth(1)).toContainText("Fuel & Logistics");
  await expect(sections.nth(2)).toContainText("Accommodation");
  await expect(sections.filter({ hasText: "Contingency" })).toHaveCount(0);
  await expect(page.getByTestId("approval-blocker")).toContainText("Add budget items");

  // Smart quantities: meals from attendance, priced from the catalog.
  await page.getByRole("button", { name: "Smart quantities" }).click();
  dialog = page.getByRole("dialog");
  const meals = dialog.getByTestId("calc-line-main");
  await expect(meals).toContainText(/people × 3 plates × 3 days/);
  await expect(dialog.getByTestId("calc-assumptions")).toContainText("Each attendee has 3 plates per day");
  await choose(page, meals.getByLabel("Price source"), "From the price catalog");
  await choose(page, meals.getByLabel("Catalog price"), /Lunch \(rice/);
  await dialog.getByRole("button", { name: "Add 1 line to budget" }).click();
  await expect(page.getByText("Added 1 Food & meals item.")).toBeVisible();
  const mealRow = page.getByTestId("budget-item").filter({ hasText: "Meals" });
  await expect(mealRow).toContainText("Price catalog");
  await expect(mealRow.getByTestId("item-explanation")).toContainText("× 3 plates × 3 days");

  // Transport: vehicles from seats, fuel from distance; fuel left unpriced for now.
  await page.getByRole("button", { name: "Smart quantities" }).click();
  dialog = page.getByRole("dialog");
  await choose(page, dialog.getByLabel("Calculate"), "Transport");
  await dialog.getByLabel("People to transport (people)").fill("45");
  await dialog.getByLabel("Distance one way (km)").fill("80");
  await dialog.getByLabel("Fuel use (litres / 100 km)").fill("12");
  const vehicles = dialog.getByTestId("calc-line-vehicles");
  await expect(vehicles).toContainText("6 vehicle-days");
  await expect(vehicles).toContainText("45 people ÷ 30 seats = 2 vehicles × 3 days");
  await expect(dialog.getByTestId("calc-line-fuel")).toContainText("116 litres");
  await choose(page, vehicles.getByLabel("Price source"), "From the price catalog");
  await choose(page, vehicles.getByLabel("Catalog price"), new RegExp(coach));
  await expect(vehicles).toContainText("TZS 1,800,000");
  await dialog.getByRole("button", { name: "Add 2 lines to budget" }).click();
  await expect(page.getByText("Added 2 Transport items.")).toBeVisible();

  // An unpriced item blocks approval and is flagged.
  await expect(page.getByTestId("budget-alerts")).toContainText("1 item has no price yet");
  await expect(page.getByRole("button", { name: "Request approval" })).toBeDisabled();
  const fuelRow = page.getByTestId("budget-item").filter({ hasText: "Fuel for transport" });
  await expect(fuelRow).toContainText("Needs a price");
  await fuelRow.getByRole("button", { name: "Actions for Fuel for transport" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("How the quantity was calculated");
  await choose(page, dialog.getByLabel("Price source"), "From the price catalog");
  await choose(page, dialog.getByLabel("Catalog price"), /Diesel/);
  await expect(dialog.getByTestId("item-total-preview")).toContainText("TZS 371,200");
  await dialog.getByRole("button", { name: "Save item" }).click();
  await expect(page.getByText("Item updated.")).toBeVisible();
  await expect(page.getByText(/has no price yet/)).toHaveCount(0);

  // A manual item with a price the organizer knows.
  await page.getByRole("button", { name: "Add item" }).first().click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Item" }).fill("Retreat booklets");
  await choose(page, dialog.getByLabel("Category"), "Printing");
  await dialog.getByLabel("Quantity").fill("40");
  await dialog.getByLabel("Unit", { exact: true }).fill("copies");
  await choose(page, dialog.getByLabel("Price source"), "I know the price");
  await dialog.getByLabel("Unit price (TZS)").fill("2500");
  await expect(dialog.getByTestId("item-total-preview")).toContainText("TZS 100,000");
  await dialog.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByText("Added “Retreat booklets”.")).toBeVisible();
  await expect(page.getByTestId("budget-item").filter({ hasText: "Retreat booklets" })).toContainText("Entered by user");

  // Reorder categories: Printing moves above Medical.
  const printing = sections.filter({ hasText: "Printing" });
  const printingIndexBefore = await sections.evaluateAll((els) => els.findIndex((e) => e.textContent?.includes("Printing")));
  await printing.getByRole("button", { name: "Move Printing up" }).click();
  await expect
    .poll(() => sections.evaluateAll((els) => els.findIndex((e) => e.textContent?.includes("Printing"))))
    .toBe(printingIndexBefore - 1);

  // Contingency set for this event only.
  await page.getByRole("button", { name: "Currency & contingency" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Contingency (%)").fill("5");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Budget settings saved.")).toBeVisible();
  const summary = page.getByTestId("budget-summary");
  await expect(summary).toContainText("Contingency (5%)");
  const grandTotal = (await summary.getByText(/^TZS [\d,]+$/).nth(2).textContent())!;

  // Request approval; the requester cannot approve their own budget.
  await page.getByRole("button", { name: "Request approval" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Note for the approver (optional)").fill("Fuel priced at today's pump price.");
  await dialog.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page.getByText("Budget submitted for approval.")).toBeVisible();
  const pendingPanel = page.getByTestId("pending-approval");
  await expect(pendingPanel).toContainText(grandTotal);
  await expect(pendingPanel).toContainText("another approver must decide it");
  await expect(pendingPanel.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await expect(page.getByTestId("budget-alerts")).toContainText("locked");
  await expect(page.getByRole("button", { name: "Add item" })).toBeDisabled();

  // Finance officer reviews it from the Budgets page.
  await signOutAndIn(page, FINANCE);
  await page.getByRole("link", { name: "Budgets" }).click();
  await page.getByTestId("pending-budgets").getByRole("link", { name: new RegExp(eventName) }).click();
  await expect(page).toHaveURL(/\/budget#approval$/);
  await pendingPanel.getByRole("button", { name: "Reject" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Reject budget" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Give a reason");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await pendingPanel.getByRole("button", { name: "Approve" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Approve budget" }).click();
  await expect(page.getByText("Budget approved.")).toBeVisible();
  await expect(summary).toContainText(`Approved budget${grandTotal}`);
  await expect(page.getByTestId("budget-item").first()).toContainText("Approved");
  await expect(page.getByTestId("approval-history")).toContainText("Approved");

  // The catalog price changes later: the budget flags it, and using it sends the item back to draft.
  await page.goto("/price-catalog?q=" + encodeURIComponent(coach));
  const coachRow = page.getByTestId("catalog-row").filter({ hasText: coach });
  await coachRow.getByRole("button", { name: `Actions for ${coach}` }).click();
  await page.getByRole("menuitem", { name: "Edit price" }).click();
  await page.getByRole("dialog").getByLabel("Unit price").fill("320000");
  await page.getByRole("dialog").getByRole("button", { name: "Save price" }).click();
  await expect(page.getByText("Price updated.")).toBeVisible();

  await page.goto(`${eventUrl}/budget`);
  const vehicleRow = page.getByTestId("budget-item").filter({ hasText: "Vehicle hire" });
  await expect(vehicleRow).toContainText("Catalog now TZS 320,000");
  await vehicleRow.getByRole("button", { name: "Actions for Vehicle hire" }).click();
  await page.getByRole("menuitem", { name: "Use current catalog price" }).click();
  await expect(page.getByText("Price updated from the catalog.")).toBeVisible();
  await expect(vehicleRow).toContainText("Draft");
  await expect(vehicleRow).toContainText("TZS 1,920,000");
  await expect(page.getByTestId("budget-alerts")).toContainText("since it was approved");

  // Clean up as the admin.
  await signOutAndIn(page);
  await page.goto(eventUrl);
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete event" }).click();
  await page.getByRole("button", { name: "Delete event" }).click();
  await expect(page).toHaveURL(/\/events$/);
  await page.goto("/price-catalog?q=" + encodeURIComponent(coach));
  await coachRow.getByRole("button", { name: `Actions for ${coach}` }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete price" }).click();
  await expect(coachRow).toHaveCount(0);
});

test("stale prices are flagged on the catalog and on budgets that use them", async ({ page }) => {
  await signIn(page);
  await page.goto("/events?q=Youth+Conference");
  await page.getByRole("link", { name: "Youth Conference" }).click();
  await page.getByRole("navigation", { name: "Event sections" }).getByRole("link", { name: "Budget" }).click();
  await expect(page.getByTestId("budget-alerts")).toContainText("1 catalog price is older than 90 days");
  await expect(page.getByTestId("budget-item").filter({ hasText: "Sound system hire" })).toContainText(/Price \d+ days old/);

  await page.getByRole("link", { name: "Price Catalog" }).click();
  await expect(page.getByTestId("stale-alert")).toContainText("1 price is older than 90 days");
  await page.getByLabel("Stale only").click();
  await expect(page).toHaveURL(/stale=1/);
  await expect(page.getByTestId("catalog-row")).toHaveCount(1);
  await expect(page.getByTestId("catalog-row")).toContainText("PA sound system hire");

  // A shorter threshold flags more prices; restore it afterwards.
  await page.goto("/settings/budget");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Price is stale after (days)").fill("30");
  await expect(page.getByLabel("Price is stale after (days)")).toHaveValue("30");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Budget settings saved.")).toBeVisible();
  await page.goto("/price-catalog");
  await expect(page.getByTestId("stale-alert")).toContainText(/[2-9] prices are older than 30 days/);
  await page.goto("/settings/budget");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Price is stale after (days)").fill("90");
  await expect(page.getByLabel("Price is stale after (days)")).toHaveValue("90");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Budget settings saved.")).toBeVisible();
});

test("church budget categories can be added, reordered and removed", async ({ page }) => {
  const name = `E2E Category ${Date.now().toString(36)}`;
  await signIn(page);
  await page.goto("/settings/budget");
  await page.getByRole("button", { name: "Add category" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: "Save category" }).click();
  await expect(page.getByText(`Added category “${name}”.`)).toBeVisible();
  const list = page.getByTestId("category-list").getByRole("listitem");
  await expect(list.last()).toContainText(name);
  await page.getByRole("button", { name: `Move ${name} up` }).click();
  await expect(list.last()).not.toContainText(name);
  await page.getByRole("button", { name: `Delete ${name}` }).click();
  await expect(page.getByText(`Deleted “${name}”.`)).toBeVisible();
  await expect(page.getByTestId("category-list")).not.toContainText(name);
});

test("budgets are private to each church", async ({ page }) => {
  await signIn(page);
  await page.goto("/events?q=Youth+Conference");
  await page.getByRole("link", { name: "Youth Conference" }).click();
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
  const budgetUrl = `${page.url()}/budget`;

  await signOutAndIn(page, "hope@demo.church-events.local");
  await page.goto(budgetUrl);
  await expect(page.getByText("Event not found")).toBeVisible();
  await page.goto("/budgets?scope=all");
  await expect(page.getByTestId("budgets-table").or(page.getByText("No events here"))).toBeVisible();
  await expect(page.getByText("Youth Conference")).toHaveCount(0);
  await page.goto("/price-catalog");
  await expect(page.getByText("PA sound system hire")).toHaveCount(0);
});
