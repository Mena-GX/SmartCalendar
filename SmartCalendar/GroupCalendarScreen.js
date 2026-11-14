import { StyleSheet, Text, View, Pressable, ScrollView, Alert, Modal, TextInput, ActivityIndicator, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useMemo, useState} from 'react';
import { Calendar } from 'react-native-calendars';
import { CalendarBody, CalendarContainer, CalendarHeader} from '@howljs/calendar-kit';
import AntDesign from '@expo/vector-icons/AntDesign';
import { useEvents } from './EventContext';
import { useCalendar } from './CalendarContext';
import EventDetailsScreen from './EventDetailsScreen';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from './AuthContext';
import { useUserSearch } from './UserSearch';

// Lighten event colors so dark text stays readable.
const getReadableEventColor = (color) => {
    const hex = /^#?([0-9a-f]{6})$/i.exec(color || '');

    if (!hex) return '#D1D5DB';

    const value = hex[1];

    const red = parseInt(value.slice(0, 2), 16);
    const green = parseInt(value.slice(2, 4), 16);
    const blue = parseInt(value.slice(4, 6), 16);

    // Blend original color with white.
    const lighten = (channel) =>
        Math.round(channel * 0.35 + 255 * 0.65)
            .toString(16)
            .padStart(2, '0');

    return `#${lighten(red)}${lighten(green)}${lighten(blue)}`;
};

