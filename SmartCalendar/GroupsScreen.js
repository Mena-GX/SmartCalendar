
import { Alert, StyleSheet, Text, View, Pressable, FlatList, Image, TouchableOpacity, RefreshControl, ScrollView, Modal } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, useCallback } from 'react';
import { useCalendar } from './CalendarContext';
import { useAuth } from './AuthContext';

export default function GroupsScreen( {navigation} ){
    const {groups, refreshGroups, toggleFavoriteGroup, groupInvites, refreshGroupInvites, respondToGroupInvite} = useCalendar();
    const [refreshing, setRefreshing] = useState(false);
    const [respondingInviteId, setRespondingInviteId] = useState(null);

    const { user } = useAuth();

    // Frontend-only group editing
    const [isEditing, setIsEditing] = useState(false);
    const [selectedGroupIds, setSelectedGroupIds] = useState([]);
    const [leaveStep, setLeaveStep] = useState(null);
    const [transferSelections, setTransferSelections] = useState({});

    // Select or unselect a group
    const toggleGroupSelection = (groupId) => {
        const id = String(groupId);

        setSelectedGroupIds((previous) =>
            previous.includes(id)
                ? previous.filter((selectedId) => selectedId !== id)
                : [...previous, id]
        );
    };

    // Exit editing and clear selections
    const cancelEditing = () => {
        setIsEditing(false);
        setSelectedGroupIds([]);
        setTransferSelections({});
        setLeaveStep(null);
    };


    // Pick up groups and members added from other devices when screen is focused (cached if within 30s)
    useEffect(() => {
        return navigation.addListener('focus', () => {
            refreshGroups();
            refreshGroupInvites();
        });
    }, [navigation, refreshGroups, refreshGroupInvites]);

    // Manual pull-to-refresh forces fresh data from the server
    const handleRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await Promise.all([
                refreshGroups({ force: true }),
                refreshGroupInvites(),
            ]);
        } finally {
            setRefreshing(false);
        }
    }, [refreshGroups, refreshGroupInvites]);

    const handleInviteResponse = async (invite, accepted) => {
        setRespondingInviteId(invite.id);
        try {
            await respondToGroupInvite(invite.id, accepted);
        } catch (error) {
            Alert.alert('Could Not Update Invite', error.message);
        } finally {
            setRespondingInviteId(null);
        }
    };

    const sortedGroups = [...groups].sort((a,b) => {
        return Number(Boolean(b.isFavorite)) -
                Number(Boolean(a.isFavorite));
    });


    // Groups selected for leaving
    const groupsToLeave = groups.filter((group) =>
        selectedGroupIds.includes(String(group.id))
    );

    // Admin groups require a replacement admin
    const adminGroupsToLeave = groupsToLeave.filter(
        (group) => group.role === 'admin'
    );

    // Only other group members can receive ownership
    const getTransferCandidates = (group) => {
        const currentUserId = user?.id ?? user?.user_id;

        return (group.members || []).filter((member) => {
            const memberId = member.user_id ?? member.id;

            return currentUserId != null
                ? String(memberId) !== String(currentUserId)
                : member.role !== 'admin';
        });
    };

    const allTransfersSelected = adminGroupsToLeave.every(
        (group) =>
            getTransferCandidates(group).some(
                (member) =>
                    String(member.user_id ?? member.id) ===
                    String(transferSelections[String(group.id)])
            )
    );

    const startLeavingGroups = () => {
        if (groupsToLeave.length === 0) return;

        setTransferSelections({});
        setLeaveStep(
            adminGroupsToLeave.length > 0 ? 'transfer' : 'confirm'
        );
    };

    const confirmLeavePreview = () => {
        // Frontend preview only. No backend changes.
        cancelEditing();

        Alert.alert(
            'Preview Only',
            'The leave-group flow is working! No groups were left and no admin ownership was transferred.'
        );
    };


    return(
            <View style={styles.container}>

                <View style={styles.header}>
                    <Text style={styles.title}>Groups</Text>

                    
                        <Pressable
                            onPress={() => {
                                if (isEditing) {
                                    cancelEditing();
                                } else {
                                    setIsEditing(true);
                                }
                            }}
                            style={styles.editGroupsButton}
                        >
                            <Ionicons
                                name={isEditing ? 'close-outline' : 'pencil-outline'}
                                size={24}
                                color="#222"
                            />
                            <Text style={styles.editGroupsText}>
                                {isEditing ? 'Cancel' : 'Edit'}
                            </Text>
                        </Pressable>

                </View>

                {groupInvites.length > 0 && (
                    <View style={styles.invitesSection}>
                        <Text style={styles.invitesTitle}>Group Invites</Text>

                        {groupInvites.map((invite) => {
                            const isResponding = respondingInviteId === invite.id;
                            const inviterName =
                                invite.inviter?.name || invite.inviter?.username || 'a friend';

                            return (
                                <View key={String(invite.id)} style={styles.inviteCard}>
                                    <View style={styles.inviteInfo}>
                                        <Text style={styles.inviteGroupName} numberOfLines={1}>
                                            {invite.group_name}
                                        </Text>
                                        <Text style={styles.inviteFrom} numberOfLines={1}>
                                            Invited by {inviterName}
                                        </Text>
                                    </View>

                                    <Pressable
                                        style={styles.inviteDeclineButton}
                                        onPress={() => handleInviteResponse(invite, false)}
                                        disabled={isResponding}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Decline invite to ${invite.group_name}`}
                                    >
                                        <Ionicons name="close" size={20} color="#d9534f"/>
                                    </Pressable>

                                    <Pressable
                                        style={styles.inviteAcceptButton}
                                        onPress={() => handleInviteResponse(invite, true)}
                                        disabled={isResponding}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Accept invite to ${invite.group_name}`}
                                    >
                                        <Text style={styles.inviteAcceptText}>
                                            {isResponding ? 'Saving...' : 'Accept'}
                                        </Text>
                                    </Pressable>
                                </View>
                            );
                        })}
                    </View>
                )}

                {groups.length === 0 ? (
                    <ScrollView
                        contentContainerStyle={styles.detailsContainer}
                        refreshControl={
                            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
                        }
                    >
                        <Text style={styles.details}>
                            You have no groups yet!
                        </Text>

                        <Pressable
                            style={styles.button}
                            onPress={() => {
                                navigation.navigate('CreateGroup');
                            }}
                        >
                            <Text style={styles.buttonText}>
                                Create a Group!
                            </Text>
                        </Pressable>
                    </ScrollView>
                ) : (
                    <View style={{ flex: 1 }}>
                        <FlatList
                            data={sortedGroups}
                            keyExtractor={(item) => String(item.id)}
                            refreshControl={
                                <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
                            }
                            renderItem={({item}) => (
                                <TouchableOpacity
                                    style={styles.groupCard}
                                    onPress={() => {
                                        if (isEditing) {
                                            toggleGroupSelection(item.id);
                                        } else {
                                            navigation.navigate('GroupCalendar', {
                                                groupId: item.id,
                                                groupName: item.name,
                                            });
                                        }
                                    }}
                                    activeOpacity={0.7}
                                >
                                    {isEditing && (
                                        <Ionicons
                                            name={
                                                selectedGroupIds.includes(String(item.id))
                                                    ? 'checkbox'
                                                    : 'square-outline'
                                            }
                                            size={26}
                                            color="#3c74cf"
                                            style={{ marginRight: 12 }}
                                        />
                                    )}


                                    {item.image ? (
                                        <Image
                                        source={{ uri: item.image }}
                                        style={styles.groupImage}
                                    />
                                    ) : (
                                        <View style={styles.groupImagePlaceholder}>
                                            <Ionicons name="people-outline" size={32} color="#3c74cf"/>
                                        </View>
                                    )}

                                    {/* Group information */}
                                    <View style={styles.groupInfo}>
                                        {/* Group name */}
                                        <Text style={styles.groupName} numberOfLines={1}>
                                        {item.name}
                                        </Text>

                                        {/* Display each member's assigned group color */}
                                        <View style={styles.membersContainer}>
                                            {(item.members || []).slice(0, 5).map((member) => (
                                                <View
                                                    key={String(member.id)}
                                                    style={[
                                                        styles.memberAvatar,
                                                        {
                                                            backgroundColor: member.color || '#808080',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                        },
                                                    ]}
                                                >
                                                    <Text
                                                        style={{
                                                            color: '#FFFFFF',
                                                            fontWeight: '700',
                                                            fontSize: 12,
                                                        }}
                                                    >
                                                        {(member.name || member.username || '?')
                                                            .charAt(0)
                                                            .toUpperCase()}
                                                    </Text>
                                                </View>
                                            ))}
                                        </View>
                                    </View>
                                    
                                    {!isEditing && (
                                        <Pressable
                                            style={styles.pinButton}
                                            hitSlop={8}
                                            onPress={(event) => {
                                                event.stopPropagation();
                                                toggleFavoriteGroup(item.id);
                                            }}
                                            accessibilityRole='button'
                                            accessibilityLabel={
                                                item.isFavorite
                                                    ? `Unpin ${item.name}`
                                                    : `Pin ${item.name}`
                                            }
                                        >
                                            <Ionicons
                                                name={
                                                    item.isFavorite
                                                        ? 'star'
                                                        : 'star-outline'
                                                }
                                                size={18}
                                                color={
                                                    item.isFavorite
                                                        ? '#3c74cf'
                                                        : '#808080'   
                                                }
                                            />
                                        </Pressable>
                                    )}

                                    
                                    {/* Hide arrow when selecting groups */}
                                    {!isEditing && (
                                        <Ionicons
                                            name="chevron-forward"
                                            size={24}
                                            color="#333333"
                                        />
                                    )}

                                </TouchableOpacity>
                            )} 
                       
                        />

                        {isEditing && (
                            <Pressable
                                style={[
                                    styles.leaveSelectedButton,
                                    selectedGroupIds.length === 0 && {
                                        backgroundColor: '#B0B0B0',
                                    },
                                ]}
                                disabled={selectedGroupIds.length === 0}
                                onPress={startLeavingGroups}
                            >
                                <Text style={styles.leaveSelectedText}>
                                    Leave Selected Groups ({selectedGroupIds.length})
                                </Text>
                            </Pressable>
                        )}
                    </View>
                
                )}

                {/* Frontend-only Leave Groups popup */}
                <Modal
                    visible={leaveStep !== null}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setLeaveStep(null)}
                >
                    <View style={styles.leaveModalOverlay}>
                        <View style={styles.leaveModalPanel}>

                            <ScrollView
                                showsVerticalScrollIndicator={false}
                                keyboardShouldPersistTaps="handled"
                            >
                                {leaveStep === 'transfer' ? (
                                    <>
                                        <Text style={styles.leaveModalTitle}>
                                            Transfer Group Ownership
                                        </Text>

                                        <Text style={styles.leaveModalDescription}>
                                            Choose a new admin for each group
                                            before leaving.
                                        </Text>

                                        {adminGroupsToLeave.map((group) => {
                                            const candidates =
                                                getTransferCandidates(group);

                                            return (
                                                <View
                                                    key={String(group.id)}
                                                    style={{ marginBottom: 20 }}
                                                >
                                                    <Text style={styles.transferGroupName}>
                                                        {group.name}
                                                    </Text>

                                                    {candidates.length === 0 ? (
                                                        <Text style={{ color: '#DC2626' }}>
                                                            No eligible members available.
                                                            Add another member before leaving.
                                                        </Text>
                                                    ) : (
                                                        candidates.map((member) => {
                                                            const memberId = String(
                                                                member.user_id ?? member.id
                                                            );

                                                            const selected =
                                                                transferSelections[
                                                                    String(group.id)
                                                                ] === memberId;

                                                            return (
                                                                <Pressable
                                                                    key={memberId}
                                                                    style={styles.transferMemberRow}
                                                                    onPress={() =>
                                                                        setTransferSelections(
                                                                            (previous) => ({
                                                                                ...previous,
                                                                                [String(group.id)]:
                                                                                    memberId,
                                                                            })
                                                                        )
                                                                    }
                                                                >
                                                                    <Ionicons
                                                                        name={
                                                                            selected
                                                                                ? 'radio-button-on'
                                                                                : 'radio-button-off'
                                                                        }
                                                                        size={24}
                                                                        color="#3c74cf"
                                                                    />

                                                                    <Text style={{ fontSize: 16, flex: 1 }}>
                                                                        {member.name ||
                                                                            member.username ||
                                                                            'Unknown Member'}
                                                                    </Text>
                                                                </Pressable>
                                                            );
                                                        })
                                                    )}
                                                </View>
                                            );
                                        })}
                                    </>
                                ) : (
                                    <>
                                        <Text style={styles.leaveModalTitle}>
                                            Leave Selected Groups?
                                        </Text>

                                        <Text style={styles.leaveModalDescription}>
                                            You selected {groupsToLeave.length} group(s):
                                        </Text>

                                        {groupsToLeave.map((group) => (
                                            <Text
                                                key={String(group.id)}
                                                style={{ marginBottom: 8 }}
                                            >
                                                {'• ' + group.name}
                                            </Text>
                                        ))}

                                        <Text style={styles.leaveModalDescription}>
                                            Are you sure you want to continue?
                                        </Text>
                                    </>
                                )}
                            </ScrollView>

                            <Text style={styles.previewHint}>
                                Frontend preview only — no groups will be left.
                            </Text>

                            <View style={styles.leaveModalButtons}>
                                <Pressable
                                    style={styles.cancelLeaveButton}
                                    onPress={() => {
                                        if (
                                            leaveStep === 'confirm' &&
                                            adminGroupsToLeave.length > 0
                                        ) {
                                            setLeaveStep('transfer');
                                        } else {
                                            setLeaveStep(null);
                                        }
                                    }}
                                >
                                    <Text style={styles.cancelLeaveText}>
                                        {leaveStep === 'confirm' &&
                                        adminGroupsToLeave.length > 0
                                            ? 'Back'
                                            : 'Cancel'}
                                    </Text>
                                </Pressable>

                                <Pressable
                                    style={[
                                        styles.confirmLeaveButton,
                                        leaveStep === 'transfer' &&
                                        !allTransfersSelected && {
                                            backgroundColor: '#B0B0B0',
                                        },
                                    ]}
                                    disabled={
                                        leaveStep === 'transfer' &&
                                        !allTransfersSelected
                                    }
                                    onPress={() => {
                                        if (leaveStep === 'transfer') {
                                            setLeaveStep('confirm');
                                        } else {
                                            confirmLeavePreview();
                                        }
                                    }}
                                >
                                    <Text style={styles.confirmLeaveText}>
                                        {leaveStep === 'transfer'
                                            ? 'Continue'
                                            : 'Confirm Leave'}
                                    </Text>
                                </Pressable>
                            </View>

                        </View>
                    </View>
                </Modal>

            </View>
        );
}



