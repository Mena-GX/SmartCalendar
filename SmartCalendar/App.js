import { StyleSheet, Text, View, Pressable } from 'react-native';
import { NavigationContainer} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import ButtonScreen from './ButtonScreen';
import CreateScreen from './CreateScreen';
import NotificationScreen from './NotificationScreen';
import ProfileScreen from './ProfileScreen';
import HomeScreen from './HomeScreen';


export default function App() {
  const Stack = createNativeStackNavigator();

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false}}r>
        <Stack.Screen name = "Buttons" component={ButtonScreen}/>
        <Stack.Screen name = "Profile" component={ProfileScreen}/>
        <Stack.Screen name = "Create" component={CreateScreen}/>
        <Stack.Screen name = "Notifications" component={NotificationScreen}/>
        <Stack.Screen name = "Home" component={HomeScreen}/>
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
