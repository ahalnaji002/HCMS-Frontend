import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useApplicationServices } from "@/app/useApplicationServices";
import { Button, Card, TextField, useToast } from "@/presentation/components/ui";

// Same rules as the patient profile and the API. Returns translation keys.
function validate({ full_name, phone }) {
  const errors = {};
  if (!full_name.trim()) errors.full_name = "accountProfile.validation.nameRequired";
  else if (full_name.trim().length > 150) errors.full_name = "accountProfile.validation.nameTooLong";
  if (phone.trim() && !/^(059|056)\d{7}$/.test(phone.trim())) errors.phone = "accountProfile.validation.phone";
  return errors;
}

function saveErrorKey(error) {
  const status = error.response?.status;
  if (status === 403) return "accountProfile.errors.forbidden";
  if (status >= 500) return "accountProfile.errors.server";
  if (!error.response) return "accountProfile.errors.network";
  return "accountProfile.errors.rejected";
}

// The two fields a doctor may change: name and phone.
function DoctorProfileForm({ profile, onSaved, onCancel }) {
  const { t } = useTranslation();
  const { profile: profileService } = useApplicationServices();
  const toast = useToast();
  const [form, setForm] = useState({ full_name: profile.full_name ?? "", phone: profile.phone ?? "" });
  // Translation keys rather than text, so a shown error follows the language.
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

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
      const rejected = error.response?.data?.errors ?? {};
      setFieldErrors(Object.fromEntries(Object.keys(form)
        .filter((field) => rejected[field])
        .map((field) => [field, "accountProfile.validation.serverField"])));
      toast.error({ key: saveErrorKey(error) });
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
          <Button type="submit" loading={saving} loadingText={t("accountProfile.saving")}>{t("accountProfile.save")}</Button>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>{t("accountProfile.cancel")}</Button>
        </div>
      </form>
    </Card>
  );
}

export default DoctorProfileForm;
