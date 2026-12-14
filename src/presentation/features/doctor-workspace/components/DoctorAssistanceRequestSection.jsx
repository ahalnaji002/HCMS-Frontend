import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useApplicationServices } from "@/app/useApplicationServices";
import { Button, Card, TextareaField, TextField, useToast } from "@/presentation/components/ui";
import AssistanceRequestTracker from "@/presentation/features/assistance-requests/AssistanceRequestTracker";

function errorKey(error) {
  const status = error.response?.status;
  if (status === 400) return "doctorAssistanceRequest.errors.validation";
  if (status === 401) return "doctorAssistanceRequest.errors.unauthorized";
  if (status === 404) return "doctorAssistanceRequest.errors.notFound";
  if (status === 409) return "doctorAssistanceRequest.errors.conflict";
  if (status >= 500) return "doctorAssistanceRequest.errors.server";
  if (!error.response) return "doctorAssistanceRequest.errors.network";
  return "doctorAssistanceRequest.errors.unknown";
}

function validationMessage(field, message, t) {
  const keyByField = {
    request_type: {
      "request_type is required": "requestTypeRequired",
      "request_type must not be empty": "requestTypeRequired",
      "request_type must not exceed 100 characters": "requestTypeTooLong",
    },
    description: {
      "description is required": "descriptionRequired",
      "description must not be empty": "descriptionRequired",
      "description must not exceed 65535 bytes": "descriptionTooLong",
    },
  };
  const key = keyByField[field]?.[message];
  return key ? t(`doctorAssistanceRequest.errors.${key}`) : null;
}

function DoctorAssistanceRequestSection({ patient, onAccessDenied }) {
  const { t } = useTranslation();
  const { doctorWorkspace } = useApplicationServices();
  const toast = useToast();
  const [form, setForm] = useState({ request_type: "", description: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [submissions, setSubmissions] = useState(0);

  // The server lists every request the Doctor submitted; keep this Patient's.
  const listPatientRequests = useCallback(async () => {
    const response = await doctorWorkspace.listSubmittedAssistanceRequests();
    const requests = response?.data?.assistance_requests ?? [];
    return { ...response, data: { assistance_requests: requests.filter((request) => request.patient_id === patient.id) } };
  }, [doctorWorkspace, patient.id]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: "" }));
  }

  async function submit(event) {
    event.preventDefault();
    const payload = {
      request_type: form.request_type.trim(),
      description: form.description.trim(),
    };
    const localErrors = {};
    if (!payload.request_type) localErrors.request_type = t("doctorAssistanceRequest.errors.requestTypeRequired");
    else if (payload.request_type.length > 100) localErrors.request_type = t("doctorAssistanceRequest.errors.requestTypeTooLong");
    if (!payload.description) localErrors.description = t("doctorAssistanceRequest.errors.descriptionRequired");
    else if (new TextEncoder().encode(payload.description).length > 65535) localErrors.description = t("doctorAssistanceRequest.errors.descriptionTooLong");
    if (Object.keys(localErrors).length) {
      setFieldErrors(localErrors);
      return;
    }

    setSaving(true);
    setFieldErrors({});
    try {
      await doctorWorkspace.createPatientAssistanceRequest(patient.id, payload);
      setSubmissions((count) => count + 1);
      setForm({ request_type: "", description: "" });
      toast.success({ key: "doctorAssistanceRequest.created" });
    } catch (requestError) {
      if (requestError.response?.status === 403) {
        onAccessDenied();
        return;
      }
      const errors = requestError.response?.data?.errors;
      if (requestError.response?.status === 400 && errors && typeof errors === "object") {
        const nextErrors = {};
        for (const field of ["request_type", "description"]) {
          const message = errors[field];
          if (typeof message === "string") nextErrors[field] = validationMessage(field, message, t);
        }
        setFieldErrors(nextErrors);
      }
      toast.error({ key: errorKey(requestError) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <Card
        id="doctor-assistance-request"
        title={t("doctorAssistanceRequest.title")}
        description={t("doctorAssistanceRequest.description", { patientName: patient.full_name })}
      >
        <form onSubmit={submit} className="space-y-4" noValidate>
          <TextField
            label={t("doctorAssistanceRequest.fields.requestType")}
            name="request_type"
            required
            maxLength={100}
            value={form.request_type}
            onChange={updateField}
            error={fieldErrors.request_type}
          />
          <TextareaField
            label={t("doctorAssistanceRequest.fields.description")}
            name="description"
            required
            rows={4}
            value={form.description}
            onChange={updateField}
            error={fieldErrors.description}
          />
          <Button type="submit" loading={saving} loadingText={t("doctorAssistanceRequest.submitting")}>
            {t("doctorAssistanceRequest.submit")}
          </Button>
        </form>
      </Card>

      <section aria-labelledby="doctor-patient-assistance-requests" className="space-y-4">
        <h2 id="doctor-patient-assistance-requests" className="text-xl font-bold">{t("doctorAssistanceRequest.listTitle")}</h2>
        {/* A new key after each submission reloads the list. */}
        <AssistanceRequestTracker
          key={submissions}
          listRequests={listPatientRequests}
          listResources={doctorWorkspace.listSubmittedAssistanceRequestResources}
          emptyLabel={t("doctorAssistanceRequest.empty")}
          requestDetails={(request) => [
            { label: t("doctorAssistanceRequests.organization"), value: request.ngo_name ?? t("doctorAssistanceRequests.noOrganization") },
          ]}
        />
      </section>
    </div>
  );
}

export default DoctorAssistanceRequestSection;
