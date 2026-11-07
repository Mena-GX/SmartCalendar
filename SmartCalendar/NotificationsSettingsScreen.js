import { View, StyleSheet, Text, Switch, ScrollView, TouchableOpacity, Pressable } from "react-native";
import React, {useState} from "react";
import { Ionicons } from "@expo/vector-icons";

export default function NotificationsSettingsScreen({navigation}){
    const [settings, setSettings] = useState({
        friendRequests: true,
        friendRequestAccepted: true,
        groupInvitations: true,
        groupMembershipChanges: true,
        adminRoleChanges: true,
        newGroupEvents: true,
        groupEventEdited: true,
        groupEventDeleted: true,
        eventInvitations: true,
        invitationResponses: true,
    });

    const toggleSettings = (key) => {
        setSettings((prev) => ({
            ...prev,
            [key]: !prev[key],
        }));
    };

    const notificationSections = [
        {
            title: "Friends & Connections",
            items: [
                { key: "friendRequests", label: "Friend Requests" },
                { key: "friendRequestAccepted", label: "Friend Request Accepted" },
            ],
        },
        {
            title: "Group Calendars",
            items: [
                { key: "groupInvitations", label: "Group Invitations" },
                { key: "groupMembershipChanges", label: "Group Membership Changes" },
                { key: "adminRoleChanges", label: "Admin Role Changes" },
                { key: "newGroupEvents", label: "New Group Calendar Events" },
                { key: "groupEventEdited", label: "Group Calendar Event Edited" },
                { 
                    key: "groupEventDeleted", label: "Group Calendar Event Deleted/Cancelled", 
                },
            ],
        },
        {
            title: "Event Invitations",
            items: [
                { key: "eventInvitations", label: "Event Invitations" },
                { key: "invitationResponses", label: "Invitation Responses" },
            ],
        }
    ];

    const renderNotification = (item) => (
        <View style={styles.settingRow} key={item.key}>
            <Text style={styles.settingText}>{item.label}</Text>

            <Switch
                value={settings[item.key]}
                onValueChange={() => toggleSettings(item.key)}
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
                    Choose which notifications you would like to receive
                </Text>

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