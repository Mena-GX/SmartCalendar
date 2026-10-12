import { StyleSheet, Text, View, Pressable, FlatList, Image } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { FlatList } from 'react-native-gesture-handler';

export default function CalendarsScreen(){

    const [groups, setGroups] = useState([
        {
            id: 1,
            owner_id: 123456, //would be a uuid
            description: 'A group for the friend group',
            name: 'Friend Group', //string
            created_at: '2026-10-12T18:30:45Z', //needs to be a timestamp not a date
            image: 'xx',
        }
    ]);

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
                                //navigate to create group screen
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
                            keyExtractor={(item) => item.id}
                            renderItem={({item}) => (
                                <View style={styles.groupCard}>

                                    <Image/>

                                    

                                </View>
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
});