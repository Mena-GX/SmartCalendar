import React, {createContext, useContext, useState} from 'react';

const generateRandomColor = () => {
    return(
        '#' +
        Math.floor(Math.random() * 16777215)
            .toString(16)
            .padStart(6, '0')
    );
};

const CalendarContext = createContext(null);

export function CalendarProvider({children}){
    //temp list to get the UI working
    const [calendars, setCalendars] = useState([
        {
            id: 'personal',
            name: 'Personal',
            color: '#808080',
            type: 'personal',
            groupId: null,
        },
    ]);

    const [groups, setGroups] = useState([]);

    //personal is selected by default
    const [selectedCalendarIds, setSelectedCalendarIds] = useState(['personal']);

    const addCalendar = (calendar) => {
        setCalendars((previous) => {
            if(previous.some((item) => String(item.id) === String(calendar.id))) {
                return previous;
            }

            return [...previous, calendar];
        });

        setSelectedCalendarIds((previous) =>
            previous.includes(calendar.id)
                ? previous
                : [...previous, calendar.id]
        );
    };

    const addGroup = (group) => {
        setGroups((previous) => {
            const exists = previous.some(
                (item) => String(item.id) === String(group.id)
            );

            if (exists) {
                return previous.map((item) =>
                    String(item.id) === String(group.id)
                        ? { ...item, ...group }
                        : item
                );
            }

            return [...previous, group];
        });
    };

    const addGroupCalendar = (group) => {
        if (!group?.id) {
            console.warn('Cannot create a group calendar without a group ID.');
            return;
        }

        const groupId = String(group.id);
        const calendarId = group.calendarId || `group-calendar-${groupId}`;


        const calendarColor =
            group.calendarColor || generateRandomColor();

        const groupCalendar = {
            id: calendarId,
            name: group.name,
            color: calendarColor,
            type: 'group',
            groupId,
        };

        setCalendars((previous) => {
            const alreadyExists = previous.some(
                (calendar) =>
                    String(calendar.id) === String(calendarId) ||
                    String(calendar.groupId) === groupId
            );

            if(alreadyExists){
                return previous.map((calendar) =>
                    String(calendar.groupId) === groupId
                    ? {...calendar, ...groupCalendar}
                    : calendar
                );
            }

            return [...previous, groupCalendar];
        });

        setSelectedCalendarIds((previous) =>
            previous.includes(calendarId)
            ? previous
            : [...previous, calendarId]
        );

        return groupCalendar;
    };

    const toggleCalendar = (calendarId) => {
        setSelectedCalendarIds((previous) =>
            previous.includes(calendarId)
            ? previous.filter((id) => id !== calendarId)
            : [...previous, calendarId]
        );
    };

    const deleteCalendars = (calendarIds) => {
        const idsToDelete = new Set(calendarIds.map(String));

        setCalendars((previous) =>
            previous.filter(
                (calendar) => 
                    !(
                        idsToDelete.has(String(calendar.id)) &&
                        calendar.type === 'personal'
                    )
            )
        );

        setSelectedCalendarIds((previous) =>
            previous.filter((id) => !idsToDelete.has(String(id)))
        );
    };

    return (
        <CalendarContext.Provider
            value={{
                calendars, 
                addCalendar,
                groups,
                addGroup,
                addGroupCalendar, 
                selectedCalendarIds, 
                toggleCalendar,
                deleteCalendars}}
        >
            {children}
        </CalendarContext.Provider>
    );
}

export function useCalendar() {
    const context = useContext(CalendarContext);

    if(!context) {
        throw new Error('useCalendar must be used inside CalendarProvider');
    }

    return context;
}