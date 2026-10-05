import { StyleSheet, Text, View, Pressable } from 'react-native';
import { NavigationContainer} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useState } from 'react';

import LoadingScreen from './LoadingScreen';
import LoginScreen from './LoginScreen';
// import ButtonScreen from './ButtonScreen';
// import CreateScreen from './CreateScreen';
// import NotificationScreen from './NotificationScreen';
// import ProfileScreen from './ProfileScreen';
// import HomeScreen from './HomeScreen';
// import CalendarsScreen from './CalendarsScreen';
import TabNavigator from './TabNavigator';
import CreateCalendarScreen from './CreateCalendarScreen';
import CreateEventScreen from './CreateEventScreen';
import CreateGroupScreen from './CreateGroupScreen';


export default function App() {
  const Stack = createNativeStackNavigator();

  const [loading, setLoading] = useState(true);
  const [enteredApp, setEnteredApp] = useState(false);

  if (loading) {
    return <LoadingScreen onFinish={() => setLoading(false)} />;
  }

  if (!enteredApp) {
    return <LoginScreen onSkip={() => setEnteredApp(true)} />;
  }

  return (
    <NavigationContainer>
      {/* <Stack.Navigator screenOptions={{ headerShown: false}}r>
        <Stack.Screen name = "Buttons" component={ButtonScreen}/>
        <Stack.Screen name = "Profile" component={ProfileScreen}/>
        <Stack.Screen name = "Create" component={CreateScreen}/>
        <Stack.Screen name = "Notifications" component={NotificationScreen}/>
        <Stack.Screen name = "Home" component={HomeScreen}/>
        <Stack.Screen name = "Calendars" component={CalendarsScreen}/>
      </Stack.Navigator> */}

      {/* <TabNavigator/> */}

      <Stack.Navigator screenOptions={{hedaerShown: false}}>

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
