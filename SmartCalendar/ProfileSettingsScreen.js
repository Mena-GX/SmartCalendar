import { View, StyleSheet, Text, Pressable, ScrollView } from "react-native";
import React from 'react';
import { Ionicons } from "@expo/vector-icons";
import { Entypo } from "@expo/vector-icons";

import { useAuth } from "./AuthContext";

export default function ProfileSettingsScreen({navigation}){
    const handleLogout = () => {
        Alert.alert(
            'Log out',
            'Are you sure you want to log out of SmartCalendar',
            [
                {
                    text: 'Cancel',
                    style: 'cancel',
                },
                {
                    text: 'Log out',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await signOut();
                        } catch (error) {
                            Alert.alert(
                                'Could Not Log Out',
                                error.message || 'Please try again.'
                            );
                        }
                    },
                },
            ],
            {
                cancelable: true,
            }
        );
    };

    const handleDeleteAccount = () => {
        Alert.alert(
            'Delete Account',
            'Are you sure you want to delete your account? This action cannot be undone. All calendars, events, and other items owned by you will also be deleted.',
            [
                {
                    text: 'Cancel',
                    style: 'cancel',
                },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try{
                            if(deleteAccount){
                                await deleteAccount();
                            } else {
                                await signOut();
                            } 
                        } catch (error) {
                            Alert.alert(
                                "Could Not Delete Account",
                                error.message || 'Please try again.'
                            );
                        }
                    },
                },
            ],
            {
                cancelable: true,
            }
        );
    };

    const SettingsOption = ({
        icon, title, onPress, destructive = false,
    }) => {
        return (
            <Pressable
                style={({ pressed }) => [
                    styles.option,
                    pressed && styles.optionPressed,
                ]}
                onPress={onPress}
                accessibilityRole="button"
                accessibilityLabel={title}
            >
                <View style={styles.iconContainer}>
                    {icon}
                </View>

                <Text
                    style={[
                        styles.optionTitle,
                        destructive && styles.destructiveText,
                    ]}
                >
                    {title}
                </Text>

                <Ionicons
                    name="chevron-forward"
                    size={20}
                    color="#999"
                />
            </Pressable>
        );
    };

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
        >
            <View style={styles.header}>
                <Pressable>
                    <Ionicons
                        name="arrow-back"
                        size={25}
                        color="#2978d0"
                    />
                </Pressable>

                <Text style={styles.headerTitle}>
                    Profile Settings
                </Text>
            </View>

            <Text style={styles.headerSubtitle}>
                Manage your account and preferences
            </Text>

            <View style={styles.section}>
                <Text style={styles.sectionTitle}>
                    SECURITY
                </Text>

                <View style={styles.sectionCard}>
                    <SettingsOption
                        icon={
                            <Ionicons
                                name="lock-closed-outline"
                                size={23}
                                color="#2978d0"
                            />
                        }
                        title="Change Password"
                        onPress={() =>
                            navigation.navigate('ChangePasswordScreen')
                        }
                    />

                    <View style={styles.divider} />

                    <SettingsOption
                        icon={
                        <Ionicons
                            name="notifications-outline"
                            size={23}
                            color="#2978d0"
                        />
                        }
                        title="Notifications"
                        onPress={() =>
                        navigation.navigate('NotificationSettingsScreen')
                        }
                    />

                    </View>
                </View>

                {/* Account Section */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>
                    ACCOUNT
                    </Text>

                    <View style={styles.sectionCard}>

                    <SettingsOption
                        icon={
                        <Entypo
                            name="log-out"
                            size={23}
                            color="#30364D"
                        />
                        }
                        title="Log Out"
                        onPress={handleLogout}
                    />

                    <View style={styles.divider} />

                    <SettingsOption
                        icon={
                        <Ionicons
                            name="trash-outline"
                            size={23}
                            color="red"
                        />
                        }
                        title="Delete Account"
                        destructive={true}
                        onPress={handleDeleteAccount}
                    />
                </View>
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
    flex: 1,
    backgroundColor: '#fff',
    },

    content: {
        padding: 20,
        paddingTop: 25,
        flexGrow: 1,
    },

    header: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
    },

    backButton: {
        marginRight: 12,
        padding: 4,
    },

    headerTitle: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#252B42',
    },

    headerSubtitle: {
        fontSize: 14,
        color: '#777E90',
        marginBottom: 35,
        marginLeft: 45,
    },

    section: {
        marginBottom: 28,
    },

    sectionTitle: {
        fontSize: 12,
        fontWeight: 'bold',
        color: '#858B9C',
        letterSpacing: 1.2,
        marginBottom: 12,
        marginLeft: 4,
    },

    sectionCard: {
        backgroundColor: '#fff',
        borderRadius: 14,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderColor: '#EAECF2',
    },

    option: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 18,
        minHeight: 60,
    },

    optionPressed: {
        opacity: 0.6,
    },

    iconContainer: {
        width: 42,
        alignItems: 'flex-start',
        justifyContent: 'center',
    },

    optionTitle: {
        flex: 1,
        fontSize: 16,
        fontWeight: '500',
        color: '#30364D',
    },

    divider: {
        height: 1,
        backgroundColor: '#EEF0F4',
    },

    destructiveText: {
        color: 'red',
    },

    footer: {
        alignItems: 'center',
        marginTop: 'auto',
        paddingTop: 35,
        paddingBottom: 20,
    },

    footerText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#858B9C',
    },

    versionText: {
        fontSize: 12,
        color: '#A5A9B5',
        marginTop: 5,
    },
});