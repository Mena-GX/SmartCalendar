import { StyleSheet, Text, View, Pressable, ScrollView, Alert, TouchableOpacity, Modal, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import React, { useMemo, useState } from 'react';
import { Calendar } from 'react-native-calendars';
import { CalendarBody, CalendarContainer, CalendarHeader} from '@howljs/calendar-kit';
import AntDesign from '@expo/vector-icons/AntDesign';
import { useEvents } from './EventContext';
import EventDetailsScreen from './EventDetailsScreen';
import { useCalendar } from './CalendarContext';
import Ionicons from '@expo/vector-icons/Ionicons';

// Lighten event colors so dark text stays readable.
const getReadableEventColor = (color) => {
    const hex = /^#?([0-9a-f]{6})$/i.exec(color || '');

    if (!hex) return '#D1D5DB';

    const value = hex[1];

    const red = parseInt(value.slice(0, 2), 16);
    const green = parseInt(value.slice(2, 4), 16);
    const blue = parseInt(value.slice(4, 6), 16);

    // Blend original color with white to make it lighter.
    const lighten = (channel) =>
        Math.round(channel * 0.35 + 255 * 0.65)
            .toString(16)
            .padStart(2, '0');

    return `#${lighten(red)}${lighten(green)}${lighten(blue)}`;
};

export default function HomeScreen({ navigation, route }) {
    const insets = useSafeAreaInsets();
    const { events, deleteEvent, refreshEvents } = useEvents();
    //month = calendar view
    //day = day view with timeline
    const [calendarView, setCalendarView] = useState('month');

    const [selectedDate, setSelectedDate] = useState(null);
    
    const [selectedEventId, setSelectedEventId] = useState(null);

    const selectedEvent = events.find(
        (event) => String(event.id) === selectedEventId
    );

    const [currentMonth, setCurrentMonth] = useState(new Date());

    const [sidebarVisible, setSidebarVisible] = useState(false);

    const { calendars, selectedCalendarIds, toggleCalendar, deleteCalendars, refreshCalendars } = useCalendar();

    useFocusEffect(
        React.useCallback(() => {
            refreshCalendars?.();
            refreshEvents?.();
        }, [refreshCalendars, refreshEvents])
    );

    const [editMode, setEditMode] = useState(false);
    const [calendarsToDelete, setCalendarsToDelete] = useState([]);

    const personalCalendars = calendars.filter(
        (calendar) => calendar.type === 'personal'
    );

    // Only show events from selected calendars.
    const visibleEvents = useMemo(() => {
        return events.filter((event) =>
            selectedCalendarIds.includes(event.calendarId || 'personal')
        );
    }, [events, selectedCalendarIds]);

    // Mark dates containing events from visible calendars.
    const markedDates = useMemo(() => {
        const markings = {};

        visibleEvents.forEach((event) => {
            markings[event.date] = {
                marked: true,
                dotColor: event.color || '#808080',
            };
        });

        return markings;
    }, [visibleEvents]);

    // Get events for the currently selected date
    const selectedDateEvents = useMemo(() => {
        return visibleEvents
            .filter((event) => event.date === selectedDate)
            .sort((a,b) => a.startTime.localeCompare(b.startTime));
    }, [visibleEvents, selectedDate]);

    // Convert visible events to Calendar Kit format.
    const timelineEvents = useMemo(() => {
        return visibleEvents.map((event) => ({
            id: String(event.id),
            title: event.title,
            start: {
                dateTime: `${event.date}T${event.startTime}:00`,
            },
            end: {
                dateTime: `${event.date}T${event.endTime}:00`,
            },
            color: getReadableEventColor(event.color),
        }));
    }, [visibleEvents]);

    // Format 24-hour time into AM/PM
    const displayTime = (time) => {
        const [hours, minutes] = time.split(':').map(Number);
        const period = hours >= 12 ? 'PM' : 'AM';
        const hour12 = hours % 12 || 12;

        return `${hour12}:${String(minutes).padStart(2, '0')} ${period}`;
    };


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

    const closeSidebar = () => {
        setSidebarVisible(false);
        setEditMode(false);
        setCalendarsToDelete([]);
    };

    const toggleCalendarForDeletion = (calendarId) => {
        setCalendarsToDelete((previous) =>
            previous.includes(String(calendarId))
            ? previous.filter((id) => id !== String(calendarId))
            : [...previous, String(calendarId)]
        );
    };

    const confirmDeleteCalendars = () => {
        if(calendarsToDelete.length === 0) {
            Alert.alert(
                'No Calendars Selected',
                'Please select at least one personal calendar to delete.'
            );
            return;
        }

        const selectedCalendars = personalCalendars.filter(
            (calendar) =>
                calendarsToDelete.includes(String(calendar.id))
        );

        if(selectedCalendars.length === 0){
            Alert.alert(
                'No Calendars Selected',
                'Only personal calendars can be deleted.'
            );
            return;
        }

        const calendarNames = selectedCalendars
            .map((calendar) => calendar.name)
            .join(', ');

        Alert.alert(
            'Delete Calendars?',
            `Are you sure you want to delete ${selectedCalendars.length} calendar(s): ${calendarNames}? This cannot be undone.`,
            [
                {
                    text: 'Cancel',
                    style: 'cancel',
                    onPress: closeSidebar,
                },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => {
                        deleteCalendars(
                            selectedCalendars.map(
                                (calendar) => calendar.id
                            )
                        );
                        closeSidebar();
                    },
                },
            ]
        );
    };

    return(
        <View style={styles.container}>

        {calendarView === 'month' ? (
            <View style={styles.calendar}>

                <View style={styles.customMonthHeader}>
                    <Text style={styles.monthYear}>
                        {monthYear}
                    </Text>

                    <Pressable
                        style={styles.menuButton}
                        onPress={() => setSidebarVisible(true)}
                    >
                        <AntDesign name="menu" size={24} color="black" style={styles.menuIcon}/>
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
                        hitSlop={8}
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

            <Modal
                visible={sidebarVisible}
                transparent
                animationType='fade'
                onRequestClose={closeSidebar}
            >
                <View style={styles.sidebarOverlay}>
                    <Pressable
                        style={styles.sidebarBackdrop}
                        onPress={closeSidebar}
                    />

                    <View
                        style={[
                            styles.sidebar,
                            {
                                paddingTop: Platform.OS === 'ios'
                                    ? Math.max(20, insets.top - 45 + 55)
                                    : 20,
                            },
                        ]}
                    >
                        <View style={styles.sidebarHeader}>
                            <Text style={styles.sidebarTitle}>
                                {editMode ? 'Edit Calendars' : 'Calendars'}
                            </Text>
                            
                            <View style={styles.sidebarHeaderActions}>
                                {editMode && (
                                    <Pressable
                                        onPress={confirmDeleteCalendars}
                                        hitSlop={8}
                                        style={styles.sidebarActionButton}
                                        accessibilityLabel="Delete selected calendars"
                                    >
                                        <AntDesign
                                            name='delete'
                                            size={21}
                                            color="#dc2626"
                                        />
                                    </Pressable>
                                )}

                                <Pressable
                                    onPress={() => {
                                        if(editMode){
                                            setEditMode(false);
                                            setCalendarsToDelete([]);
                                        } else{
                                            setEditMode(true)
                                            setCalendarsToDelete([]);
                                        }
                                    }}
                                    hitSlop={8}
                                    style={styles.sidebarActionButton}
                                    accessibilityLabel={
                                        editMode
                                            ? 'Finish editing calendars'
                                            : 'Edit caledars'
                                    }
                                >
                                    <AntDesign
                                        name={editMode ? 'check' : 'edit'}
                                        size={21}
                                        color="#4f46e5"
                                    />
                                </Pressable>

                                <Pressable
                                onPress={closeSidebar}
                                hitSlop={8}
                                style={styles.sidebarActionButton}
                                accessibilityLabel="Close calendar sidebar"
                                >
                                    <AntDesign 
                                    name='close' 
                                    size={22} 
                                    color='#222'
                                    />
                                </Pressable>
                            </View>
                        </View>

                        <ScrollView>
                            {calendars.map((calendar) => {
                                const isPersonal = calendar.type === 'personal';
                                const isGroup = calendar.type === 'group';
                                const isSelected = editMode ? calendarsToDelete.includes(String(calendar.id))
                                    : selectedCalendarIds.some((id) => String(id) === String(calendar.id));
                                // const isSelected = selectedCalendarIds.includes(calendar.id);

                                return(
                                    <Pressable
                                        key={calendar.id}
                                        style={[styles.calendarRow, editMode && !isPersonal && styles.disabledCalendarRow,]}
                                        onPress={() => {
                                            if (editMode) {
                                                if(isPersonal) {
                                                    toggleCalendarForDeletion(calendar.id);
                                                }
                                            } else {
                                                toggleCalendar(calendar.id);
                                            }
                                        }}
                                        disabled={editMode && !isPersonal}
                                    >
                                        <AntDesign
                                            name={
                                                editMode 
                                                    ? isSelected
                                                        ? 'check-square'
                                                        : 'border'
                                                    : isSelected
                                                        ? 'check-square'
                                                        : 'border'
                                            }
                                            size={20}
                                            color={
                                                editMode && !isPersonal
                                                    ? '#d1d5db'
                                                    : isSelected
                                                        ? '#4f46e5'
                                                        : '#9ca3af'
                                            }
                                        />

                                        {/* Display people icon next to group calendars */}
                                        {isGroup && (
                                            <Ionicons
                                                name="people-outline"
                                                size={18}
                                                color={editMode ? '#9ca3af' : '#4F46E5'}
                                            />
                                        )}

                                        <Text
                                            style={[
                                                styles.calendarName,
                                                editMode &&
                                                    !isPersonal && styles.disabledCalendarName,
                                            ]}
                                            numberOfLines={1}
                                        >
                                            {calendar.name}
                                        </Text>

                                        <View
                                            style={[
                                                styles.calendarColor,
                                                { backgroundColor: calendar.color },
                                            ]}
                                        />
                                    </Pressable>
                                );
                            })}
                        </ScrollView>

                        {editMode && (
                            <View style={styles.sidebarFooter}>
                                <Text style={styles.selectionCount}>
                                    {calendarsToDelete.length} selected
                                </Text>

                                <Pressable
                                    onPress={confirmDeleteCalendars}
                                    style={styles.deleteButton}
                                >
                                    <AntDesign
                                        name="delete"
                                        size={17}
                                        color="#fff"
                                    />

                                    <Text style={styles.deleteButtonText}>Delete selected</Text>
                                </Pressable>
                            </View>
                        )}
                    </View>
                </View>
            </Modal>
            
            <EventDetailsScreen
                visible={selectedEventId !== null}
                event={selectedEvent}
                onClose={() => setSelectedEventId(null)}
                onEdit={() => {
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

  title: {
    fontSize: 25,
    fontWeight: 'bold',
  },

  calendar: {
    marginHorizontal: 5,
    marginTop: 30,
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
    height: 70,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',

    paddingHorizontal: 15,

    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb'
  },

  monthYear: {
    fontSize: 25,
    fontWeight: 'bold',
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

  sidebarOverlay: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end'
  },

  sidebarBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },

  sidebar: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 230,
    maxWidth: '80%',
    height: '100%',
    backgroundColor: '#ffffff',
    padding: 20,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: {width: -2, height: 0},
    shadowOpacity: 0.2,
    shadowRadius: 5,
  },

  sidebarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 18,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },

  sidebarTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#222222',
  },

  calendarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: 10,
  },

  calendarColor: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },

  calendarName: {
    flex: 1,
    fontSize: 15,
    color: '#222222',
  },

  sidebarHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },

  sidebarActionButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 24,
    maxWidth: 30,
  },

  editHint: {
    fontSize: 12,
    lineHeight: 18,
    color: '#6b7280',
    marginBottom: 10,
  },

  disabledCalendarRow: {
    opacity: .55,
  },

  disabledCalendarName: {
    color: '#9ca3af',
  },

  sidebarFooter: {
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    paddingTop: 14,
    marginTop: 88,
    gap: 12,
  },

  selectionCount: {
    fontSize: 13,
    color: '#6b7280',
  },

  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#dc2626',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 9,
  },

  deleteButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
});