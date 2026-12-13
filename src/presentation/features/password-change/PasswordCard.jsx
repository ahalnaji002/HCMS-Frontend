import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Card } from "@/presentation/components/ui";
import ChangePasswordDialog from "@/presentation/features/password-change/ChangePasswordDialog";

// Password card for the signed-in user, with its change dialog. It takes no
// role-specific props, so any role's profile page can place it.
function PasswordCard({ className }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Card
        title={t("passwordChange.title")}
        actions={<Button variant="secondary" onClick={() => setOpen(true)}>{t("passwordChange.open")}</Button>}
        className={className}
      >
        {/* Decorative: the real password is never available to the browser. */}
        <p aria-hidden="true" className="text-lg tracking-widest text-text-secondary">••••••••</p>
      </Card>
      {/* Mounted only while open, so every opening starts with empty, hidden fields. */}
      {open && <ChangePasswordDialog onClose={() => setOpen(false)} />}
    </>
  );
}

export default PasswordCard;
