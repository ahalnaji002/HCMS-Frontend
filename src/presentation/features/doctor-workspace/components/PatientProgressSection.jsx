import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useApplicationServices } from "@/app/useApplicationServices";
import { Badge, Card, cx, EmptyState, ErrorState, LoadingState, StatusBadge } from "@/presentation/components/ui";
import { useFormatDate } from "@/presentation/hooks/useFormatDate";

function Stat({ id, label, value, tone }) {
  return (
    <div className="min-w-0 rounded-xl bg-background p-4">
      <dt className="text-xs font-semibold text-text-secondary">{label}</dt>
      <dd data-testid={id} className={cx("mt-1 text-2xl font-bold", tone === "warning" && "text-amber-700 dark:text-warning")}>{value}</dd>
    </div>
  );
}

function ItemList({ children }) {
  return <ul className="mt-4 space-y-3">{children}</ul>;
}

function Item({ children }) {
  return <li className="min-w-0 break-words rounded-xl bg-background p-4 text-sm leading-6">{children}</li>;
}

function isEmptyProgress(progress) {
  return progress.plans.length === 0 && progress.recent_medical_notes.length === 0;
}

/** The Doctor's read-only summary of a patient's Progress (FR-3.4). */
function PatientProgressSection({ patientId, onAccessDenied }) {
  const { t } = useTranslation();
  const { doctorWorkspace } = useApplicationServices();
  const { date, dateTime } = useFormatDate();
  const [progress, setProgress] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    doctorWorkspace.getPatientProgress(patientId)
      .then((response) => {
        if (active) setProgress(response.data.progress);
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.response?.status === 403) onAccessDenied();
        else setFailed(true);
      });
    return () => { active = false; };
  }, [doctorWorkspace, patientId, onAccessDenied, attempt]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((value) => value + 1);
  }, []);

  if (failed) return <ErrorState message={t("patientProgress.loadError")} onRetry={retry} />;
  if (!progress) return <LoadingState label={t("patientProgress.loading")} />;
  if (isEmptyProgress(progress)) {
    return <EmptyState title={t("patientProgress.emptyTitle")} description={t("patientProgress.emptyHint")} />;
  }

  const { summary } = progress;
  const plans = summary.treatment_plans;
  const appointments = summary.appointments;

  return (
    <div className="space-y-6">
      <Card
        title={t("patientProgress.title")}
        description={t("patientProgress.description")}
      >
        <h3 className="text-base font-bold">{t("patientProgress.plansTitle")}</h3>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat id="progress-plans-total" label={t("patientProgress.total")} value={plans.total} />
          <Stat id="progress-plans-active" label={t("patientProgress.statuses.ACTIVE")} value={plans.active} />
          <Stat id="progress-plans-completed" label={t("patientProgress.statuses.COMPLETED")} value={plans.completed} />
          <Stat id="progress-plans-cancelled" label={t("patientProgress.statuses.CANCELLED")} value={plans.cancelled} />
        </dl>

        <h3 className="mt-6 text-base font-bold">{t("patientProgress.appointmentsTitle")}</h3>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat id="progress-appointments-completed" label={t("patientProgress.appointmentStates.completed")} value={appointments.completed} />
          <Stat id="progress-appointments-cancelled" label={t("patientProgress.appointmentStates.cancelled")} value={appointments.cancelled} />
          <Stat id="progress-appointments-overdue" label={t("patientProgress.appointmentStates.overdue")} value={appointments.overdue} tone={appointments.overdue ? "warning" : undefined} />
          <Stat id="progress-appointments-upcoming" label={t("patientProgress.appointmentStates.upcoming")} value={appointments.upcoming} />
        </dl>
        <p className="mt-3 text-xs leading-5 text-text-secondary">{t("patientProgress.overdueHint")}</p>
        <p className="mt-3 text-sm">
          <span className="font-semibold">{t("patientProgress.lastCompleted")}: </span>
          {summary.last_completed_appointment_date ? dateTime(summary.last_completed_appointment_date) : t("patientProgress.noCompleted")}
        </p>
      </Card>

      <Card title={t("patientProgress.medicationsTitle")} titleLevel={3} description={t("patientProgress.medicationsHint")}>
        {progress.current_medications.length ? (
          <ItemList>
            {progress.current_medications.map((medication) => (
              <Item key={medication.id}>
                <p className="font-semibold">{medication.medication_name}</p>
                <p>{[medication.dosage, medication.frequency, medication.duration].filter(Boolean).join(" · ")}</p>
                {medication.instructions && <p className="text-text-secondary">{medication.instructions}</p>}
                <p className="text-xs text-text-secondary">{t("patientProgress.fromPlan", { plan: medication.treatment_plan_title })}</p>
              </Item>
            ))}
          </ItemList>
        ) : <p className="mt-4 text-sm text-text-secondary">{t("patientProgress.noMedications")}</p>}
      </Card>

      <Card title={t("patientProgress.upcomingTitle")} titleLevel={3} description={t("patientProgress.upcomingHint")}>
        {progress.upcoming_appointments.length ? (
          <ItemList>
            {progress.upcoming_appointments.map((appointment) => (
              <Item key={appointment.id}>
                <p className="font-semibold">{dateTime(appointment.appointment_date)}</p>
                <p>{[appointment.purpose, appointment.location].filter(Boolean).join(" · ")}</p>
                <p className="text-xs text-text-secondary">{t("patientProgress.fromPlan", { plan: appointment.treatment_plan_title })}</p>
              </Item>
            ))}
          </ItemList>
        ) : <p className="mt-4 text-sm text-text-secondary">{t("patientProgress.noUpcoming")}</p>}
      </Card>

      <Card title={t("patientProgress.historyTitle")} titleLevel={3}>
        {progress.plans.length ? (
          <ItemList>
            {progress.plans.map((plan) => (
              <Item key={plan.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{plan.title}</p>
                  <StatusBadge status={plan.status} labelPrefix="patientProgress.statuses" />
                </div>
                <p>{date(plan.start_date)} – {plan.end_date ? date(plan.end_date) : t("patientProgress.noEndDate")}</p>
                <p className="text-text-secondary">
                  {t("patientProgress.planAppointments", plan.appointment_counts)}
                </p>
                <p className="text-text-secondary">
                  {plan.medications.length
                    ? t("patientProgress.planMedications", { names: plan.medications.map((medication) => medication.medication_name).join(", ") })
                    : t("patientProgress.planNoMedications")}
                </p>
              </Item>
            ))}
          </ItemList>
        ) : <p className="mt-4 text-sm text-text-secondary">{t("patientProgress.noPlans")}</p>}
      </Card>

      <Card title={t("patientProgress.notesTitle")} titleLevel={3} description={t("patientProgress.notesHint")}>
        {progress.recent_medical_notes.length ? (
          <ItemList>
            {progress.recent_medical_notes.map((note) => (
              <Item key={note.id}>
                <p className="whitespace-pre-wrap">{note.note}</p>
                <Badge className="mt-2">{dateTime(note.created_at)}</Badge>
              </Item>
            ))}
          </ItemList>
        ) : <p className="mt-4 text-sm text-text-secondary">{t("patientProgress.noNotes")}</p>}
      </Card>
    </div>
  );
}

export default PatientProgressSection;
