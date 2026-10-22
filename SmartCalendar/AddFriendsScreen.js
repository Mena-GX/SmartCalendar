import { useState } from "react";
import { View, StyleSheet, Text,TextInput, Pressable, Image, FlatList } from "react-native";
import { Ionicons } from "@expo/vector-icons";

const mockUsers = [
    {
        id: 1,
        name: 'Bodhi',
        username: 'bodhi',
        profilePicture: require('./default_profile_image.png'),
    },
    {
        id: 2,
        name: 'Marcos',
        username: 'marcos',
        profilePicture: require('./default_profile_image.png'),
    },
    {
        id: 3,
        name: 'Mena',
        username: 'mena',
        profilePicture: require('./default_profile_image.png'),
    },
    {
        id: 4,
        name: 'Amber',
        username: 'amber',
        profilePicture: require('./default_profile_image.png'),
    },
    {
        id: 5,
        name: 'Ushnah',
        username: 'ushnah',
        profilePicture: require('./default_profile_image.png'),
    },
    {
        id: 6,
        name: 'Matt',
        username: 'marr',
        profilePicture: require('./default_profile_image.png'),
    },
];

export default function AddFriendsScreen(){
    const [searchUsername, setSearchUsername] = useState('');
    const [friends, setFriends] = useState([]);
    const filteredUsers = searchUsername.trim()
        ? mockUsers.filter((person) =>
            person.username
        .toLowerCase()
        .includes(searchUsername.trim().toLowerCase())
        && !friends.includes(person.id)
        )
        : [];

    const addFriend = (userId) => {
        setFriends((currentFriends) =>
            currentFriends.includes(userId)
                ? currentFriends
                : [...currentFriends, userId]
        );
    };

    const renderUser = ({item}) => (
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
                style={styles.addButton}
                onPress={() => addFriend(item.id)}
                accessibilityRole="button"
                accessibilityLabel={`Add ${item.username} as a friend`}
                hitSlop={8}
            >
                <Ionicons
                    name="person-add-outline"
                    size={23}
                    color='#fff'
                />
            </Pressable>
        </View>
    );

    return (
        <View style={styles.container}>
            <Text style={styles.title}>Add Friends</Text>

            <Text style={styles.subtitle}>
                Find your friends by their username
            </Text>

            <View style={styles.searchContainer}>
                <Ionicons
                    name='search-outline' size={22} color='#888'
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
                keyExtractor={(item) => item.id}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.resultsList}
                ListEmptyComponent={
                    <Text style={styles.emptyText}>
                        {searchUsername.trim()
                            ? 'No users found. Try another username.'
                            : 'Start typing a username to find your friends.'
                        }
                    </Text>
                }
            />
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

    emptyText: {
        fontSize: 15,
        color: '#888',
        textAlign: 'center',
        marginTop: 35,
        paddingHorizontal: 15,
        lineHeight: 22,
    },
})