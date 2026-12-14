import { clearAuthToken, getAuthToken, setAuthToken, TOKEN_STORAGE_KEY } from "@/infrastructure/http/apiClient";

// Tells the other tabs that the token was removed by "Log out", not because
// the session ended. It stays until the next login.
const LOGGED_OUT_STORAGE_KEY = "hcms_logged_out";

function wasLoggedOut() {
  return localStorage.getItem(LOGGED_OUT_STORAGE_KEY) !== null;
}

export const sessionRepository = {
  clear: clearAuthToken,
  getToken: getAuthToken,
  wasLoggedOut,
  setToken(token) {
    localStorage.removeItem(LOGGED_OUT_STORAGE_KEY);
    setAuthToken(token);
  },
  // The marker must be written first: other tabs read it when the token goes.
  logout() {
    localStorage.setItem(LOGGED_OUT_STORAGE_KEY, "1");
    clearAuthToken();
  },
  // Calls the listener when another tab of this browser removes the token.
  onTokenRemovedElsewhere(listener) {
    function handleStorage(event) {
      if (event.key === TOKEN_STORAGE_KEY && event.newValue === null) {
        listener({ loggedOut: wasLoggedOut() });
      }
    }

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  },
};
