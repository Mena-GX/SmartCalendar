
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


const generateRecurringDates = (startDate, settings) => {
  const {
    repeatMode,
    repeatInterval,
    repeatUnit,
    repeatDays,
    monthlyRepeatMode,
    repeatEnds,
    repeatEndDate,
    repeatCount,
  } = settings;

  const MAX_EVENTS = 52;
  const start = new Date(`${startDate}T00:00:00Z`);

  if (Number.isNaN(start.getTime())) {
    throw new Error('Invalid event start date.');
  }

  const interval = repeatMode === 'custom'
    ? Number(repeatInterval)
    : 1;

  if (!Number.isInteger(interval) || interval < 1) {
    throw new Error('Invalid repeat interval.');
  }

  const mode = repeatMode === 'custom'
    ? repeatUnit
    : repeatMode;

  const startDay = start.getUTCDay();
  const startMonthDate = start.getUTCDate();

  const days = [];
  const dayMs = 24 * 60 * 60 * 1000;

  const maxCount =
    repeatMode === 'custom' && repeatEnds === 'after'
      ? Math.min(Number(repeatCount), MAX_EVENTS)
      : MAX_EVENTS;

  if (!Number.isInteger(maxCount) || maxCount < 1) {
    throw new Error('Invalid occurrence count.');
  }

  const until =
    repeatMode === 'custom' && repeatEnds === 'on'
      ? repeatEndDate
      : null;

  // Stop scanning after 60 years at most.
  const maximumDays = 366 * 60;

  for (let offset = 0; offset < maximumDays; offset++) {
    const current = new Date(start.getTime() + offset * dayMs);
    const currentDate = current.toISOString().slice(0, 10);

    if (until && currentDate > until) break;

    const weekday = current.getUTCDay();
    const dayOfMonth = current.getUTCDate();

    const monthsApart =
      (current.getUTCFullYear() - start.getUTCFullYear()) * 12 +
      (current.getUTCMonth() - start.getUTCMonth());

    // Count weeks starting on Sunday.
    const weeksApart = Math.floor(
      (offset + startDay) / 7
    );

    const yearsApart =
      current.getUTCFullYear() - start.getUTCFullYear();

    let matches = false;

    if (mode === 'daily' || mode === 'day') {
      matches = offset % interval === 0;
    } else if (mode === 'weekdays') {
      matches = weekday >= 1 && weekday <= 5;
    } else if (mode === 'weekly') {
      matches = weekday === startDay;
    } else if (mode === 'week') {
      matches =
        weeksApart % interval === 0 &&
        repeatDays.includes(weekday);
    } else if (mode === 'monthly' || mode === 'month') {
      matches =
        monthsApart % interval === 0 &&
        dayOfMonth === startMonthDate;

      if (
        mode === 'month' &&
        monthlyRepeatMode === 'weekday'
      ) {
        const nth = Math.ceil(startMonthDate / 7);

        const isLast =
          startMonthDate + 7 >
          new Date(Date.UTC(
            start.getUTCFullYear(),
            start.getUTCMonth() + 1,
            0
          )).getUTCDate();

        matches =
          monthsApart % interval === 0 &&
          weekday === startDay &&
          (isLast
            ? current.getUTCDate() + 7 >
              new Date(Date.UTC(
                current.getUTCFullYear(),
                current.getUTCMonth() + 1,
                0
              )).getUTCDate()
            : Math.ceil(dayOfMonth / 7) === nth);
      }
    } else if (mode === 'yearly' || mode === 'year') {
      matches =
        yearsApart % interval === 0 &&
        current.getUTCMonth() === start.getUTCMonth() &&
        dayOfMonth === startMonthDate;
    }

    if (matches) {
      days.push(currentDate);
    }

    if (days.length >= maxCount) break;
  }

  if (days.length === 0) {
    throw new Error('No recurring dates were generated.');
  }

  return days;
};


