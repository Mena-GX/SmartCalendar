import { StyleSheet, Text, View, Pressable } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { EventProvider } from './EventContext';
import { AuthProvider, useAuth } from './AuthContext';
import { CalendarProvider } from './CalendarContext';
import { FriendsProvider } from './FriendsContext';
import { NotificationsProvider, useNotifications } from './NotificationsContext';
import {
  addPushListeners,
  consumeLaunchNotification,
  navigateToRoute,
  routeForNotification,
} from './NotificationService';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Platform } from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import LoadingScreen from './LoadingScreen';
import LoginScreen from './LoginScreen';
import TabNavigator from './TabNavigator';
import CreateCalendarScreen from './CreateCalendarScreen';
import CreateEventScreen from './CreateEventScreen';
import CreateGroupScreen from './CreateGroupScreen';
import SignUpScreen from './SignUpScreen';
import GroupCalendarScreen from './GroupCalendarScreen';
import EditProfileScreen from './EditProfileScreen';
import AddFriendsScreen from './AddFriendsScreen';
import FriendsListScreen from './FriendsListScreen';
import NotificationsSettingsScreen from './NotificationsSettingsScreen';
import ProfileSettingsScreen from './ProfileSettingsScreen';
import ChangePasswordScreen from './ChangePasswordScreen';



const Stack = createNativeStackNavigator();
const navigationRef = createNavigationContainerRef();

function routePush(data) {
  if (!data || !navigationRef.isReady()) return;
  navigateToRoute(navigationRef, routeForNotification(data.type, data));
}

// lives inside the providers so a foreground push can refresh the badge
function PushRouter({ navReady }) {
  const { user } = useAuth();
  const { refreshUnread } = useNotifications();

  useEffect(() => {
    if (!user?.id) return undefined;
    return addPushListeners({
      onReceived: refreshUnread,
      onTap: (data) => {
        refreshUnread();
        routePush(data);
      },
    });
  }, [user?.id, refreshUnread]);

  useEffect(() => {
    if (!user?.id || !navReady) return;
    consumeLaunchNotification().then(routePush);
  }, [user?.id, navReady]);

  return null;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: '#fff',
          marginTop: Platform.OS === 'ios' ? -45 : 0, //change minus value to adjust the top margin for iOS
        }}
        edges={Platform.OS === 'ios' ? ['top'] : []}
      >
        <AuthProvider>
          <RootScreens />
        </AuthProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function RootScreens() {
  const { user, restoring } = useAuth();

  const [loading, setLoading] = useState(true);
  const [showSignUp, setShowSignUp] = useState(false);
  const [guestMode, setGuestMode] = useState(false);
  const [navReady, setNavReady] = useState(false);

  if (loading || restoring) {
    return <LoadingScreen onFinish={() => setLoading(false)} />;
  }

  if (!user && !guestMode) {
    if (showSignUp) {
      return (
        <SignUpScreen
          onBackToLogin={() => setShowSignUp(false)}
        />
      );
    }

    return (
      <LoginScreen
        onSignUp={() => setShowSignUp(true)}
        onSkip={() => setGuestMode(true)}
      />
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <FriendsProvider>
        <NotificationsProvider>
        <EventProvider>
          <CalendarProvider>
            <PushRouter navReady={navReady} />
            <NavigationContainer ref={navigationRef} onReady={() => setNavReady(true)}>

              <Stack.Navigator screenOptions={{headerShown: false}}>

                <Stack.Screen
                  name="MainTabs"
                  component={TabNavigator}
                />

                <Stack.Screen
                  name="CreateCalendar"
                  component={CreateCalendarScreen}
                />

                <Stack.Screen
                  name="CreateEvent"
                  component={CreateEventScreen}
                />

                <Stack.Screen
                  name="CreateGroup"
                  component={CreateGroupScreen}
                />

                <Stack.Screen
                  name="GroupCalendar"
                  component={GroupCalendarScreen}
                />

                <Stack.Screen
                  name="EditProfileScreen"
                  component={EditProfileScreen}
                />

                <Stack.Screen
                  name="AddFriendsScreen"
                  component={AddFriendsScreen}
                />

                <Stack.Screen
                  name="FriendsListScreen"
                  component={FriendsListScreen}
                />

                <Stack.Screen
                  name="NotificationSettingsScreen"
                  component={NotificationsSettingsScreen}
                />

                <Stack.Screen
                  name="ProfileSettingsScreen"
                  component={ProfileSettingsScreen}
                />

                <Stack.Screen
                  name="ChangePasswordScreen"
                  component={ChangePasswordScreen}
                />

              </Stack.Navigator>
            </NavigationContainer>
          </CalendarProvider>
        </EventProvider>
        </NotificationsProvider>
      </FriendsProvider>
    </GestureHandlerRootView>
    
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
