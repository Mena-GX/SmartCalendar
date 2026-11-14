import React, { useState } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { View, Text, TouchableOpacity } from 'react-native'

import HomeScreen from './HomeScreen';
import NotificationScreen from './NotificationScreen';
import ProfileScreen from './ProfileScreen';
import CalendarsScreen from './GroupsScreen';
import GroupsScreen from './GroupsScreen';
import { useNotifications } from './NotificationsContext';

const Tab = createBottomTabNavigator();

export default function TabNavigator({ navigation }){
    const [createMenuOpen, setCreateMenuOpen] = useState(false);
    const { unreadCount } = useNotifications();

    return (
        <View style={{flex: 1}}>
            <Tab.Navigator
            screenOptions={({ route }) => ({
                headerShown: false,

                tabBarIcon: ({ focused, color, size}) => {
                    let iconName = 'home-outline';
                    let iconColor = color;
                    let iconSize = size;

                    if(route.name === 'Home') {
                        iconName = focused ? 'home' : 'home-outline';
                    } else if (route.name === 'Groups') {
                        iconName = focused ? 'calendar' : 'calendar-outline';
                    } else if (route.name === 'Create') {
                        iconName = createMenuOpen ? 'close-circle' : 'add-circle-outline';
                        iconColor = createMenuOpen ? '#077aff' : color;
                        iconSize = createMenuOpen ? size + 5 : size;
                    } else if (route.name === 'Notifications') {
                        iconName = focused ? 'notifications' : 'notifications-outline';
                    } else if (route.name === 'Profile') {
                        iconName = focused ? 'person' : 'person-outline';
                    } else if (route.name === 'Button') {
                        iconName = focused ? 'options' : 'options-outline';
                    }

                    return <Ionicons name={iconName} size={iconSize} color={iconColor}/>
                },
            })}
            >
                <Tab.Screen name="Home" component={HomeScreen}/>
                <Tab.Screen name="Groups" component={GroupsScreen}/>           
                <Tab.Screen 
                name="Create" 
                component={HomeScreen}
                options={{
                    tabBarButton: (props) => (
                        <TouchableOpacity
                            {...props}
                            onPress={() => 
                                setCreateMenuOpen(!createMenuOpen)
                            }
                        />
                    ),
                }}
                />
                <Tab.Screen
                    name="Notifications"
                    component={NotificationScreen}
                    options={{
                        tabBarBadge: unreadCount > 0 ? (unreadCount > 99 ? '99+' : unreadCount) : undefined,
                    }}
                />
                <Tab.Screen name="Profile" component={ProfileScreen}/>
            </Tab.Navigator>

            {createMenuOpen && (
                <>
                    <TouchableOpacity
                        activeOpacity={1}
                        onPress={() => setCreateMenuOpen(false)}
                        style={{
                            position: 'absolute',
                            top:0,
                            bottom:0,
                            left:0,
                            right:0,
                            zIndex:1,
                        }}
                    />

                    <View
                        style={{
                            position: 'absolute',
                            bottom: 100,
                            alignSelf: 'center',
                            //backgroundColor: 'white',
                            borderRadius: 15,
                            padding: 10,
                            zIndex: 2,
                        }}
                    >
                        <TouchableOpacity
                            onPress={() => {
                                setCreateMenuOpen(false);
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
                                setCreateMenuOpen(false);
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
                                setCreateMenuOpen(false);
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
                </>
            )}
        </View>
        
    );
}
