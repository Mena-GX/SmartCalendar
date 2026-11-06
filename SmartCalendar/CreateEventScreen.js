
import React, { useRef, useState } from 'react';

import {
    Alert,
    Animated,
    Keyboard,
    Modal,
    PanResponder,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

import { Calendar } from 'react-native-calendars';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';

import { useEvents } from './EventContext';
import { useCalendar } from './CalendarContext';
import { useAuth } from './AuthContext';

// Get today's date in local time
const getToday = () => {
  const d = new Date();

  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
};

// Format time for display
const formatTime = (date) =>
  date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

// Convert time to minutes for validation
const getMinutes = (date) =>
  date.getHours() * 60 + date.getMinutes();

// Format time as HH:MM for storage
const formatTime24 = (date) => {
  const hours = date.getHours();
  const minutes = date.getMinutes();

  const formattedHours = hours < 10 ? '0' + hours : String(hours);
  const formattedMinutes = minutes < 10 ? '0' + minutes : String(minutes);

  return formattedHours + ':' + formattedMinutes;
};

// Convert stored HH:MM to a Date object
const parseStoredTime = (time, fallbackHour) => {
  if (!time) {
    return new Date(2026, 0, 1, fallbackHour, 0);
  }

  const [hours, minutes] = time.split(':').map(Number);

  return new Date(2026, 0, 1, hours, minutes);
};

export default function CreateEventScreen({ navigation, route }) {
  const { events, addEvent, updateEvent } = useEvents();

  // Get the calendars created by the user.
  const { calendars } = useCalendar();

  // Check whether the user is signed in or using guest mode.
  const { user } = useAuth();

  // Create / Edit mode
  const eventId = route?.params?.eventId;

  const isEditMode =
    route?.params?.mode === 'edit' && eventId != null;

  const existingEvent = isEditMode
    ? events.find(
        (event) => String(event.id) === String(eventId)
      )
    : null;

  // Initial values
  const [initialValues] = useState(() => ({
    title: existingEvent?.title || '',
    date: existingEvent?.date || getToday(),
    startTime: existingEvent?.startTime || '09:00',
    endTime: existingEvent?.endTime || '10:00',
    description: existingEvent?.description || '',
    calendarId: existingEvent?.calendarId || 'personal',
  }));

  // Form state
  const [title, setTitle] = useState(initialValues.title);
  const [date, setDate] = useState(initialValues.date);

  const [startTime, setStartTime] = useState(() =>
    parseStoredTime(initialValues.startTime, 9)
  );

  const [endTime, setEndTime] = useState(() =>
    parseStoredTime(initialValues.endTime, 10)
  );

  const [description, setDescription] = useState(
    initialValues.description
  );

  const [selectedCalendar, setSelectedCalendar] = useState(
    initialValues.calendarId
  );

  // Find the calendar currently selected for this event.
  const selectedCalendarData = calendars.find(
    (calendar) => calendar.id === selectedCalendar
  );

  // Display the selected calendar's name.
  const selectedCalendarName =
    selectedCalendarData?.name ||
    (selectedCalendar === 'personal' ? 'Personal' : 'Unavailable Calendar');

  // Get the selected calendar's color.
  const selectedCalendarColor =
    selectedCalendarData?.color ||
    existingEvent?.color ||
    '#808080';

  // Dropdown and picker visibility
  const [showCalendarOptions, setShowCalendarOptions] =
    useState(false);

  const [showCalendar, setShowCalendar] = useState(false);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  // Friends invitation popup (frontend only)
  const [showFriendsPopup, setShowFriendsPopup] = useState(false);
  const [friendSearch, setFriendSearch] = useState('');
  
const [selectedFriends, setSelectedFriends] = useState(
  existingEvent?.guestIds || []
);

  
  // Temporary friends for guest mode
  const guestFriends = [
    { id: 'guest-1', name: 'Alex Johnson', username: 'alexj' },
    { id: 'guest-2', name: 'Sarah Chen', username: 'sarahc' },
    { id: 'guest-3', name: 'Michael Brown', username: 'michaelb' },
    { id: 'guest-4', name: 'Emily Davis', username: 'emilyd' },
    { id: 'guest-5', name: 'Jordan Lee', username: 'jordanl' },
  ];

  // Only show sample friends when using guest mode
  const availableFriends = !user ? guestFriends : [];

  // Filter by name or username
  const filteredFriends = availableFriends.filter((friend) =>
    `${friend.name} ${friend.username}`
      .toLowerCase()
      .includes(friendSearch.trim().toLowerCase())
  );

  
  // Select or deselect a friend
  const toggleFriendSelection = (friendId) => {
    setSelectedFriends((previous) =>
      previous.includes(friendId)
        ? previous.filter((id) => id !== friendId)
        : [...previous, friendId]
    );
  };


  const friendSearchRef = useRef(null);

  
  // Bottom sheet animations
  const sheetTranslateY = useRef(new Animated.Value(900)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  const openFriendsPopup = () => {
    sheetTranslateY.stopAnimation();
    backdropOpacity.stopAnimation();

    sheetTranslateY.setValue(900);
    backdropOpacity.setValue(0);
    setShowFriendsPopup(true);
  };

  const animateFriendsOpen = () => {
    Animated.parallel([
      Animated.timing(sheetTranslateY, {
        toValue: 0,
        duration: 320,
        useNativeDriver: false,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 320,
        useNativeDriver: false,
      }),
    ]).start();
  };

  const closeFriendsPopup = () => {
    Animated.parallel([
      Animated.timing(sheetTranslateY, {
        toValue: 900,
        duration: 260,
        useNativeDriver: false,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 260,
        useNativeDriver: false,
      }),
    ]).start(({ finished }) => {
      if (finished) setShowFriendsPopup(false);
    });
  };
  
  const friendsPanResponder = useRef(
    
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,

      onPanResponderGrant: () => {
        Keyboard.dismiss();
      },

      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dy > 5 && Math.abs(gesture.dy) > Math.abs(gesture.dx),

      onPanResponderMove: (_, gesture) => {
        if (gesture.dy > 0) {
          sheetTranslateY.setValue(gesture.dy);
        }
      },

      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 100 || (gesture.dy > 20 && gesture.vy > 0.8)) {
          closeFriendsPopup();
        } else {
          Animated.spring(sheetTranslateY, {
            toValue: 0,
            tension: 65,
            friction: 11,
            useNativeDriver: false,
          }).start();
        }
      },

      onPanResponderTerminate: () => {
        Animated.spring(sheetTranslateY, {
          toValue: 0,
          tension: 65,
          friction: 11,
          useNativeDriver: false,
        }).start();
      },
    })
  ).current;



  // Scroll position for the Description field
  const scrollViewRef = useRef(null);
  const descriptionPosition = useRef(0);

  const scrollToDescription = () => {
    scrollViewRef.current?.scrollTo({
      y: Math.max(0, descriptionPosition.current - 30),
      animated: true,
    });
  };

  const handleDescriptionFocus = () => {
    requestAnimationFrame(scrollToDescription);
  };

  // Validation
  const isSaveEnabled =
    title.trim().length > 0 && !isSaving;

  const hasChanges =
    title !== initialValues.title ||
    description !== initialValues.description ||
    date !== initialValues.date ||
    formatTime24(startTime) !== initialValues.startTime ||
    formatTime24(endTime) !== initialValues.endTime ||
    selectedCalendar !== initialValues.calendarId;

  // Back button with unsaved changes warning
  const handleBack = () => {
    if (!hasChanges) {
      navigation.goBack();
      return;
    }

    Alert.alert(
      isEditMode ? 'Discard Changes?' : 'Discard Event?',
      'You have unsaved changes. Are you sure you want to leave?',
      [
        {
          text: 'Keep Editing',
          style: 'cancel',
        },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => navigation.goBack(),
        },
      ]
    );
  };

  // Update start time when a new time is selected.
  const handleStartTimeChange = (event, selectedTime) => {
    if (selectedTime instanceof Date) {
      setStartTime(selectedTime);
    }

    // Android closes the picker after selecting a time.
    if (Platform.OS === 'android') {
      setShowStartPicker(false);
    }
  };

  // Close the start picker if dismissed.
  const handleStartTimeDismiss = () => {
    setShowStartPicker(false);
  };

  // Update end time when a new time is selected.
  const handleEndTimeChange = (event, selectedTime) => {
    if (selectedTime instanceof Date) {
      setEndTime(selectedTime);
    }

    // Android closes the picker after selecting a time.
    if (Platform.OS === 'android') {
      setShowEndPicker(false);
    }
  };

  // Close the end picker if dismissed.
  const handleEndTimeDismiss = () => {
    setShowEndPicker(false);
  };

  // Save new or edited event
  const handleSave = async () => {
    if (!isSaveEnabled) return;

    if (getMinutes(endTime) <= getMinutes(startTime)) {
      Alert.alert(
        'Invalid Time',
        'End time must be after start time.'
      );
      return;
    }

    if (isEditMode && !existingEvent) {
      Alert.alert(
        'Event Not Found',
        'This event is no longer available.'
      );
      return;
    }

    const eventDetails = {
      title: title.trim(),
      date,
      startTime: formatTime24(startTime),
      endTime: formatTime24(endTime),
      description: description.trim(),
      calendarId: selectedCalendar,
      groupId: selectedCalendarData?.type === 'group'
                ? selectedCalendarData.groupId
                : null,
      color: selectedCalendarColor,
      guestIds: selectedFriends,
    };

    try {
      setIsSaving(true);

      if (isEditMode) {
        await updateEvent(eventId, eventDetails);

        console.log(
          'Event updated:',
          eventId,
          eventDetails
        );

        Alert.alert(
          'Event Updated',
          'Your changes have been saved!',
          [
            {
              text: 'OK',
              onPress: () => navigation.goBack(),
            },
          ]
        );
      } else {
        const savedEvent = await addEvent(eventDetails);

        console.log('Event created:', savedEvent);

        Alert.alert(
          'Event Created',
          `Your event has been added to ${selectedCalendarName}!`,
          [
            {
              text: 'OK',
              onPress: () => navigation.goBack(),
            },
          ]
        );
      }
    } catch (error) {
      console.error('Failed to save event:', error);

      Alert.alert(
        'Error',
        'Could not save your event. Please try again.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Missing event in Edit mode
  if (isEditMode && !existingEvent) {
    return (
      <View style={styles.missingEventContainer}>
        <Text style={styles.missingEventText}>
          Event not found.
        </Text>

        <Pressable
          style={styles.createButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.createButtonText}>
            Go Back
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={handleBack}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color="#333"
          />
        </Pressable>

        <Text style={styles.headerTitle}>
          {isEditMode ? 'Edit Event' : 'Create Event'}
        </Text>

        <View style={styles.headerSpacer} />
      </View>

      {/* Main form */}
      <ScrollView
        ref={scrollViewRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={
          Platform.OS === 'ios' ? 'interactive' : 'on-drag'
        }
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
      >
        {/* Event Title */}
        <Text style={styles.label}>
          Event Title
          <Text style={styles.required}> *</Text>
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Enter event name"
          placeholderTextColor="#888"
          value={title}
          onChangeText={setTitle}
          maxLength={100}
        />

        {/* Date */}
        <Text style={styles.label}>
          Date
          <Text style={styles.required}> *</Text>
        </Text>

        <Pressable
          style={styles.selectorButton}
          onPress={() => setShowCalendar(!showCalendar)}
        >
          <Text style={styles.selectorText}>
            {date}
          </Text>

          <Ionicons
            name="calendar-outline"
            size={22}
            color="#555"
          />
        </Pressable>

        {showCalendar && (
          <View style={styles.calendarWrapper}>
            <Calendar
              current={date}
              onDayPress={(day) => {
                setDate(day.dateString);
                setShowCalendar(false);
              }}
              markedDates={{
                [date]: {
                  selected: true,
                  selectedColor: '#808080',
                },
              }}
              theme={{
                todayTextColor: '#555',
                arrowColor: '#555',
                selectedDayBackgroundColor: '#808080',
              }}
            />
          </View>
        )}

        {/* Start Time */}
        <Text style={styles.label}>
          Start Time
          <Text style={styles.required}> *</Text>
        </Text>

        <Pressable
          style={styles.selectorButton}
          onPress={() => {
            setShowEndPicker(false);
            setShowStartPicker(!showStartPicker);
          }}
        >
          <Text style={styles.selectorText}>
            {formatTime(startTime)}
          </Text>

          <Ionicons
            name="time-outline"
            size={22}
            color="#555"
          />
        </Pressable>

        {showStartPicker && (
          <View style={styles.timePickerContainer}>
            <DateTimePicker
              value={startTime}
              mode="time"
              display={
                Platform.OS === 'ios' ? 'spinner' : 'default'
              }
              is24Hour={false}
              minuteInterval={1}
              onValueChange={handleStartTimeChange}
              onDismiss={handleStartTimeDismiss}
              style={styles.timePicker}
            />

            {Platform.OS === 'ios' && (
              <Pressable
                style={styles.doneButton}
                onPress={() => setShowStartPicker(false)}
              >
                <Text style={styles.doneText}>
                  Done
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {/* End Time */}
        <Text style={styles.label}>
          End Time
          <Text style={styles.required}> *</Text>
        </Text>

        <Pressable
          style={styles.selectorButton}
          onPress={() => {
            setShowStartPicker(false);
            setShowEndPicker(!showEndPicker);
          }}
        >
          <Text style={styles.selectorText}>
            {formatTime(endTime)}
          </Text>

          <Ionicons
            name="time-outline"
            size={22}
            color="#555"
          />
        </Pressable>

        {showEndPicker && (
          <View style={styles.timePickerContainer}>
            <DateTimePicker
              value={endTime}
              mode="time"
              display={
                Platform.OS === 'ios' ? 'spinner' : 'default'
              }
              is24Hour={false}
              minuteInterval={1}
              onValueChange={handleEndTimeChange}
              onDismiss={handleEndTimeDismiss}
              style={styles.timePicker}
            />

            {Platform.OS === 'ios' && (
              <Pressable
                style={styles.doneButton}
                onPress={() => setShowEndPicker(false)}
              >
                <Text style={styles.doneText}>
                  Done
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Calendar Selection */}
        <Text style={styles.label}>
          Calendar
          <Text style={styles.required}> *</Text>
        </Text>

        <Pressable
          style={styles.selectorButton}
          onPress={() => setShowCalendarOptions(!showCalendarOptions)}
        >
          
          <View style={styles.calendarOptionRow}>
          <View
            style={[
              styles.calendarColorDot,
              { backgroundColor: selectedCalendarColor },
            ]}
          />

          {/* Show people icon when a group calendar is selected */}
          {selectedCalendarData?.type === 'group' && (
            <Ionicons
              name="people-outline"
              size={18}
              color="#4F46E5"
            />
          )}

          <Text style={styles.selectorText}>
            {selectedCalendarName}
          </Text>
        </View>

          <Ionicons
            name={showCalendarOptions ? 'chevron-up' : 'chevron-down'}
            size={20}
            color="#555"
          />
        </Pressable>

        {showCalendarOptions && (
          <View style={styles.calendarOptionsContainer}>
            <ScrollView
              style={styles.calendarOptionsScroll}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
            >
              {/* Display calendars from CalendarContext */}
              {calendars.map((calendar) => {
                // imported calendars mirror an external feed, so they stay read-only
                const unavailable =
                  !!user &&
                  calendar.type !== 'group' &&
                  !!calendar.source &&
                  calendar.source !== 'local';

                return (
                  <Pressable
                    key={calendar.id}
                    style={[
                      styles.calendarOption,
                      unavailable && styles.calendarOptionDisabled,
                    ]}
                    disabled={unavailable}
                    onPress={() => {
                      setSelectedCalendar(calendar.id);
                      setShowCalendarOptions(false);
                    }}
                  >
                    {/* Calendar color */}
                    <View
                      style={[
                        styles.calendarColorDot,
                        { backgroundColor: calendar.color },
                      ]}
                    />

                    {/* Show group icon next to group calendar names */}
                    {calendar.type === 'group' && (
                      <Ionicons
                        name="people-outline"
                        size={18}
                        color="#4F46E5"
                      />
                    )}

                    <View style={styles.calendarOptionText}>
                      <Text style={styles.calendarOptionTitle}>
                        {calendar.name}
                      </Text>

                      <Text style={styles.calendarOptionSubtitle}>
                        {unavailable
                          ? 'Imported calendars are read-only'
                          : calendar.type === 'group'
                            ? 'Group calendar'
                            : 'Available'}
                      </Text>
                    </View>

                    {/* Show checkmark beside selected calendar */}
                    {selectedCalendar === calendar.id && (
                      <Ionicons
                        name="checkmark-circle"
                        size={22}
                        color="#666"
                      />
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}


        {/* Invite Friends */}
        <Text style={styles.label}>Invite Friends (Optional)</Text>

        <Pressable
          style={styles.selectorButton}
          onPress={openFriendsPopup}
        >
          <View style={styles.calendarOptionRow}>
            <Ionicons
              name="person-add-outline"
              size={20}
              color="#555"
            />
            <Text style={styles.selectorText}>
              {selectedFriends.length > 0
                ? `${selectedFriends.length} friend(s) selected`
                : 'Add Friends'}
            </Text>
          </View>

          <Ionicons
            name="chevron-forward"
            size={20}
            color="#555"
          />
        </Pressable>

        {/* Description */}
        <Text style={styles.label}>
          Description (Optional)
        </Text>

        <View
          onLayout={(event) => {
            descriptionPosition.current =
              event.nativeEvent.layout.y;
          }}
        >
          <TextInput
            style={[styles.input, styles.description]}
            placeholder="Add event details..."
            placeholderTextColor="#888"
            multiline={true}
            scrollEnabled={true}
            textAlignVertical="top"
            value={description}
            onChangeText={setDescription}
            onFocus={handleDescriptionFocus}
            autoCorrect={true}
            spellCheck={true}
            autoCapitalize="sentences"
            maxLength={1000}
          />
        </View>

        {/* Save Button */}
        <Pressable
          style={[
            styles.createButton,
            !isSaveEnabled &&
              styles.createButtonDisabled,
          ]}
          onPress={handleSave}
          disabled={!isSaveEnabled}
          accessibilityRole="button"
          accessibilityState={{
            disabled: !isSaveEnabled,
          }}
        >
          <Text
            style={[
              styles.createButtonText,
              !isSaveEnabled &&
                styles.createButtonTextDisabled,
            ]}
          >
            {isSaving
              ? isEditMode
                ? 'Saving Changes...'
                : 'Creating Event...'
              : isEditMode
                ? 'Save Changes'
                : 'Create Event'}
          </Text>
        </Pressable>
      </ScrollView>

      {/* Add Friends Popup */}
      <Modal
        visible={showFriendsPopup}
        transparent={true}
        animationType="none"
        onShow={animateFriendsOpen}
        onRequestClose={closeFriendsPopup}
      >
        
      <View style={styles.friendsOverlay}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.friendsDimBackground,
            { opacity: backdropOpacity },
          ]}
        />

        <Pressable
          style={styles.friendsBackdrop}
          onPress={closeFriendsPopup}
        />

          <Animated.View
            style={[
              styles.friendsSheet,
              { transform: [{ translateY: sheetTranslateY }] },
            ]}
          >
          {/* Drag handle to close popup */}
          <View
            {...friendsPanResponder.panHandlers}
            onTouchStart={() => {
              friendSearchRef.current?.blur();
              Keyboard.dismiss();
            }}
            style={styles.friendsDragArea}
          >
            <View style={styles.friendsDragHandle} />
          </View>

          <View style={styles.friendsHeader}>
            <Text style={styles.friendsTitle}>Add Friends</Text>

            <Pressable onPress={closeFriendsPopup}>
              <Ionicons name="close" size={26} color="#333" />
            </Pressable>
          </View>

            {/* Search for friends */}
            <View style={styles.friendsSearchContainer}>
              <Ionicons name="search-outline" size={20} color="#888" />

              <TextInput
                ref={friendSearchRef}
                style={styles.friendsSearchInput}
                placeholder="Search friends..."
                placeholderTextColor="#999"
                value={friendSearch}
                onChangeText={setFriendSearch}
                autoCapitalize="none"
                autoCorrect={false}
              />

              {friendSearch.length > 0 && (
                <Pressable onPress={() => setFriendSearch('')}>
                  <Ionicons name="close-circle" size={20} color="#888" />
                </Pressable>
              )}
            </View>

            
            {/* Friends list */}
            <ScrollView
              style={{ flex: 1, marginTop: 16 }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
            >
              {filteredFriends.length > 0 ? (
                filteredFriends.map((friend) => (
                  
                  <Pressable
                    key={friend.id}
                    style={styles.friendRow}
                    onPress={() => {
                      Keyboard.dismiss();
                      toggleFriendSelection(friend.id);
                    }}
                  >
                    <View style={styles.friendAvatar}>
                      <Text style={styles.friendAvatarText}>
                        {friend.name.charAt(0)}
                      </Text>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.friendName}>
                        {friend.name}
                      </Text>
                      <Text style={styles.friendUsername}>
                        @{friend.username}
                      </Text>
                    </View>
                    <Ionicons
                      name={
                        selectedFriends.includes(friend.id)
                          ? 'checkbox'
                          : 'square-outline'
                      }
                      size={25}
                      color={
                        selectedFriends.includes(friend.id)
                          ? '#555555'
                          : '#AAAAAA'
                      }
                    />
                  </Pressable>
                ))
              ) : (
                <Text style={styles.friendsEmptyText}>
                  {user ? 'Friends will appear here.' : 'No matching friends found.'}
                </Text>
              )}
            </ScrollView>
            
            
            {/* Confirm selected friends */}
            <Pressable
              style={styles.friendsConfirmButton}
              onPress={() => {
                friendSearchRef.current?.blur();
                Keyboard.dismiss();
                closeFriendsPopup();
              }}
            >
              <Text style={styles.friendsConfirmText}>
                Done ({selectedFriends.length})
              </Text>
            </Pressable>


          </Animated.View>
        </View>
        </Modal>

    </View>
  );
}


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  missingEventContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    padding: 24,
  },

  missingEventText: {
    fontSize: 18,
    color: '#555555',
    textAlign: 'center',
    marginBottom: 20,
  },

  header: {
    paddingTop: 54,
    paddingBottom: 16,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },

  backButton: {
    width: 36,
    height: 36,
    justifyContent: 'center',
  },

  headerTitle: {
    fontSize: 21,
    fontWeight: '700',
    color: '#222',
  },

  headerSpacer: {
    width: 36,
  },

  content: {
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 120,
  },

  label: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
    marginBottom: 9,
    marginTop: 16,
  },

  required: {
    color: '#777',
  },

  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 16,
    color: '#222',
    backgroundColor: '#FFFFFF',
  },

  selectorButton: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },

  selectorText: {
    fontSize: 16,
    color: '#222',
  },

  calendarWrapper: {
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 10,
  },

  timePickerContainer: {
    backgroundColor: '#F7F7F7',
    borderRadius: 12,
    marginTop: 10,
    padding: 10,
    overflow: 'hidden',
  },

  timePicker: {
    width: '100%',
    height: 180,
  },

  doneButton: {
    alignSelf: 'flex-end',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#E0E0E0',
    marginTop: 8,
  },

  doneText: {
    color: '#333',
    fontSize: 15,
    fontWeight: '600',
  },
  calendarColorDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  calendarOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  calendarOptionsContainer: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 10,
    marginTop: 6,
    overflow: 'hidden',
  },

  calendarOptionsScroll: {
    maxHeight: 220,
  },

  calendarOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
    gap: 12,
  },

  calendarOptionText: {
    flex: 1,
  },

  calendarOptionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333333',
  },

  calendarOptionSubtitle: {
    fontSize: 12,
    color: '#999999',
    marginTop: 3,
  },

  calendarOptionDisabled: {
    backgroundColor: '#F8F8F8',
    opacity: 0.65,
  },

  disabledOptionTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#AAAAAA',
  },


  description: {
    height: 110,
    paddingTop: 13,
  },

  createButton: {
    backgroundColor: '#555555',
    borderRadius: 11,
    alignItems: 'center',
    paddingVertical: 16,
    marginTop: 30,
  },

  createButtonDisabled: {
    backgroundColor: '#D3D3D3',
  },

  createButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 16,
  },

  createButtonTextDisabled: {
    color: '#777777',
  },
  
  friendsOverlay: {
    flex: 1,
  },

  friendsDimBackground: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },

  friendsBackdrop: {
    flex: 1,
  },

  friendsSheet: {
    height: '84%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 22,
  },

  friendsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  friendsTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#222',
  },
  
  friendsSearchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 14,
    marginTop: 22,
    height: 50,
    gap: 10,
  },

  friendsSearchInput: {
    flex: 1,
    fontSize: 16,
    color: '#222',
  },
  
  friendsDragArea: {
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },

  friendsDragHandle: {
    width: 42,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#D1D5DB',
  },
  
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
    gap: 12,
  },

  friendAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
  },

  friendAvatarText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#555',
  },

  friendName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#222',
  },

  friendUsername: {
    fontSize: 13,
    color: '#888',
    marginTop: 3,
  },

  friendsEmptyText: {
    textAlign: 'center',
    color: '#888',
    marginTop: 30,
    fontSize: 15,
  },
  
  friendsConfirmButton: {
    backgroundColor: '#555555',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 16,
  },

  friendsConfirmText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },

});
