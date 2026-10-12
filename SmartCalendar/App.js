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
import SignUpScreen from './SignUpScreen';


export default function App() {
  const Stack = createNativeStackNavigator();

  const [loading, setLoading] = useState(true);
  const [enteredApp, setEnteredApp] = useState(false);
  const [showSignUp, setShowSignUp] = useState(false);

  if (loading) {
    return <LoadingScreen onFinish={() => setLoading(false)} />;
  }

  if (!enteredApp) {
    if (showSignUp) {
      return (
        <SignUpScreen
          onBackToLogin={() => setShowSignUp(false)}
        />
      );
    }

    return (
      <LoginScreen
        onSkip={() => setEnteredApp(true)}
        onSignUp={() => setShowSignUp(true)}
      />
    );
  }

  return (
    <EventProvider>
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

        </Stack.Navigator>
      </NavigationContainer>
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
