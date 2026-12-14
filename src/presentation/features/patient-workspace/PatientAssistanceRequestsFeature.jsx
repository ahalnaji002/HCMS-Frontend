import { useTranslation } from "react-i18next";
import { useApplicationServices } from "@/app/useApplicationServices";
import { PageHeader } from "@/presentation/components/ui";
import AssistanceRequestTracker from "@/presentation/features/assistance-requests/AssistanceRequestTracker";

function PatientAssistanceRequestsFeature() {
  const { t } = useTranslation();
  const { patientWorkspace } = useApplicationServices();

  return (
    <section aria-labelledby="patient-assistance-title">
      <PageHeader id="patient-assistance-title" eyebrow={t("patientAssistance.eyebrow")} title={t("patientAssistance.title")} description={t("patientAssistance.description")} />
      <AssistanceRequestTracker
        listRequests={patientWorkspace.listPatientAssistanceRequests}
        listResources={patientWorkspace.listPatientAssistanceRequestResources}
        emptyLabel={t("patientAssistance.empty")}
      />
    </section>
  );
}

export default PatientAssistanceRequestsFeature;
