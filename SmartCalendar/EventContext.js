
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

const generateRecurringDates = (startDate, settings) => {
  const {
    repeatMode,
    repeatInterval,
    repeatUnit,
    repeatDays,
    monthlyRepeatMode,
    repeatEnds,
    repeatEndDate,
    repeatCount,
  } = settings;

  const MAX_EVENTS = 52;
  const start = new Date(`${startDate}T00:00:00Z`);

  if (Number.isNaN(start.getTime())) {
    throw new Error('Invalid event start date.');
  }

  const interval = repeatMode === 'custom'
    ? Number(repeatInterval)
    : 1;

  if (!Number.isInteger(interval) || interval < 1) {
    throw new Error('Invalid repeat interval.');
  }

  const mode = repeatMode === 'custom'
    ? repeatUnit
    : repeatMode;

  const startDay = start.getUTCDay();
  const startMonthDate = start.getUTCDate();

  const days = [];
  const dayMs = 24 * 60 * 60 * 1000;

  const maxCount =
    repeatMode === 'custom' && repeatEnds === 'after'
      ? Math.min(Number(repeatCount), MAX_EVENTS)
      : MAX_EVENTS;

  if (!Number.isInteger(maxCount) || maxCount < 1) {
    throw new Error('Invalid occurrence count.');
  }

  const until =
    repeatMode === 'custom' && repeatEnds === 'on'
      ? repeatEndDate
      : null;

  // Stop scanning after 60 years at most.
  const maximumDays = 366 * 60;

  for (let offset = 0; offset < maximumDays; offset++) {
    const current = new Date(start.getTime() + offset * dayMs);
    const currentDate = current.toISOString().slice(0, 10);

    if (until && currentDate > until) break;

    const weekday = current.getUTCDay();
    const dayOfMonth = current.getUTCDate();

    const monthsApart =
      (current.getUTCFullYear() - start.getUTCFullYear()) * 12 +
      (current.getUTCMonth() - start.getUTCMonth());

    // Count weeks starting on Sunday.
    const weeksApart = Math.floor(
      (offset + startDay) / 7
    );

    const yearsApart =
      current.getUTCFullYear() - start.getUTCFullYear();

    let matches = false;

    if (mode === 'daily' || mode === 'day') {
      matches = offset % interval === 0;
    } else if (mode === 'weekdays') {
      matches = weekday >= 1 && weekday <= 5;
    } else if (mode === 'weekly') {
      matches = weekday === startDay;
    } else if (mode === 'week') {
      matches =
        weeksApart % interval === 0 &&
        repeatDays.includes(weekday);
    } else if (mode === 'monthly' || mode === 'month') {
      matches =
        monthsApart % interval === 0 &&
        dayOfMonth === startMonthDate;

      if (
        mode === 'month' &&
        monthlyRepeatMode === 'weekday'
      ) {
        const nth = Math.ceil(startMonthDate / 7);

        const isLast =
          startMonthDate + 7 >
          new Date(Date.UTC(
            start.getUTCFullYear(),
            start.getUTCMonth() + 1,
            0
          )).getUTCDate();

        matches =
          monthsApart % interval === 0 &&
          weekday === startDay &&
          (isLast
            ? current.getUTCDate() + 7 >
              new Date(Date.UTC(
                current.getUTCFullYear(),
                current.getUTCMonth() + 1,
                0
              )).getUTCDate()
            : Math.ceil(dayOfMonth / 7) === nth);
      }
    } else if (mode === 'yearly' || mode === 'year') {
      matches =
        yearsApart % interval === 0 &&
        current.getUTCMonth() === start.getUTCMonth() &&
        dayOfMonth === startMonthDate;
    }

    if (matches) {
      days.push(currentDate);
    }

    if (days.length >= maxCount) break;
  }

  if (days.length === 0) {
    throw new Error('No recurring dates were generated.');
  }

  return days;
};

