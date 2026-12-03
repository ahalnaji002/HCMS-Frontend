import { isEmergencyEligibleSpecialization } from "@/domain/doctor/specializations";
import EmergencyAlertContact from "@/presentation/components/common/EmergencyAlertContact";
import { Button, Card, EmptyState, ErrorState, LoadingState, SelectField, StatusBadge } from "@/presentation/components/ui";
import { useFormatDate } from "@/presentation/hooks/useFormatDate";
import { useSpecializationLabel } from "@/presentation/hooks/useSpecializationLabel";
import { doctorOptionLabel } from "./doctorOptionLabel";
import { useHighlightFromUrl } from "@/presentation/hooks/useHighlightFromUrl";

function EmergencyAlertsSection({ t, alerts, doctors, selectedDoctorIds, busyId, loading, loadError, onDoctorChange, onRefresh, onAssign }) {
  const { dateTime } = useFormatDate();
  useHighlightFromUrl(!loading && alerts.length > 0);
  const specializationLabel = useSpecializationLabel();
  const eligibleDoctors = doctors.filter((doctor) => isEmergencyEligibleSpecialization(doctor.specialization));
  const doctorOptions = eligibleDoctors.map((doctor) => ({
    value: String(doctor.id),
    label: doctorOptionLabel(t, specializationLabel, doctor),
  }));

  return (
    <div id="admin-emergencies">
      {loading ? <LoadingState label={t("adminIntakes.emergencyLoading")} />
        : loadError ? <ErrorState message={t("adminIntakes.emergencyLoadError")} onRetry={onRefresh} retryLabel={t("adminIntakes.retry")} />
          : alerts.length === 0 ? <EmptyState title={t("adminIntakes.noEmergencies")} />
            : (
              <div className="space-y-4">
                {alerts.map((alert) => {
                  const pending = alert.status === "PENDING_ASSIGNMENT";
                  const busy = busyId === `emergency-${alert.id}`;
                  return (
                    <Card
                      key={alert.id}
                      data-highlight-id={alert.id}
                      as="article"
                      padding="sm"
                      titleLevel={3}
                      tone={pending ? "danger" : "default"}
                      title={alert.patient_name || t("doctorEmergency.visitor")}
                      actions={<StatusBadge status={alert.status} labelPrefix="patientWorkspace.alertStatuses" />}
                    >
                      <EmergencyAlertContact t={t} phone={alert.phone} location={alert.location} />
                      {alert.assigned_doctor_name && (
                        <p className="mt-3 text-sm text-text-primary">
                          <span className="font-semibold">{t("adminIntakes.emergencyAssignedDoctor")}: </span>
                          {alert.assigned_doctor_name}
                        </p>
                      )}
                      {alert.description && <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{alert.description}</p>}
                      {alert.sent_at && <p className="mt-2 text-xs text-text-secondary">{dateTime(alert.sent_at)}</p>}
                      {pending && (
                        <div className="mt-4 flex flex-wrap items-end gap-3">
                          <SelectField
                            label={t("adminIntakes.emergencyDoctor")}
                            placeholder={t("adminIntakes.selectDoctor")}
                            options={doctorOptions}
                            value={selectedDoctorIds[alert.id] || ""}
                            onChange={(event) => onDoctorChange(alert.id, event.target.value)}
                            className="min-w-64 flex-1"
                          />
                          <Button variant="danger" loading={busy} loadingText={t("adminIntakes.working")} disabled={busyId !== null || eligibleDoctors.length === 0} onClick={() => onAssign(alert)}>
                            {t("adminIntakes.assignEmergency")}
                          </Button>
                          {eligibleDoctors.length === 0 && <p className="w-full text-sm text-text-secondary">{t("adminIntakes.noEmergencyDoctors")}</p>}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
    </div>
  );
}

export default EmergencyAlertsSection;
