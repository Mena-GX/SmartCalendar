import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Calendar } from 'react-native-calendars';

export default function MonthCalendarScreen() {

    const [selectedDate, setSelectedDate] = useState('');

    return (
        <View style={styles.container}>
            <View style={styles.calendarContainer}>
                <Calendar 
                onDayPress={(day) => {
                    setSelectedDate(day.dateString);
                }}

                theme={{
                    backgroundColor: '#ffffff',
                    calendarBackground: '#ffffff',

                    textSectionTitleColor: '#666666',
                    selectedDayBackgroundColor: '#4F46E5',
                    selectedDayTextColor: '#ffffff',

                    todayTextColor: '#4F46E5',

                    dayTextColor: '#222222',
                    textDisabledColor: '#d9d9d9',

                    monthTextColor: '#222222',
                    textMonthFontSize: 25,
                    textMonthFontWeight: 'bold',

                    textDayFontSize: 16,
                    textDayFontWeight: '500',

                    textDayHeaderFontSize: 13,
                    textDayHeaderFontWeight: '600',

                    'stylesheet.calendar.main': {
                        week: {
                            marginTop: 40,
                            marginBottom: 40,
                            flexDirection: 'row',
                            justifyContent: 'space-around',
                        },
                    },
                }}
            />
            </View>
            
        </View>
    );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    paddingTop: 20,
  },

  calendarContainer: {
    marginHorizontal: 15,
    marginTop: 30,
    borderRadius: 15,
    wdith: '100%',
  },

});