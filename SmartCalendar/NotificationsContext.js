import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './AuthContext';
import { getUnreadNotificationsCountApi } from './api';

const NotificationsContext = createContext(null);
const UNREAD_STALE_MS = 10000; // 10 seconds cache / throttle window

export function NotificationsProvider({ children }) {
    const { user } = useAuth();
    const [unreadCount, setUnreadCount] = useState(0);

    const lastFetchedAtRef = useRef(0);
    const inFlightPromiseRef = useRef(null);

    const refreshUnread = useCallback(async (options) => {
        // guest mode has no backend notifications
        if (!user?.id) return;
        const force = options?.force === true;

        const now = Date.now();
        if (!force && now - lastFetchedAtRef.current < UNREAD_STALE_MS) {
            return;
        }

        if (inFlightPromiseRef.current) {
            return inFlightPromiseRef.current;
        }

        const fetchPromise = (async () => {
            try {
                const count = await getUnreadNotificationsCountApi();
                setUnreadCount(count);
                lastFetchedAtRef.current = Date.now();
            } catch (error) {
                console.warn('Failed to load unread notification count:', error.message);
            } finally {
                inFlightPromiseRef.current = null;
            }
        })();

        inFlightPromiseRef.current = fetchPromise;
        return fetchPromise;
    }, [user?.id]);

    useEffect(() => {
        if (user?.id) {
            refreshUnread();
        } else {
            lastFetchedAtRef.current = 0;
            setUnreadCount(0);
        }

        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') refreshUnread();
        });
        return () => subscription.remove();
    }, [user?.id, refreshUnread]);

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
