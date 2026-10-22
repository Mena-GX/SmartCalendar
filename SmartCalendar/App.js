import { StyleSheet, Text, View, Pressable } from 'react-native';
import { NavigationContainer} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useState } from 'react';

import LoadingScreen from './LoadingScreen';
import LoginScreen from './LoginScreen';
import TabNavigator from './TabNavigator';
import CreateCalendarScreen from './CreateCalendarScreen';
import CreateEventScreen from './CreateEventScreen';
import CreateGroupScreen from './CreateGroupScreen';
import { EventProvider } from './EventContext';
import { AuthProvider, useAuth } from './AuthContext';
import SignUpScreen from './SignUpScreen';
import GroupCalendarScreen from './GroupCalendarScreen';
import { CalendarProvider } from './CalendarContext';
import EditProfileScreen from './EditProfileScreen';
import AddFriendsScreen from './AddFriendsScreen';

const Stack = createNativeStackNavigator();

export default function App() {
  return (
    <AuthProvider>
      <RootScreens />
    </AuthProvider>
  );
}

function RootScreens() {
  const { user, restoring } = useAuth();

  const [loading, setLoading] = useState(true);
  const [showSignUp, setShowSignUp] = useState(false);
  const [guestMode, setGuestMode] = useState(false);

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
    <EventProvider>
      <CalendarProvider>
        <NavigationContainer>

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

            {/* <Stack.Screen
              name="GroupsScreen"
              component={GroupsScreen}
            /> */}

            <Stack.Screen
              name="EditProfileScreen"
              component={EditProfileScreen}
            />

            <Stack.Screen
              name="AddFriendsScreen"
              component={AddFriendsScreen}
            />

          </Stack.Navigator>
        </NavigationContainer>
      </CalendarProvider>
    </EventProvider>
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
