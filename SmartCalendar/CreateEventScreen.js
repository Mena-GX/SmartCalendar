
import React, { useRef, useState } from 'react';

import {
  Alert,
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

// Event colors
// Keep "hex" instead of "value" to avoid Reanimated warnings.
const EVENT_COLORS = [
  { name: 'Gray', hex: '#808080' },
  { name: 'Red', hex: '#EF4444' },
  { name: 'Orange', hex: '#F97316' },
  { name: 'Yellow', hex: '#EAB308' },
  { name: 'Green', hex: '#22C55E' },
  { name: 'Blue', hex: '#3B82F6' },
  { name: 'Purple', hex: '#A855F7' },
];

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
const formatTime24 = (date) =>
  String(date.getHours()).padStart(2, '0') +
  ':' +
  String(date.getMinutes()).padStart(2, '0');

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
    color: existingEvent?.color || '#808080',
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

  const [selectedColor, setSelectedColor] = useState(
    initialValues.color
  );

  const [selectedCalendar, setSelectedCalendar] = useState(
    initialValues.calendarId
  );

  // Dropdown and picker visibility
  const [showCalendarOptions, setShowCalendarOptions] =
    useState(false);

  const [showCalendar, setShowCalendar] = useState(false);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const [isSaving, setIsSaving] = useState(false);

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
    selectedCalendar !== initialValues.calendarId ||
    selectedColor !== initialValues.color;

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

  // Start time picker
  const handleStartTimeChange = (event, selectedTime) => {
    if (Platform.OS === 'android') {
      setShowStartPicker(false);
    }

    if (event.type === 'dismissed') return;

    if (selectedTime) {
      setStartTime(selectedTime);
    }
  };

  // End time picker
  const handleEndTimeChange = (event, selectedTime) => {
    if (Platform.OS === 'android') {
      setShowEndPicker(false);
    }

    if (event.type === 'dismissed') return;

    if (selectedTime) {
      setEndTime(selectedTime);
    }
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
      groupId: existingEvent?.groupId || null,
      color: selectedColor,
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
          'Your event has been added to your personal calendar!',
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
              onChange={handleStartTimeChange}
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
              onChange={handleEndTimeChange}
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
          onPress={() =>
            setShowCalendarOptions(!showCalendarOptions)
          }
        >
          <View style={styles.calendarOptionRow}>
            <Ionicons
              name="calendar-outline"
              size={20}
              color="#555"
            />

            <Text style={styles.selectorText}>
              Personal Calendar
            </Text>
          </View>

          <Ionicons
            name={
              showCalendarOptions
                ? 'chevron-up'
                : 'chevron-down'
            }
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
              {/* Personal Calendar */}
              <Pressable
                style={styles.calendarOption}
                onPress={() => {
                  setSelectedCalendar('personal');
                  setShowCalendarOptions(false);
                }}
              >
                <Ionicons
                  name="calendar-outline"
                  size={20}
                  color="#555"
                />

                <View style={styles.calendarOptionText}>
                  <Text style={styles.calendarOptionTitle}>
                    Personal Calendar
                  </Text>

                  <Text style={styles.calendarOptionSubtitle}>
                    Available
                  </Text>
                </View>

                {selectedCalendar === 'personal' && (
                  <Ionicons
                    name="checkmark-circle"
                    size={22}
                    color="#666"
                  />
                )}
              </Pressable>

              {/* Future group calendars */}
              {['Group 1', 'Group 2'].map((group) => (
                <View
                  key={group}
                  style={[
                    styles.calendarOption,
                    styles.calendarOptionDisabled,
                  ]}
                >
                  <Ionicons
                    name="people-outline"
                    size={20}
                    color="#AAAAAA"
                  />

                  <View style={styles.calendarOptionText}>
                    <Text style={styles.disabledOptionTitle}>
                      {group}
                    </Text>

                    <Text style={styles.calendarOptionSubtitle}>
                      Coming Soon
                    </Text>
                  </View>

                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color="#AAAAAA"
                  />
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Event Color */}
        <Text style={styles.label}>
          Event Color
        </Text>

        <View style={styles.eventColorRow}>
          {EVENT_COLORS.map((colorOption) => (
            <Pressable
              key={colorOption.hex}
              onPress={() =>
                setSelectedColor(colorOption.hex)
              }
              style={[
                styles.eventColorOption,
                {
                  backgroundColor: colorOption.hex,
                },
                selectedColor === colorOption.hex &&
                  styles.eventColorSelected,
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                `${colorOption.name} event color`
              }
              accessibilityState={{
                selected:
                  selectedColor === colorOption.hex,
              }}
            >
              {selectedColor === colorOption.hex && (
                <Ionicons
                  name="checkmark"
                  size={22}
                  color="#FFFFFF"
                />
              )}
            </Pressable>
          ))}
        </View>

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

  eventColorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 6,
    marginBottom: 10,
  },

  eventColorOption: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },

  eventColorSelected: {
    borderWidth: 3,
    borderColor: '#333333',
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
});