const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 10,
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

   button: {
    width: 250,
    height: 60,
    backgroundColor: '#3c74cf',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },

  buttonText: {
    fontSize: 20,
    color: 'white',
  },

  detailsContainer: {
    width: 300,
    height: 300,
    alignSelf: 'center',
    margin: 150,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },

  details: {
    marginBottom: 20,
  },

  groupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 12,
    marginHorizontal: 16,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: '#E5E5E5',
  },

  groupImage: {
    width: 82,
    height: 82,
    borderRadius: 12,
    backgroundColor: '#EAEAEA',
  },

  groupInfo: {
    flex: 1,
    marginLeft: 14,
    justifyContent: 'center',
  },

  groupName: {
    fontSize: 17,
    fontWeight: '600',
    color: '#222222',
    marginBottom: 12,
  },

  membersContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  memberAvatar: {
    width: 27,
    height: 27,
    borderRadius: 13.5,
    marginRight: 5,
    backgroundColor: '#EAEAEA',
  },

  groupImagePlaceholder: {
    width: 82,
    height: 82,
    borderRadius: 12,
    backgroundColor: '#f0f5ff',
    alignItems: 'center',
    justifyContent: 'center',
  }, 

  pinButton: {
    position: 'absolute',
    right: 10,
    top: 8,
  },

  invitesSection: {
    marginHorizontal: 16,
    marginBottom: 8,
  },

  invitesTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#222222',
    marginBottom: 8,
  },

  inviteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f0f5ff',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },

  inviteInfo: {
    flex: 1,
  },

  inviteGroupName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#222222',
  },

  inviteFrom: {
    fontSize: 13,
    color: '#666666',
    marginTop: 2,
  },

  inviteDeclineButton: {
    width: 42,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#fff0f0',
    borderWidth: 1,
    borderColor: '#f5d0d0',
  },

  inviteAcceptButton: {
    height: 40,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#2978d0',
  },

  inviteAcceptText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },

  // Edit Groups button
  editGroupsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
  },

  editGroupsText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#222',
  },

  // Leave Selected Groups button
  leaveSelectedButton: {
    backgroundColor: '#DC2626',
    padding: 16,
    marginHorizontal: 16,
    marginVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },

  leaveSelectedText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },

  // Leave Groups popup background
  leaveModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: 20,
  },

  // Popup container
  leaveModalPanel: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    maxHeight: '80%',
  },

  leaveModalTitle: {
    fontSize: 21,
    fontWeight: 'bold',
    color: '#222',
    marginBottom: 12,
  },

  leaveModalDescription: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
    lineHeight: 21,
  },

  // Admin transfer section
  transferGroupName: {
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 10,
    color: '#222',
  },

  transferMemberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },

  previewHint: {
    fontSize: 12,
    color: '#888',
    textAlign: 'center',
    marginVertical: 12,
  },

  // Popup buttons
  leaveModalButtons: {
    flexDirection: 'row',
    gap: 12,
  },

  cancelLeaveButton: {
    flex: 1,
    padding: 14,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
  },

  cancelLeaveText: {
    fontWeight: '600',
    color: '#555',
  },

  confirmLeaveButton: {
    flex: 1,
    padding: 14,
    borderRadius: 10,
    backgroundColor: '#DC2626',
    alignItems: 'center',
  },

  confirmLeaveText: {
    fontWeight: '600',
    color: '#FFFFFF',
  },


});