// Storage key for events created in guest mode.
const GUEST_EVENTS_KEY = '@SmartCalendar/guest-events';
const STALE_TIME_MS = 30000; // 30 seconds cache/cooldown for event fetches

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

  // Track fetch timestamps and in-flight requests to deduplicate and throttle
  const lastEventsFetchedAtRef = useRef(0);
  const inFlightEventsPromiseRef = useRef(null);

  // Re-fetch all events from the backend (or local storage for guests)
  const refreshEvents = useCallback(async (options) => {
    if (!userId) {
      try {
        const savedEvents = await AsyncStorage.getItem(GUEST_EVENTS_KEY);
        setEvents(readGuestEvents(savedEvents));
      } catch (error) {
        console.error('Failed to load guest events:', error);
      }
      return;
    }

    const force = options?.force === true;
    const now = Date.now();
    if (!force && now - lastEventsFetchedAtRef.current < STALE_TIME_MS) {
      return;
    }

    if (inFlightEventsPromiseRef.current) {
      return inFlightEventsPromiseRef.current;
    }

    const fetchPromise = (async () => {
      try {
        const data = await apiFetch('/events/');
        setEvents(data.events.map(fromApiEvent));
        lastEventsFetchedAtRef.current = Date.now();
      } catch (error) {
        console.error('Failed to refresh events:', error.message);
      } finally {
        inFlightEventsPromiseRef.current = null;
      }
    })();

    inFlightEventsPromiseRef.current = fetchPromise;
    return fetchPromise;
  }, [userId]);

  // Load events when the user account changes.
  useEffect(() => {
    let active = true;

    setEvents([]);
    lastEventsFetchedAtRef.current = 0;
    inFlightEventsPromiseRef.current = null;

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
      // Logged-in mode: fetch with force
      refreshEvents({ force: true });
    }

    return () => {
      active = false;
    };
  }, [userId, refreshEvents]);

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

  // Add multiple events (used for recurring events).
  const addEvents = async (newEvents) => {
    if (!Array.isArray(newEvents) || newEvents.length === 0) {
      throw new Error('No events were provided.');
    }

    if (!user) {
      // Guest mode: save all occurrences in one operation.
      return updateGuestStorage((previousEvents) => {
        const createdEvents = newEvents.map((event) => ({
          ...event,
          id: `guest-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 8)}`,
        }));

        return {
          nextEvents: [...previousEvents, ...createdEvents],
          result: createdEvents,
        };
      });
    }

    // Signed-in mode: batch create occurrences using POST /events/
    let createdEvents = [];

    const data = await apiFetch('/events/', {
      method: 'POST',
      body: newEvents.map(toApiEvent),
    });

    if (data?.events) {
      createdEvents = data.events.map(fromApiEvent);
      setEvents((previousEvents) => [
        ...previousEvents,
        ...createdEvents,
      ]);
      lastEventsFetchedAtRef.current = Date.now();
    }

    return createdEvents;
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


  // Move a date forward or backward by a number of days.
  const shiftDate = (dateString, days) => {
    const value = new Date(`${dateString}T12:00:00Z`);

    value.setUTCDate(value.getUTCDate() + days);

    return value.toISOString().slice(0, 10);
  };

  // Find the number of days between two dates.
  const getDayDifference = (fromDate, toDate) => {
    const from = Date.parse(`${fromDate}T12:00:00Z`);
    const to = Date.parse(`${toDate}T12:00:00Z`);

    return Math.round((to - from) / 86400000);
  };

  // Edit one, future, or all occurrences in a recurring series.
  const updateRecurringEvents = async (
    eventId,
    updatedDetails,
    scope = 'this'
  ) => {
    if (!['this', 'future', 'all'].includes(scope)) {
      throw new Error('Invalid recurrence scope.');
    }

    if (user) {
      const data = await apiFetch(`/events/${eventId}?scope=${scope}`, {
        method: 'PUT',
        body: toApiEvent(updatedDetails),
      });
      await refreshEvents();
      return data?.updated_count || 1;
    }

    return updateGuestStorage((previousEvents) => {
      const selected = previousEvents.find(
        (event) => String(event.id) === String(eventId)
      );

      if (!selected?.recurrenceId) {
        throw new Error('Recurring event not found.');
      }

      const originalDate = selected.date;
      const changedDate = updatedDetails.date || originalDate;

      const dayDifference = getDayDifference(
        originalDate,
        changedDate
      );

      let updatedCount = 0;

      const nextEvents = previousEvents.map((event) => {
        if (event.recurrenceId !== selected.recurrenceId) {
          return event;
        }

        const isSelected =
          String(event.id) === String(eventId);

        const isFuture =
          event.date > originalDate ||
          (event.date === originalDate &&
            event.recurrenceIndex >= selected.recurrenceIndex);

        const shouldUpdate =
          scope === 'all' ||
          (scope === 'future' && isFuture) ||
          (scope === 'this' && isSelected);

        if (!shouldUpdate) return event;

        updatedCount++;

        return {
          ...event,
          ...updatedDetails,

          // Keep every occurrence's unique ID.
          id: event.id,

          // Keep the individual dates relative to each other.
          date: shiftDate(event.date, dayDifference),

          // Keep occurrences connected to their original series.
          recurrenceId: event.recurrenceId,
          recurrenceIndex: event.recurrenceIndex,
        };
      });

      return {
        nextEvents,
        result: updatedCount,
      };
    });
  };

  // Replace a recurring schedule in guest mode only.
  const replaceRecurringSchedule = async (
    eventId,
    updatedDetails,
    settings,
    scope = 'this'
  ) => {
    if (user) {
      throw new Error('Signed-in recurring schedule editing is not implemented yet.');
    }

    if (!['this', 'future', 'all'].includes(scope)) {
      throw new Error('Invalid recurrence scope.');
    }

    return updateGuestStorage((previousEvents) => {
      const selected = previousEvents.find(
        (event) => String(event.id) === String(eventId)
      );

      if (!selected?.recurrenceId) {
        throw new Error('Recurring event not found.');
      }

      const series = previousEvents
        .filter((event) => event.recurrenceId === selected.recurrenceId)
        .sort((a, b) => a.date.localeCompare(b.date));

      // Editing only one occurrence separates it from the series.
      if (scope === 'this') {
        const nextEvents = previousEvents.map((event) => {
          if (String(event.id) !== String(eventId)) return event;

          const {
            recurrenceId,
            recurrenceIndex,
            recurrenceSettings,
            recurrenceStartDate,
            repeatMode,
            ...singleEvent
          } = event;

          return {
            ...singleEvent,
            ...updatedDetails,
            id: event.id,
          };
        });

        return { nextEvents, result: 1 };
      }

      const isFuture = (event) =>
        event.date > selected.date ||
        (event.date === selected.date &&
          event.recurrenceIndex >= selected.recurrenceIndex);

      // Keep earlier occurrences when editing this and following.
      const keptEvents = previousEvents.filter((event) => {
        if (event.recurrenceId !== selected.recurrenceId) return true;
        return scope === 'future' && !isFuture(event);
      });

      const originalStart = series[0].date;
      const offset = getDayDifference(selected.date, updatedDetails.date);

      const startDate =
        scope === 'all'
          ? shiftDate(originalStart, offset)
          : updatedDetails.date;

      const dates =
        settings.repeatMode === 'none'
          ? [startDate]
          : generateRecurringDates(startDate, settings);

      const newRecurrenceId =
        scope === 'all'
          ? selected.recurrenceId
          : `series-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

      const newEvents = dates.map((occurrenceDate, index) => ({
        ...selected,
        ...updatedDetails,
        id: `guest-${Date.now()}-${index}-${Math.random()
          .toString(36).slice(2, 8)}`,
        date: occurrenceDate,
        ...(settings.repeatMode === 'none'
          ? {
              recurrenceId: null,
              recurrenceIndex: null,
              repeatMode: 'none',
              recurrenceSettings: null,
              recurrenceStartDate: null,
            }
          : {
              recurrenceId: newRecurrenceId,
              recurrenceIndex: index,
              repeatMode: settings.repeatMode,
              recurrenceSettings: {
                ...settings,
                repeatDays: [...settings.repeatDays],
              },
              recurrenceStartDate: startDate,
            }),
      }));

      return {
        nextEvents: [...keptEvents, ...newEvents],
        result: newEvents.length,
      };
    });
  };

  // Delete one, future, or all recurring occurrences.
  const deleteRecurringEvents = async (
    eventId,
    scope = 'this'
  ) => {
    if (!['this', 'future', 'all'].includes(scope)) {
      throw new Error('Invalid recurrence scope.');
    }

    if (user) {
      await apiFetch(`/events/${eventId}?scope=${scope}`, {
        method: 'DELETE',
      });
      await refreshEvents();
      return 1;
    }

    return updateGuestStorage((previousEvents) => {
      const selected = previousEvents.find(
        (event) => String(event.id) === String(eventId)
      );

      if (!selected?.recurrenceId) {
        throw new Error('Recurring event not found.');
      }

      const nextEvents = previousEvents.filter((event) => {
        if (event.recurrenceId !== selected.recurrenceId) {
          return true;
        }

        if (scope === 'all') return false;

        if (scope === 'this') {
          return String(event.id) !== String(eventId);
        }

        // Future includes the selected occurrence.
        return !(
          event.date > selected.date ||
          (event.date === selected.date &&
            event.recurrenceIndex >= selected.recurrenceIndex)
        );
      });

      return {
        nextEvents,
        result: previousEvents.length - nextEvents.length,
      };
    });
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
          addEvents,
          updateEvent,
          updateRecurringEvents,
          replaceRecurringSchedule,
          deleteEvent,
          deleteRecurringEvents,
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
