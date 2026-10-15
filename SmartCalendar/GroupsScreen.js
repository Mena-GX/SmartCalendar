import { StyleSheet, Text, View, Pressable, FlatList, Image, TouchableOpacity } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, useEffect } from 'react';
import GroupCalendarScreen from './GroupCalendarScreen';


export default function GroupsScreen( {navigation, route} ){

    const [groups, setGroups] = useState([
        {
            id: 1,
            owner_id: 123456, //would be a uuid
            description: 'A group for the friend group',
            name: 'Friend Group', //string
            created_at: '2026-10-12T18:30:45Z', //needs to be a timestamp not a date
            image: 'https://example.com/study-group.jpg',
            members: [
                {
                    id: '101',
                    avatar: 'https://example.com/member1.jpg',
                },
                {
                    id: '102',
                    avatar: 'https://example.com/member2.jpg',
                },
                {
                    id: '103',
                    avatar: 'https://example.com/member3.jpg',
                },
                ],

        },

        {
            id: 2,
            owner_id: 78910, //would be a uuid
            description: 'Study group for physics',
            name: 'Study Group', //string
            created_at: '2026-10-13T18:30:45Z', //needs to be a timestamp not a date
            image: 'https://example.com/study-group.jpg',
            members: [
                {
                    id: '201',
                    avatar: 'https://example.com/member1.jpg',
                },
                {
                    id: '202',
                    avatar: 'https://example.com/member2.jpg',
                },
                {
                    id: '203',
                    avatar: 'https://example.com/member3.jpg',
                },
                ],

        },
    ]);

    useEffect(() => {
        const newGroup = route.params?.newGroup;

        if(!newGroup) return;

        setGroups((currentGroups) => {

            if(
                currentGroups.some(
                    (group) => String(group.id) === String(newGroup.id)
                )
            ) {
                return currentGroups;
            }

            return [...currentGroups, newGroup]
        });

        navigation.setParams({newGroup: undefined});
    }, [route.params?.newGroup, navigation]);

    return(
            <View style={styles.container}>

                <View style={styles.header}>
                    <Text style={styles.title}>Groups</Text>

                    <Pressable
                        onPress={() => {
                            //open sidebar
                        }}
                    >
                        <Ionicons name="settings-outline" size={24} color="black"/>
                    </Pressable>
                </View>

                

                {groups.length === 0 ? (
                    <View style={styles.detailsContainer}>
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
                    </View>
                ) : (
                    <View>
                        <FlatList
                            data={groups}
                            keyExtractor={(item) => String(item.id)}
                            renderItem={({item}) => (
                                <TouchableOpacity 
                                    style={styles.groupCard}
                                    onPress={() => {
                                        navigation.navigate('GroupCalendar', {
                                            groupId: item.id,
                                            groupName: item.name,
                                        });
                                    }}
                                    activeOpacity={0.7}
                                >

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

                                        {/* Member profile photos */}
                                        <View style={styles.membersContainer}>
                                        {item.members.slice(0, 5).map((member) => (
                                            <Image
                                            key={member.id}
                                            source={{ uri: member.avatar }}
                                            style={styles.memberAvatar}
                                            />
                                        ))}
                                        </View>
                                    </View>

                                    {/* Navigation arrow */}
                                    <Ionicons
                                        name="chevron-forward"
                                        size={24}
                                        color="#333333"
                                    />

                                </TouchableOpacity>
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
  }
});