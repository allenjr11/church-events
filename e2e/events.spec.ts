import { choose, expect, FINANCE, isoDaysFromNow, signIn, test } from "./helpers";

test("plan an event from a template with a custom type, save it as a template, then clean up", async ({ page }) => {
  const stamp = Date.now().toString(36);
  const eventName = `E2E Leaders Retreat ${stamp}`;
  const customType = `Leaders retreat ${stamp}`;
  const templateName = `E2E template ${stamp}`;

  await signIn(page);
  await page.getByRole("link", { name: "Events", exact: true }).click();
  await page.getByRole("link", { name: "New event" }).click();
  await expect(page.getByRole("heading", { name: "New event" })).toBeVisible();

  // Step 1: template, custom type, timing.
  await choose(page, page.getByLabel("Template"), "Retreat");
  await expect(page.getByText(/Applied “Retreat”/)).toBeVisible();
  await page.getByLabel("Event name").fill(eventName);
  await choose(page, page.getByLabel("Event type"), "New custom type…");
  await page.getByLabel("Custom type name").fill(customType);
  await page.getByLabel("Start date").fill(isoDaysFromNow(120));
  await page.getByLabel("End date").fill(isoDaysFromNow(122));
  await page.getByLabel("Venue / location").fill(`Hilltop Camp ${stamp}`);
  await page.getByLabel("Expected attendees").fill("40");
  await expect(page.getByText("No other events are scheduled at this time.").or(page.getByTestId("conflict-list"))).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 2: the template's requirements are pre-selected; add a custom one.
  await expect(page.getByLabel("Accommodation")).toBeChecked();
  await expect(page.getByLabel("Transport")).toBeChecked();
  await page.getByLabel("Custom requirement").fill("Bibles");
  await page.getByLabel("Unit (optional)").fill("copies");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("list", { name: "Custom requirements" })).toContainText("Bibles");
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 3: quantities are calculated from the retreat's assumptions.
  await expect(page.getByRole("heading", { name: "Requirement quantities" })).toBeVisible();
  await expect(page.getByLabel("Food / meals quantity")).toHaveValue(/^[1-9]\d*$/);
  await expect(page.getByLabel("Bibles quantity")).toBeVisible();
  await page.getByRole("button", { name: "Create event" }).click();

  // Event workspace.
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: eventName })).toBeVisible();
  const eventUrl = page.url();
  const tabs = page.getByRole("navigation", { name: "Event sections" });
  await expect(tabs.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  await expect(tabs.getByText("Budget")).toHaveAttribute("aria-disabled", "true");
  await expect(tabs.getByText("Procurement")).toHaveAttribute("aria-disabled", "true");
  await tabs.getByRole("link", { name: "Plan" }).click();
  await expect(page.getByText("Bibles").first()).toBeVisible();
  await expect(page.getByText(customType).first()).toBeVisible();

  // Save as template and find it on the templates page.
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Save as template" }).click();
  await page.getByLabel("Template name").fill(templateName);
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(page.getByText(`Saved as template “${templateName}”.`)).toBeVisible();

  await page.goto("/events/templates");
  const card = page.getByTestId("church-templates").getByTestId("template-card").filter({ hasText: templateName });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Preview" }).click();
  const preview = page.getByRole("dialog");
  await expect(preview.getByTestId("template-details")).toContainText("Bibles");
  await expect(preview.getByTestId("template-details")).toContainText("Accommodation");
  await preview.getByRole("link", { name: "Use template" }).click();
  await expect(page).toHaveURL(/\/events\/new\?template=/);
  await expect(page.getByRole("heading", { name: "New event" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Template", exact: true })).toContainText(templateName);
  await expect(page.getByRole("combobox", { name: "Event type" })).toContainText(customType);

  // Clean up: delete the template, the event and the custom type.
  await page.goto("/events/templates");
  await card.getByRole("button", { name: `Manage ${templateName}` }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete template" }).click();
  await expect(card).toHaveCount(0);

  await page.goto(eventUrl);
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete event" }).click();
  await page.getByRole("button", { name: "Delete event" }).click();
  await expect(page).toHaveURL(/\/events$/);

  await page.goto("/settings/event-types");
  await page.getByRole("button", { name: `Remove ${customType}` }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByTestId("custom-types")).not.toContainText(customType);
});

test("wizard warns about a venue and equipment clash when editing", async ({ page }) => {
  await signIn(page);
  await page.goto("/events?q=Choir+Rehearsal");
  await page.getByRole("link", { name: "Choir Rehearsal Weekend" }).click();
  await expect(page.getByText(/Overlaps with Youth Conference/).first()).toBeVisible();
  await page.getByRole("link", { name: "Edit" }).click();
  const clash = page.getByTestId("conflict-list");
  await expect(clash).toContainText("Youth Conference");
  await expect(clash).toContainText(/Main Sanctuary/);
});

test("calendar shows month, week, day and list views with clash warnings", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Event Calendar" }).click();
  await expect(page.getByTestId("month-view")).toBeVisible();

  const date = isoDaysFromNow(19);
  await page.goto(`/calendar?view=month&date=${date}`);
  const panel = page.getByTestId("calendar-conflicts");
  await expect(panel).toContainText("Youth Conference");
  await expect(panel).toContainText("Choir Rehearsal Weekend");
  await expect(panel).toContainText(/Shared: .*Main Sanctuary/);

  const views = page.getByRole("navigation", { name: "Calendar view" });
  await views.getByRole("link", { name: "Week" }).click();
  await expect(page.getByTestId("week-view")).toContainText("Choir Rehearsal Weekend");
  await views.getByRole("link", { name: "Day" }).click();
  await expect(page.getByTestId("day-view")).toContainText("Youth Conference");
  await expect(page.getByTestId("day-view")).toContainText("Choir Rehearsal Weekend");
  await views.getByRole("link", { name: "List" }).click();
  await expect(page.getByTestId("list-view")).toContainText("Choir Rehearsal Weekend");

  await page.getByTestId("list-view").getByRole("link", { name: "Choir Rehearsal Weekend" }).click();
  await expect(page.getByRole("heading", { name: "Choir Rehearsal Weekend" })).toBeVisible();
});

test("finance officer can view events but not create them", async ({ page }) => {
  await signIn(page, FINANCE);
  await page.goto("/events");
  await expect(page.getByRole("link", { name: "Youth Conference" })).toBeVisible();
  await expect(page.getByRole("link", { name: "New event" })).toHaveCount(0);
  await page.goto("/events/new");
  await expect(page.getByText(/cannot create or edit events/i)).toBeVisible();
  await page.goto("/events/templates");
  await expect(page.getByRole("link", { name: "Use template" })).toHaveCount(0);
});
