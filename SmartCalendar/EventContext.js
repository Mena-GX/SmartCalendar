
import React, {
  createContext,
  useContext,
  useState,
} from 'react';

const EventContext = createContext(null);

export function EventProvider({ children }) {
  const [events, setEvents] = useState([]);

  // Add a new event
  const addEvent = async (event) => {
    const newEvent = {
      ...event,
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      calendarId: event.calendarId || 'personal',
      groupId: event.groupId || null,
    };

    setEvents((previousEvents) => [
      ...previousEvents,
      newEvent,
    ]);

    return newEvent;
  };

  // Update an existing event
  const updateEvent = async (eventId, updatedDetails) => {
    setEvents((previousEvents) =>
      previousEvents.map((event) =>
        String(event.id) === String(eventId)
          ? {
              ...event,
              ...updatedDetails,
              id: event.id,
            }
          : event
      )
    );

    return {
      ...updatedDetails,
      id: eventId,
    };
  };

  // Delete an existing event
  const deleteEvent = async (eventId) => {
    setEvents((previousEvents) =>
      previousEvents.filter(
        (event) => String(event.id) !== String(eventId)
      )
    );
  };

  // Retrieve events for a selected date
  const getEventsByDate = (date) => {
    return events.filter((event) => event.date === date);
  };

  return (
    <EventContext.Provider
      value={{
        events,
        addEvent,
        updateEvent,
        deleteEvent,
        getEventsByDate,
      }}
    >
      {children}
    </EventContext.Provider>
  );
}

export function useEvents() {
  const context = useContext(EventContext);

  if (!context) {
    throw new Error(
      'useEvents must be used inside EventProvider'
    );
  }

  return context;
}
