import { View, StyleSheet, Text, Switch, ScrollView, Pressable, ActivityIndicator, Alert } from "react-native";
import React, { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "./AuthContext";
import { fetchNotificationPreferencesApi, updateNotificationPreferencesApi } from "./api";

// keys match public.notification_preferences columns
const DEFAULT_SETTINGS = {
    push_enabled: true,
    notify_friend_requests: true,
    notify_group_invites: true,
    notify_group_events: true,
    notify_event_invites: true,
};

export default function NotificationsSettingsScreen({navigation}){
    const { user } = useAuth();
    const [settings, setSettings] = useState(DEFAULT_SETTINGS);
    const [loading, setLoading] = useState(Boolean(user?.id));

    useEffect(() => {
        if (!user?.id) return;
        let cancelled = false;
        fetchNotificationPreferencesApi()
            .then((prefs) => {
                if (cancelled || !prefs) return;
                setSettings((prev) => {
                    const next = { ...prev };
                    for (const key of Object.keys(DEFAULT_SETTINGS)) {
                        if (typeof prefs[key] === "boolean") next[key] = prefs[key];
                    }
                    return next;
                });
            })
            .catch((error) => console.warn("Failed to load notification preferences:", error.message))
            .finally(() => !cancelled && setLoading(false));
        return () => { cancelled = true; };
    }, [user?.id]);

    const toggleSettings = async (key) => {
        const value = !settings[key];
        setSettings((prev) => ({ ...prev, [key]: value }));

        // guest mode keeps the toggles local
        if (!user?.id) return;
        try {
            await updateNotificationPreferencesApi({ [key]: value });
        } catch (error) {
            setSettings((prev) => ({ ...prev, [key]: !value }));
            Alert.alert("Could not save setting", error.message);
        }
    };

    const notificationSections = [
        {
            title: "General",
            items: [
                { key: "push_enabled", label: "Push Notifications" },
            ],
        },
        {
            title: "Friends & Connections",
            items: [
                { key: "notify_friend_requests", label: "Friend Requests & Acceptances" },
            ],
        },
        {
            title: "Group Calendars",
            items: [
                { key: "notify_group_invites", label: "Group Invitations" },
                { key: "notify_group_events", label: "Group Events Added, Edited or Deleted" },
            ],
        },
        {
            title: "Event Invitations",
            items: [
                { key: "notify_event_invites", label: "Event Invitations & Responses" },
            ],
        }
    ];

    const renderNotification = (item) => (
        <View style={styles.settingRow} key={item.key}>
            <Text style={styles.settingText}>{item.label}</Text>

            <Switch
                value={settings[item.key]}
                onValueChange={() => toggleSettings(item.key)}
                disabled={loading || (item.key !== "push_enabled" && !settings.push_enabled)}
                trackColor={{ false: "#d1d5db", true: "#3978d7"}}
                thumbColor="#fff"
            />
        </View>
    );

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Pressable
                    onPress={() => navigation.goBack()}
                    style={styles.backButton}
                >
                    <Ionicons
                        name="arrow-back"
                        size={26}
                        color="#222"
                    />
                </Pressable>

                <Text style={styles.headerTitle}>Notification Settings</Text>

                <View style={styles.headerSpacer}/>
            </View>

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                <Text style={styles.subtitle}>
                    Choose which push notifications you receive. Everything still shows in your notifications list.
                </Text>

                {loading && <ActivityIndicator style={styles.loader} color="#3978d7" />}

                {notificationSections.map((section, index) => (
                    <View style={styles.section} key={section.title}>
                        <Text style={styles.sectionTitle}>{section.title}</Text>

                        {section.items.map(renderNotification)}
                    </View>
                ))}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
    },

    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 55,
        paddingBottom: 18,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
    },

    backButton: {
        width: 40,
        alignItems: 'flex-start',
    },

    headerTitle: {
        fontSize: 21,
        fontWeight: '700',
        color: '#222',
    },

    headerSpacer: {
        width: 40,
    },

    scrollContent: {
        paddingHorizontal: 22,
        paddingBottom: 40,
    },

    loader: {
        marginBottom: 15,
    },

    subtitle: {
        fontSize: 14,
        color: '#777',
        marginTop: 20,
        marginBottom: 25,
        lineHeight: 20,
    },

    section: {
        fontSize: 17,
        fontWeight: '700',
        color: '#222',
        marginBottom: 12,
    },

    settingRow: {
        flexDirection: 'row',
        justifyContent: "space-between",
        alignItems: 'center',
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
    },

    settingText: {
        fontSize: 14,
        color: '#444',
        flex: 1,
        paddingRight: 12,
    }
});