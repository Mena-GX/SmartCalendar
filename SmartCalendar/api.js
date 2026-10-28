import * as SecureStore from 'expo-secure-store';

const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');

const ACCESS_KEY = 'access_token';
const REFRESH_KEY = 'refresh_token';
const USER_KEY = 'user';

let session = null;
let onSessionExpired = () => {};

export function setSessionExpiredHandler(handler) {
  onSessionExpired = handler;
}

export async function saveSession(newSession, user) {
  session = newSession;
  await SecureStore.setItemAsync(ACCESS_KEY, newSession.access_token);
  await SecureStore.setItemAsync(REFRESH_KEY, newSession.refresh_token);
  if (user) {
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
  }
}

export async function loadSession() {
  const access_token = await SecureStore.getItemAsync(ACCESS_KEY);
  const refresh_token = await SecureStore.getItemAsync(REFRESH_KEY);
  const user = await SecureStore.getItemAsync(USER_KEY);
  if (!access_token || !refresh_token) return null;
  session = { access_token, refresh_token };
  return { session, user: user ? JSON.parse(user) : null };
}

export async function clearSession() {
  session = null;
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
  await SecureStore.deleteItemAsync(USER_KEY);
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && session) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  return fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function refreshSession() {
  if (!session) return false;
  const response = await request('/auth/refresh', {
    method: 'POST',
    body: { refresh_token: session.refresh_token },
    auth: false,
  });
  if (!response.ok) return false;
  const data = await response.json();
  await saveSession(data.session, data.user);
  return true;
}

export async function apiFetch(path, options = {}) {
  if (!API_URL) {
    throw new Error('EXPO_PUBLIC_API_URL is not set. See SmartCalendar/.env.example');
  }

  let response = await request(path, options);

  // access tokens expire hourly, so retry once with a refreshed one
  if (response.status === 401 && options.auth !== false && session) {
    if (await refreshSession()) {
      response = await request(path, options);
    } else {
      await clearSession();
      onSessionExpired();
      throw new Error('Your session has expired. Please log in again.');
    }
  }

  if (response.status === 204) return null;

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error || `Request failed (${response.status})`);
  }
  return data;
}

const pad = (n) => String(n).padStart(2, '0');

// screens work in local date + HH:MM, the api in utc timestamps
const toTimestamp = (date, time) => {
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year, month - 1, day, hours, minutes).toISOString();
};

export function toApiEvent(event) {
  const body = {};
  if (event.title !== undefined) body.title = event.title;
  if (event.description !== undefined) body.description = event.description;
  if (event.color !== undefined) body.color = event.color;
  if (event.date && event.startTime) {
    body.start_time = toTimestamp(event.date, event.startTime);
  }
  if (event.date && event.endTime) {
    body.end_time = toTimestamp(event.date, event.endTime);
  }
  if (event.calendarId && event.calendarId !== 'personal') {
    body.calendar_id = event.calendarId;
  }
  return body;
}

export function fromApiEvent(row) {
  const start = new Date(row.start_time);
  const end = row.end_time ? new Date(row.end_time) : start;
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    color: row.color,
    date: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`,
    startTime: `${pad(start.getHours())}:${pad(start.getMinutes())}`,
    endTime: `${pad(end.getHours())}:${pad(end.getMinutes())}`,
    // the event form only knows the 'personal' sentinel
    calendarId: row.calendars?.name === 'Personal' ? 'personal' : row.calendar_id,
    calendarName: row.calendars?.name || 'Calendar',
    groupId: row.calendars?.group_id || null,
  };
}

export function fromApiMember(row) {
  return {
    id: row.user_id,
    name: row.name,
    username: row.username,
    role: row.role,
  };
}

export function fromApiGroup(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    role: row.role,
    createdBy: row.created_by,
    calendarId: row.calendar_id,
    members: (row.members || []).map(fromApiMember),
  };
}

// group_id makes the api mark which results are already in that group
export async function searchUsers(query, groupId) {
  const params = new URLSearchParams({ q: query });
  if (groupId) params.append('group_id', groupId);
  const data = await apiFetch(`/users/?${params}`);
  return data.users;
}
