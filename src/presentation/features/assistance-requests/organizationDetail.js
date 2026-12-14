/** The card field naming the organization a Doctor's request is assigned to. */
export function organizationDetail(t, request) {
  return {
    label: t("doctorAssistanceRequests.organization"),
    value: request.ngo_name ?? t("doctorAssistanceRequests.noOrganization"),
  };
}
