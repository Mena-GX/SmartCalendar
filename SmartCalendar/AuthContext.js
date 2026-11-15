import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';
import { Linking } from 'react-native';

import {
  apiFetch,
  clearSession,
  loadSession,
  saveSession,
  setSessionExpiredHandler,
  uploadAvatarApi,
  deleteAvatarApi,
} from './api';
import {
  registerForPushNotifications,
  unregisterPushNotification,
} from './NotificationService';

const AuthContext = createContext(null);

function extractAuthTokens(url) {
  if (!url) return null;
  // Tokens could be in hash fragment (#) or query params (?)
  const fragment = url.includes('#')
    ? url.split('#')[1]
    : (url.includes('?') ? url.split('?')[1] : null);
  if (!fragment) return null;

  const params = {};
  fragment.split('&').forEach((part) => {
    const [key, value] = part.split('=');
    if (key && value) {
      params[decodeURIComponent(key)] = decodeURIComponent(value);
    }
  });

  if (params.access_token && params.refresh_token) {
    return {
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    };
  }
  return null;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [restoring, setRestoring] = useState(true);

  const handleAuthUrl = async (url) => {
    const tokens = extractAuthTokens(url);
    if (!tokens) return false;

    try {
      await saveSession(tokens, null);
      const data = await apiFetch('/auth/account');
      if (data?.profile) {
        setUser(data.profile);
        return true;
      }
    } catch (error) {
      console.log('Failed to log in via deep link:', error.message);
      await clearSession();
    }
    return false;
  };

  // Restore a saved session on launch or handle incoming auth deep link
  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));

    const restore = async () => {
      try {
        // 1. Check if launched from a deep link (e.g. invite email callback)
        const initialUrl = await Linking.getInitialURL();
        if (initialUrl) {
          const handled = await handleAuthUrl(initialUrl);
          if (handled) return;
        }

        // 2. Otherwise restore saved session from local storage
        const saved = await loadSession();
        if (!saved) return;
        const data = await apiFetch('/auth/account');
        setUser(data.profile);
      } catch (error) {
        console.log('Session restore failed:', error.message);
        await clearSession();
      } finally {
        setRestoring(false);
      }
    };

    restore();

    // 3. Listen for deep links when the app is already running
    const subscription = Linking.addEventListener('url', async (event) => {
      if (event?.url) {
        await handleAuthUrl(event.url);
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  // Register push token whenever a user logs in or restores an authenticated session
  useEffect(() => {
    if (user?.id) {
      registerForPushNotifications();
    }
  }, [user?.id]);

  const signIn = async (email, password) => {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: { email, password },
      auth: false,
    });
    await saveSession(data.session, data.user);
    setUser(data.user);
  };

  const signUp = async ({ name, username, email, password }) => {
    const data = await apiFetch('/auth/account', {
      method: 'POST',
      body: { name, username, email, password },
      auth: false,
    });
    return data;
  };

  const activateSession = async (session, user) => {
    if (session && user) {
      await saveSession(session, user);
      setUser(user);
    }
  };

  const signOut = async () => {
    await unregisterPushNotification();
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch (error) {
      // still log out locally if the server call fails
      console.log('Logout request failed:', error.message);
    }
    await clearSession();
    setUser(null);
  };

  const updateUser = async (updates) => {
    if (!user) {
      setUser((prev) => ({ ...prev, ...updates }));
      return { ...user, ...updates };
    }
    const data = await apiFetch('/auth/account', {
      method: 'PUT',
      body: updates,
    });
    const updatedProfile = data?.profile || {};
    const updatedUser = {
      ...user,
      ...updates,
      ...updatedProfile,
    };
    setUser(updatedUser);
    const saved = await loadSession();
    if (saved?.session) {
      await saveSession(saved.session, updatedUser);
    }
    return updatedUser;
  };

  const updateAvatar = async (avatarDataUri) => {
    const data = await uploadAvatarApi(avatarDataUri);
    const avatarUrl = data?.avatar_url || avatarDataUri;
    const updatedUser = {
      ...(user || {}),
      avatar_url: avatarUrl,
    };
    setUser(updatedUser);
    const saved = await loadSession();
    if (saved?.session) {
      await saveSession(saved.session, updatedUser);
    }
    return avatarUrl;
  };

  const deleteAvatar = async () => {
    await deleteAvatarApi();
    const updatedUser = {
      ...(user || {}),
      avatar_url: null,
    };
    setUser(updatedUser);
    const saved = await loadSession();
    if (saved?.session) {
      await saveSession(saved.session, updatedUser);
    }
  };

  const deleteAccount = async () => {
    if (user) {
      await apiFetch('/auth/account', { method: 'DELETE' });
    }
    await clearSession();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        restoring,
        signIn,
        signUp,
        activateSession,
        signOut,
        updateUser,
        updateAvatar,
        deleteAvatar,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth must be used inside AuthProvider'
    );
  }

  return context;
}
