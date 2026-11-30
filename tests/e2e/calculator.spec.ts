import { expect, test } from "@playwright/test";

test("shipment input recalculates the displayed savings without JavaScript errors", async ({ page }) => {
  const javascriptErrors: string[] = [];
  page.on("pageerror", (error) => javascriptErrors.push(error.message));

  await page.goto("/premium");

  const shipments = page.getByRole("spinbutton", {
    name: "Количество отправлений в месяц",
  });
  const conditionalShipmentSavings = page.getByRole("spinbutton", {
    name: "Условная выгода на одно отправление в рублях",
  });
  const savingsResult = page
    .locator(".estimate > div")
    .filter({ hasText: "Условная экономия по вашим ставкам" })
    .locator("b");

  await expect(shipments).toBeVisible();
  await shipments.click();
  await page.getByText("Добавить условные суммы выгоды", { exact: true }).click();
  await conditionalShipmentSavings.fill("10");
  await shipments.fill("1");
  await expect(savingsResult).toContainText("10,00");
  await shipments.fill("2");
  await expect(savingsResult).toContainText("20,00");
  await expect(shipments).toHaveValue("2");
  expect(javascriptErrors).toEqual([]);
});
