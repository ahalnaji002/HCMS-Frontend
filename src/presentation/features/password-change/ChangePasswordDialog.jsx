import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useApplicationServices } from "@/app/useApplicationServices";
import { exceedsPasswordByteLimit, meetsPasswordPolicy } from "@/domain/auth/passwordPolicy";
import { Alert, Button, useToast } from "@/presentation/components/ui";
import { useAuth } from "@/presentation/context/useAuth";
import PasswordField from "@/presentation/features/password-change/PasswordField";
import { normalizeApiError } from "@/presentation/utils/normalizeApiError";

const emptyForm = { current_password: "", new_password: "", new_password_confirmation: "" };

// Returns a translation key for each field the browser can already reject.
function validate({ current_password, new_password, new_password_confirmation }) {
  const errors = {};
  if (!current_password) errors.current_password = "passwordChange.errors.currentRequired";

  if (!new_password) errors.new_password = "passwordChange.errors.newRequired";
  else if (!meetsPasswordPolicy(new_password)) errors.new_password = "passwordChange.errors.newPolicy";
  else if (exceedsPasswordByteLimit(new_password)) errors.new_password = "passwordChange.errors.newTooLong";
  else if (new_password === current_password) errors.new_password = "passwordChange.errors.newSame";

  if (!new_password_confirmation) errors.new_password_confirmation = "passwordChange.errors.confirmationRequired";
  else if (new_password_confirmation !== new_password) errors.new_password_confirmation = "passwordChange.errors.mismatch";
  return errors;
}

// The API explains each rejected field in English. A known wording is mapped to
// our own key; anything else gets the field's neutral key, never a guessed reason.
const serverFieldMessages = {
  current_password: {
    fallback: "passwordChange.errors.currentRejected",
    known: [
      [/incorrect/, "passwordChange.errors.currentIncorrect"],
      [/is required/, "passwordChange.errors.currentRequired"],
    ],
  },
  new_password: {
    fallback: "passwordChange.errors.newRejected",
    known: [
      [/is required/, "passwordChange.errors.newRequired"],
      [/72 UTF-8 bytes/, "passwordChange.errors.newTooLong"],
      [/different from/, "passwordChange.errors.newSame"],
      [/at least 8 characters|at least one (uppercase letter|lowercase letter|digit)/, "passwordChange.errors.newPolicy"],
    ],
  },
  new_password_confirmation: {
    fallback: "passwordChange.errors.confirmationRejected",
    known: [
      [/must match/, "passwordChange.errors.mismatch"],
      [/is required/, "passwordChange.errors.confirmationRequired"],
    ],
  },
};

// Failures that belong to no field. Any other type gets the general message.
const failureKeys = {
  rateLimited: "passwordChange.errors.rateLimited",
  forbidden: "passwordChange.errors.forbidden",
  network: "passwordChange.errors.network",
  server: "passwordChange.errors.server",
};

function serverFieldErrors(errors) {
  return Object.fromEntries(Object.entries(serverFieldMessages)
    .filter(([name]) => errors[name])
    .map(([name, { known, fallback }]) => [name, known.find(([pattern]) => pattern.test(String(errors[name])))?.[1] ?? fallback]));
}

