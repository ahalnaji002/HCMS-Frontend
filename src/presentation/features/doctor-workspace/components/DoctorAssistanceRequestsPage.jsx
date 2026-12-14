import { useTranslation } from "react-i18next";
import { useApplicationServices } from "@/app/useApplicationServices";
import { PageHeader } from "@/presentation/components/ui";
import AssistanceRequestTracker from "@/presentation/features/assistance-requests/AssistanceRequestTracker";

function DoctorAssistanceRequestsPage() {
  const { t } = useTranslation();
  const { doctorWorkspace } = useApplicationServices();

  return (
    <section aria-labelledby="doctor-assistance-requests">
      <PageHeader id="doctor-assistance-requests" title={t("roleNavigation.doctor.assistanceRequests")} description={t("doctorAssistanceRequests.description")} />
      <AssistanceRequestTracker
        listRequests={doctorWorkspace.listSubmittedAssistanceRequests}
        listResources={doctorWorkspace.listSubmittedAssistanceRequestResources}
        emptyLabel={t("doctorAssistanceRequests.empty")}
        requestDetails={(request) => [
          { label: t("doctorAssistanceRequests.patient"), value: request.patient_name },
          { label: t("doctorAssistanceRequests.organization"), value: request.ngo_name ?? t("doctorAssistanceRequests.noOrganization") },
        ]}
      />
    </section>
  );
}

export default DoctorAssistanceRequestsPage;
