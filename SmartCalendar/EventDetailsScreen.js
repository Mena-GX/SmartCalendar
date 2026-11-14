
import React, { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCalendar } from './CalendarContext';
import { useEvents } from './EventContext';
import {
  Alert,
  Modal,
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  TextInput,
  Keyboard,
} from 'react-native';

export default function EventDetailsScreen({
  visible,
  event,
  onClose,
  onEdit,
  onDelete,
}) {
  // Access the calendars created in CalendarContext
  const { calendars, groups } = useCalendar();
  const {
  updateEvent,
  deleteRecurringEvents,
} = useEvents();
  const [showInvitePopup, setShowInvitePopup] = useState(false);
  const [friendSearch, setFriendSearch] = useState('');
  const [selectedFriends, setSelectedFriends] = useState([]);


  
  const openInvitePopup = () => {
      setSelectedFriends(
        (event?.guestIds || []).map((id) => String(id))
      );

      setFriendSearch('');
      setShowInvitePopup(true);
    };

  // Temporary guest-mode friends
  const guestFriends = [
    { id: 'guest-1', name: 'Alex Johnson', username: 'alexj' },
    { id: 'guest-2', name: 'Sarah Chen', username: 'sarahc' },
    { id: 'guest-3', name: 'Michael Brown', username: 'michaelb' },
    { id: 'guest-4', name: 'Emily Davis', username: 'emilyd' },
    { id: 'guest-5', name: 'Jordan Lee', username: 'jordanl' },
  ];

  const toggleFriendSelection = (friendId) => {
    setSelectedFriends((previous) =>
      previous.includes(friendId)
        ? previous.filter((id) => id !== friendId)
        : [...previous, friendId]
    );
  };


  // Delete the selected recurring occurrence(s).
  const handleRecurringDelete = async (scope) => {
    try {
      await deleteRecurringEvents(event.id, scope);

      // Close the details popup after deleting.
      onClose();
    } catch (error) {
      console.error('Failed to delete recurring event:', error);

      Alert.alert(
        'Delete Failed',
        error.message || 'Could not delete the selected events.'
      );
    }
  };

  // Ask which occurrences should be deleted.
  const handleDeletePress = () => {
    // Keep the existing behavior for normal events.
    if (!event?.recurrenceId) {
      onDelete();
      return;
    }

    Alert.alert(
      'Delete Recurring Event',
      'Which occurrences do you want to delete?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'This Event',
          style: 'destructive',
          onPress: () => handleRecurringDelete('this'),
        },
        {
          text: 'More Options',
          onPress: () => {
            Alert.alert(
              'Delete Recurring Event',
              'Select which occurrences to remove.',
              [
                {
                  text: 'Cancel',
                  style: 'cancel',
                },
                {
                  text: 'This and Following',
                  style: 'destructive',
                  onPress: () => handleRecurringDelete('future'),
                },
                {
                  text: 'All Events',
                  style: 'destructive',
                  onPress: () => handleRecurringDelete('all'),
                },
              ]
            );
          },
        },
      ]
    );
  };


  if (!event) return null;

  // Find which calendar this event belongs to
  const eventCalendar = calendars.find(
    (calendar) =>
      String(calendar.id) === String(event.calendarId || 'personal')
  );

  // Check whether the event belongs to a group
  const isGroupEvent =
    eventCalendar?.type === 'group' || Boolean(event.groupId);

  // Find the group associated with this event
  const eventGroupId = event.groupId ?? eventCalendar?.groupId;

  const eventGroup = groups.find(
    (group) => String(group.id) === String(eventGroupId)
  );

  // Use the group's existing members
  const groupMembers = eventGroup?.members || [];

  const availableInvitees = isGroupEvent
  ? groupMembers.map((member) => ({
      ...member,
      id: String(member.user_id ?? member.id),
      name: member.name || member.username || 'Unknown',
    }))
  : guestFriends;

  const filteredFriends = availableInvitees.filter((person) =>
    `${person.name} ${person.username || ''}`
      .toLowerCase()
      .includes(friendSearch.trim().toLowerCase())
  );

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

    // Match saved guest IDs to guest-mode friends
    const invitedFriends = !isGroupEvent
      ? guestFriends.filter((friend) =>
          (event.guestIds || []).includes(friend.id)
        )
      : [];

  const invitedGroupMembers = isGroupEvent
  ? groupMembers.filter((member) =>
      (event.guestIds || []).some(
        (id) => String(id) === String(member.user_id ?? member.id)
      )
    )
  : [];
  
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
      
      onRequestClose={() => {
        if (showInvitePopup) {
          Keyboard.dismiss();
          setShowInvitePopup(false);
        } else {
          onClose();
        }
      }}

    >
      
    <View style={showInvitePopup ? styles.fullScreenOverlay : styles.overlay}>
      {!showInvitePopup && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
      )}

      {!showInvitePopup && (
        <View style={styles.modalContent}>

        
        


          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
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
          
          {event.recurrenceId && (
            <>
              <Text style={styles.label}>Repeats</Text>
              <Text style={styles.value}>
                {event.repeatMode === 'custom'
                  ? (() => {
                      const settings = event.recurrenceSettings;

                      if (!settings) return 'Custom repeat';

                      const dayNames = [
                        'Sun', 'Mon', 'Tue', 'Wed',
                        'Thu', 'Fri', 'Sat'
                      ];

                      const selectedDays = (settings.repeatDays || [])
                        .map((day) => dayNames[day])
                        .join(', ');

                      return `Every ${settings.repeatInterval} ${
                        settings.repeatUnit
                      }${Number(settings.repeatInterval) === 1 ? '' : 's'}${
                        settings.repeatUnit === 'week' && selectedDays
                          ? ` on ${selectedDays}`
                          : ''
                      }`;
                    })()
                  : event.repeatMode === 'weekdays'
                    ? 'Every weekday'
                    : event.repeatMode
                      ? event.repeatMode.charAt(0).toUpperCase() +
                        event.repeatMode.slice(1)
                      : 'Recurring event'}
              </Text>
            </>
          )}
          
          <Text style={styles.label}>Description</Text>
          <Text style={styles.value}>
            {event.description || 'No description'}
          </Text>
            
          {/* Invited friends for personal events */}
          {!isGroupEvent && invitedFriends.length > 0 && (
            <View style={styles.invitedFriendsSection}>
              <Text style={styles.label}>
                Invited Friends ({invitedFriends.length})
              </Text>

              {invitedFriends.map((friend) => (
                <View key={friend.id} style={styles.invitedFriendRow}>
                  <View style={styles.invitedFriendAvatar}>
                    <Text style={styles.invitedFriendInitial}>
                      {friend.name.charAt(0)}
                    </Text>
                  </View>

                  <View>
                    <Text style={styles.invitedFriendName}>
                      {friend.name}
                    </Text>
                    <Text style={styles.invitedFriendUsername}>
                      @{friend.username}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* Invited members for group events */}
          {isGroupEvent && invitedGroupMembers.length > 0 && (
            <View style={styles.invitedFriendsSection}>
              <Text style={styles.label}>
                Invited Members ({invitedGroupMembers.length})
              </Text>

              {invitedGroupMembers.map((member) => {
                const memberId = String(member.user_id ?? member.id);
                const memberName =
                  member.name || member.username || 'Unknown';

                return (
                  <View key={memberId} style={styles.invitedFriendRow}>
                    <View
                      style={[
                        styles.invitedFriendAvatar,
                        { backgroundColor: member.color || '#E5E7EB' },
                      ]}
                    >
                      <Text style={styles.invitedFriendInitial}>
                        {memberName.charAt(0).toUpperCase()}
                      </Text>
                    </View>

                    <View>
                      <Text style={styles.invitedFriendName}>
                        {memberName}
                      </Text>

                      {!!member.username && (
                        <Text style={styles.invitedFriendUsername}>
                          @{member.username}
                        </Text>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Manage invitations */}
          <Pressable
            style={styles.inviteFriendsButton}
            onPress={openInvitePopup}
          >
            <Ionicons
              name={isGroupEvent ? 'people-outline' : 'person-add-outline'}
              size={20}
              color="#555555"
            />

            <Text style={styles.inviteFriendsButtonText}>
              {isGroupEvent
                ? 'Manage Invited Members'
                : 'Manage Invited Friends'}
            </Text>
          </Pressable>



          <View style={styles.buttonRow}>
            <Pressable
              style={styles.editButton}
              onPress={onEdit}
            >
              <Text style={styles.editButtonText}>Edit</Text>
            </Pressable>

            <Pressable
              style={styles.deleteButton}
              onPress={handleDeletePress}
            >
              <Text style={styles.deleteButtonText}>Delete</Text>
            </Pressable>
          </View>
         
          </ScrollView>
        </View>
      )}

      {showInvitePopup && (
          <View style={styles.invitePopupOverlay}>
            <View style={styles.invitePopupContent}>
              <View style={styles.invitePopupHeader}>
                <Text style={styles.heading}>
                  {isGroupEvent ? 'Manage Invited Members' : 'Manage Invited Friends'}
                </Text>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setShowInvitePopup(false);
                  }}
                >
                  <Ionicons name="close" size={24} color="#555" />
                </Pressable>
              </View>

              <View style={styles.inviteSearchContainer}>
                <Ionicons name="search-outline" size={20} color="#888" />
                <TextInput
                  style={styles.inviteSearchInput}
                  placeholder={isGroupEvent ? 'Search group members...' : 'Search friends...'}
                  placeholderTextColor="#999"
                  value={friendSearch}
                  onChangeText={setFriendSearch}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              <ScrollView
                style={styles.inviteFriendsList}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
              >
                {filteredFriends.length > 0 ? (
                  filteredFriends.map((friend) => (
                    <Pressable
                      key={friend.id}
                      style={styles.inviteFriendRow}
                      onPress={() => {
                        Keyboard.dismiss();
                        toggleFriendSelection(friend.id);
                      }}
                    >
                      <View style={styles.invitedFriendAvatar}>
                        <Text style={styles.invitedFriendInitial}>
                          {friend.name.charAt(0)}
                        </Text>
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={styles.invitedFriendName}>{friend.name}</Text>
                        <Text style={styles.invitedFriendUsername}>
                          {friend.username ? `@${friend.username}` : ''}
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
                  <Text style={styles.inviteEmptyText}>
                    {isGroupEvent ? 'No matching group members.' : 'No matching friends found.'}
                  </Text>
                )}
              </ScrollView>
              
              <Pressable
                style={styles.inviteDoneButton}
                onPress={async () => {
                  Keyboard.dismiss();

                  try {
                    await updateEvent(event.id, {
                      ...event,
                      guestIds: selectedFriends,
                    });

                    setShowInvitePopup(false);
                    console.log('Updated event invitations:', selectedFriends);
                  } catch (error) {
                    console.error('Failed to update invitations:', error);
                  }
                }}
              >

                <Text style={styles.inviteDoneText}>
                  Done ({selectedFriends.length})
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
  },
  
  fullScreenOverlay: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  modalContent: {
    backgroundColor: '#FFFFFF',
    padding: 24,
    borderRadius: 18,
    marginHorizontal: 20,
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
  
  invitedFriendsSection: {
    marginBottom: 16,
  },

  invitedFriendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },

  invitedFriendAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
  },

  invitedFriendInitial: {
    fontSize: 15,
    fontWeight: '600',
    color: '#555',
  },

  invitedFriendName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#222',
  },

  invitedFriendUsername: {
    fontSize: 12,
    color: '#888',
    marginTop: 2,
  },
  
  inviteFriendsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingVertical: 13,
    marginBottom: 12,
    backgroundColor: '#FFFFFF',
  },

  inviteFriendsButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#555555',
  },
  
 
  invitePopupOverlay: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FFFFFF',
  },

  invitePopupContent: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 30,
    width: '100%',
  },
  
  invitePopupHeader: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  inviteSearchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 46,
    gap: 8,
    marginTop: 20,
    width: '100%',
  },

  inviteSearchInput: {
    flex: 1,
    fontSize: 15,
    color: '#222',
  },

  inviteFriendsList: {
    flex: 1,
    width: '100%',
    marginTop: 16,
  },

  inviteFriendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
    gap: 10,
  },

  inviteEmptyText: {
    color: '#888',
    textAlign: 'center',
    marginVertical: 24,
  },

  inviteDoneButton: {
    width: '100%',
    backgroundColor: '#555555',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },

  inviteDoneText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },

});
