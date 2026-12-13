import { useTranslation } from "react-i18next";

// Shown beside a disabled Save button, so it is clear why it is off.
function NoChangesHint() {
  const { t } = useTranslation();
  return <p className="self-center text-sm text-text-secondary">{t("ui.noChanges")}</p>;
}

export default NoChangesHint;
