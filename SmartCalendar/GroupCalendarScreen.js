import { StyleSheet, Text, View, Pressable, ScrollView, Alert } from 'react-native';
import React, { useMemo, useState} from 'react';
import { Calendar } from 'react-native-calendars';
import { CalendarBody, CalendarContainer, CalendarHeader} from '@howljs/calendar-kit';
import AntDesign from '@expo/vector-icons/AntDesign';
import { useEvents } from './EventContext';
import { useCalendar } from './CalendarContext';
import EventDetailsScreen from './EventDetailsScreen';
import { Ionicons } from '@expo/vector-icons';


export default function GroupCalendarScreen({navigation, route}){


    const {groupId, groupName} = route.params;

     const { events, deleteEvent } = useEvents();

        // Get all calendars, including calendars created for groups.
        const { calendars } = useCalendar();

        // Find the calendar that belongs to the selected group.
        const groupCalendar = calendars.find(
            (calendar) =>
                calendar.type === 'group' &&
                String(calendar.groupId) === String(groupId)
        );

        // Only display events associated with this group.
        // For now, this includes the group's own calendar.
        // Later, we'll also include personal calendars shared into the group.
        const groupEvents = useMemo(() => {
            if (!groupCalendar) return [];

            return events.filter(
                (event) =>
                    String(event.calendarId) === String(groupCalendar.id)
            );
        }, [events, groupCalendar?.id]);

        //month = calendar view
        //day = day view with timeline
        const [calendarView, setCalendarView] = useState('month');
    
        const [selectedDate, setSelectedDate] = useState(null);
        
        const [selectedEventId, setSelectedEventId] = useState(null);
    
        const selectedEvent = groupEvents.find(
            (event) => String(event.id) === selectedEventId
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
    
        // Get events for the currently selected date
        const selectedDateEvents = useMemo(() => {
        return groupEvents
            .filter((event) => event.date === selectedDate)
            .sort((a, b) => a.startTime.localeCompare(b.startTime));
    }, [groupEvents, selectedDate]);
    
        // Convert stored events to Calendar Kit event format
        const timelineEvents = useMemo(() => {
        return groupEvents.map((event) => ({
            id: String(event.id),
            title: event.title,
            start: {
                dateTime: `${event.date}T${event.startTime}:00`,
            },
            end: {
                dateTime: `${event.date}T${event.endTime}:00`,
            },
            color: groupCalendar?.color || '#808080',
        }));
    }, [groupEvents, groupCalendar?.color]);
    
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

            {calendarView === 'month' ? (
            <View style={styles.calendar}>

                <View style={styles.customMonthHeader}>
                    <Text style={styles.monthYear}>
                        {monthYear}
                    </Text>

                    <Pressable
                        style={styles.menuButton}
                        onPress={() => {
                            //open sideBar here
                        }}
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
                    
                
                    
                    {/* Events for selected day */}
                    <View style={styles.eventsSection}>
                        <Text style={styles.eventsHeading}>
                            Events
                        </Text>

                        {selectedDateEvents.length === 0 ? (
                            <Text style={styles.emptyEventsText}>
                                No events scheduled for this day.
                            </Text>
                        ) : (
                            <ScrollView
                                style={styles.eventsList}
                                nestedScrollEnabled
                            >
                                {selectedDateEvents.map((event) => (
                                    <View
                                        key={event.id}
                                        style={styles.eventCard}
                                    >
                                        <Text style={styles.eventTitle}>
                                            {event.title}
                                        </Text>

                                        <Text style={styles.eventTime}>
                                            {displayTime(event.startTime)}
                                            {' – '}
                                            {displayTime(event.endTime)}
                                        </Text>

                                        {event.description ? (
                                            <Text style={styles.eventDescription}>
                                                {event.description}
                                            </Text>
                                        ) : null}
                                    </View>
                                ))}
                            </ScrollView>
                        )}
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