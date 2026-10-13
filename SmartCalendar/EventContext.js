
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import { apiFetch, fromApiEvent, toApiEvent } from './api';

const EventContext = createContext(null);

export function EventProvider({ children }) {
  const [events, setEvents] = useState([]);

  // Load the signed-in user's events
  useEffect(() => {
    apiFetch('/events/')
      .then((data) => setEvents(data.events.map(fromApiEvent)))
      .catch((error) =>
        console.error('Failed to load events:', error.message)
      );
  }, []);

  // Add a new event
  const addEvent = async (event) => {
    const data = await apiFetch('/events/', {
      method: 'POST',
      body: toApiEvent(event),
    });
    const newEvent = fromApiEvent(data.event);

    setEvents((previousEvents) => [
      ...previousEvents,
      newEvent,
    ]);

    return newEvent;
  };

  // Update an existing event
  const updateEvent = async (eventId, updatedDetails) => {
    const data = await apiFetch(`/events/${eventId}`, {
      method: 'PUT',
      body: toApiEvent(updatedDetails),
    });
    const updatedEvent = fromApiEvent(data.event);

    setEvents((previousEvents) =>
      previousEvents.map((event) =>
        String(event.id) === String(eventId)
          ? updatedEvent
          : event
      )
    );

    return updatedEvent;
  };

  // Delete an existing event
  const deleteEvent = async (eventId) => {
    await apiFetch(`/events/${eventId}`, { method: 'DELETE' });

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