function ChangePasswordDialog({ onClose }) {
  const { t } = useTranslation();
  const titleId = useId();
  const dialogRef = useRef(null);
  const formRef = useRef(null);
  const { profile } = useApplicationServices();
  const toast = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState(null);
  // Translation keys rather than text, so a shown error follows the language.
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  // A new object after every rejected save, so focus moves even if nothing changed.
  const [rejection, setRejection] = useState(null);
  // Read by the dialog events, which must see the value before the next render.
  const savingRef = useRef(false);

  useEffect(() => {
    if (!dialogRef.current.open) dialogRef.current.showModal();
    // showModal() picks the header's Close button; autoFocus runs too early.
    formRef.current.elements.namedItem("current_password").focus();
  }, []);

  // Runs after the errors are on screen, so the focused field is announced with
  // its message. Errors that belong to no field leave focus on Save to retry.
  useEffect(() => {
    if (!rejection) return;
    const form = formRef.current;
    (form.querySelector('[aria-invalid="true"]') ?? form.querySelector('[type="submit"]')).focus();
  }, [rejection]);

  // Optional: the page may be gone by the time a pending save settles.
  const close = () => dialogRef.current?.close();

  async function handleSubmit(event) {
    event.preventDefault();
    if (savingRef.current) return;
    const invalid = validate(form);
    setFieldErrors(invalid);
    setFormError(null);
    if (Object.keys(invalid).length > 0) {
      setRejection({});
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await profile.changeOwnPassword(form);
    } catch (requestError) {
      const { type, fieldErrors: errors } = normalizeApiError(requestError);
      const rejected = serverFieldErrors(errors);
      const general = Object.keys(rejected).length === 0 ? failureKeys[type] ?? "passwordChange.failed" : null;
      // Browser Back unmounts the dialog mid-save: report the failure as a toast.
      if (!dialogRef.current) {
        toast.error({ key: general ?? Object.values(rejected)[0] });
        return;
      }
      setFieldErrors(rejected);
      setFormError(general);
      setRejection({});
      return;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
    // Close first: an open modal dialog covers the toast and makes it inert.
    close();
    toast.success({ key: "passwordChange.success" });
  }

  // The dialog stays until the request settles, so its result is never lost.
  function handleCancel(event) {
    if (savingRef.current) event.preventDefault();
  }

  // The browser may close anyway on a repeated Escape: open it again.
  function handleClose() {
    if (savingRef.current) dialogRef.current.showModal();
    else onClose();
  }

  const fields = [
    { name: "current_password", label: t("passwordChange.currentPassword"), autoComplete: "current-password", toggleLabel: t("passwordChange.showCurrentPassword") },
    { name: "new_password", label: t("passwordChange.newPassword"), autoComplete: "new-password", toggleLabel: t("passwordChange.showNewPassword"), hint: t("passwordChange.rules") },
    { name: "new_password_confirmation", label: t("passwordChange.confirmPassword"), autoComplete: "new-password", toggleLabel: t("passwordChange.showConfirmPassword") },
  ];

  return (
    <dialog
      ref={dialogRef}
      onCancel={handleCancel}
      onClose={handleClose}
      aria-labelledby={titleId}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-2xl border border-border bg-surface p-0 text-text-primary shadow-2xl backdrop:bg-black/60"
    >
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-xl font-bold">{t("passwordChange.dialogTitle")}</h2>
          <Button variant="secondary" size="sm" onClick={close} disabled={saving}>{t("passwordChange.close")}</Button>
        </div>
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="mt-5 grid gap-4">
          {formError && <Alert tone="error">{t(formError)}</Alert>}
          {/* Tells password managers which account the new password belongs to. */}
          <input type="text" name="username" autoComplete="username" value={user?.email ?? ""} readOnly hidden />
          {fields.map(({ name, ...field }) => (
            <PasswordField
              key={name}
              name={name}
              {...field}
              readOnly={saving}
              value={form[name]}
              error={fieldErrors[name] && t(fieldErrors[name])}
              onChange={(event) => {
                const { value } = event.target;
                setForm((current) => ({ ...current, [name]: value }));
                setFieldErrors((current) => ({ ...current, [name]: undefined }));
              }}
            />
          ))}
          <div className="mt-1 flex flex-wrap gap-3">
            <Button type="submit" loading={saving} loadingText={t("passwordChange.saving")}>{t("passwordChange.save")}</Button>
            <Button variant="secondary" onClick={close} disabled={saving}>{t("passwordChange.cancel")}</Button>
          </div>
        </form>
      </div>
    </dialog>
  );
}

export default ChangePasswordDialog;
