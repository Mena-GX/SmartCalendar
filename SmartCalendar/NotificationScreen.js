import { StyleSheet, Text, View, Pressable, FlatList, Alert, Platform, Modal } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState, useCallback, useEffect } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import {
    fetchNotificationsApi,
    markNotificationReadApi,
    markAllNotificationsReadApi,
    deleteNotificationApi,
    respondEventInviteApi,
} from './api';
import { useNotifications } from './NotificationsContext';
import { useCalendar } from './CalendarContext';
import { routeForNotification, navigateToRoute } from './NotificationService';

const INVITE_TYPES = new Set(['group_invite_received', 'event_invite_received']);

export default function NotificationScreen({ navigation }){
    const [notifications, setNotifications] = useState([]);

    const [editMode, setEditMode] = useState(false);
    const [selectedNotifications, setSelectedNotifications] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [respondingId, setRespondingId] = useState(null);
    const [selectedNotification, setSelectedNotification] = useState(null);

    const { setUnreadCount } = useNotifications();
    const { respondToGroupInvite } = useCalendar();

    const loadNotifications = useCallback(async () => {
        try {
            const data = await fetchNotificationsApi();
            setNotifications(data || []);
            setLoaded(true);
        } catch (error) {
            // In guest mode or offline, keep current notifications list
        }
    }, []);

    // the list is the source of truth once loaded, so the tab badge follows it
    useEffect(() => {
        if (loaded) {
            setUnreadCount(notifications.filter(item => !item.isRead).length);
        }
    }, [notifications, loaded, setUnreadCount]);

    useFocusEffect(
        useCallback(() => {
            loadNotifications();
        }, [loadNotifications])
    );

    //delete one notification
    const deleteNotifications = async (id) => {
        setNotifications(previous =>
            previous.filter(item => item.id !== id)
        );
        try {
            await deleteNotificationApi(id);
        } catch (error) {
            console.error('Failed to delete notification:', error.message);
        }
    };

    //mark one notification as read
    const markAsRead = async (id) => {
        setNotifications(previous =>
            previous.map(item =>
                item.id === id
                    ? {...item, isRead: true}
                    : item
            )
        );
        try {
            await markNotificationReadApi(id);
        } catch (error) {
            console.error('Failed to mark notification as read:', error.message);
        }
    };

    //mark all notifications as read
    const markAllAsRead = async () => {
        setNotifications(previous =>
            previous.map(item => ({
                ...item,
                isRead: true,
            }))
        );
        try {
            await markAllNotificationsReadApi();
        } catch (error) {
            console.error('Failed to mark all as read:', error.message);
        }
    };

    const openNotification = (item) => {
        setSelectedNotification(item);

        // Automatically mark notification as read
        if (!item.isRead) {
            markAsRead(item.id);
        }
    };

    const respondToInvite = async (item, accepted) => {
        const invitationId = item.data?.invitation_id;
        if (!invitationId) return;

        setRespondingId(item.id);
        try {
            if (item.type === 'group_invite_received') {
                await respondToGroupInvite(invitationId, accepted);
            } else {
                await respondEventInviteApi(invitationId, accepted);
            }
            await deleteNotifications(item.id);
        } catch (error) {
            Alert.alert(
                'Could not respond to invitation',
                item.type === 'event_invite_received'
                    ? 'Event invitations are not available yet.'
                    : error.message
            );
        } finally {
            setRespondingId(null);
        }
    };

    const toggleSelection = (id) => {
        setSelectedNotifications(previous => 
            previous.includes(id)
                ? previous.filter(selectedId => selectedId !== id)
                : [...previous, id]
        );
    };

    const selectAll = () => {
        if(selectedNotifications.length === notifications.length){
            setSelectedNotifications([]);
        } else {
            setSelectedNotifications(
                notifications.map(item => item.id)
            );
        }
    };

    const cancelEdit = () => {
        setEditMode(false);
        setSelectedNotifications([]);
    }

    const confirmDelete = () => {
        if(selectedNotifications.length === 0){
            return;
        }

        Alert.alert(
            "Delete Notifications",
            `Are you sure you want to delete ${selectedNotifications.length} selected notification(s)? This action cannot be undone.`,
            [
                {
                    text: 'Cancel',
                    style: 'cancel',
                },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        const idsToDelete = [...selectedNotifications];
                        setNotifications(previous =>
                            previous.filter(
                                item => !idsToDelete.includes(item.id)
                            )
                        );

                        setSelectedNotifications([]);
                        setEditMode(false);
                        await Promise.all(
                            idsToDelete.map((id) =>
                                deleteNotificationApi(id).catch((e) => {
                                    console.error('Failed to delete notification:', e.message);
                                })
                            )
                        );
                    },
                },
            ]
        );
    };

    //swipe to delete
    const renderRightActions = (item) => {
        return (
            <View style={styles.swipeActionsContainer}>

                <Pressable
                    style={[
                        styles.markReadButton,
                        item.isRead && styles.disabledAction
                    ]}
                    onPress={() => markAsRead(item.id)}
                    disabled={item.isRead}
                    accessibilityRole='button'
                    accessibilityLabel='Mark notification as read'
                >
                    <Ionicons
                        name="checkmark-done-outline"
                        size={24}
                        color="white"
                    />

                    <Text style={styles.deleteButtonText}>
                        Mark as Read
                    </Text>
                </Pressable>

                <Pressable
                    style={styles.deleteButton}
                    onPress={() => deleteNotifications(item.id)}
                    accessibilityRole='button'
                    accessibilityLabel='Delete notification'
                >
                    <Ionicons
                        name="trash-outline"
                        size={26}
                        color="white"
                    />

                    <Text style={styles.deleteButtonText}>Delete</Text>
                </Pressable>
            </View>
        );
    };

    const renderNotification = ({ item }) => {
        const isSelected = selectedNotifications.includes(item.id);

        const card = (
            <Pressable
                style={[
                    styles.notificationCard,
                    isSelected && styles.selectedCard,
                ]}
                onPress={() => {
                    if(editMode) {
                        toggleSelection(item.id);
                    } else {
                        openNotification(item);
                    }
                }}
            >
                <View style={styles.notificationContent}>
                    {editMode && (
                        <Ionicons
                            name={
                                isSelected
                                    ? 'checkbox'
                                    : 'square-outline'
                            }
                            size={23}
                            color="#3978d7"
                            style={styles.checkbox}
                        />
                    )}

                    <View style={styles.notificationTextContainer}>
                        <View style={styles.notificationCardHeader}>
                            <Text style={styles.notificationTitle}>
                                {item.title}
                            </Text>

                            <View style={styles.notificationTimeContainer}>
                                {item.isRead === false && (
                                    <View style={styles.unreadDot}/>
                                )}

                                <Text style={styles.notificationTime}>
                                    {item.time}
                                </Text>
                            </View>
                        </View>

                        <Text
                            style={styles.notificationMessage}
                            numberOfLines={2}
                            ellipsizeMode='tail'
                        >
                            {item.message}
                        </Text>

                        {!editMode && INVITE_TYPES.has(item.type) && item.data?.invitation_id && (
                            <View style={styles.inviteActions}>
                                <Pressable
                                    style={[styles.inviteButton, styles.declineButton]}
                                    onPress={() => respondToInvite(item, false)}
                                    disabled={respondingId === item.id}
                                    accessibilityRole='button'
                                >
                                    <Text style={styles.declineButtonText}>Decline</Text>
                                </Pressable>

                                <Pressable
                                    style={[styles.inviteButton, styles.acceptButton]}
                                    onPress={() => respondToInvite(item, true)}
                                    disabled={respondingId === item.id}
                                    accessibilityRole='button'
                                >
                                    <Text style={styles.acceptButtonText}>Accept</Text>
                                </Pressable>
                            </View>
                        )}

                    </View>
                </View>
            </Pressable>
        );

        if(editMode) {
            return card;
        }

        return (
            <Swipeable
                renderRightActions={() => renderRightActions(item)}
                overshootRight={false}
                containerStyle={styles.swipeableContainer}
            >
                {card}
            </Swipeable>
        );
    };

    return (
        <View style={styles.container}>

            <View style={styles.header}>

                <Text style={styles.title}>
                    Notifications
                </Text>

                <Pressable
                    onPress={() => navigation.navigate('NotificationSettingsScreen')}
                >

                    <Ionicons
                    name="settings-outline"
                    size={24}
                    color="black"
                    
                    />
                </Pressable>
                
            </View>

            {notifications.length > 0 && (
                <View style={styles.actionHeader}>
                    {editMode ? (
                        <>
                            <Pressable onPress={cancelEdit}>
                                <Text style={styles.actionText}>
                                    Cancel
                                </Text>
                            </Pressable>

                            <Pressable onPress={selectAll}>
                                <Text style={styles.actionText}>
                                    {selectedNotifications.length === notifications.length
                                        ? "Deselect All"
                                        : "Select All"}
                                </Text>
                            </Pressable>

                            <Pressable
                                onPress={confirmDelete}
                                disabled={selectedNotifications.length === 0}
                            >
                                <Text
                                    style={[
                                        styles.deleteText,
                                        selectedNotifications.length === 0 &&
                                        styles.disabledText,
                                    ]}
                                >
                                    Delete ({selectedNotifications.length})
                                </Text>
                            </Pressable>
                        </>
            ) : (
                <>
                    <Pressable onPress={markAllAsRead}>
                        <Text style={styles.actionText}>
                            Mark All as Read
                        </Text>
                    </Pressable>

                    <Pressable onPress={() => setEditMode(true)}>
                        <Text style={styles.actionText}>Edit</Text>
                    </Pressable>
                </>
            )}

        </View>

    )}

        {/* if the length of the notifications array is 0 then return the blank UI state*/}
        {notifications.length === 0 ? (
            <View style={styles.detailsContainer}>
                <Ionicons
                name="notifications-outline"
                size={45}
                color="black"
                style={styles.notificationIcon}
            />

                <Text style={styles.details}>
                    You're all caught up!
                </Text>

                <Text style={styles.details}>
                    You don't have any new notifications right now.
                </Text>

                <Pressable 
                style={styles.backButton}
                onPress={() => {
                            navigation.navigate('Home');
                        }}
                >
                    <Text style={styles.backButtonText}>Back to Calendar</Text>
                </Pressable>
            </View>
        // Else if return the notifications one by one in a card format
        ) : (
            <FlatList
                data={notifications}
                keyExtractor={(item) => item.id.toString()}
                renderItem={renderNotification}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
            />
        )} 

        {/* Full Notification Popup */}
        <Modal
            visible={selectedNotification !== null}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setSelectedNotification(null)}
        >
            <Pressable
                style={styles.modalOverlay}
                onPress={() => setSelectedNotification(null)}
            >
                <Pressable
                    style={styles.modalContainer}
                    onPress={(event) => event.stopPropagation()}
                >
                    {/* Popup Header */}
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalHeading}>
                            Notification
                        </Text>

                        <Pressable
                            onPress={() => setSelectedNotification(null)}
                            accessibilityRole="button"
                            accessibilityLabel="Close notification"
                        >
                            <Ionicons
                                name="close"
                                size={26}
                                color="#555"
                            />
                        </Pressable>
                    </View>

                    {selectedNotification && (
                        <>
                            {/* Full Notification Title */}
                            <Text style={styles.modalTitle}>
                                {selectedNotification.title}
                            </Text>

                            {/* Notification Time */}
                            <View style={styles.modalTimeContainer}>
                                <Ionicons
                                    name="time-outline"
                                    size={16}
                                    color="#777"
                                />

                                <Text style={styles.modalTime}>
                                    {selectedNotification.time}
                                </Text>
                            </View>

                            <View style={styles.modalDivider} />

                            {/* Full Notification Message */}
                            <Text style={styles.modalMessage}>
                                {selectedNotification.message}
                            </Text>

                            {/* Close Button */}
                            <Pressable
                                style={styles.modalCloseButton}
                                onPress={() => setSelectedNotification(null)}
                            >
                                <Text style={styles.modalCloseButtonText}>
                                    Close
                                </Text>
                            </Pressable>
                        </>
                    )}
                </Pressable>
            </Pressable>
        </Modal>
    </View>
    );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 10,
    overflow: 'visible',
},

  header: {
    height: 70,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    marginTop: 20,
  },

  title: {
    fontSize: 35,
    fontWeight: 'bold',
  },

  actionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 12,
    marginBottom: 10
  },

  actionText: {
    color: '#3978d7',
    fontSize: 14,
    fontWeight: '600',
  },

  deleteText: {
    color: '#e53935',
    fontSize: 14,
    fontWeight: '600',
  },

  disabledText: {
    opacity: .35,
  },

  listContent: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 20,
  },

  notificationCard: {
    width: '100%',
    minHeight: 85,
    backgroundColor: '#ffffff',
    marginBottom: 15,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,

    // Soft floating shadow
    shadowColor: '#000',
    shadowOffset: {
        width: 0,
        height: 3,
    },
    shadowOpacity: 0.10,
    shadowRadius: 6,
    elevation: 3,
  },

  selectedCard: {
    borderWidth: 1.5,
    borderColor: '#3978d7',
    backgroundColor: '#f5f9ff',
  },

  notificationContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },

  checkbox: {
    marginRight: 10,
  },

  notificationTextContainer: {
    flex: 1,
  },

  notificationCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },

  notificationTitle: {
    flex: 1,
    fontSize: 18,
    paddingRight: 8,
    fontWeight: '600',
    color: '#222',
  },

  notificationTimeContainer: {
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    minWidth: 75,
  },

  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#3978d7',
    marginBottom: 5,
  },

  notificationTime: {
    fontSize: 10,
    color: '#777',
  },

  notificationMessage: {
    fontSize: 12,
    color: '#555',
    marginTop: 8,
    lineHeight: 17,
  },

  inviteActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 10,
    gap: 10,
  },

  inviteButton: {
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 8,
  },

  acceptButton: {
    backgroundColor: '#3978d7',
  },

  declineButton: {
    borderWidth: 1,
    borderColor: '#ccc',
  },

  acceptButtonText: {
    color: 'white',
    fontSize: 13,
    fontWeight: '600',
  },

  declineButtonText: {
    color: '#555',
    fontSize: 13,
    fontWeight: '600',
  },

  deleteButton: {
    width: 90,
    minHeight: 85,
    backgroundColor: '#e53835',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
    borderRadius: 12,
  },

  deleteButtonText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },

  detailsContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },

  notificationIcon: {
    marginBottom: 15,
  },

  details: {
    marginBottom: 15,
    textAlign: 'center',
  },

  backButton: {
    width: 250,
    height: 60,
    backgroundColor: '#3c74cf',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },

  backButtonText: {
    fontSize: 20,
    color: 'white',
  },

  // Container for both swipe actions
    swipeActionsContainer: {
        flexDirection: 'row',
        marginBottom: 15,
        borderRadius: 12,
        overflow: 'hidden',
    },

    // Blue mark as read button
    markReadButton: {
        width: 95,
        minHeight: 85,
        backgroundColor: '#3978d7',
        justifyContent: 'center',
        alignItems: 'center',
    },

    // Red delete button
    deleteButton: {
        width: 90,
        minHeight: 85,
        backgroundColor: '#e53835',
        justifyContent: 'center',
        alignItems: 'center',
    },

    // Shared action text
    actionButtonText: {
        color: 'white',
        fontSize: 11,
        fontWeight: '600',
        marginTop: 4,
        textAlign: 'center',
    },

    // Slightly dim the mark-as-read action if already read
    disabledAction: {
        opacity: 0.45,
    },

        // Full notification popup
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },

    modalContainer: {
        width: '100%',
        maxWidth: 450,
        maxHeight: '80%',
        backgroundColor: '#fff',
        borderRadius: 18,
        padding: 22,
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.2,
        shadowRadius: 8,
    },

    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },

    modalHeading: {
        fontSize: 16,
        fontWeight: '600',
        color: '#777',
    },

    modalTitle: {
        fontSize: 23,
        fontWeight: 'bold',
        color: '#222',
        marginBottom: 12,
    },

    modalTimeContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },

    modalTime: {
        fontSize: 13,
        color: '#777',
    },

    modalDivider: {
        height: 1,
        backgroundColor: '#e5e5e5',
        marginVertical: 18,
    },

    modalMessage: {
        fontSize: 15,
        color: '#444',
        lineHeight: 23,
        marginBottom: 25,
    },

    modalCloseButton: {
        backgroundColor: '#3978d7',
        paddingVertical: 13,
        borderRadius: 10,
        alignItems: 'center',
    },

    modalCloseButtonText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '600',
    },

    swipeableContainer: {
        overflow: 'visible',
    },


});