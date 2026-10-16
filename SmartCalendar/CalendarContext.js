import React, {createContext, useContext, useState} from 'react';

const CalendarContext = createContext();

export function CalendarProvider({children}){
    //temp list to get the UI working
    const [calendars, setCalendars] = useState([
        {
            id: 'personal',
            name: 'Personal',
            color: '#808080',
        },
    ]);

    //personal is selected by default
    const [selectedCalendarIds, setSelectedCalendarIds] = useState(['personal']);

    const addCalendar = (calendar) => {
        setCalendars((previous) => [...previous, calendar]);

        setSelectedCalendarIds((previous) => [
            ...previous,
            calendar.id,
        ]);
    };

    const toggleCalendar = (calendarId) => {
        setSelectedCalendarIds((previous) =>
            previous.includes(calendarId) ? previous.filter((id) => id !== calendarId) : [...previous, calendarId]
        );
    };

    return (
        <CalendarContext.Provider
            value={{calendars, addCalendar, selectedCalendarIds, toggleCalendar}}
        >
            {children}
        </CalendarContext.Provider>
    );
}

export function useCalendar() {
    return useContext(CalendarContext);
}