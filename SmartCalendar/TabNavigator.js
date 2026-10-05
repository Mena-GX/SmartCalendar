import React, { useState } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { View, Text, TouchableOpacity } from 'react-native'

import HomeScreen from './HomeScreen';
import NotificationScreen from './NotificationScreen';
import ProfileScreen from './ProfileScreen';
import CalendarsScreen from './CalendarsScreen';

const Tab = createBottomTabNavigator();

export default function TabNavigator({ navigation }){
    const [createMenuOpen, ssetCreateMenuOpen] = useState(false);

    return (
        <View style={{flex: 1}}>
            <Tab.Navigator
            screenOptions={({ route }) => ({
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
                <Tab.Screen name="Home" component={HomeScreen}/>
                <Tab.Screen name="Calendars" component={CalendarsScreen}/>           
                <Tab.Screen 
                name="Create" 
                component={HomeScreen}
                options={{
                    tabBarButton: (props) => (
                        <TouchableOpacity
                            {...props}
                            onPress={() => 
                                ssetCreateMenuOpen(!createMenuOpen)
                            }
                        />
                    ),
                }}
                />
                <Tab.Screen name="Notifications" component={NotificationScreen}/>
                <Tab.Screen name="Profile" component={ProfileScreen}/>
            </Tab.Navigator>

            {createMenuOpen && (
                <View
                    style={{
                        position: 'absolute',
                        bottom: 100,
                        alignSelf: 'center',
                        //backgroundColor: 'white',
                        borderRadius: 15,
                        padding: 10,
                    }}
                >
                    <TouchableOpacity
                        onPress={() => {
                            ssetCreateMenuOpen(false);
                            navigation.navigate('CreateCalendar');
                        }}
                    >
                        <Text
                            style={{
                                textAlign: 'center',
                                margin: 10,
                                fontSize: 15,
                            }}
                        >Calendar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => {
                            ssetCreateMenuOpen(false);
                            navigation.navigate('CreateEvent');
                        }}
                    >
                        <Text
                            style={{
                                textAlign: 'center',
                                margin: 10,
                                fontSize: 15,
                            }}
                        >Event</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => {
                            ssetCreateMenuOpen(false);
                            navigation.navigate('CreateGroup');
                        }}
                    >
                        <Text
                            style={{
                                textAlign: 'center',
                                margin: 10,
                                fontSize: 15,
                            }}
                        >Group</Text>
                    </TouchableOpacity>
                </View>
            )}
        </View>
        
    );
}
