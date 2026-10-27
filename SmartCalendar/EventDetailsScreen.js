
import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCalendar } from './CalendarContext';
import {
  Modal,
  View,
  Text,
  Pressable,
  StyleSheet,
} from 'react-native';

export default function EventDetailsScreen({
  visible,
  event,
  onClose,
  onEdit,
  onDelete,
}) {
  // Access the calendars created in CalendarContext
  const { calendars } = useCalendar();

  if (!event) return null;

  // Find which calendar this event belongs to
  const eventCalendar = calendars.find(
    (calendar) =>
      String(calendar.id) === String(event.calendarId || 'personal')
  );

  // Check whether the event belongs to a group
  const isGroupEvent =
    eventCalendar?.type === 'group' || Boolean(event.groupId);

  // Get the actual calendar/group name
  const calendarName =
    event.calendarId === 'personal'
      ? 'Personal Calendar'
      : eventCalendar?.name || event.calendarName || 'Calendar';

  const formatTime = (time) => {
    const [hours, minutes] = time.split(':').map(Number);
    const hour12 = hours % 12 || 12;
    const period = hours >= 12 ? 'PM' : 'AM';

    return `${hour12}:${String(minutes).padStart(2, '0')} ${period}`;
  };

  const formattedDate = new Date(
    `${event.date}T00:00:00`
  ).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />

        <View style={styles.modalContent}>
          <View style={styles.header}>
            <Text style={styles.heading}>Event Details</Text>

            <Pressable onPress={onClose}>
              <Text style={styles.closeButton}>✕</Text>
            </Pressable>
          </View>

          <Text style={styles.title}>{event.title}</Text>

          <Text style={styles.label}>Date</Text>
          <Text style={styles.value}>{formattedDate}</Text>

          <Text style={styles.label}>Time</Text>
          <Text style={styles.value}>
            {formatTime(event.startTime)} – {formatTime(event.endTime)}
          </Text>

          {/* Display the group name and icon for group events */}
          <Text style={styles.label}>
            {isGroupEvent ? 'Group' : 'Calendar'}
          </Text>

          <View style={styles.calendarValueRow}>
            {isGroupEvent && (
              <Ionicons
                name="people-outline"
                size={18}
                color="#4F46E5"
              />
            )}

            <Text style={styles.calendarValueText}>
              {calendarName}
            </Text>
          </View>

          <Text style={styles.label}>Description</Text>
          <Text style={styles.value}>
            {event.description || 'No description'}
          </Text>

          <View style={styles.buttonRow}>
            <Pressable
              style={styles.editButton}
              onPress={onEdit}
            >
              <Text style={styles.editButtonText}>Edit</Text>
            </Pressable>

            <Pressable
              style={styles.deleteButton}
              onPress={onDelete}
            >
              <Text style={styles.deleteButtonText}>Delete</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    padding: 24,
    borderRadius: 18,
    width: '100%',
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  heading: {
    fontSize: 18,
    fontWeight: '600',
    color: '#555555',
  },
  closeButton: {
    fontSize: 22,
    color: '#777777',
    paddingHorizontal: 6,
  },
  title: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#222222',
    marginBottom: 24,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#777777',
    marginBottom: 5,
  },
  value: {
    fontSize: 16,
    color: '#222222',
    marginBottom: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  editButton: {
    flex: 1,
    backgroundColor: '#555555',
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  editButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  deleteButton: {
    flex: 1,
    backgroundColor: '#FFF0F0',
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  deleteButtonText: {
    color: '#C62828',
    fontSize: 16,
    fontWeight: '600',
  },
  calendarValueRow: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
  marginBottom: 20,
  },
  calendarValueText: {
    fontSize: 16,
    color: '#222222',
    flexShrink: 1,
  },
});
