import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import {
  apiFetch,
  clearSession,
  loadSession,
  saveSession,
  setSessionExpiredHandler,
  uploadAvatarApi,
  deleteAvatarApi,
} from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [restoring, setRestoring] = useState(true);

  // Restore a saved session on launch
  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));

    const restore = async () => {
      try {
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
  }, []);

  const signIn = async (email, password) => {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: { email, password },
      auth: false,
    });
    await saveSession(data.session, data.user);
    setUser(data.user);
  };

  // Returns false when Supabase requires email confirmation first
  const signUp = async ({ name, username, email, password }) => {
    const data = await apiFetch('/auth/account', {
      method: 'POST',
      body: { name, username, email, password },
      auth: false,
    });
    if (!data.session) return false;
    await saveSession(data.session, data.user);
    setUser(data.user);
    return true;
  };

  const signOut = async () => {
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
