import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useApplicationServices } from "@/app/useApplicationServices";
import { Button, Card, DescriptionList, ErrorState, LoadingState, PageHeader } from "@/presentation/components/ui";
import { useAuth } from "@/presentation/context/useAuth";
import DoctorProfileForm from "@/presentation/features/account-profile/DoctorProfileForm";
import PasswordCard from "@/presentation/features/password-change/PasswordCard";
import { useSpecializationLabel } from "@/presentation/hooks/useSpecializationLabel";

// Profile fields each role has on top of name, email and phone.
const ROLE_FIELDS = {
  ADMIN: [],
  DOCTOR: ["specialization", "license_number"],
  NGO: ["organization_name", "registration_number", "address", "contact_phone"],
};

// Values that read left to right in both languages.
const LTR_FIELDS = new Set(["email", "phone", "license_number", "registration_number", "contact_phone"]);

// The signed-in user's own profile: account details and the Password card.
function AccountProfilePage({ role }) {
  const { t } = useTranslation();
  const { profile: profileService } = useApplicationServices();
  const specializationLabel = useSpecializationLabel();
  const { updateUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const [profile, setProfile] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    profileService.getOwnProfile()
      .then((response) => { if (active) setProfile(response.data.profile); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [profileService, attempt]);

  function retry() {
    setFailed(false);
    setAttempt((value) => value + 1);
  }

  function handleSaved(updated) {
    setProfile(updated);
    setEditing(false);
    updateUser({ full_name: updated.full_name });
  }

  // The API lets only doctors (and patients, on their own page) edit.
  const canEdit = role === "DOCTOR";

  function display(field) {
    const value = field === "specialization" ? specializationLabel(profile[field]) : profile[field];
    return value && LTR_FIELDS.has(field) ? <span dir="ltr">{value}</span> : value;
  }

  return (
    <>
      <PageHeader
        title={t(`roleNavigation.${role.toLowerCase()}.profile`)}
        description={t("accountProfile.help")}
        actions={canEdit && profile && !editing && <Button variant="secondary" onClick={() => setEditing(true)}>{t("accountProfile.edit")}</Button>}
      />

      {failed ? <ErrorState message={t("accountProfile.loadError")} onRetry={retry} retryLabel={t("accountProfile.retry")} />
        : !profile ? <LoadingState label={t("accountProfile.loading")} />
          : editing ? <DoctorProfileForm profile={profile} onSaved={handleSaved} onCancel={() => setEditing(false)} />
          : (
            <Card>
              <DescriptionList
                columns={2}
                emptyText="—"
                items={["full_name", "email", "phone", ...ROLE_FIELDS[role]].map((field) => (
                  { label: t(`accountProfile.fields.${field}`), value: display(field) }
                ))}
              />
            </Card>
          )}

      <PasswordCard className="mt-6" />
    </>
  );
}

export default AccountProfilePage;
