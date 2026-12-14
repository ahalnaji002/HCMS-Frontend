import { useTranslation } from "react-i18next";
import { useApplicationServices } from "@/app/useApplicationServices";
import { PageHeader } from "@/presentation/components/ui";
import AssistanceRequestTracker from "@/presentation/features/assistance-requests/AssistanceRequestTracker";
import { organizationDetail } from "@/presentation/features/assistance-requests/organizationDetail";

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
          organizationDetail(t, request),
        ]}
      />
    </section>
  );
}

export default DoctorAssistanceRequestsPage;
