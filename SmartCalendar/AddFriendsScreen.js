import { useState, useEffect } from "react";
import { View, StyleSheet, Text, TextInput, Pressable, Image, FlatList, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFriends } from "./FriendsContext";
import { useAuth } from "./AuthContext";
import { useUserSearch } from "./UserSearch";
import { inviteUserByEmailApi } from "./api";

const defaultProfilePicture = require('./default_profile_image.png');

export default function AddFriendsScreen({navigation}){
    const [searchUsername, setSearchUsername] = useState('');
    const { friends, addFriend, sentRequestIds } = useFriends();
    const [showConfirmation, setShowConfirmation] = useState(false);
    const [confirmationMessage, setConfirmationMessage] = useState("");
    const [showInvitePrompt, setShowInvitePrompt] = useState(false);
    const [inviteEmail, setInviteEmail] = useState('');
    const [emailError, setEmailError] = useState('');

    const { user } = useAuth();
    const { results, loading, error } = useUserSearch(searchUsername);

    useEffect(() => {
        const query = searchUsername.trim();

        if(
            !query ||
            loading ||
            error ||
            results.length > 0
        ){
            setShowInvitePrompt(false);
            return;
        }

        const timer = setTimeout(() => {
            setShowInvitePrompt(true);
        }, 2000);

        return () => clearTimeout(timer);
    }, [searchUsername, results, loading, error]);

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

    const handleIniteByEmail = async () => {
        const email = inviteEmail.trim();

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if(!email){
            setEmailError('Please enter an email address.');
            return;
        }

        if(!emailRegex.test(email)){
            setEmailError('Please enter a valid email address.');
            return;
        }

        try {
            await inviteUserByEmailApi(email);
            setShowInvitePrompt(false);
            setInviteEmail('');
            setEmailError('');
            setConfirmationMessage(`Invite sent to ${email}!`);
            setShowConfirmation(true);
            setTimeout(() => {
                setShowConfirmation(false);
            }, 2500);
        } catch (error) {
            setEmailError(error.message || 'Could not send invitation.');
        }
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
            <Pressable
                style={styles.backButton}
                onPress={() => navigation.goBack()}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                hitSlop={10}
            >
                <Ionicons
                    name="arrow-back"
                    size={26}
                    color="#222"
                />
            </Pressable>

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

            {showInvitePrompt && (
                <View style={styles.popupOverlay}>
                    <View style={styles.invitePopup}>
                        <Pressable
                            style={styles.closePopup}
                            onPress={() => setShowInvitePrompt(false)}
                            hitSlop={10}
                        >
                            <Ionicons
                                name="close"
                                size={23}
                                color="#888"
                            />
                        </Pressable>

                        <View style={styles.inviteIcon}>
                            <Ionicons
                                name="mail-outline"
                                size={30}
                                color="#2878d0"
                            />
                        </View>

                        <Text style={styles.popupTitle}>
                            Can't find your friend?
                        </Text>

                        <Text style={styles.popupDescription}>
                            They might not have a SmartCalendar account yet.
                            Would you like to invite them by email?
                        </Text>

                        <TextInput
                            style={[
                                styles.emailInput,
                                emailError && styles.emailInputError
                            ]}
                            placeholder="Enter email address..."
                            placeholderTextColor="#999"
                            value={inviteEmail}
                            onChangeText={(text) => {
                                setInviteEmail(text);
                                setEmailError('')
                            }}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                        />

                        {emailError ? (
                            <Text style={styles.emailErrorText}>
                                {emailError}
                            </Text>
                        ): null}

                        <Pressable
                            style={styles.inviteButton}
                            onPress={handleIniteByEmail}
                        >
                            <Ionicons
                                name="mail"
                                size={18}
                                color="#fff"
                            />

                            <Text style={styles.inviteButtonText}>
                                Send Invite
                            </Text>
                        </Pressable>

                        <Pressable
                            onPress={() => setShowInvitePrompt(false)}
                            style={styles.cancelButton}
                        >
                            <Text style={styles.cancelButtonText}>
                                Maybe Later
                            </Text>
                        </Pressable>
                    </View>
                </View>
            )}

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

    // Email invitation popup
    popupOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 25,
        zIndex: 10,
    },

    invitePopup: {
        width: '100%',
        backgroundColor: '#fff',
        borderRadius: 20,
        padding: 25,
        alignItems: 'center',
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 4
        },
        shadowOpacity: 0.2,
        shadowRadius: 8,
    },

    closePopup: {
        position: 'absolute',
        top: 15,
        right: 15,
        padding: 3,
    },

    inviteIcon: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#eaf3ff',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 15,
        marginTop: 5,
    },

    popupTitle: {
        fontSize: 21,
        fontWeight: 'bold',
        color: '#222',
        textAlign: 'center',
        marginBottom: 10,
    },

    popupDescription: {
        fontSize: 14,
        color: '#777',
        textAlign: 'center',
        lineHeight: 21,
        marginBottom: 20,
    },

    emailInput: {
        width: '100%',
        height: 48,
        backgroundColor: '#f2f3f5',
        borderRadius: 10,
        paddingHorizontal: 14,
        fontSize: 15,
        color: '#222',
        borderWidth: 1,
        borderColor: '#e5e5e5',
    },

    emailInputError: {
        borderColor: '#e05252',
    },

    emailErrorText: {
        color: '#e05252',
        fontSize: 12,
        alignSelf: 'flex-start',
        marginTop: 6,
    },

    inviteButton: {
        width: '100%',
        height: 48,
        backgroundColor: '#2878d0',
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 18,
        gap: 9,
    },

    inviteButtonText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '600',
    },

    cancelButton: {
        marginTop: 15,
        padding: 5,
    },

    cancelButtonText: {
        color: '#888',
        fontSize: 14,
        fontWeight: '500',
    },

    backButton: {
        position: 'absolute',
        top: 25,
        left: 20,
        zIndex: 5,
        padding: 5,
    },
});