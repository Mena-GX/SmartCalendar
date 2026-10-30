import {View, Text, StyleSheet, FlatList, Image, Pressable, Alert} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useFriends } from './FriendsContext'
import { useState, useEffect } from 'react';

export default function FriendsListScreen({navigation}){
    const {friends, removeFriend, refreshFriends} = useFriends();

    const [isEditing, setIsEditing] = useState(false);
    const [selectedFriends, setSelectedFriends] = useState([]);

    useEffect(() => {
        return navigation?.addListener?.('focus', () => {
            refreshFriends?.();
        });
    }, [navigation, refreshFriends]);

    const toggleEditMode = () => {
        setIsEditing((current) => !current);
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
                    onPress: () => {
                        removeFriend(selectedFriends);
                        setSelectedFriends([]);
                        setIsEditing(false);
                    },
                },
            ]
        );
    };

    const renderFriend= ({item}) => {
        const isSelected = selectedFriends.includes(item.id);

        return (
            <Pressable style={[
                styles.friendCard,
                isEditing && isSelected && styles.selectedFriendCard,
                ]}
                onPress={() => {
                    if(isEditing) {
                        toggleFriendSelection(item.id);
                    }
                }}
                disabled={!isEditing}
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

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <View style={styles.headerSpacer}/>

                <Text style={styles.title}>My Friends</Text>

                <Pressable
                    style={styles.editButton}
                    onPress={toggleEditMode}
                    accessibilityRole='button'
                    accessibilityLabel={
                        isEditing ? 'Cancel editing friends' : 'Edit friends'
                    }
                >
                    <Ionicons 
                        name={isEditing ? 'close' : 'create-outline'}
                        size={25}
                        color='#2978d0'
                    />
                </Pressable>
            </View>
            

            <Text style={styles.subtitle}>
                {friends.length}{' '}
                {friends.length === 1 ? 'friend' : 'friends'}
            </Text>

            {isEditing && friends.length > 0 && (
                <Text style={styles.selectionHint}>
                    Select the friends you want to remove
                </Text>
            )}

            <FlatList
                data={friends}
                renderItem={renderFriend}
                keyExtractor={(item) => String(item.id)}
                contentContainerStyle={[
                    styles.list,
                    friends.length === 0 && styles.emptyList,
                ]}
                ListEmptyComponent={
                    <View style={styles.emptyState}>
                        <Ionicons
                            name="people-outline"
                            size={50}
                            color="#b5c9df"
                        />

                        <Text style={styles.emptyTitle}>
                            No friends yet
                        </Text>

                        <Text style={styles.emptyText}>
                            Add friends to start connecting and coordinating your schedules.
                        </Text>

                        <Pressable 
                            style={styles.addFriendsButton}
                            onPress={() =>
                                navigation.navigate('AddFriendsScreen')
                            }
                        >
                            <Text style={styles.addFriendsButtonText}>Add Friends</Text>
                        </Pressable>
                    </View>
                }
            />

            {isEditing && friends.length > 0 && (
                <View style={styles.editActions}>
                    <Pressable
                        style={styles.cancelButton}
                        onPress={toggleEditMode}
                    >
                        <Text style={styles.cancelButtonText}>Cancel</Text>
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

    subtitle: {
        fontSize: 15,
        color: '#777',
        textAlign: 'center',
        marginTop: 6,
        marginBottom: 22,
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
        borderColor: '#2978d0'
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
        backgroundColor:"#d93636",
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
});