export default function GroupCalendarScreen({navigation, route}){

    const insets = useSafeAreaInsets();
    const {groupId, groupName} = route.params;

    const [showGroupSettings, setShowGroupSettings] = useState(false);
    const [notificationsMutedPreview, setNotificationsMutedPreview] = useState(false);

     const { events, deleteEvent } = useEvents();

        // Get all calendars, including calendars created for groups.
        const {
            calendars,
            groups,
            addGroupMember,
            inviteGroupMember,
            removeGroupMember,
            makeGroupAdmin,
            removeTestAdmin,
            leaveGroup,
            deleteGroup,
            shareCalendarWithGroup,
            unshareCalendarFromGroup,
        } = useCalendar();

        const { user } = useAuth();

        // Show or hide the Import Calendar popup
        const [showImportModal, setShowImportModal] = useState(false);

        // Invite Member popup: search text, the friend being invited, and friends invited since the last search
        const [showAddMember, setShowAddMember] = useState(false);
        const [memberSearch, setMemberSearch] = useState('');
        const [addingMemberId, setAddingMemberId] = useState(null);
        const [invitedIds, setInvitedIds] = useState([]);
        const {
            results: memberResults,
            loading: memberSearchLoading,
            error: memberSearchError,
        } = useUserSearch(showAddMember ? memberSearch : '', groupId);

        // Show or hide the group members sidebar
        const [showMemberSidebar, setShowMemberSidebar] = useState(false);

        // Track which member has their options menu open
        const [selectedMemberId, setSelectedMemberId] = useState(null);

        // Track calendars temporarily hidden from this group view
        const [hiddenSharedCalendarIds, setHiddenSharedCalendarIds] = useState([]);

        // Member IDs whose imported events are hidden
        const [hiddenMemberIds, setHiddenMemberIds] = useState([]);

        const toggleMemberFilter = (memberId) => {
            const id = String(memberId);

            setHiddenMemberIds((previous) =>
                previous.includes(id)
                    ? previous.filter((item) => item !== id)
                    : [...previous, id]
            );
        };

        // Find the current group
        const currentGroup = groups.find(
            (group) => String(group.id) === String(groupId)
        );

        // Only signed-in admins can invite members through the backend
        const canAddMembers = Boolean(user) && currentGroup?.role === 'admin';

        const isGroupMember = (person) =>
            person.is_member ||
            (currentGroup?.members || []).some(
                (member) => String(member.id) === String(person.id)
            );

        const isInvited = (person) =>
            person.is_invited || invitedIds.includes(person.id);

        const handleInviteMember = async (person) => {
            setAddingMemberId(person.id);
            try {
                await inviteGroupMember(groupId, person);
                setInvitedIds((previous) => [...previous, person.id]);
            } catch (error) {
                Alert.alert('Could Not Send Invite', error.message);
            } finally {
                setAddingMemberId(null);
            }
        };


        const handleRemoveMember = (member) => {
            const memberName =
                member.name || member.username || 'this member';

            Alert.alert(
                'Remove Member?',
                `Are you sure you want to remove ${memberName} from ${groupName}?`,
                [
                    {
                        text: 'Cancel',
                        style: 'cancel',
                    },
                    {
                        text: 'Remove',
                        style: 'destructive',
                        onPress: async () => {
                            try {
                                await removeGroupMember(groupId, member.id);

                                setSelectedMemberId(null);

                                Alert.alert(
                                    'Member Removed',
                                    `${memberName} has been removed from the group.`
                                );
                            } catch (error) {
                                Alert.alert(
                                    'Could Not Remove Member',
                                    error.message ||
                                        'Please try again.'
                                );
                            }
                        },
                    },
                ]
            );
        };


        const handleLeaveGroup = () => {
            if (!user) {
                Alert.alert(
                    'Guest Group',
                    'Guest groups are local test groups. Delete the group instead.'
                );
                return;
            }

            Alert.alert(
                'Leave Group?',
                `Are you sure you want to leave "${groupName}"?`,
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Leave',
                        style: 'destructive',
                        onPress: async () => {
                            try {
                                await leaveGroup(groupId);
                                setShowGroupSettings(false);
                                navigation.goBack();
                            } catch (error) {
                                Alert.alert(
                                    'Cannot Leave Group',
                                    error.message || 'Please try again.'
                                );
                            }
                        },
                    },
                ]
            );
        };

        const handleDeleteGroup = () => {
            Alert.alert(
                'Delete Group?',
                `Permanently delete "${groupName}"? This cannot be undone.`,
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Delete Group',
                        style: 'destructive',
                        onPress: async () => {
                            try {
                                await deleteGroup(groupId);
                                setShowGroupSettings(false);
                                navigation.goBack();
                            } catch (error) {
                                Alert.alert(
                                    'Cannot Delete Group',
                                    error.message || 'Please try again.'
                                );
                            }
                        },
                    },
                ]
            );
        };


        // Find personal calendars
        const personalCalendars = calendars.filter(
            (calendar) => calendar.type === 'personal'
        );

        // Find calendars already shared with this group
        const sharedCalendars = currentGroup?.sharedCalendars || [];

        // Find the calendar that belongs to the selected group.
        const groupCalendar = calendars.find(
            (calendar) =>
                calendar.type === 'group' &&
                String(calendar.groupId) === String(groupId)
        );

        // Only display events associated with this group.
        // Show group events and events from imported personal calendars
        const groupEvents = useMemo(() => {
            if (!groupCalendar) return [];

            // Get the IDs of calendars shared with this group
            const sharedCalendarIds = new Set(
                sharedCalendars.map((item) => String(item.calendarId))
            );

            return events.filter((event) => {
                const eventCalendarId = String(event.calendarId);

                // Events created directly in this group
                const belongsToGroup =
                    eventCalendarId === String(groupCalendar.id);

                // Events from calendars imported into this group
                const isSharedEvent =
                    sharedCalendarIds.has(eventCalendarId);

                const isHidden =
                    hiddenSharedCalendarIds.includes(eventCalendarId);

                const importedCalendar = sharedCalendars.find(
                    (item) => String(item.calendarId) === eventCalendarId
                );

                const ownerId = importedCalendar?.ownerId != null
                    ? String(importedCalendar.ownerId)
                    : null;

                const isMemberHidden =
                    ownerId !== null && hiddenMemberIds.includes(ownerId);

                return belongsToGroup ||
                    (isSharedEvent && !isHidden && !isMemberHidden);
            });
        }, [
            events,
            groupCalendar?.id,
            sharedCalendars,
            hiddenSharedCalendarIds,
            hiddenMemberIds,
        ]);

        //month = calendar view
        //day = day view with timeline
        const [calendarView, setCalendarView] = useState('month');

        const [selectedDate, setSelectedDate] = useState(null);

        const [selectedEventId, setSelectedEventId] = useState(null);

        const selectedEvent = groupEvents.find(
            (event) => String(event.id) === selectedEventId
        );
        // Check whether the selected event is shared as View Only
        const isViewOnlySharedEvent =
            selectedEvent &&
            sharedCalendars.some(
                (item) =>
                    String(item.calendarId) === String(selectedEvent.calendarId) &&
                    item.permission === 'view'
            );

        const [currentMonth, setCurrentMonth] = useState(new Date());

        // Mark dates that contain events
        const markedDates = useMemo(() => {
        const markings = {};

        groupEvents.forEach((event) => {
            markings[event.date] = {
                marked: true,
                dotColor: groupCalendar?.color || '#808080',
            };
        });

        return markings;
    }, [groupEvents, groupCalendar?.color]);


        // Convert stored events to Calendar Kit event format
        // Display imported events using their owner's member color
        const timelineEvents = useMemo(() => {
            return groupEvents.map((event) => {
                // Check whether the event belongs directly to this group
                const isGroupEvent =
                    String(event.calendarId) === String(groupCalendar?.id);

                // Find which member owns this imported calendar
                const importedCalendar = sharedCalendars.find(
                    (item) =>
                        String(item.calendarId) === String(event.calendarId)
                );

                const owner = currentGroup?.members?.find(
                    (member) =>
                        String(member.user_id ?? member.id) ===
                        String(importedCalendar?.ownerId)
                );

                const memberColor = owner?.color || '#808080';

                return {
                    id: String(event.id),
                    title: event.title,
                    start: {
                        dateTime: `${event.date}T${event.startTime}:00`,
                    },
                    end: {
                        dateTime: `${event.date}T${event.endTime}:00`,
                    },
                    color: getReadableEventColor(
                    isGroupEvent
                        ? groupCalendar?.color || '#808080'
                        : memberColor
                    ),
                };
            });
        }, [
            groupEvents,
            groupCalendar?.id,
            groupCalendar?.color,
            currentGroup?.members,
            sharedCalendars,
        ]);

        const formattedDate = selectedDate
        ? new Date(selectedDate + 'T00:00:00')
        : new Date();

        const dayOfWeek = formattedDate.toLocaleDateString('en-US', {
            weekday: 'long',
        });

        const fullDate = formattedDate.toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
        });

        const monthYear = currentMonth.toLocaleDateString('en-US', {
            month: 'long',
            year: 'numeric',
        });

    return(
        <View style={styles.container}>
            <View style={styles.header}>

                <Pressable
                    onPress={() => {
                        navigation.goBack();
                    }}
                    style={styles.headerIconButton}
                >
                    <Ionicons name="arrow-back-outline" size={24}/>
                </Pressable>

                <Text
                style={styles.title}
                numberOfLines={1}
                ellipsizeMode="tail"
                >
                {groupName}
                </Text>

                <Pressable
                    onPress={() => setShowGroupSettings(true)}
                    style={styles.headerIconButton}
                >
                    <Ionicons name="settings-outline" size={24} color="#222" />
                </Pressable>

            </View>

            {canAddMembers && (
                <Pressable
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        padding: 12,
                        gap: 8,
                    }}
                    onPress={() => setShowAddMember(true)}
                >
                    <Ionicons name="person-add-outline" size={20} color="#4F46E5" />
                    <Text style={{ color: '#4F46E5', fontWeight: '600' }}>
                        Invite Member
                    </Text>
                </Pressable>
            )}

            {calendarView === 'month' ? (
            <View style={styles.calendar}>

                <View style={styles.customMonthHeader}>
                    <Text style={styles.monthYear}>
                        {monthYear}
                    </Text>

                    <Pressable
                        style={styles.menuButton}
                        onPress={() => setShowMemberSidebar(true)}
                    >
                        <AntDesign
                            name="menu"
                            size={24}
                            color="black"
                            style={styles.menuIcon}
                        />
                    </Pressable>
                </View>


                <Calendar
                    markedDates={markedDates}
                    renderHeader={() => null}

                    hideArrows={true}

                    enableSwipeMonths={true}

                    onDayPress={(day) => {
                        setSelectedDate(day.dateString);
                        setCalendarView('day');
                    }}

                    onMonthChange={(month) => {
                        setCurrentMonth(
                            new Date(`${month.year}-${month.month}-01T00:00:00`)
                        );
                    }}

                    theme={{
                    backgroundColor: '#ffffff',
                    calendarBackground: '#ffffff',

                    textSectionTitleColor: '#666666',
                    selectedDayBackgroundColor: '#4F46E5',
                    selectedDayTextColor: '#ffffff',

                    todayTextColor: '#4F46E5',

                    dayTextColor: '#222222',
                    textDisabledColor: '#d9d9d9',

                    textDayFontSize: 16,
                    textDayFontWeight: '500',

                    textDayHeaderFontSize: 13,
                    textDayHeaderFontWeight: '600',

                    'stylesheet.calendar.main': {
                        week: {
                            marginTop: 40,
                            marginBottom: 40,
                            flexDirection: 'row',
                            justifyContent: 'space-around',
                        },
                    },
                }}
                />
            </View>
            ) : (
                <View style={styles.dayContainer}>
                    <View style={styles.customHeader}>
                        <Pressable
                        onPress={() => setCalendarView('month')}
                        style={styles.backButton}
                        >
                            <Text style={styles.backText}>
                                ← Back
                            </Text>
                        </Pressable>

                        <View style={styles.dateContainer}>
                            <Text style={styles.dayOfWeek}>
                                {dayOfWeek}
                            </Text>

                            <Text style={styles.dateText}>
                                {fullDate}
                            </Text>
                        </View>
                    </View>

                    <CalendarContainer
                        style={styles.dayContainer}
                        scrollToNow={false}
                        numberOfDays={1}
                        events={timelineEvents}
                        initialDate={selectedDate}
                        key={selectedDate}
                        onPressEvent={(event) => {
                            setSelectedEventId(String(event.id));
                        }}
                    >
                        <CalendarBody
                        />
                    </CalendarContainer>

                </View>
            )}

            {/* Import Calendar popup */}
            <Modal
                visible={showImportModal}
                transparent={true}
                animationType="slide"
                onRequestClose={() => setShowImportModal(false)}
            >
                <View style={{
                    flex: 1,
                    backgroundColor: 'rgba(0,0,0,0.4)',
                    justifyContent: 'center',
                    padding: 20,
                }}>
                    <View style={{
                        backgroundColor: 'white',
                        borderRadius: 16,
                        padding: 20,
                        maxHeight: '80%',
                    }}>

                        {/* Popup header */}
                        <View style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                        }}>
                            <Text style={{ fontSize: 22, fontWeight: 'bold' }}>
                                Import Calendar
                            </Text>

                            <Pressable onPress={() => setShowImportModal(false)}>
                                <Ionicons name="close" size={24} color="#333" />
                            </Pressable>
                        </View>

                        <Text style={{ marginVertical: 15, color: '#666' }}>
                            Choose a calendar to share with {groupName}.
                        </Text>

                        <ScrollView>
                            {personalCalendars.map((calendar) => {
                                const existingShare = sharedCalendars.find(
                                    (item) =>
                                        String(item.calendarId) === String(calendar.id)
                                );

                                return (
                                    <View
                                        key={String(calendar.id)}
                                        style={{
                                            paddingVertical: 15,
                                            borderBottomWidth: 1,
                                            borderBottomColor: '#eee',
                                        }}
                                    >
                                        <Text style={{ fontSize: 17, fontWeight: '600' }}>
                                            {calendar.name}
                                        </Text>

                                        <Text style={{ color: '#666', marginTop: 5 }}>
                                            {existingShare
                                                ? `Shared - ${existingShare.permission === 'edit' ? 'Can Edit' : 'View Only'}`
                                                : 'Not shared'}
                                        </Text>

                                        <View style={{
                                            flexDirection: 'row',
                                            gap: 10,
                                            marginTop: 12,
                                        }}>
                                            {['view', 'edit'].map((permission) => (
                                                <Pressable
                                                    key={permission}
                                                    onPress={() =>
                                                        shareCalendarWithGroup(
                                                            groupId,
                                                            calendar.id,
                                                            permission
                                                        )
                                                    }
                                                    style={{
                                                        padding: 10,
                                                        borderRadius: 8,
                                                        borderWidth: 1,
                                                        borderColor:
                                                            existingShare?.permission === permission
                                                                ? '#4F46E5'
                                                                : '#ddd',
                                                        backgroundColor:
                                                            existingShare?.permission === permission
                                                                ? '#EEF2FF'
                                                                : 'white',
                                                    }}
                                                >
                                                    <Text>
                                                        {permission === 'view'
                                                            ? 'View Only'
                                                            : 'Can Edit'}
                                                    </Text>
                                                </Pressable>
                                            ))}
                                        </View>
                                        {/* Only show Unimport for calendars already shared */}
                                        {existingShare && (
                                            <Pressable
                                                onPress={() => {
                                                    Alert.alert(
                                                        'Unimport Calendar?',
                                                        `Remove "${calendar.name}" from ${groupName}? The original calendar and its events will not be deleted.`,
                                                        [
                                                            {
                                                                text: 'Cancel',
                                                                style: 'cancel',
                                                            },
                                                            {
                                                                text: 'Unimport',
                                                                style: 'destructive',
                                                                onPress: () => {
                                                                    // Remove the calendar from this group
                                                                    unshareCalendarFromGroup(groupId, calendar.id);

                                                                    // Clear its temporary hidden state
                                                                    setHiddenSharedCalendarIds((previous) =>
                                                                        previous.filter(
                                                                            (id) => id !== String(calendar.id)
                                                                        )
                                                                    );
                                                                },
                                                            },
                                                        ]
                                                    );
                                                }}
                                                style={{
                                                    alignSelf: 'flex-start',
                                                    paddingVertical: 10,
                                                    marginTop: 8,
                                                }}
                                            >
                                                <Text style={{ color: '#DC2626', fontWeight: '600' }}>
                                                    Unimport Calendar
                                                </Text>
                                            </Pressable>
                                        )}
                                    </View>
                                );
                            })}
                        </ScrollView>

                        <Text style={{ marginTop: 15, color: '#888', fontSize: 12 }}>
                            Permissions are currently a local preview.
                        </Text>
                    </View>
                </View>
            </Modal>


            {/* Group Settings */}
            <Modal
                visible={showGroupSettings}
                transparent
                animationType="fade"
                onRequestClose={() => setShowGroupSettings(false)}
            >
                <View style={styles.groupSettingsOverlay}>
                    <View style={styles.groupSettingsPanel}>
                        <View style={styles.groupSettingsHeader}>
                            <Text style={styles.groupSettingsTitle}>
                                Group Settings
                            </Text>

                            <Pressable onPress={() => setShowGroupSettings(false)}>
                                <Ionicons name="close" size={24} color="#333" />
                            </Pressable>
                        </View>

                        <Text style={styles.groupSettingsName}>
                            {groupName}
                        </Text>

                        {/* Notification preview */}
                        <Pressable
                            style={styles.groupSettingsRow}
                            onPress={() =>
                                setNotificationsMutedPreview((previous) => !previous)
                            }
                        >
                            <Ionicons
                                name={notificationsMutedPreview
                                    ? 'notifications-off-outline'
                                    : 'notifications-outline'}
                                size={21}
                                color="#555"
                            />

                            <View style={{ flex: 1 }}>
                                <Text style={styles.groupSettingsRowText}>
                                    {notificationsMutedPreview
                                        ? 'Unmute Notifications'
                                        : 'Mute Notifications'}
                                </Text>

                                <Text style={styles.groupSettingsHint}>
                                    Coming soon — preview only
                                </Text>
                            </View>
                        </Pressable>

                        {/* Leave group */}
                        <Pressable
                            style={styles.groupSettingsRow}
                            onPress={handleLeaveGroup}
                        >
                            <Ionicons name="exit-outline" size={21} color="#D97706" />
                            <Text style={[styles.groupSettingsRowText, { color: '#D97706' }]}>
                                Leave Group
                            </Text>
                        </Pressable>

                        {/* Admin-only delete group */}
                        {(canAddMembers || (__DEV__ && !user)) && (
                            <Pressable
                                style={styles.groupSettingsRow}
                                onPress={handleDeleteGroup}
                            >
                                <Ionicons name="trash-outline" size={21} color="#DC2626" />
                                <Text style={[styles.groupSettingsRowText, { color: '#DC2626' }]}>
                                    Delete Group
                                </Text>
                            </Pressable>
                        )}
                    </View>
                </View>
            </Modal>


            {/* Group Members Sidebar */}
            <Modal
                visible={showMemberSidebar}
                transparent
                animationType="fade"
                onRequestClose={() => setShowMemberSidebar(false)}
            >
                <View style={styles.sidebarOverlay}>
                <Pressable
                    style={styles.sidebarBackdrop}
                    onPress={() => {
                    setShowMemberSidebar(false);
                    setSelectedMemberId(null);
                    }}
                    accessibilityLabel="Close group sidebar"
                />


                    <View
                        style={[
                            styles.sidebarPanel,
                            {
                                paddingTop: insets.top + 32,
                            },
                        ]}
                    >
                        <View style={styles.sidebarHeader}>
                           <View style={{ transform: [{ translateY: 10 }] }}>
                                <Text style={styles.sidebarTitle}>
                                    Group Members
                                </Text>
                                <Text style={styles.sidebarSubtitle}>
                                    {currentGroup?.members?.length || 0} members
                                </Text>
                            </View>

                            <Pressable
                                onPress={() => setShowMemberSidebar(false)}
                                style={{ transform: [{ translateY: 0 }] }}
                            >
                                <Ionicons name="close" size={24} color="#333" />
                            </Pressable>
                        </View>

                        <ScrollView style={{ flex: 1 }}>
                            {(currentGroup?.members || []).map((member) => {
                                const memberId = String(member.user_id ?? member.id);
                                const memberName =
                                    member.name || member.username || 'Unknown';
                                const memberIsAdmin =
                                member.role === 'admin' ||
                                (
                                    user &&
                                    String(member.id) === String(user.id ?? user.user_id) &&
                                    currentGroup?.role === 'admin'
                                );
                                const menuOpen = selectedMemberId === memberId;

                                return (
                                    <View key={memberId}>
                                        <View style={styles.sidebarMember}>
                                        <View
                                            style={[
                                                styles.sidebarAvatar,
                                                { backgroundColor: member.color || '#888' }
                                            ]}
                                        >
                                            <Text style={styles.sidebarInitial}>
                                                {memberName[0].toUpperCase()}
                                            </Text>
                                        </View>

                                        {/* Filter this member's imported calendar events */}
                                        <Pressable
                                            onPress={() => toggleMemberFilter(memberId)}
                                            hitSlop={10}
                                            accessibilityRole="checkbox"
                                            accessibilityState={{
                                                checked: !hiddenMemberIds.includes(memberId),
                                            }}
                                            style={{ padding: 4 }}
                                        >
                                            <Ionicons
                                                name={
                                                    hiddenMemberIds.includes(memberId)
                                                        ? 'square-outline'
                                                        : 'checkbox'
                                                }
                                                size={23}
                                                color={
                                                    hiddenMemberIds.includes(memberId)
                                                        ? '#999'
                                                        : member.color || '#4F46E5'
                                                }
                                            />
                                        </Pressable>

                                        <View style={{ flex: 1 }}>
                                        <Text style={styles.sidebarName}>
                                            {memberName}
                                        </Text>

                                        {member.username && (
                                            <Text style={styles.sidebarUsername}>
                                                @{member.username}
                                            </Text>
                                        )}

                                        {memberIsAdmin && (
                                            <Text style={styles.sidebarAdmin}>
                                                ★ Admin
                                            </Text>
                                        )}
                                    </View>

                                    <Pressable
                                        onPress={() =>
                                            setSelectedMemberId(menuOpen ? null : memberId)
                                        }
                                    >
                                        <Ionicons
                                            name="ellipsis-vertical"
                                            size={20}
                                            color="#666"
                                        />
                                    </Pressable>
                                    </View>

                                        {menuOpen && (
                                            <View style={styles.sidebarOptions}>
                                                <Pressable
                                                    style={styles.sidebarOption}
                                                    onPress={() => {
                                                        setSelectedMemberId(null);
                                                        Alert.alert(
                                                            'View Profile',
                                                            `Profile for ${memberName} coming soon.`
                                                        );
                                                    }}
                                                >
                                                    <Text>View Profile</Text>
                                                </Pressable>

                                                {/* TEMPORARY: Remove Admin from guest test members */}
                                                {__DEV__ && !user &&
                                                    memberIsAdmin &&
                                                    memberId !== 'guest-owner' && (
                                                    <Pressable
                                                        style={styles.sidebarOption}
                                                        onPress={() => {
                                                            Alert.alert(
                                                                'Remove Admin (For Now)?',
                                                                `Make ${memberName} a regular member again?`,
                                                                [
                                                                    {
                                                                        text: 'Cancel',
                                                                        style: 'cancel',
                                                                    },
                                                                    {
                                                                        text: 'Remove Admin',
                                                                        onPress: () => {
                                                                            try {
                                                                                removeTestAdmin(groupId, member.id);
                                                                                setSelectedMemberId(null);
                                                                            } catch (error) {
                                                                                Alert.alert(
                                                                                    'Error',
                                                                                    error.message
                                                                                );
                                                                            }
                                                                        },
                                                                    },
                                                                ]
                                                            );
                                                        }}
                                                    >
                                                        <Text style={{ color: '#D97706' }}>
                                                            Remove Admin (For Now)
                                                        </Text>
                                                    </Pressable>
                                                )}

                                                {(canAddMembers || (__DEV__ && !user)) && !memberIsAdmin && (
                                                    <>
                                                        <Pressable
                                                        style={styles.sidebarOption}
                                                        onPress={() => {
                                                            Alert.alert(
                                                                'Make Admin?',
                                                                `Give ${memberName} admin permissions for ${groupName}?`,
                                                                [
                                                                    {
                                                                        text: 'Cancel',
                                                                        style: 'cancel',
                                                                    },
                                                                    {
                                                                        text: 'Make Admin',
                                                                        onPress: async () => {
                                                                            try {
                                                                                await makeGroupAdmin(groupId, member.id);

                                                                                setSelectedMemberId(null);

                                                                                Alert.alert(
                                                                                    'Success',
                                                                                    `${memberName} is now an admin.`
                                                                                );
                                                                            } catch (error) {
                                                                                Alert.alert(
                                                                                    'Error',
                                                                                    error.message || 'Could not update member.'
                                                                                );
                                                                            }
                                                                        },
                                                                    },
                                                                ]
                                                            );
                                                        }}
                                                    >
                                                        <Text>Make Admin</Text>
                                                    </Pressable>

                                                        <Pressable
                                                            style={styles.sidebarOption}
                                                            onPress={() => handleRemoveMember(member)}
                                                        >
                                                            <Text style={{ color: '#DC2626' }}>
                                                                Remove Member
                                                            </Text>
                                                        </Pressable>
                                                    </>
                                                )}
                                            </View>
                                        )}
                                    </View>
                                );
                            })}

                            {!currentGroup?.members?.length && (
                                <Text style={styles.sidebarEmpty}>
                                    No group members to display yet.
                                </Text>
                            )}
                        </ScrollView>

                        {canAddMembers && (
                            <Pressable
                                style={styles.sidebarAddButton}
                                onPress={() => {
                                    setShowMemberSidebar(false);
                                    setShowAddMember(true);
                                }}
                            >
                                <Ionicons
                                    name="person-add-outline"
                                    size={20}
                                    color="#fff"
                                />
                                <Text style={styles.sidebarAddText}>
                                    Invite Member
                                </Text>
                            </Pressable>
                        )}

                        {/* Import Calendar button inside sidebar */}
                        <Pressable
                            style={styles.sidebarTestButton}
                            onPress={() => {
                                setShowMemberSidebar(false);
                                setShowImportModal(true);
                            }}
                        >
                            <Ionicons
                                name="calendar-outline"
                                size={20}
                                color="#4F46E5"
                            />
                            <Text style={styles.sidebarTestText}>
                                Import Calendar
                            </Text>
                        </Pressable>
                        
                        {/* Temporary guest-mode test member button */}
                        {__DEV__ && !user && (
                            <Pressable
                                style={styles.sidebarTestButton}
                                onPress={async () => {
                                    const memberId =
                                        `test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

                                    const memberName = `Test ${memberId.slice(-4)}`;

                                    try {
                                        await addGroupMember(groupId, {
                                            id: memberId,
                                            name: memberName,
                                        });

                                        Alert.alert(
                                            'Test Member Added',
                                            `${memberName} was added to ${groupName}!`
                                        );
                                    } catch (error) {
                                        Alert.alert(
                                            'Error',
                                            error.message || 'Could not add test member.'
                                        );
                                    }
                                }}
                            >
                                <Ionicons
                                    name="person-add-outline"
                                    size={18}
                                    color="#4F46E5"
                                />

                                <Text style={styles.sidebarTestText}>
                                    + Add Test Member
                                </Text>
                            </Pressable>
                        )}

                    </View>
                </View>
            </Modal>

            {/* Invite Member popup */}
            <Modal
                visible={showAddMember}
                transparent={true}
                animationType="slide"
                onRequestClose={() => setShowAddMember(false)}
            >
                <View style={{
                    flex: 1,
                    backgroundColor: 'rgba(0,0,0,0.4)',
                    justifyContent: 'center',
                    padding: 20,
                }}>
                    <View style={{
                        backgroundColor: 'white',
                        borderRadius: 16,
                        padding: 20,
                        maxHeight: '80%',
                    }}>
                        <View style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                        }}>
                            <Text style={{ fontSize: 22, fontWeight: 'bold' }}>
                                Invite Member
                            </Text>

                            <Pressable
                                onPress={() => {
                                    setShowAddMember(false);
                                    setMemberSearch('');
                                }}
                                accessibilityLabel="Close"
                            >
                                <Ionicons name="close" size={24} color="#333" />
                            </Pressable>
                        </View>

                        <TextInput
                            style={{
                                borderWidth: 1,
                                borderColor: '#ddd',
                                borderRadius: 10,
                                paddingHorizontal: 14,
                                paddingVertical: 12,
                                fontSize: 16,
                                marginVertical: 15,
                            }}
                            placeholder="Search by username or name"
                            placeholderTextColor="#888"
                            value={memberSearch}
                            onChangeText={setMemberSearch}
                            autoCapitalize="none"
                            autoCorrect={false}
                            autoFocus
                        />

                        {memberSearchLoading && (
                            <ActivityIndicator color="#4F46E5" style={{ marginBottom: 10 }} />
                        )}

                        {memberSearchError && (
                            <Text style={{ color: '#DC2626', marginBottom: 10 }}>
                                {memberSearchError}
                            </Text>
                        )}

                        <ScrollView keyboardShouldPersistTaps="handled">
                            {!memberSearchLoading && memberSearch.trim() !== '' && memberResults.length === 0 && !memberSearchError && (
                                <Text style={{ color: '#888' }}>
                                    No friends found. Try another name.
                                </Text>
                            )}

                            {memberResults.map((person) => {
                                const alreadyMember = isGroupMember(person);
                                const invited = isInvited(person);
                                const unavailable = alreadyMember || invited;
                                const isAdding = addingMemberId === person.id;

                                return (
                                    <View
                                        key={String(person.id)}
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            paddingVertical: 12,
                                            borderBottomWidth: 1,
                                            borderBottomColor: '#eee',
                                        }}
                                    >
                                        <View style={{ flex: 1 }}>
                                            <Text style={{ fontSize: 16, fontWeight: '600' }}>
                                                {person.name}
                                            </Text>
                                            <Text style={{ color: '#666', marginTop: 2 }}>
                                                @{person.username}
                                            </Text>
                                        </View>

                                        <Pressable
                                            onPress={() => handleInviteMember(person)}
                                            disabled={unavailable || isAdding}
                                            accessibilityRole="button"
                                            accessibilityLabel={
                                                alreadyMember
                                                    ? `${person.username} is already a member`
                                                    : invited
                                                        ? `${person.username} is already invited`
                                                        : `Invite ${person.username} to ${groupName}`
                                            }
                                            style={{
                                                paddingVertical: 8,
                                                paddingHorizontal: 14,
                                                borderRadius: 8,
                                                backgroundColor: unavailable ? '#E5E7EB' : '#4F46E5',
                                            }}
                                        >
                                            <Text style={{
                                                color: unavailable ? '#555' : 'white',
                                                fontWeight: '600',
                                            }}>
                                                {alreadyMember
                                                    ? 'Added'
                                                    : invited
                                                        ? 'Invited'
                                                        : isAdding
                                                            ? 'Inviting...'
                                                            : 'Invite'}
                                            </Text>
                                        </Pressable>
                                    </View>
                                );
                            })}
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            <EventDetailsScreen
                visible={selectedEventId !== null}
                event={selectedEvent}
                onClose={() => setSelectedEventId(null)}
                onEdit={() => {
                    if (isViewOnlySharedEvent) {
                    Alert.alert(
                        'View Only',
                        'You cannot edit this event from the group calendar.'
                    );
                    return;
                }
                    const eventToEdit = selectedEvent;
                    setSelectedEventId(null);

                    if (eventToEdit) {
                        navigation.navigate('CreateEvent', {
                            mode: 'edit',
                            eventId: eventToEdit.id,
                        });
                    }
                }}
                onDelete={() => {
                    if (!selectedEvent) return;
                    if (isViewOnlySharedEvent) {
                        Alert.alert(
                            'View Only',
                            'You cannot delete this event from the group calendar.'
                        );
                        return;
                    }
                    const eventToDelete = selectedEvent;

                    Alert.alert(
                        'Delete Event?',
                        `Are you sure you want to delete "${eventToDelete.title}"? This cannot be undone.`,
                        [
                            {
                                text: 'Cancel',
                                style: 'cancel',
                            },
                            {
                                text: 'Delete',
                                style: 'destructive',
                                onPress: async () => {
                                    try {
                                        await deleteEvent(eventToDelete.id);
                                        setSelectedEventId(null);
                                    } catch (error) {
                                        console.error('Failed to delete event:', error);
                                        Alert.alert(
                                            'Error',
                                            'Could not delete the event. Please try again.'
                                        );
                                    }
                                },
                            },
                        ]
                    );
                }}
            />
        </View>
    );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 10
  },

  header: {
    height: 70,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb'
  },

  title: {
    fontSize: 25,
    fontWeight: 'bold',
    flex: 1,
    minWidth: 0,
    marginHorizontal: 10,
    },

  calendar: {
    marginHorizontal: 5,
    //marginTop: 20,
    borderRadius: 15,
    width: '100%',
  },

  dayContainer: {
    flex: 1,
    paddingVertical: 10,
    width: '100%',
  },

  backButton: {
    paddingVertical: 5,
  },

  backText: {
    fontSize: 16,
    fontWeight: '600',
  },

  customHeader: {
    paddingHorizontal: 20,
    paddingTop: 15,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },

  dateContainer: {
    marginTop: 10,
  },

  dayOfWeek: {
    fontSize: 14,
    color: '#666',
  },

  dateText: {
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 2,
  },

  customMonthHeader: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',

    paddingHorizontal: 15,

    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb'
  },

  monthYear: {
    fontSize: 25,
    fontWeight: '500',
    color: '#222222',
  },

  menuButton: {
    width: 45,
    height: 45,
    alignItems: 'center',
    justifyContent: 'center',
  },

  menuIcon: {
    fontSize: 28,
    color: '#222222',
  },


  eventsSection: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    maxHeight: 250,
  },

  eventsHeading: {
    fontSize: 18,
    fontWeight: '700',
    color: '#222222',
    marginBottom: 10,
  },

  eventsList: {
    maxHeight: 190,
  },

  eventCard: {
    backgroundColor: '#F3F3F3',
    padding: 12,
    borderRadius: 10,
    marginBottom: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#808080',
  },

  eventTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#222222',
  },

  eventTime: {
    fontSize: 14,
    color: '#555555',
    marginTop: 4,
  },

  eventDescription: {
    fontSize: 13,
    color: '#666666',
    marginTop: 6,
  },

  emptyEventsText: {
    fontSize: 14,
    color: '#888888',
  },

  headerIconButton: {
  width: 40,
  height: 40,
  alignItems: 'center',
  justifyContent: 'center',
},

sidebarOverlay: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
},

sidebarBackdrop: {
  flex: 1,
  backgroundColor: 'rgba(0,0,0,0.25)',
},

sidebarPanel: {
  width: 230,
  maxWidth: '80%',
  height: '100%',
  backgroundColor: '#FFFFFF',
  padding: 20,
  elevation: 10,
  shadowColor: '#000',
  shadowOffset: { width: -2, height: 0 },
  shadowOpacity: 0.2,
  shadowRadius: 5,
},

sidebarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    marginBottom: 10,
},

sidebarTitle: {
    fontSize: 21,
    fontWeight: 'bold',
    color: '#222',
},

sidebarSubtitle: {
    fontSize: 13,
    color: '#888',
    marginTop: 4,
},

sidebarMember: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
},

sidebarAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
},

sidebarInitial: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
},

sidebarName: {
    fontSize: 15,
    fontWeight: '600',
},

sidebarUsername: {
    fontSize: 12,
    color: '#888',
    marginTop: 3,
},

sidebarAdmin: {
    fontSize: 12,
    color: '#4F46E5',
    fontWeight: '600',
    marginTop: 4,
},

sidebarOptions: {
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    padding: 8,
    marginVertical: 5,
},

sidebarOption: {
    padding: 12,
},

sidebarEmpty: {
    color: '#888',
    textAlign: 'center',
    marginTop: 30,
},

sidebarAddButton: {
    backgroundColor: '#4F46E5',
    padding: 14,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
},

sidebarAddText: {
    color: '#fff',
    fontWeight: '600',
},

sidebarDeleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 14,
    marginTop: 12,
},
sidebarTestButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
    marginTop: 12,
},

sidebarTestText: {
    color: '#4F46E5',
    fontSize: 14,
    fontWeight: '600',
},
groupSettingsOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.25)',
    justifyContent: 'center',
    padding: 24,
},

groupSettingsPanel: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
},

groupSettingsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
},

groupSettingsTitle: {
    fontSize: 21,
    fontWeight: 'bold',
    color: '#222',
},

groupSettingsName: {
    fontSize: 14,
    color: '#777',
    marginBottom: 16,
},

groupSettingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
},

groupSettingsRowText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#333',
},

groupSettingsHint: {
    fontSize: 11,
    color: '#999',
    marginTop: 4,
},
});