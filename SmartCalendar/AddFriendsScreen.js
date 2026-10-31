import { useState } from "react";
import { View, StyleSheet, Text, TextInput, Pressable, Image, FlatList } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFriends } from "./FriendsContext";
import { useAuth } from "./AuthContext";
import { useUserSearch } from "./UserSearch";

const defaultProfilePicture = require('./default_profile_image.png');

export default function AddFriendsScreen(){
    const [searchUsername, setSearchUsername] = useState('');
    const { friends, addFriend, sentRequestIds } = useFriends();
    const [showConfirmation, setShowConfirmation] = useState(false);
    const [confirmationMessage, setConfirmationMessage] = useState("");

    const { user } = useAuth();
    const { results, loading, error } = useUserSearch(searchUsername);

    //show all matching users, even those already friended
    const filteredUsers = results.map((person) => ({
        ...person,
        profilePicture: person.avatar_url
            ? { uri: person.avatar_url }
            : defaultProfilePicture,
    }));

    const handleAddFriend = async (person) => {
        const alreadyFriends =
            friends.some((friend) => String(friend.id) === String(person.id)) ||
            sentRequestIds?.includes?.(String(person.id));

        if(alreadyFriends){
            return;
        }

        try {
            const res = await addFriend(person);
            const msg = res?.status === 'accepted'
                ? `${person.name} added as a friend!`
                : `Friend request sent to ${person.name}!`;
            setConfirmationMessage(msg);
            setShowConfirmation(true);
        } catch (error) {
            setConfirmationMessage('Could not send friend request.');
            setShowConfirmation(true);
        }

        setTimeout(() => {
            setShowConfirmation(false);
        }, 2000);
    };

    const renderUser = ({ item }) => {
        const isAdded =
            friends.some((friend) => String(friend.id) === String(item.id)) ||
            sentRequestIds?.includes?.(String(item.id));

        return (
            <View style={styles.userCard}>
                <Image
                    source={item.profilePicture}
                    style={styles.profilePicture}
                />

                <View style={styles.userInfo}>
                    <Text style={styles.name}>{item.name}</Text>
                    <Text style={styles.username}>@{item.username}</Text>
                </View>

                <Pressable
                    style={[
                        styles.addButton,
                        isAdded && styles.addedButton,
                    ]}
                    onPress={() => handleAddFriend(item)}
                    disabled={isAdded}
                    accessibilityRole="button"
                    accessibilityLabel={isAdded ? `${item.username} already added` : `Add ${item.username} as a friend`}
                    accessobilityState={{ disabled: isAdded }}
                    hitSlop={8}
                >
                    <Ionicons
                        name={
                            isAdded ? 'checkmark' : 'person-add-outline'
                        }
                        size={23}
                        color='#fff'
                    />
                </Pressable>
            </View>
        ); 
    };
    
    return (
        <View style={styles.container}>
            <Text style={styles.title}>Add Friends</Text>

            <Text style={styles.subtitle}>
                Find your friends by their username
            </Text>

            <View style={styles.searchContainer}>
                <Ionicons
                    name='search-outline'
                    size={22}
                    color='#888'
                />

                <TextInput
                    style={styles.searchInput}
                    placeholder="Search username..."
                    placeholderTextColor="999"
                    value={searchUsername}
                    onChangeText={setSearchUsername}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="search"
                />

                {searchUsername.length > 0 && (
                    <Pressable
                        onPress={() => setSearchUsername('')}
                        hitSlop={8}
                        accessibilityLabel="Clear search"
                    >
                        <Ionicons
                            name="close-circle"
                            size={21}
                            color="#888"
                        />
                    </Pressable>
                )}
            </View>

            <FlatList
                data={filteredUsers}
                renderItem={renderUser}
                keyExtractor={(item) => String(item.id)}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.resultsList}
                ListEmptyComponent={
                    <Text style={styles.emptyText}>
                        {!user
                            ? 'Log in to search for friends.'
                            : error
                            ? error
                            : loading
                            ? 'Searching...'
                            : searchUsername.trim()
                            ? 'No users found. Try another username.'
                            : 'Start typing a username to find your friends.'
                        }
                    </Text>
                }
            />

            {showConfirmation && (
                <View
                    style={styles.toast}
                    accessibilityRole="alert"
                    accessibilityLiveRegion="polite"
                >
                    <Ionicons
                        name='checkmark-circle'
                        size={23}
                        color="#fff"
                    />
                    <Text style={styles.toastText}>
                        {confirmationMessage}
                    </Text>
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

    title: {
        fontSize: 30,
        fontWeight: 'bold',
        marginTop: 10,
        marginBottom: 5,
        alignSelf: 'center'
    },

    subtitle: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'center',
        //backgroundColor: '#f2f3f5',
        borderRadius: 12,
        paddingHorizontal: 15,
        // height: 52,
        marginBottom: 20,
    },

    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f2f3f5',
        borderRadius: 12,
        paddingHorizontal: 15,
        height: 52,
        marginBottom: 20
    },

    searchInput: {
        flex: 1,
        fontSize: 16,
        marginLeft: 10,
        color: '#222',
        paddingVertical: 10,
    },

    resultsList: {
        paddingBottom: 20,
        flexGrow: 1
    },

    userCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 12,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#e5e5e5',
    },

    profilePicture: {
        width: 55,
        height: 55,
        borderRadius: 28,
        marginRight: 12,
    },

    userInfo: {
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

    addButton: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: '#2878d0',
        alignItems: 'center',
        justifyContent: 'center',
    },

    addedButton: {
        backgroundColor: '#2e9d63',
    },

    emptyText: {
        fontSize: 15,
        color: '#888',
        textAlign: 'center',
        marginTop: 35,
        paddingHorizontal: 15,
        lineHeight: 22,
    },

    toast: {
        position: 'absolute',
        top: 30,
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#2e9d63',
        paddingVertical: 13,
        paddingHorizontal: 20,
        borderRadius: 14,
        elevation: 5,
        shadowColor: '#000',
        shadowOffset: {width: 0, height: 3},
        shadowOpacity: .2,
        shadowRadius: 5,
    },

    toastText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '600',
        marginLeft: 9,
    },
});