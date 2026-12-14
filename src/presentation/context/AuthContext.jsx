import { useEffect, useState } from "react";
import { useApplicationServices } from "@/app/useApplicationServices";
import AuthContext from "@/presentation/context/authContext";
import { SESSION_EXPIRED_EVENT } from "@/infrastructure/http/apiClient";
import { markSessionExpired } from "@/presentation/context/sessionExpiry";

export function AuthProvider({ children }) {
  const { auth, session } = useApplicationServices();
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function restoreSession() {
      if (!session.getToken()) {
        if (isMounted) {
          setIsLoading(false);
        }

        return;
      }

      try {
        const response = await auth.getCurrentUser();

        // Another tab may have signed out while this request was on its way.
        if (!session.getToken()) {
          if (!session.wasLoggedOut()) markSessionExpired();
        } else if (isMounted) {
          setUser(response.data.user);
        }
      } catch (error) {
        if (error.response?.status === 401) {
          session.clear();
          if (!session.wasLoggedOut()) markSessionExpired();
        }

        if (isMounted) {
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, [auth, session]);

  // A request failed with 401 while signed in: the session ended.
  useEffect(() => {
    function endExpiredSession() {
      markSessionExpired();
      setUser(null);
    }

    window.addEventListener(SESSION_EXPIRED_EVENT, endExpiredSession);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, endExpiredSession);
  }, []);

  // Another tab logged out, or its session ended: this tab follows.
  useEffect(() => session.onTokenRemovedElsewhere(({ loggedOut }) => {
    setUser((current) => {
      if (current && !loggedOut) markSessionExpired();
      return null;
    });
  }), [session]);

  function startSession(token, authenticatedUser) {
    session.setToken(token);
    setUser(authenticatedUser);
  }

  // Shows a saved profile change (such as a new name) without a reload.
  function updateUser(changes) {
    setUser((current) => current && { ...current, ...changes });
  }

  // Signs out at once; the server is told in the background and a failure
  // changes nothing here.
  function logout() {
    const token = session.getToken();

    session.logout();
    setUser(null);

    if (token) auth.logout(token).catch(() => {});
  }

  const value = {
    user,
    isLoading,
    isAuthenticated: Boolean(user),
    startSession,
    updateUser,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
