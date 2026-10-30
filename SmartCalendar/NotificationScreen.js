import { StyleSheet, Text, View, Pressable, FlatList } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

export default function NotificationScreen({navigation}){

    //will initially be null, these are for testing purposes ONLY
    const [notifications, setNotifications] = useState([
        {
            id: 1,
            title: "Event Updated",
            message: "Study Group has been moved to 5:30pm",
            time: "10 minutes ago",
        },
        {
            id: 2,
            title: "Group Invitation",
            message: "You've been invited by Mena to join the 'Friend' group",
            time: "1 hour ago",
        },
        {
            id: 3,
            title: "Event Deleted",
            message: "Friend Hangout has been deleted",
            time: "3 hour ago",
        },
    ]);

    const deleteNotifications = (id) => {
        setNotifications((previousNotifications) =>
            previousNotifications.filter(
                (notifications) => notifications.id !== id
            )
        );
    };


    const renderRightActions = (id) => {
        return (
            <Pressable
                style={styles.deleteButton}
                onPress={() => deleteNotifications(id)}
                accessibilityRole='button'
                accessibilityLabel='Delete notification'
            >
                <Ionicons
                    name="trash-outline"
                    size={26}
                    color="white"
                />

                <Text style={styles.deleteButtonText}>Delete</Text>
            </Pressable>
        );
    };

    return(
        <View style={styles.container}>

            <View style={styles.header}>

                <Text style={styles.title}>
                    Notifications
                </Text>

                <Pressable
                    onPress={() => {
                        //open sidebar
                    }}
                >
                    <Ionicons name="settings-outline" size={24} color="black"/>
                </Pressable>
                
            </View>

            {/* if the length of the notifications array is 0 then return the blank UI state*/}
            {notifications.length === 0 ? (
                <View style={styles.detailsContainer}>
                    <Ionicons name="notifications-outline" size={45} color="black" style={styles.notificationIcon}/>

                    <Text style={styles.details}>
                        You're all caught up!
                    </Text>

                    <Text style={styles.details}>
                        You don't have any new notifications right now.
                    </Text>

                    <Pressable 
                    style={styles.backButton}
                    onPress={() => {
                                navigation.navigate('Home');
                            }}
                    >
                        <Text style={styles.backButtonText}>Back to Calendar</Text>
                    </Pressable>
                </View>
            // Else if return the notifications one by one in a card format
            ) : (
                <View style={styles.container}>
                    <FlatList
                        data={notifications}
                        keyExtractor={(item) => item.id.toString()}
                        renderItem={({item}) => (
                            <Swipeable
                                renderRightActions={() =>
                                    renderRightActions(item.id)
                                }
                                overshootRight={false}
                            >
                                <View style={styles.notificationCard}>
                                    <View style={styles.notificationCardHeader}>
                                        <Text 
                                        style={styles.notificationTitle}
                                        numberOfLines={2}
                                        ellipsizeMode='tail'>
                                            {item.title}
                                        </Text>

                                        <Text style={styles.notificationTime}>{item.time}</Text>
                                    </View>

                                    <Text 
                                    style={styles.notificationMessage}
                                    numberOfLines={2}
                                    ellipsizeMode='tail'>
                                        {item.message}
                                    </Text>
                                </View>
                            </Swipeable> 
                        )}
                    />
                </View> 
            )} 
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

  backButton: {
    width: 250,
    height: 60,
    backgroundColor: '#3c74cf',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },

  backButtonText: {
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

  notificationIcon: {
    marginTop: 15,
    marginBottom: 10,
  },

  details: {
    marginBottom: 20,
  },

  notificationCard: {
    width: 330,
    height: 80,
    backgroundColor: 'lightgrey',
    marginBottom: 10,
  },

  notificationCardHeader: {
    height: 45,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  notificationTitle: {
    fontSize: 20,
    padding: 10,
    fontWeight: '600'
  },

  notificationTime: {
    fontSize: 10,
    marginRight: 20,
  },

  notificationMessage: {
    fontSize:12,
    marginLeft: 20,
  },

  deleteButton: {
    width: 90,
    height: 80,
    backgroundColor: '#e53935',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
    borderRadius: 8,
  },

  deleteButtonText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
});