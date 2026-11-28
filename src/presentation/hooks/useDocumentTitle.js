import { useEffect } from "react";
import { useTranslation } from "react-i18next";

// Sets the browser tab title to "<page> · HCMS" while the page is shown, so
// tabs, history and screen readers name the page. On leaving, the previous
// title comes back (the next page sets its own).
export function useDocumentTitle(title) {
  const { t } = useTranslation();
  const brand = t("common.brand");

  useEffect(() => {
    if (typeof title !== "string" || title.trim() === "") return undefined;

    const previous = document.title;
    document.title = `${title} · ${brand}`;
    return () => {
      document.title = previous;
    };
  }, [title, brand]);
}
