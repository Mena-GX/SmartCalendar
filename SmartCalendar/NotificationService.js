import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { registerPushTokenApi, removePushTokenApi } from './api';

// Configure how notifications appear when the app is in the foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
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
