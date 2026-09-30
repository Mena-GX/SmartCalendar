import { StyleSheet, Text, View, Pressable } from 'react-native';
import React from 'react';

import { CalendarBody, CalendarContainer, CalendarHeader} from '@howljs/calendar-kit';

export default function HomeScreen(){
    return(
        <View style={styles.container}>
            <Text style={styles.title}>This is the home screen</Text>

            <View style={styles.calendar}>
                <CalendarContainer>
                    <CalendarHeader />
                    <CalendarBody />
                </CalendarContainer>
            </View>
                
        </View>
    );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    //justifyContent: 'center',
  },

  title: {
    fontSize: 25,
    fontWeight: 'bold',
  },

  calendar: {
    flex: 1,
    width: '100%',
  },

});