// One label for every admin doctor picker:
// "د. خالد المصري — طب عام · متاح · 3 من 2 — فوق السعة".
// The load is shown as words, and a doctor above capacity is flagged so the
// admin sees it before choosing.
export function isOverCapacity(doctor) {
  return doctor.capacity_limit !== null
    && doctor.capacity_limit !== undefined
    && Number(doctor.active_assignment_count) > Number(doctor.capacity_limit);
}

export function doctorOptionLabel(t, specializationLabel, doctor) {
  const count = Number(doctor.active_assignment_count ?? 0);
  const load = doctor.capacity_limit === null || doctor.capacity_limit === undefined
    ? t("adminIntakes.doctorLoadUnlimited", { count })
    : t("adminIntakes.doctorLoad", { count, limit: doctor.capacity_limit });
  const parts = [
    specializationLabel(doctor.specialization),
    t(`adminIntakes.availabilityValues.${doctor.availability}`),
    load,
  ];
  const label = `${doctor.full_name} — ${parts.join(" · ")}`;
  return isOverCapacity(doctor) ? `${label} — ${t("adminIntakes.overCapacity")}` : label;
}
