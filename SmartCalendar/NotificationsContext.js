import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './AuthContext';
import { getUnreadNotificationsCountApi } from './api';

const NotificationsContext = createContext(null);

export function NotificationsProvider({ children }) {
    const { user } = useAuth();
    const [unreadCount, setUnreadCount] = useState(0);

    const refreshUnread = useCallback(async () => {
        // guest mode has no backend notifications
        if (!user?.id) return;
        try {
            const count = await getUnreadNotificationsCountApi();
            setUnreadCount(count);
        } catch (error) {
            console.warn('Failed to load unread notification count:', error.message);
        }
    }, [user?.id]);

    useEffect(() => {
        refreshUnread();
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') refreshUnread();
        });
        return () => subscription.remove();
    }, [refreshUnread]);

    return (
        <NotificationsContext.Provider value={{ unreadCount: user?.id ? unreadCount : 0, setUnreadCount, refreshUnread }}>
            {children}
        </NotificationsContext.Provider>
    );
}

export function useNotifications() {
    const context = useContext(NotificationsContext);
    if (!context) {
        throw new Error('useNotifications must be used within NotificationsProvider');
    }
    return context;
}
