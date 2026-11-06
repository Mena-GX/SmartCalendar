
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';

import { useAuth } from './AuthContext';
import { apiFetch, fromApiEvent, toApiEvent } from './api';

const EventContext = createContext(null);

// Storage key for events created in guest mode.
const GUEST_EVENTS_KEY = '@SmartCalendar/guest-events';

// Read locally saved guest events.
const readGuestEvents = (storedEvents) => {
  if (!storedEvents) return [];

  const parsedEvents = JSON.parse(storedEvents);

  if (!Array.isArray(parsedEvents)) {
    throw new Error('Stored guest events are invalid.');
  }

  return parsedEvents;
};

export function EventProvider({ children }) {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);

  // Keep guest storage operations in order.
  const guestQueue = useRef(Promise.resolve());

  const userId = user?.id ?? user?.user_id ?? null;

  // Load events when the user account changes.
  useEffect(() => {
    let active = true;

    setEvents([]);

    if (!userId) {
      // Guest mode: load events from local storage.
      const load = guestQueue.current.then(async () => {
        const savedEvents = await AsyncStorage.getItem(
          GUEST_EVENTS_KEY
        );

        if (active) {
          setEvents(readGuestEvents(savedEvents));
        }
      });

      guestQueue.current = load.catch((error) => {
        if (active) {
          console.error(
            'Failed to load guest events:',
            error
          );
        }
      });
    } else {
      // Logged-in mode: use the existing backend.
      apiFetch('/events/')
        .then((data) => {
          if (active) {
            setEvents(data.events.map(fromApiEvent));
          }
        })
        .catch((error) => {
          if (active) {
            console.error(
              'Failed to load events:',
              error.message
            );
          }
        });
    }

    return () => {
      active = false;
    };
  }, [userId]);

  // Re-fetch all events from the backend (or local storage for guests)
  const refreshEvents = useCallback(async () => {
    if (!userId) {
      try {
        const savedEvents = await AsyncStorage.getItem(GUEST_EVENTS_KEY);
        setEvents(readGuestEvents(savedEvents));
      } catch (error) {
        console.error('Failed to load guest events:', error);
      }
      return;
    }

    try {
      const data = await apiFetch('/events/');
      setEvents(data.events.map(fromApiEvent));
    } catch (error) {
      console.error('Failed to refresh events:', error.message);
    }
  }, [userId]);

  // Save changes to guest events locally.
  const updateGuestStorage = (change) => {
    const operation = guestQueue.current.then(async () => {
      const storedEvents = await AsyncStorage.getItem(
        GUEST_EVENTS_KEY
      );

      const previousEvents = readGuestEvents(storedEvents);

      const { nextEvents, result } = change(previousEvents);

      await AsyncStorage.setItem(
        GUEST_EVENTS_KEY,
        JSON.stringify(nextEvents)
      );

      setEvents(nextEvents);

      return result;
    });

    // Keep the queue usable if a save fails.
    guestQueue.current = operation.catch(() => {});

    return operation;
  };

  // Add a new event.
  const addEvent = async (event) => {
    if (!user) {
      // Guest: create and save the event locally.
      return updateGuestStorage((previousEvents) => {
        const newEvent = {
          ...event,
          id: `guest-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 8)}`,
        };

        return {
          nextEvents: [...previousEvents, newEvent],
          result: newEvent,
        };
      });
    }

    // Logged-in user: use the existing backend.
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

  // Update an existing event.
  const updateEvent = async (eventId, updatedDetails) => {
    if (!user) {
      // Guest: update the locally saved event.
      return updateGuestStorage((previousEvents) => {
        let updatedEvent = null;

        const nextEvents = previousEvents.map((event) => {
          if (String(event.id) !== String(eventId)) {
            return event;
          }

          updatedEvent = {
            ...event,
            ...updatedDetails,
            id: event.id,
          };

          return updatedEvent;
        });

        if (!updatedEvent) {
          throw new Error('Guest event not found.');
        }

        return {
          nextEvents,
          result: updatedEvent,
        };
      });
    }

    // Logged-in user: use the existing backend.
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

  // Delete an existing event.
  const deleteEvent = async (eventId) => {
    if (!user) {
      // Guest: remove the event from local storage.
      return updateGuestStorage((previousEvents) => ({
        nextEvents: previousEvents.filter(
          (event) => String(event.id) !== String(eventId)
        ),
        result: undefined,
      }));
    }

    // Logged-in user: use the existing backend.
    await apiFetch(`/events/${eventId}`, {
      method: 'DELETE',
    });

    setEvents((previousEvents) =>
      previousEvents.filter(
        (event) => String(event.id) !== String(eventId)
      )
    );
  };

  // Retrieve events for a selected date.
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
        refreshEvents,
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
