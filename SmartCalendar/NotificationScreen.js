import { StyleSheet, Text, View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';

export default function NotificationScreen(){
    return(
        <View style={styles.container}>
            <View style={styles.header}>

                <Text style={styles.title}>
                    Notifications
                </Text>

                <Ionicons name="settings-outline" size={24} color="black"/>

            </View>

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
                            //open nacigate back to homescreen here
                        }}
                >
                    <Text style={styles.backButtonText}>Back to Calendar</Text>
                </Pressable>
            </View>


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
    //alignSelf: 'center',
  },

  backButton: {
    width: 250,
    height: 60,
    backgroundColor: '#3c74cf',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    //alignSelf: 'center'
  },

  backButtonText: {
    fontSize: 20,
    color: 'white',
  },

  detailsContainer: {
    width: 300,
    height: 300,
    // backgroundColor: 'grey',
    alignSelf: 'center',
    margin: 150,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },

  notificationIcon: {
    marginTop: 15,
    //alignSelf: 'center',
    marginBottom: 10,
  },

  details: {
    marginBottom: 20,
  },
});