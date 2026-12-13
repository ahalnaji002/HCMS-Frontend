import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useApplicationServices } from "@/app/useApplicationServices";
import NoChangesHint from "@/presentation/components/common/NoChangesHint";
import { FULL_NAME_MAX, isValidPhone } from "@/domain/profile/profileRules";
import { Button, Card, TextField, useToast } from "@/presentation/components/ui";
import { hasChanges } from "@/presentation/utils/hasChanges";
import { normalizeApiError } from "@/presentation/utils/normalizeApiError";

// Same rules as the patient profile and the API. Returns translation keys.
function validate({ full_name, phone }) {
  const errors = {};
  if (!full_name.trim()) errors.full_name = "accountProfile.validation.nameRequired";
  else if (full_name.trim().length > FULL_NAME_MAX) errors.full_name = "accountProfile.validation.nameTooLong";
  if (phone && !isValidPhone(phone)) errors.phone = "accountProfile.validation.phone";
  return errors;
}

// Failure types with their own message. Any other gets "check the fields".
const failureKeys = {
  forbidden: "accountProfile.errors.forbidden",
  server: "accountProfile.errors.server",
  network: "accountProfile.errors.network",
};

// The two fields a doctor may change: name and phone.
function DoctorProfileForm({ profile, onSaved, onCancel }) {
  const { t } = useTranslation();
  const { profile: profileService } = useApplicationServices();
  const toast = useToast();
  const [form, setForm] = useState({ full_name: profile.full_name ?? "", phone: profile.phone ?? "" });
  // Translation keys rather than text, so a shown error follows the language.
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const changed = hasChanges(form, profile);

  async function handleSubmit(event) {
    event.preventDefault();
    const invalid = validate(form);
    setFieldErrors(invalid);
    if (Object.keys(invalid).length > 0) return;

    setSaving(true);
    try {
      const response = await profileService.updateOwnProfile({ full_name: form.full_name.trim(), phone: form.phone.trim() || null });
      toast.success({ key: "accountProfile.saved" });
      onSaved(response.data.profile);
    } catch (error) {
      const { type, fieldErrors: rejected } = normalizeApiError(error);
      setFieldErrors(Object.fromEntries(Object.keys(form)
        .filter((field) => rejected[field])
        .map((field) => [field, "accountProfile.validation.serverField"])));
      toast.error({ key: failureKeys[type] ?? "accountProfile.errors.rejected" });
      setSaving(false);
    }
  }

  function field(name, props) {
    return (
      <TextField
        name={name}
        label={t(`accountProfile.fields.${name}`)}
        value={form[name]}
        error={fieldErrors[name] && t(fieldErrors[name])}
        onChange={(event) => {
          const { value } = event.target;
          setForm((current) => ({ ...current, [name]: value }));
          setFieldErrors((current) => ({ ...current, [name]: undefined }));
        }}
        readOnly={saving}
        {...props}
      />
    );
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("full_name", { required: true, autoComplete: "name" })}
          {field("phone", { type: "tel", dir: "ltr", autoComplete: "tel" })}
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button type="submit" disabled={!changed} loading={saving} loadingText={t("accountProfile.saving")}>{t("accountProfile.save")}</Button>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>{t("accountProfile.cancel")}</Button>
          {!changed && <NoChangesHint />}
        </div>
      </form>
    </Card>
  );
}

export default DoctorProfileForm;