export default function CreateEventScreen({ navigation, route }) {
  const {
  events,
  addEvent,
  addEvents,
  updateEvent,
  updateRecurringEvents,
  replaceRecurringSchedule,
} = useEvents();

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

  // Google Calendar-style recurrence (frontend preview only)
  const [showRepeatModal, setShowRepeatModal] = useState(false);
  const [repeatMode, setRepeatMode] = useState(
    existingEvent?.repeatMode || 'none'
  );

  // Custom recurrence settings
  const [repeatInterval, setRepeatInterval] = useState(
  existingEvent?.recurrenceSettings?.repeatInterval || '1'
);

const [repeatUnit, setRepeatUnit] = useState(
  existingEvent?.recurrenceSettings?.repeatUnit || 'week'
);

const [repeatDays, setRepeatDays] = useState(
  existingEvent?.recurrenceSettings?.repeatDays || []
);

const [monthlyRepeatMode, setMonthlyRepeatMode] = useState(
  existingEvent?.recurrenceSettings?.monthlyRepeatMode || 'date'
);

  // Recurrence ending
 const [repeatEnds, setRepeatEnds] = useState(
  existingEvent?.recurrenceSettings?.repeatEnds || 'never'
);

const [repeatEndDate, setRepeatEndDate] = useState(
  existingEvent?.recurrenceSettings?.repeatEndDate || ''
);

const [repeatCount, setRepeatCount] = useState(
  existingEvent?.recurrenceSettings?.repeatCount || '10'
);

    // Remember repeat settings when the popup opens
  const repeatSnapshot = useRef(null);

  const openRepeatModal = () => {
    repeatSnapshot.current = {
      repeatMode,
      repeatInterval,
      repeatUnit,
      repeatDays: [...repeatDays],
      monthlyRepeatMode,
      repeatEnds,
      repeatEndDate,
      repeatCount,
    };

    setShowRepeatModal(true);
  };

  const cancelRepeatModal = () => {
    const previous = repeatSnapshot.current;

    if (previous) {
      setRepeatMode(previous.repeatMode);
      setRepeatInterval(previous.repeatInterval);
      setRepeatUnit(previous.repeatUnit);
      setRepeatDays(previous.repeatDays);
      setMonthlyRepeatMode(previous.monthlyRepeatMode);
      setRepeatEnds(previous.repeatEnds);
      setRepeatEndDate(previous.repeatEndDate);
      setRepeatCount(previous.repeatCount);
    }

    repeatSnapshot.current = null;
    setShowRepeatModal(false);
  };

  const repeatWeekdays = [
    { label: 'S', day: 0 },
    { label: 'M', day: 1 },
    { label: 'T', day: 2 },
    { label: 'W', day: 3 },
    { label: 'T', day: 4 },
    { label: 'F', day: 5 },
    { label: 'S', day: 6 },
  ];

  const eventStartDate = new Date(`${date}T12:00:00`);
  const eventWeekday = eventStartDate.getDay();

  const weekdayName = eventStartDate.toLocaleDateString('en-US', {
    weekday: 'long',
  });

  const monthlyDate = eventStartDate.getDate();

  const ordinal = (number) => {
    const suffix =
      number % 100 >= 11 && number % 100 <= 13
        ? 'th'
        : number % 10 === 1
          ? 'st'
          : number % 10 === 2
            ? 'nd'
            : number % 10 === 3
              ? 'rd'
              : 'th';

    return `${number}${suffix}`;
  };

  const monthlyWeekNumber = Math.ceil(monthlyDate / 7);
  const monthlyPattern =
    monthlyDate + 7 > new Date(
      eventStartDate.getFullYear(),
      eventStartDate.getMonth() + 1,
      0
    ).getDate()
      ? `last ${weekdayName}`
      : `${ordinal(monthlyWeekNumber)} ${weekdayName}`;

  const repeatOptions = [
    { value: 'none', label: 'Does not repeat' },
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: `Weekly on ${weekdayName}` },
    { value: 'weekdays', label: 'Every weekday (Monday to Friday)' },
    { value: 'monthly', label: `Monthly on day ${monthlyDate}` },
    { value: 'yearly', label: 'Annually' },
    { value: 'custom', label: 'Custom...' },
  ];
   
  // Make a readable summary of custom recurrence
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const customDays = [...repeatDays]
    .sort((a, b) => a - b)
    .map((day) => dayNames[day])
    .join(', ');

  const intervalNumber = Number(repeatInterval);

  const repeatFrequencyLabel =
    `Every ${repeatInterval} ${repeatUnit}${intervalNumber === 1 ? '' : 's'}`;

  let customRepeatLabel = repeatFrequencyLabel;

  if (repeatUnit === 'week' && customDays) {
    customRepeatLabel += ` on ${customDays}`;
  }

  if (repeatUnit === 'month') {
    customRepeatLabel += monthlyRepeatMode === 'date'
      ? ` on day ${monthlyDate}`
      : ` on the ${monthlyPattern}`;
  }

  if (repeatEnds === 'on' && repeatEndDate) {
    customRepeatLabel += ` · Until ${repeatEndDate}`;
  } else if (repeatEnds === 'after' && repeatCount) {
    customRepeatLabel += ` · ${repeatCount} times`;
  }

  const repeatLabel =
    repeatMode === 'custom'
      ? customRepeatLabel
      : repeatOptions.find((option) => option.value === repeatMode)?.label
        || 'Does not repeat';


  const toggleRepeatDay = (day) => {
    setRepeatDays((previous) =>
      previous.includes(day)
        ? previous.filter((item) => item !== day)
        : [...previous, day]
    );
  };

  const selectRepeatOption = (value) => {
    setRepeatMode(value);

    if (value === 'custom' && repeatDays.length === 0) {
      setRepeatDays([eventWeekday]);
    }

    // Keep popup open until Done is pressed
  };

  const saveRepeatPreview = () => {
    if (repeatMode !== 'custom') {
      setShowRepeatModal(false);
      return;
    }

    const interval = Number(repeatInterval);
    const count = Number(repeatCount);

    if (!Number.isInteger(interval) || interval < 1) {
      Alert.alert('Invalid Interval', 'Enter a positive whole number.');
      return;
    }

    if (repeatUnit === 'week' && repeatDays.length === 0) {
      Alert.alert('Select a Day', 'Choose at least one weekday.');
      return;
    }

    if (repeatEnds === 'after' &&
        (!Number.isInteger(count) || count < 1)) {
      Alert.alert('Invalid Count', 'Enter a positive number of occurrences.');
      return;
    }

    if (repeatEnds === 'on') {
      const end = new Date(`${repeatEndDate}T12:00:00`);

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(repeatEndDate) ||
        !Number.isFinite(end.getTime()) ||
        end.toISOString().slice(0, 10) !== repeatEndDate ||
        repeatEndDate < date
      ) {
        Alert.alert(
          'Invalid End Date',
          'Enter a valid date (YYYY-MM-DD) on or after the event date.'
        );
        return;
      }
    }

    setShowRepeatModal(false);
  };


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
    selectedCalendar !== initialValues.calendarId ||
    repeatMode !== (existingEvent?.repeatMode || 'none') ||
    JSON.stringify({
      repeatInterval,
      repeatUnit,
      repeatDays: [...repeatDays].sort(),
      monthlyRepeatMode,
      repeatEnds,
      repeatEndDate,
      repeatCount,
    }) !== JSON.stringify({
      repeatInterval: existingEvent?.recurrenceSettings?.repeatInterval || '1',
      repeatUnit: existingEvent?.recurrenceSettings?.repeatUnit || 'week',
      repeatDays: [...(existingEvent?.recurrenceSettings?.repeatDays || [])].sort(),
      monthlyRepeatMode: existingEvent?.recurrenceSettings?.monthlyRepeatMode || 'date',
      repeatEnds: existingEvent?.recurrenceSettings?.repeatEnds || 'never',
      repeatEndDate: existingEvent?.recurrenceSettings?.repeatEndDate || '',
      repeatCount: existingEvent?.recurrenceSettings?.repeatCount || '10',
    });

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
  const saveSingleEvent = async (scope = 'this') => {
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
    if (existingEvent?.recurrenceId) {
      const settings = {
        repeatMode,
        repeatInterval,
        repeatUnit,
        repeatDays: [...repeatDays],
        monthlyRepeatMode,
        repeatEnds,
        repeatEndDate,
        repeatCount,
      };

      const original = existingEvent.recurrenceSettings;

      const repeatChanged =
        repeatMode !== (existingEvent.repeatMode || 'none') ||
        JSON.stringify({
          ...settings,
          repeatDays: [...settings.repeatDays].sort((a, b) => a - b),
        }) !==
          JSON.stringify({
            repeatMode: existingEvent.repeatMode || 'none',
            repeatInterval: original?.repeatInterval || '1',
            repeatUnit: original?.repeatUnit || 'week',
            repeatDays: [...(original?.repeatDays || [])].sort((a, b) => a - b),
            monthlyRepeatMode: original?.monthlyRepeatMode || 'date',
            repeatEnds: original?.repeatEnds || 'never',
            repeatEndDate: original?.repeatEndDate || '',
            repeatCount: original?.repeatCount || '10',
          });

      if (!user && repeatChanged) {
        await replaceRecurringSchedule(
          eventId,
          eventDetails,
          settings,
          scope
        );
      } else {
        await updateRecurringEvents(
          eventId,
          eventDetails,
          scope
        );
      }
    } else {
      await updateEvent(eventId, eventDetails);
    }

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
        let savedEvent;

        if (repeatMode === 'none') {
          savedEvent = await addEvent(eventDetails);
        } else {
          const recurringDates = generateRecurringDates(date, {
            repeatMode,
            repeatInterval,
            repeatUnit,
            repeatDays,
            monthlyRepeatMode,
            repeatEnds,
            repeatEndDate,
            repeatCount,
          });

          // Give all occurrences a shared series identifier.
          const recurrenceId =
            `series-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

          const recurringEvents = recurringDates.map(
            (occurrenceDate, index) => ({
              ...eventDetails,
              date: occurrenceDate,
              recurrenceId,
              recurrenceIndex: index,
              repeatMode,
              recurrenceSettings: {
                repeatMode,
                repeatInterval,
                repeatUnit,
                repeatDays: [...repeatDays],
                monthlyRepeatMode,
                repeatEnds,
                repeatEndDate,
                repeatCount,
              },
              recurrenceStartDate: date,
            })
          );

          savedEvent = await addEvents(recurringEvents);
        }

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
  

  // Save an event, checking recurring settings first.
  const handleSave = () => {
    if (isSaving) return;

    if (isEditMode && existingEvent?.recurrenceId) {
      const original = existingEvent.recurrenceSettings;

      // Check whether the repeat schedule was changed.
      const repeatChanged =
        repeatMode !== (existingEvent.repeatMode || 'none') ||
        (
          original &&
          JSON.stringify({
            repeatInterval,
            repeatUnit,
            repeatDays: [...repeatDays].sort(),
            monthlyRepeatMode,
            repeatEnds,
            repeatEndDate,
            repeatCount,
          }) !== JSON.stringify({
            repeatInterval: original.repeatInterval,
            repeatUnit: original.repeatUnit,
            repeatDays: [...(original.repeatDays || [])].sort(),
            monthlyRepeatMode: original.monthlyRepeatMode,
            repeatEnds: original.repeatEnds,
            repeatEndDate: original.repeatEndDate,
            repeatCount: original.repeatCount,
          })
        );

      if (repeatChanged && user) {
        Alert.alert(
          'Not Implemented Yet',
          'Changing recurring schedules for signed-in users is not available yet.'
        );
        return;
      }

      // Ask which recurring occurrences to edit.
      Alert.alert(
        'Edit Recurring Event',
        'Which events do you want to update?',
        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'This Event',
            onPress: () => {
              if (repeatChanged) {
                Alert.alert(
                  'Change Repeat Schedule',
                  'To change how often this event repeats, choose Following events or All Events.'
                );
                return;
              }

              saveSingleEvent('this');
            },
          },
          {
            text: 'More Options',
            onPress: () => {
              Alert.alert(
                'Edit Recurring Event',
                'Choose how many events to update.',
                [
                  {
                    text: 'Cancel',
                    style: 'cancel',
                  },
                  {
                    text: 'This and Following',
                    onPress: () => saveSingleEvent('future'),
                  },
                  {
                    text: 'All Events',
                    onPress: () => saveSingleEvent('all'),
                  },
                ]
              );
            },
          },
        ]
      );

      return;
    }

    // Prevent adding a repeat schedule to a normal
    // existing event until schedule editing is supported.
    if (isEditMode && repeatMode !== 'none') {
      Alert.alert(
        'Not Supported Yet',
        'Changing the repeat schedule is not available yet.'
      );
      return;
    }

    saveSingleEvent();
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


        {/* Repeat Event */}
        <Text style={styles.label}>Repeat</Text>

        <Pressable
          style={styles.selectorButton}
          onPress={() => {
            Keyboard.dismiss();
            openRepeatModal();
          }}
        >
          <View
            style={[
              styles.calendarOptionRow,
              {
                flex: 1,
                minWidth: 0,
                paddingRight: 8,
              },
            ]}
          >
            <Ionicons
              name="repeat-outline"
              size={22}
              color="#555"
            />

            <Text
              style={[styles.selectorText, { flex: 1, flexWrap: 'wrap' }]}
            >
              {repeatLabel}
            </Text>
          </View>

          <Ionicons
              name="chevron-forward"
              size={20}
              color="#555"
              style={{ flexShrink: 0 }}
          />
        </Pressable>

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

      
      {/* Recurring Event Settings */}
      <Modal
        visible={showRepeatModal}
        animationType="slide"
        onRequestClose={cancelRepeatModal}
      >
        <View style={styles.repeatModalContainer}>

          {/* Header */}
          <View style={styles.repeatModalHeader}>
            <Pressable onPress={cancelRepeatModal}>
              <Ionicons name="close" size={26} color="#333" />
            </Pressable>

            <Text style={styles.repeatModalTitle}>
              Repeat
            </Text>

            <Pressable onPress={saveRepeatPreview}>
              <Text style={styles.repeatDoneText}>Done</Text>
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.repeatModalContent}
            keyboardShouldPersistTaps="handled"
          >

            {/* Standard repeat options */}
            {repeatOptions.map((option) => (
              <Pressable
                key={option.value}
                style={styles.repeatOptionRow}
                onPress={() => selectRepeatOption(option.value)}
              >
                <Text style={styles.repeatOptionText}>
                  {option.label}
                </Text>

                {repeatMode === option.value && (
                  <Ionicons
                    name="checkmark"
                    size={23}
                    color="#3c74cf"
                  />
                )}
              </Pressable>
            ))}

            {/* Custom recurrence */}
            {repeatMode === 'custom' && (
              <View style={styles.customRepeatSection}>

                <Text style={styles.repeatSectionTitle}>
                  Repeat every
                </Text>

                <View style={styles.repeatIntervalRow}>
                  <TextInput
                    style={styles.repeatNumberInput}
                    value={repeatInterval}
                    onChangeText={setRepeatInterval}
                    keyboardType="number-pad"
                    maxLength={3}
                  />

                  {[
                    { value: 'day', label: 'Day' },
                    { value: 'week', label: 'Week' },
                    { value: 'month', label: 'Month' },
                    { value: 'year', label: 'Year' },
                  ].map((unit) => (
                    <Pressable
                      key={unit.value}
                      style={[
                        styles.repeatUnitButton,
                        repeatUnit === unit.value &&
                          styles.repeatUnitSelected,
                      ]}
                      onPress={() => setRepeatUnit(unit.value)}
                    >
                      <Text
                        style={[
                          styles.repeatUnitText,
                          repeatUnit === unit.value &&
                            styles.repeatUnitTextSelected,
                        ]}
                      >
                        {unit.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {/* Weekly day selection */}
                {repeatUnit === 'week' && (
                  <>
                    <Text style={styles.repeatSectionTitle}>
                      Repeat on
                    </Text>

                    <View style={styles.repeatDaysRow}>
                      {repeatWeekdays.map((item) => {
                        const selected = repeatDays.includes(item.day);

                        return (
                          <Pressable
                            key={item.day}
                            onPress={() => toggleRepeatDay(item.day)}
                            style={[
                              styles.repeatDayButton,
                              selected && styles.repeatDaySelected,
                            ]}
                          >
                            <Text
                              style={[
                                styles.repeatDayText,
                                selected && styles.repeatDayTextSelected,
                              ]}
                            >
                              {item.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                )}

                {/* Monthly recurrence */}
                {repeatUnit === 'month' && (
                  <>
                    <Text style={styles.repeatSectionTitle}>
                      Repeat by
                    </Text>

                    {[
                      {
                        value: 'date',
                        label: `Day ${monthlyDate} of the month`,
                      },
                      {
                        value: 'weekday',
                        label: `The ${monthlyPattern} of the month`,
                      },
                    ].map((option) => (
                      <Pressable
                        key={option.value}
                        style={styles.repeatOptionRow}
                        onPress={() =>
                          setMonthlyRepeatMode(option.value)
                        }
                      >
                        <Text style={styles.repeatOptionText}>
                          {option.label}
                        </Text>

                        <Ionicons
                          name={
                            monthlyRepeatMode === option.value
                              ? 'radio-button-on'
                              : 'radio-button-off'
                          }
                          size={22}
                          color="#3c74cf"
                        />
                      </Pressable>
                    ))}
                  </>
                )}

                {/* End recurrence */}
                <Text style={styles.repeatSectionTitle}>
                  Ends
                </Text>

                {[
                  { value: 'never', label: 'Never' },
                  { value: 'on', label: 'On date' },
                  { value: 'after', label: 'After occurrences' },
                ].map((option) => (
                  <Pressable
                    key={option.value}
                    style={styles.repeatOptionRow}
                    onPress={() => setRepeatEnds(option.value)}
                  >
                    <Text style={styles.repeatOptionText}>
                      {option.label}
                    </Text>

                    <Ionicons
                      name={
                        repeatEnds === option.value
                          ? 'radio-button-on'
                          : 'radio-button-off'
                      }
                      size={22}
                      color="#3c74cf"
                    />
                  </Pressable>
                ))}

                {repeatEnds === 'on' && (
                  <TextInput
                    style={styles.repeatEndInput}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#888"
                    value={repeatEndDate}
                    onChangeText={setRepeatEndDate}
                    keyboardType="numbers-and-punctuation"
                  />
                )}

                {repeatEnds === 'after' && (
                  <View style={styles.repeatCountRow}>
                    <TextInput
                      style={styles.repeatNumberInput}
                      keyboardType="number-pad"
                      value={repeatCount}
                      onChangeText={setRepeatCount}
                      maxLength={4}
                    />

                    <Text style={styles.repeatOptionText}>
                      occurrences
                    </Text>
                  </View>
                )}
              </View>
            )}

          </ScrollView>
        </View>
      </Modal>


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


  // Repeat selector
  repeatPreviewHint: {
    fontSize: 12,
    color: '#888',
    marginTop: 10,
    marginBottom: 12,
    lineHeight: 18,
  },

  // Full-screen Repeat popup
  repeatModalContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingTop: Platform.OS === 'ios' ? 60 : 30,
  },

  repeatModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },

  repeatModalTitle: {
    fontSize: 21,
    fontWeight: '700',
    color: '#222',
  },

  repeatDoneText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#3c74cf',
  },

  repeatModalContent: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 70,
  },

  repeatOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 17,
    borderBottomWidth: 1,
    borderBottomColor: '#EEEEEE',
    gap: 10,
  },

  repeatOptionText: {
    fontSize: 16,
    color: '#222',
    flexShrink: 1,
  },

  customRepeatSection: {
    marginTop: 24,
  },

  repeatSectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#222',
    marginTop: 22,
    marginBottom: 14,
  },

  repeatIntervalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },

  repeatNumberInput: {
    minWidth: 60,
    height: 45,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: '#222',
    textAlign: 'center',
  },

  repeatUnitButton: {
    paddingHorizontal: 11,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
  },

  repeatUnitSelected: {
    backgroundColor: '#555555',
  },

  repeatUnitText: {
    fontSize: 14,
    color: '#555',
    fontWeight: '500',
  },

  repeatUnitTextSelected: {
    color: '#FFFFFF',
  },

  repeatDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 5,
  },

  repeatDayButton: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 50,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },

  repeatDaySelected: {
    backgroundColor: '#555555',
  },

  repeatDayText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#555',
  },

  repeatDayTextSelected: {
    color: '#FFFFFF',
  },

  repeatEndInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    marginTop: 12,
    color: '#222',
  },

  repeatCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },

});
