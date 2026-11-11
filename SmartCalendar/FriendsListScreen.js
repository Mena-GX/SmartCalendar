import {View, Text, StyleSheet, FlatList, Image, Pressable, Alert, ActivityIndicator, Modal} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useFriends } from './FriendsContext'
import { useState, useEffect } from 'react';

const TABS = [
    {id: 'friends', label: 'Friends'},
    {id: 'sent', label: 'Sent'},
    {id: 'pending', label: 'Pending'},
];

export default function FriendsListScreen({navigation}){
    const {friends, sentRequests, pendingRequests, removeFriend, acceptFriendRequest, declineFriendRequest, refreshFriends} = useFriends();

    const [activeTab, setActiveTab] = useState('friends');
    const [isEditing, setIsEditing] = useState(false);
    const [selectedFriends, setSelectedFriends] = useState([]);
    const [processingIds, setProcessingIds] = useState([]);
    const [selectedFriend, setSelectedFriend] = useState(null);

    useEffect(() => {
        const unsubscribe = navigation?.addListener?.('focus', () => {
            refreshFriends?.({force: true});
        });

        return unsubscribe;
    }, [navigation, refreshFriends]);

    const toggleEditMode = () => {
        setIsEditing((current) => !current);
        setSelectedFriends([]);
    };

    const changeTab = (tabId) => {
        setActiveTab(tabId);
        setIsEditing(false);
        setSelectedFriends([]);
    };

    const toggleFriendSelection = (friendId) => {
        setSelectedFriends((currentSelected) =>
            currentSelected.includes(friendId)
                ? currentSelected.filter((id) => id !== friendId)
                : [...currentSelected, friendId]
        );
    };

    const handleRemoveFriends = () => {
        if(selectedFriends.length === 0){
            Alert.alert(
                'No Friends Selected',
                'Select at least one friend to remove',
            );
            return;
        }

        Alert.alert(
            'Remove Friends',
            `Are you sure you want to remove ${
                selectedFriends.length
            } ${selectedFriends.length === 1 ? 'friend' : 'friends'}?`,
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
                            await removeFriend(selectedFriends);
                            setSelectedFriends([]);
                            setIsEditing(false);
                        } catch (error) {
                            Alert.alert(
                                'Unable to Remove Friends',
                                error.message
                            );
                        }
                    },
                },
            ]
        );
    };

    const handleRemoveSelectedFriend = () => {
        if(!selectedFriend) return;

        Alert.alert(
            'Remove Friend',
            `Are you sure you want to remove ${selectedFriend.name} from your friends?`,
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
                            await removeFriend([selectedFriend.id]);
                            setSelectedFriend(null);
                        } catch (error) {
                            Alert.alert(
                                'Unable to Remove Friend', 
                                error.message || 'Something went wrong. Please try again.'
                            );
                        }
                    },
                },
            ]
        );
    };

    const handleRequestAction = async (request, action) => {
        setProcessingIds((current) => [
            ...current,
            request.friendshipId,
        ]);

        try {
            if(action === 'accept'){
                await acceptFriendRequest(request.friendshipId);
            } else {
                await declineFriendRequest(request.friendshipId);
            }
        } catch (error) {  
            Alert.alert(
                'Request Error',
                error.message || 'Something went wrong. Please try again.'
            );
        } finally {
            setProcessingIds((current) => 
                current.filter(
                    (id) => id !== request.friendshipId
                )
            );
        }
    };



    const renderFriend = ({item}) => {
        const isSelected = selectedFriends.includes(item.id);

        return (
            <Pressable 
                style={[
                    styles.friendCard,
                    isEditing &&   
                        isSelected && 
                            styles.selectedFriendCard,
                ]}
                onPress={() => {
                    if(isEditing) {
                        toggleFriendSelection(item.id);
                    } else {
                        setSelectedFriend(item);
                    }
                }}
            >
                <Image
                    source={item.profilePicture}
                    style={styles.profilePicture}
                />

                <View style={styles.friendInfo}>
                    <Text style={styles.name}>{item.name}</Text>

                    <Text style={styles.username}>@{item.username}</Text>
                </View>

                {isEditing ? (
                    <Ionicons
                        name={
                            isSelected
                                ? 'checkmark-circle'
                                : 'ellipse-outline'
                        }
                        size={26}
                        color={isSelected ? '#2978d0' : '#aaa'}
                    />
                ) : (
                    <Ionicons
                        name='checkmark-circle'
                        size={24}
                        color="#2e9d63"
                    />
                )}
            </Pressable>
        );
    };

    const renderSentRequest = ({item}) => (
        <View style={styles.friendCard}>
            <Image
                source={item.profilePicture}
                style={styles.profilePicture}
            />

            <View style={styles.friendInfo}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.username}>
                    @{item.username}
                </Text>
            </View>

            <View style={styles.statusContainer}>
                <Ionicons
                    name="time-outline"
                    size={17}
                    color="#d18a26"
                />
                
                <Text style={styles.pendingStatus}>Pending</Text>
            </View>
        </View>
    );

    const renderPendingRequest = ({item}) => {
        const isProcessing = processingIds.includes(
            item.friendshipId
        );

        return (
            <View style={styles.requestCard}>
                <View style={styles.requestPerson}>
                    <Image
                        source={item.profilePicture}
                        style={styles.profilePicture}
                    />

                    <View style={styles.friendInfo}>
                        <Text style={styles.name}>{item.name}</Text>
                        <Text style={styles.username}>
                            @{item.username}
                        </Text>
                    </View>
                </View>

                {isProcessing ? (
                    <ActivityIndicator
                        color="#2978d0"
                        style={styles.requestLoader}
                    />
                ): (
                    <View style={styles.requestActions}>
                        <Pressable
                            style={styles.declineButton}
                            onPress={() =>
                                handleRequestAction(item, 'decline')
                            }
                        >
                            <Ionicons
                                name="close"
                                size={20}
                                color="#d93636"
                            />
                        </Pressable>

                        <Pressable
                            style={styles.acceptButton}
                            onPress={() =>
                                handleRequestAction(item, 'accept')
                            }
                        >
                            <Ionicons
                                name="checkmark"
                                size={20}
                                color="#fff"
                            />
                            <Text style={styles.acceptButtonText}>
                                Accept
                            </Text>
                        </Pressable>
                    </View>
                )}
            </View>
        );
    };

    const getActiveList = () => {
        switch (activeTab) {
            case 'sent':
                return sentRequests;
            case 'pending':
                return pendingRequests;
            default:
                return friends;
        }
    };

    const activeList = getActiveList();

    const getEmptyState = () => {
        switch (activeTab) {
            case 'sent':
                return {
                    icon: 'paper-plane-outline',
                    title: 'No sent requests',
                    message: 'Friend requests you send will appear here while you wait for a response.',
                };
            
            case 'pending':
                return {
                    icon: 'person-add-outline',
                    title: 'No pending requests',
                    message: 'When someone sends you a friend request, you will see it here.',
                };
            
            default:
                return {
                    icon: 'people-outline',
                    title: 'No friends yet',
                    message: 'Add friends to start connecting and coordinating schedules.',
                };
        }
    };

    const emptyState = getEmptyState();

    const renderActiveItem = (props) => {
        switch (activeTab) {
            case 'sent':
                return renderSentRequest(props);
            case 'pending':
                return renderPendingRequest(props);
            default:
                return renderFriend(props);
        }
    };

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <Pressable
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <Ionicons
                        name="arrow-back"
                        size={26}
                        color="#2978d0"
                    />
                </Pressable>

                <Text style={styles.title}>My Friends</Text>

                {activeTab === 'friends' ? (
                    <Pressable
                        style={styles.editButton}
                        onPress={toggleEditMode}
                        accessibilityRole="button"
                        accessibilityLabel={
                            isEditing
                                ? 'Cancel editing friends'
                                : 'Edit friends'
                        }
                    >
                        <Ionicons
                            name={
                                isEditing
                                    ? 'close'
                                    : 'create-outline'
                            }
                            size={25}
                            color="#2978d0"
                        />
                    </Pressable>
                ) : (
                    <View style={styles.headerSpacer} />
                )}
            </View>

            {/* Tabs */}
            <View style={styles.tabContainer}>
                {TABS.map((tab) => {
                    const isActive = activeTab === tab.id;

                    const count =
                        tab.id === 'friends'
                            ? friends.length
                            : tab.id === 'sent'
                                ? sentRequests.length
                                : pendingRequests.length;

                    return (
                        <Pressable
                            key={tab.id}
                            style={[
                                styles.tab,
                                isActive && styles.activeTab,
                            ]}
                            onPress={() => changeTab(tab.id)}
                        >
                            <Text
                                style={[
                                    styles.tabText,
                                    isActive && styles.activeTabText,
                                ]}
                            >
                                {tab.label}
                            </Text>

                            <View
                                style={[
                                    styles.tabCount,
                                    isActive &&
                                        styles.activeTabCount,
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.tabCountText,
                                        isActive &&
                                            styles.activeTabCountText,
                                    ]}
                                >
                                    {count}
                                </Text>
                            </View>
                        </Pressable>
                    );
                })}
            </View>

            {/* Subtitle */}
            <Text style={styles.subtitle}>
                {activeList.length}{' '}
                {activeTab === 'friends'
                    ? activeList.length === 1
                        ? 'friend'
                        : 'friends'
                    : activeTab === 'sent'
                        ? activeList.length === 1
                            ? 'sent request'
                            : 'sent requests'
                        : activeList.length === 1
                            ? 'pending request'
                            : 'pending requests'}
            </Text>

            {isEditing &&
                activeTab === 'friends' &&
                friends.length > 0 && (
                    <Text style={styles.selectionHint}>
                        Select the friends you want to remove
                    </Text>
                )}

            {/* Active tab list */}
            <FlatList
                data={activeList}
                renderItem={renderActiveItem}
                keyExtractor={(item) =>
                    String(item.friendshipId || item.id)
                }
                contentContainerStyle={[
                    styles.list,
                    activeList.length === 0 && styles.emptyList,
                ]}
                ListEmptyComponent={
                    <View style={styles.emptyState}>
                        <Ionicons
                            name={emptyState.icon}
                            size={50}
                            color="#b5c9df"
                        />

                        <Text style={styles.emptyTitle}>
                            {emptyState.title}
                        </Text>

                        <Text style={styles.emptyText}>
                            {emptyState.message}
                        </Text>

                        {activeTab === 'friends' && (
                            <Pressable
                                style={styles.addFriendsButton}
                                onPress={() =>
                                    navigation.navigate(
                                        'AddFriendsScreen'
                                    )
                                }
                            >
                                <Text
                                    style={styles.addFriendsButtonText}
                                >
                                    Add Friends
                                </Text>
                            </Pressable>
                        )}

                        {activeTab === 'sent' && (
                            <Pressable
                                style={styles.addFriendsButton}
                                onPress={() =>
                                    navigation.navigate(
                                        'AddFriendsScreen'
                                    )
                                }
                            >
                                <Text
                                    style={styles.addFriendsButtonText}
                                >
                                    Find Friends
                                </Text>
                            </Pressable>
                        )}
                    </View>
                }
            />

            {/* Edit actions */}
            {isEditing && friends.length > 0 && (
                <View style={styles.editActions}>
                    <Pressable
                        style={styles.cancelButton}
                        onPress={toggleEditMode}
                    >
                        <Text style={styles.cancelButtonText}>
                            Cancel
                        </Text>
                    </Pressable>

                    <Pressable
                        style={[
                            styles.removeButton,
                            selectedFriends.length === 0 &&
                                styles.removeButtonDisabled,
                        ]}
                        onPress={handleRemoveFriends}
                    >
                        <Ionicons
                            name="trash-outline"
                            size={18}
                            color="#fff"
                        />

                        <Text style={styles.removeButtonText}>
                            Remove ({selectedFriends.length})
                        </Text>
                    </Pressable>
                </View>
            )}

            <Modal
                visible={selectedFriend !== null}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setSelectedFriend(null)}
            >
                <Pressable
                    style={styles.modalOverlay}
                    onPress={() => setSelectedFriend(null)}
                >
                    <View
                        style={styles.friendModal}
                        onStartShouldSetResponder={() => true}
                    >
                        <Pressable
                            style={styles.modalCloseButton}
                            onPress={() => setSelectedFriend(null)}
                        >
                            <Ionicons
                                name="close"
                                size={24}
                                color="#777"
                            />
                        </Pressable>

                        {selectedFriend && (
                            <>
                                <Image
                                    source={selectedFriend.profilePicture}
                                    style={styles.modalProfilePicture}
                                />

                                <Text style={styles.modalFriendName}>
                                    {selectedFriend.name}
                                </Text>

                                <Text style={styles.modalUsername}>
                                    @{selectedFriend.username}
                                </Text>

                                <Pressable
                                    style={styles.modalRemoveButton}
                                    onPress={handleRemoveSelectedFriend}
                                >
                                    <Ionicons
                                        name="person-remove-outline"
                                        size={18}
                                        color="#fff"
                                    />

                                    <Text style={styles.modalRemoveButtonText}>
                                        Remove Friend
                                    </Text>
                                </Pressable>
                            </>
                        )}
                    </View>
                </Pressable>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
        padding: 20,
    },

    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 10,
    },

    headerSpacer: {
        width: 40,
    },

    title: {
        fontSize: 30,
        fontWeight: 'bold',
        marginTop: 10,
        alignSelf: 'center',
    },

    editButton: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },

    tabContainer: {
        flexDirection: 'row',
        backgroundColor: '#f1f4f8',
        borderRadius: 12,
        padding: 4,
        marginTop: 22,
        marginBottom: 12,
    },

    tab: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 11,
        borderRadius: 9,
        gap: 5,
    },

    activeTab: {
        backgroundColor: '#2978d0',
    },

    tabText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#777',
    },

    activeTabText: {
        color: '#fff',
    },

    tabCount: {
        minWidth: 19,
        height: 19,
        borderRadius: 10,
        backgroundColor: '#e1e5eb',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 4,
    },

    activeTabCount: {
        backgroundColor: 'rgba(255,255,255,0.25)',
    },

    tabCountText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#666',
    },

    activeTabCountText: {
        color: '#fff',
    },

    subtitle: {
        fontSize: 15,
        color: '#777',
        textAlign: 'center',
        marginTop: 6,
        marginBottom: 18,
    },

    selectionHint: {
        fontSize: 14,
        color: '#777',
        textAlign: 'center',
        marginBottom: 14,
    },

    list: {
        paddingBottom: 20,
    },

    emptyList: {
        flexGrow: 1,
    },

    friendCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 12,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#e5e5e5',
    },

    selectedFriendCard: {
        backgroundColor: '#f0f6ff',
        borderColor: '#2978d0',
    },

    profilePicture: {
        width: 55,
        height: 55,
        borderRadius: 28,
        marginRight: 12,
    },

    friendInfo: {
        flex: 1,
    },

    name: {
        fontSize: 17,
        fontWeight: '600',
        color: '#222',
        marginBottom: 4,
    },

    username: {
        fontSize: 14,
        color: '#777',
    },

    statusContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 9,
        paddingVertical: 7,
        backgroundColor: '#fff8eb',
        borderRadius: 9,
    },

    pendingStatus: {
        fontSize: 12,
        color: '#b7791f',
        fontWeight: '600',
    },

    requestCard: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 12,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#e5e5e5',
    },

    requestPerson: {
        flexDirection: 'row',
        alignItems: 'center',
    },

    requestActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 10,
        marginTop: 12,
    },

    declineButton: {
        width: 42,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 10,
        backgroundColor: '#fff0f0',
        borderWidth: 1,
        borderColor: '#f5d0d0',
    },

    acceptButton: {
        height: 40,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        borderRadius: 10,
        backgroundColor: '#2978d0',
    },

    acceptButtonText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
    },

    requestLoader: {
        marginTop: 15,
        alignSelf: 'flex-end',
    },

    emptyState: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 25,
        marginBottom: 126,
    },

    emptyTitle: {
        fontSize: 21,
        fontWeight: '600',
        color: '#333',
        marginTop: 15,
        marginBottom: 8,
    },

    emptyText: {
        fontSize: 15,
        lineHeight: 22,
        color: '#888',
        textAlign: 'center',
    },

    addFriendsButton: {
        height: 50,
        width: 150,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#2978d0',
        borderRadius: 16,
        marginTop: 16,
    },

    addFriendsButtonText: {
        color: 'white',
        fontWeight: '600',
    },

    editActions: {
        flexDirection: 'row',
        gap: 12,
        paddingTop: 12,
        paddingBottom: 8,
        borderTopWidth: 1,
        borderTopColor: '#eee',
    },

    cancelButton: {
        flex: 1,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f1f1f1',
        borderRadius: 12,
    },

    cancelButtonText: {
        color: '#333',
        fontSize: 15,
        fontWeight: '600',
    },

    removeButton: {
        flex: 1,
        height: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#d93636',
        borderRadius: 12,
    },

    removeButtonDisabled: {
        backgroundColor: '#c5c5c5',
    },

    removeButtonText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '600',
    },

    backButton: {
        width: 40,
        height: 40, 
        alignItems: 'center',
        justifyContent: 'center',
    },

    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,.45)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 30,
    },

    friendModal: {
        width: '100%',
        maxWidth: 350,
        backgroundColor: '#fff',
        borderRadius: 20,
        padding: 25,
        alignItems: 'center',
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.2,
        shadowRadius: 8,
    },

    modalCloseButton: {
        alignSelf: 'flex-end',
        padding: 4,
        marginBottom: 5,
    },

    modalProfilePicture: {
        width: 100,
        height: 100,
        borderRadius: 50,
        marginBottom: 15,
    },

    modalFriendName: {
        fontSize: 22,
        fontWeight: 'bold',
        color: '#222',
        marginBottom: 5,
        textAlign: 'center',
    },

    modalUsername: {
        fontSize: 15,
        color: "#888",
        marginBottom: 25,
    },

    modalRemoveButton: {
        width: '100%',
        height: 48,
        backgroundColor: '#d93636',
        borderRadius: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },

    modalRemoveButtonText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '600',
    },
});