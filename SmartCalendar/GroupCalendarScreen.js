import { StyleSheet, Text, View, Pressable, ScrollView, Alert, Modal, TextInput, ActivityIndicator } from 'react-native';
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


export default function GroupCalendarScreen({navigation, route}){


    const {groupId, groupName} = route.params;

     const { events, deleteEvent } = useEvents();

        // Get all calendars, including calendars created for groups.
        const {
            calendars,
            groups,
            addGroupMember,
            shareCalendarWithGroup,
            unshareCalendarFromGroup,
        } = useCalendar();

        const { user } = useAuth();

        // Show or hide the Import Calendar popup
        const [showImportModal, setShowImportModal] = useState(false);

        // Add Member popup: search text and the user currently being added
        const [showAddMember, setShowAddMember] = useState(false);
        const [memberSearch, setMemberSearch] = useState('');
        const [addingMemberId, setAddingMemberId] = useState(null);
        const {
            results: memberResults,
            loading: memberSearchLoading,
            error: memberSearchError,
        } = useUserSearch(showAddMember ? memberSearch : '', groupId);

        // Show or hide the calendar filter menu
        const [showCalendarFilters, setShowCalendarFilters] = useState(false);

        // Track calendars temporarily hidden from this group view
        const [hiddenSharedCalendarIds, setHiddenSharedCalendarIds] = useState([]);

        // Find the current group
        const currentGroup = groups.find(
            (group) => String(group.id) === String(groupId)
        );

        // Only signed-in admins can add members through the backend
        const canAddMembers = Boolean(user) && currentGroup?.role === 'admin';

        const isGroupMember = (person) =>
            person.is_member ||
            (currentGroup?.members || []).some(
                (member) => String(member.id) === String(person.id)
            );

        const handleAddMember = async (person) => {
            setAddingMemberId(person.id);
            try {
                await addGroupMember(groupId, person);
            } catch (error) {
                Alert.alert('Could Not Add Member', error.message);
            } finally {
                setAddingMemberId(null);
            }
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

                // Check whether the imported calendar is hidden
                const isHidden =
                    hiddenSharedCalendarIds.includes(eventCalendarId);

                return belongsToGroup || (isSharedEvent && !isHidden);
            });
        }, [events, groupCalendar?.id, sharedCalendars, hiddenSharedCalendarIds]);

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

                // For now, imported personal calendars belong to the group creator
                const creatorColor =
                    currentGroup?.members?.[0]?.color || '#808080';

                return {
                    id: String(event.id),
                    title: event.title,
                    start: {
                        dateTime: `${event.date}T${event.startTime}:00`,
                    },
                    end: {
                        dateTime: `${event.date}T${event.endTime}:00`,
                    },
                    color: isGroupEvent
                        ? groupCalendar?.color || '#808080'
                        : creatorColor,
                };
            });
        }, [groupEvents, groupCalendar?.id, groupCalendar?.color, currentGroup?.members]);
    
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

                <Text style={styles.title} numberOfLines={1}>{groupName}</Text>

                <Pressable
                    onPress={() => {
                        //navigate to group settings
                    }}
                    style={styles.headerIconButton}
                >
                    <Ionicons name="settings-outline" size={24}/>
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
                        Add Member
                    </Text>
                </Pressable>
            )}

            {/* Guest mode has no backend, so simulate a member joining */}
            {__DEV__ && !user && (
                <Pressable
                    style={{
                        paddingVertical: 12,
                        paddingHorizontal: 15,
                        alignSelf: 'flex-start',
                    }}
                    onPress={() => {
                    const memberId = `test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                    const memberName = `Test ${memberId.slice(-4)}`;

                    // Add the test member with a random color
                    addGroupMember(groupId, {
                        id: memberId,
                        name: memberName,
                    });

                    // Confirm that the test member was added
                    Alert.alert(
                        'Test Member Added',
                        `${memberName} was added to ${groupName}!`
                    );
                }}
                >
                    <Text
                        style={{
                            color: '#4F46E5',
                            fontWeight: '600',
                            fontSize: 15,
                        }}
                    >
                        + Add Test Member
                    </Text>
                </Pressable>
            )}

            {/* Import Calendar button */}
            <Pressable
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    padding: 12,
                    gap: 8,
                }}
                onPress={() => setShowImportModal(true)}
            >
                <Ionicons name="calendar-outline" size={20} color="#4F46E5" />
                <Text style={{ color: '#4F46E5', fontWeight: '600' }}>
                    Import Calendar
                </Text>
            </Pressable>

            {calendarView === 'month' ? (
            <View style={styles.calendar}>

                <View style={styles.customMonthHeader}>
                    <Text style={styles.monthYear}>
                        {monthYear}
                    </Text>

                    <Pressable
                        style={styles.menuButton}
                        onPress={() => {
                            setShowCalendarFilters(!showCalendarFilters);
                        }}
                    >
                        <AntDesign name="menu" size={24} color="black" style={styles.menuIcon}/>
                    </Pressable>
                </View>
                {/* Shared calendar visibility filters */}
                {showCalendarFilters && (
                    <View style={{
                        padding: 15,
                        borderBottomWidth: 1,
                        borderBottomColor: '#e5e7eb',
                    }}>
                        <Text style={{ fontSize: 16, fontWeight: 'bold', marginBottom: 12 }}>
                            Shared Calendars
                        </Text>

                        {sharedCalendars.length === 0 && (
                            <Text style={{ color: '#888' }}>
                                No shared calendars yet.
                            </Text>
                        )}

                        {sharedCalendars.map((share) => {
                            const calendar = calendars.find(
                                (item) => String(item.id) === String(share.calendarId)
                            );

                            if (!calendar) return null;

                            const calendarId = String(share.calendarId);
                            const isHidden = hiddenSharedCalendarIds.includes(calendarId);

                            return (
                                <Pressable
                                    key={calendarId}
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        paddingVertical: 8,
                                        gap: 10,
                                    }}
                                    onPress={() => {
                                        setHiddenSharedCalendarIds((previous) =>
                                            previous.includes(calendarId)
                                                ? previous.filter((id) => id !== calendarId)
                                                : [...previous, calendarId]
                                        );
                                    }}
                                >
                                    <Ionicons
                                        name={isHidden ? 'square-outline' : 'checkbox'}
                                        size={24}
                                        color="#4F46E5"
                                    />

                                    <Text style={{ fontSize: 15 }}>
                                        {calendar.name}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>
                )}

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

            {/* Add Member popup */}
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
                                Add Member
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
                                    No users found. Try another name.
                                </Text>
                            )}

                            {memberResults.map((person) => {
                                const alreadyMember = isGroupMember(person);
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
                                            onPress={() => handleAddMember(person)}
                                            disabled={alreadyMember || isAdding}
                                            accessibilityRole="button"
                                            accessibilityLabel={
                                                alreadyMember
                                                    ? `${person.username} is already a member`
                                                    : `Add ${person.username} to ${groupName}`
                                            }
                                            style={{
                                                paddingVertical: 8,
                                                paddingHorizontal: 14,
                                                borderRadius: 8,
                                                backgroundColor: alreadyMember ? '#E5E7EB' : '#4F46E5',
                                            }}
                                        >
                                            <Text style={{
                                                color: alreadyMember ? '#555' : 'white',
                                                fontWeight: '600',
                                            }}>
                                                {alreadyMember ? 'Added' : isAdding ? 'Adding...' : 'Add'}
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
    //height: 30,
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
});