import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';

import HomeScreen from './HomeScreen';
import NotificationScreen from './NotificationScreen';
import CreateScreen from './CreateScreen';
import ProfileScreen from './ProfileScreen';
import CalendarsScreen from './CalendarsScreen';
import ButtonScreen from './ButtonScreen';
import MonthCalendarScreen from './MonthCalendarScreen';

const Tab = createBottomTabNavigator();

export default function TabNavigator(){
    return (
        <Tab.Navigator
            screenOptions={({ route}) => ({
                headerShown: false,

                tabBarIcon: ({ focused, color, size}) => {
                    let iconName;

                    if(route.name === 'Home') {
                        iconName = focused ? 'home' : 'home-outline';
                    } else if (route.name === 'Calendars') {
                        iconName = focused ? 'calendar' : 'calendar-outline';
                    } else if (route.name === 'Create') {
                        iconName = focused ? 'add-circle' : 'add-circle-outline';
                    } else if (route.name === 'Notifications') {
                        iconName = focused ? 'notifications' : 'notifications-outline';
                    } else if (route.name === 'Profile') {
                        iconName = focused ? 'person' : 'person-outline';
                    } else if (route.name === 'Button') {
                        iconName = focused ? 'options' : 'options-outline';
                    }

                    return <Ionicons name={iconName} size={size} color={color}/>
                },
            })}
        >
            <Tab.Screen name="Button" component={ButtonScreen}/>
            <Tab.Screen name="Home" component={HomeScreen}/>
            <Tab.Screen name="Calendars" component={CalendarsScreen}/>           
            <Tab.Screen name="Create" component={CreateScreen}/>
            <Tab.Screen name="Notifications" component={NotificationScreen}/>
            <Tab.Screen name="Profile" component={ProfileScreen}/>
            <Tab.Screen name="MonthCalendar" component={MonthCalendarScreen}/>
        </Tab.Navigator>
    );
}
