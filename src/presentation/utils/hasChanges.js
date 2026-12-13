// Whether an edit form differs from the saved record, field by field over the
// form's keys. Extra spaces around a value, and null against "", are no change.
export function hasChanges(form, saved) {
  return Object.keys(form).some((key) => String(form[key] ?? "").trim() !== String(saved[key] ?? "").trim());
}
