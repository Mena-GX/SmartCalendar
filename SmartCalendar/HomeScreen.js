import { StyleSheet, Text, View, Pressable } from 'react-native';
import React, { useState } from 'react';
import { Calendar } from 'react-native-calendars';
import { CalendarBody, CalendarContainer, CalendarHeader} from '@howljs/calendar-kit';

export default function HomeScreen(){
    //month = calendar view
    //day = day view with timeline
    const [calendarView, setCalendarView] = useState('month');
    const [selectedDate, setSelectedDate] = useState(null);

    return(
        <View style={styles.container}>
            <Text style={styles.title}>This is the home screen</Text>

            
        {calendarView === 'month' ? (
            <View style={styles.calendar}>
                <Calendar
                    onDayPress={(day) => {
                        setSelectedDate(day.dateString);
                        setCalendarView('day');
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
            ) : (
                <View style={styles.dayContainer}>
                    <Pressable
                        onPress={() => setCalendarView('month')}
                    >
                        <Text>
                            ← Back
                        </Text>
                    </Pressable>

                    <Text>
                        {selectedDate}
                    </Text>
                    
                    <CalendarContainer 
                        style={styles.dayContainer}
                        numberOfDays={1}
                    >
                        <CalendarHeader />
                        <CalendarBody />
                    </CalendarContainer>

                </View>
            )}
                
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
    marginHorizontal: 5,
    marginTop: 30,
    borderRadius: 15,
    width: '100%',
  },

  dayContainer: {
    flex: 1,
    paddingHorizontal: 5,
    width: '100%',
  },

});