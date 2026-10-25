import {View, Text, StyleSheet, FlatList, Image, Pressable} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useFriends } from './FriendsContext'

export default function FriendsListScreen({navigation}){
    const {friends} = useFriends();

    const renderFriend= ({item}) => (
        <View style={styles.friendCard}>
            <Image
                source={item.profilePicture}
                style={styles.profilePicture}
            />

            <View style={styles.friendInfo}>
                <Text style={styles.name}>{item.name}</Text>

                <Text style={styles.username}>@{item.username}</Text>
            </View>

            <Ionicons
                name="checkmark-circle"
                size={24}
                color="#2e9d63"
            />
        </View>
    );

    return (
        <View style={styles.container}>
            <Text style={styles.title}>My Friends</Text>

            <Text style={styles.subtitle}>
                {friends.length}{' '}
                {friends.length === 1 ? 'friend' : 'friends'}
            </Text>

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
        alignSelf: 'center',
    },

    subtitle: {
        fontSize: 15,
        color: '#777',
        textAlign: 'center',
        marginTop: 6,
        marginBottom: 22,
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
});