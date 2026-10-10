import { StyleSheet, Text, View, Pressable } from 'react-native';
import { useState } from 'react';

export default function CalendarsScreen(){

    const [groups, setGroups] = useState([]);

    return(
            <View style={styles.container}>

                <View style={styles.container}>
                    <Text>Groups</Text>
                </View>

                {groups.length === 0 ? (
                    <View>
                        <Text>
                            You have no groups yet!
                        </Text>

                        <Pressable
                            onPress={() => {
                                //navigate to create group screen
                            }}
                        >
                            <Text>
                                Create a Group!
                            </Text>
                        </Pressable>
                    </View>
                ) : (
                    <View>

                    </View>
                )}
            </View>
        );
}


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    // alignItems: 'center',
    // justifyContent: 'center',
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
});