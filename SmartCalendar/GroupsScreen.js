import { StyleSheet, Text, View, Pressable, FlatList, Image, TouchableOpacity, RefreshControl, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, useCallback } from 'react';
import { useCalendar } from './CalendarContext';


export default function GroupsScreen( {navigation} ){
    const {groups, refreshGroups, toggleFavoriteGroup} = useCalendar();
    const [refreshing, setRefreshing] = useState(false);

    // Pick up groups and members added from other devices when screen is focused (cached if within 30s)
    useEffect(() => {
        return navigation.addListener('focus', () => {
            refreshGroups();
        });
    }, [navigation, refreshGroups]);

    // Manual pull-to-refresh forces fresh data from the server
    const handleRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await refreshGroups({ force: true });
        } finally {
            setRefreshing(false);
        }
    }, [refreshGroups]);

    const sortedGroups = [...groups].sort((a,b) => {
        return Number(Boolean(b.isFavorite)) -
                Number(Boolean(a.isFavorite));
    });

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
  }, 

  pinButton: {
    position: 'absolute',
    right: 10,
    top: 8,
  },
});