import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { registerPushTokenApi, removePushTokenApi } from './api';

// Configure how notifications appear when the app is in the foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let cachedToken = null;

export async function registerForPushNotifications() {
  if (!Device.isDevice) {
    // Simulator or non-physical device
    return null;
  }

  // 1. Set up notification channel on Android (required for Android 8+)
  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });
    } catch (e) {
      console.warn('Failed to set notification channel:', e.message);
    }
  }

  // 2. Check and request notification permissions
  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    // 3. Obtain the Expo push token
    // projectId resolves from app.json extra.eas.projectId; without it this rejects and push stays off
    const pushTokenData = await Notifications.getExpoPushTokenAsync();
    cachedToken = pushTokenData.data;

    // 4. Save to backend database (public.push_tokens)
    const platform = Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'web';
    await registerPushTokenApi(cachedToken, platform);

    return cachedToken;
  } catch (error) {
    console.warn('Could not register push token:', error.message);
    return null;
  }
}

export async function unregisterPushNotification() {
  if (cachedToken) {
    try {
      await removePushTokenApi(cachedToken);
    } catch (e) {
      console.warn('Failed to unregister push token on logout:', e.message);
    }
    cachedToken = null;
  }
}

// shared by the in-app list and push taps; push data uses snake_case ids, list rows use camelCase
export function routeForNotification(type, data = {}, groupId = null) {
  const targetGroupId = groupId || data.group_id || null;

  switch (type) {
    case 'friend_request_received':
    case 'friend_request_accepted':
      return { screen: 'FriendsListScreen' };
    case 'group_invite_received':
    case 'event_invite_received':
      // accept/decline lives on the notifications list
      return { screen: 'Notifications' };
    case 'group_event_added':
    case 'group_event_updated':
    case 'group_event_deleted':
      if (!targetGroupId) return null;
      return {
        screen: 'GroupCalendar',
        params: { groupId: targetGroupId, groupName: data.group_name || 'Group' },
      };
    default:
      return null;
  }
}

// tab screens live under MainTabs, so they need the nested form
const TAB_SCREENS = new Set(['Home', 'Groups', 'Notifications', 'Profile']);

export function navigateToRoute(navigation, route) {
  if (!route) return;
  if (TAB_SCREENS.has(route.screen)) {
    navigation.navigate('MainTabs', { screen: route.screen, params: route.params });
  } else {
    navigation.navigate(route.screen, route.params);
  }
}

export function addPushListeners({ onReceived, onTap }) {
  if (Platform.OS === 'web') return () => {};

  const received = Notifications.addNotificationReceivedListener(() => onReceived());
  const tapped = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data || {};
    onTap(data);
  });

  return () => {
    received.remove();
    tapped.remove();
  };
}

// covers a tap that cold-started the app, which fires before listeners are attached
export async function consumeLaunchNotification() {
  if (Platform.OS === 'web') return null;
  try {
    const response = await Notifications.getLastNotificationResponseAsync();
    if (!response) return null;
    await Notifications.clearLastNotificationResponseAsync();
    return response.notification.request.content.data || {};
  } catch (e) {
    console.warn('Failed to read launch notification:', e.message);
    return null;
  }
}
