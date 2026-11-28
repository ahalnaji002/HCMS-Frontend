import i18n from "i18next";
import { initReactI18next } from "react-i18next";

// Arabic is bundled with the app: it is the default and most visitors use it.
// English is a separate chunk, fetched only when a visitor uses English, so
// nobody downloads both languages.
import ar from "@/presentation/i18n/ar.json";

// Arabic is the default for first-time visitors (the system serves Gaza);
// a language chosen with the toggle is remembered.
const SUPPORTED_LANGUAGES = ["ar", "en"];
const DEFAULT_LANGUAGE = "ar";

const LANGUAGE_LOADERS = {
  en: () => import("@/presentation/i18n/en.json"),
};

// i18next backend that loads a language file on demand. i18next waits for it
// before switching, so the screen changes language in one step.
const lazyLanguageBackend = {
  type: "backend",
  read(language, namespace, callback) {
    const load = LANGUAGE_LOADERS[language];
    if (!load) {
      callback(null, {});
      return;
    }
    load()
      .then((module) => callback(null, module.default))
      .catch((error) => callback(error, null));
  },
};

function readSavedLanguage() {
  try {
    const saved = localStorage.getItem("hcms-language");
    return SUPPORTED_LANGUAGES.includes(saved) ? saved : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

const savedLanguage = readSavedLanguage();

// Resolves once the starting language is ready; main.jsx renders after it.
export const i18nReady = i18n
  .use(lazyLanguageBackend)
  .use(initReactI18next)
  .init({
    resources: {
      ar: {
        translation: ar,
      },
    },
    // Arabic comes from `resources`; other languages from the backend.
    partialBundledLanguages: true,
    supportedLngs: SUPPORTED_LANGUAGES,
    lng: savedLanguage,
    // Both files have the same keys (a test checks this), so the fallback is
    // only a safety net. Arabic is always loaded, so it is used for it.
    fallbackLng: DEFAULT_LANGUAGE,
    interpolation: {
      escapeValue: false,
    },
    react: {
      // Switching waits for the language file instead of suspending the page.
      useSuspense: false,
    },
  });

const updateDocumentLanguage = (language) => {
  const isArabic = language === "ar";

  document.documentElement.lang = language;
  document.documentElement.dir = isArabic ? "rtl" : "ltr";
};

updateDocumentLanguage(savedLanguage);

i18n.on("languageChanged", (language) => {
  try {
    localStorage.setItem("hcms-language", language);
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts for this visit.
  }
  updateDocumentLanguage(language);
});

export default i18n;
