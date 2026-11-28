import { StrictMode } from "react";
import { i18nReady } from "@/presentation/i18n";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@/presentation/styles/index.css";
import App from "@/app/App.jsx";
import { AuthProvider } from "@/presentation/context/AuthContext.jsx";
import { ThemeProvider } from "@/presentation/context/ThemeContext.jsx";
import { ApplicationServicesProvider } from "@/app/ApplicationServicesProvider";
import applicationServices from "@/app/applicationServices";
import { reloadOnceForNewVersion } from "@/presentation/utils/chunkReload";

// Vite reports a chunk that failed to preload (usually: a new version was
// deployed while this tab was open). Reload once to pick up the new files.
window.addEventListener("vite:preloadError", (event) => {
  if (reloadOnceForNewVersion()) event.preventDefault();
});

function renderApp() {
  createRoot(document.getElementById("root")).render(
    <StrictMode>
      <ThemeProvider>
        <ApplicationServicesProvider services={applicationServices}>
          <BrowserRouter>
            <AuthProvider>
              <App />
            </AuthProvider>
          </BrowserRouter>
        </ApplicationServicesProvider>
      </ThemeProvider>
    </StrictMode>,
  );
}

// Render once the starting language is ready (English is fetched on demand).
// If it cannot be fetched, render anyway: Arabic is always available.
i18nReady.finally(renderApp);

