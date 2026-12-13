import { expect } from "@playwright/test";

// The rule every edit form follows: Save is off until something differs from
// the saved value, and off again once the change is undone. Extra spaces around
// a text value are not a change.
export async function expectSaveFollowsChanges(save, field, saved, changed) {
  await expect(save).toBeDisabled();
  await field.fill(changed);
  await expect(save).toBeEnabled();
  await field.fill(saved);
  await expect(save).toBeDisabled();
}
