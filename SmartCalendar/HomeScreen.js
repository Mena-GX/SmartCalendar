import { StyleSheet, Text, View, Pressable } from 'react-native';
import React, { useMemo, useState } from 'react';
import { Calendar } from 'react-native-calendars';
import { CalendarBody, CalendarContainer, CalendarHeader} from '@howljs/calendar-kit';
import AntDesign from '@expo/vector-icons/AntDesign';

export default function HomeScreen(){
    //month = calendar view
    //day = day view with timeline
    const [calendarView, setCalendarView] = useState('month');

    const [selectedDate, setSelectedDate] = useState(null);

    const [currentMonth, setCurrentMonth] = useState(new Date());

    const formattedDate = new Date(selectedDate + 'T00:00:00');

    const dayOfWeek = formattedDate.toLocaleDateString('en-US', {
        weekday: 'long',
    });

    const fullDate = formattedDate.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
    });

    const monthYear = currentMonth.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
    });

    return(
        <View style={styles.container}>

        {calendarView === 'month' ? (
            <View style={styles.calendar}>

                <View style={styles.customMonthHeader}>
                    <Text style={styles.monthYear}>
                        {monthYear}
                    </Text>

                    <Pressable
                        style={styles.menuButton}
                        onPress={() => {
                            //open sideBar here
                        }}
                    >
                        <AntDesign name="menu" size={24} color="black" style={styles.menuIcon}/>
                    </Pressable>
                </View>

                <Calendar
                    renderHeader={() => null}

                    hideArrows={true}

                    enableSwipeMonths={true}

                    onDayPress={(day) => {
                        setSelectedDate(day.dateString);
                        setCalendarView('day');
                    }}

                    onMonthChange={(month) => {
                        setCurrentMonth(
                            new Date(`${month.year}-${month.month}-01T00:00:00`)
                        );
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

                    //monthTextColor: '#222222',
                    //textMonthFontSize: 25,
                    //textMonthFontWeight: 'bold',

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
                    <View style={styles.customHeader}>
                        <Pressable
                        onPress={() => setCalendarView('month')}
                        style={styles.backButton}
                        >
                            <Text style={styles.backText}>
                                ← Back
                            </Text>
                        </Pressable>

                        <View style={styles.dateContainer}>
                            <Text style={styles.dayOfWeek}>
                                {dayOfWeek}
                            </Text>

                            <Text style={styles.dateText}>
                                {fullDate}
                            </Text>
                        </View>
                    </View>
                    
                    <CalendarContainer 
                        style={styles.dayContainer}
                        numberOfDays={1}
                    >
                        <CalendarBody   
                        />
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
    //alignItems: 'center',
    padding: 10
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
    paddingVertical: 10,
    width: '100%',
  },
  
  backButton: {
    paddingVertical: 5,
  },

  backText: {
    fontSize: 16,
    fontWeight: '600',
  },

  customHeader: {
    paddingHorizontal: 20,
    paddingTop: 15,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },

  dateContainer: {
    marginTop: 10,
  },

  dayOfWeek: {
    fontSize: 14,
    color: '#666',
  },

  dateText: {
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 2,
  },

  customMonthHeader: {
    height: 70,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',

    paddingHorizontal: 15,

    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb'
  },

  monthYear: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#222222',
  },

  menuButton: {
    width: 45,
    height: 45,
    alignItems: 'center',
    justifyContent: 'center',
  },

  menuIcon: {
    fontSize: 28,
    color: '#222222',
  }

});