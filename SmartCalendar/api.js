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
    // Avoid persisting large avatar Data URIs to SecureStore
    const userToSave = { ...user };
    if (userToSave.avatar_url && userToSave.avatar_url.length > 512) {
      delete userToSave.avatar_url;
    }
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(userToSave));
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

let inFlightRefreshPromise = null;

export async function clearSession() {
  session = null;
  inFlightRefreshPromise = null;
  try {
    await SecureStore.deleteItemAsync(ACCESS_KEY);
  } catch (e) {
    console.warn('Failed to delete access token:', e);
  }
  try {
    await SecureStore.deleteItemAsync(REFRESH_KEY);
  } catch (e) {
    console.warn('Failed to delete refresh token:', e);
  }
  try {
    await SecureStore.deleteItemAsync(USER_KEY);
  } catch (e) {
    console.warn('Failed to delete cached user:', e);
  }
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
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = (async () => {
    try {
      const response = await request('/auth/refresh', {
        method: 'POST',
        body: { refresh_token: session.refresh_token },
        auth: false,
      });
      if (!response.ok) return false;
      const data = await response.json();
      await saveSession(data.session, data.user);
      return true;
    } catch (e) {
      return false;
    } finally {
      inFlightRefreshPromise = null;
    }
  })();

  return inFlightRefreshPromise;
}

export async function apiFetch(path, options = {}) {
  if (!API_URL) {
    throw new Error('EXPO_PUBLIC_API_URL is not set. See SmartCalendar/.env.example');
  }

  let response = await request(path, options);

  // Access tokens expire hourly, so retry once with a refreshed one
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
  if (event.category !== undefined) body.category = event.category;
  if (event.privacyLevel !== undefined) body.privacy_level = event.privacyLevel;
  if (event.date && event.startTime) {
    body.start_time = toTimestamp(event.date, event.startTime);
  }
  if (event.date && event.endTime) {
    body.end_time = toTimestamp(event.date, event.endTime);
  }
  if (event.calendarId && event.calendarId !== 'personal') {
    body.calendar_id = event.calendarId;
  }
  if (event.recurrenceId !== undefined) body.recurrence_id = event.recurrenceId;
  if (event.recurrenceIndex !== undefined) body.recurrence_index = event.recurrenceIndex;
  if (event.repeatMode !== undefined) body.repeat_mode = event.repeatMode;
  if (event.recurrenceSettings !== undefined) body.recurrence_settings = event.recurrenceSettings;
  if (event.recurrenceStartDate !== undefined) body.recurrence_start_date = event.recurrenceStartDate;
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
    recurrenceId: row.recurrence_id || null,
    recurrenceIndex: row.recurrence_index ?? null,
    repeatMode: row.repeat_mode || 'none',
    recurrenceSettings: row.recurrence_settings || null,
    recurrenceStartDate: row.recurrence_start_date || null,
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
    isFavorite: row.is_favorite ?? false,
    createdBy: row.created_by,
    calendarId: row.calendar_id,
    members: (row.members || []).map(fromApiMember),
  };
}

// group_id limits results to friends and marks who is a member or already invited
export async function searchUsers(query, groupId) {
  const params = new URLSearchParams({ q: query });
  if (groupId) params.append('group_id', groupId);
  const data = await apiFetch(`/users/?${params}`);
  return data.users;
}

export async function sendGroupInviteApi(groupId, userId) {
  const data = await apiFetch(`/groups/${groupId}/invitations`, {
    method: 'POST',
    body: { user_id: userId },
  });
  return data.invitation;
}

export async function fetchGroupInvitesApi() {
  const data = await apiFetch('/groups/invitations');
  return data.invitations || [];
}

export async function respondGroupInviteApi(invitationId, accepted) {
  return await apiFetch(`/groups/invitations/${invitationId}`, {
    method: 'PUT',
    body: { accepted },
  });
}

export async function fetchGroupPendingInvitationsApi(groupId, status = 'pending') {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  const data = await apiFetch(`/groups/${groupId}/invitations${query}`);
  return data.invitations || [];
}

export async function cancelGroupInvitationApi(groupId, invitationId) {
  return await apiFetch(`/groups/${groupId}/invitations/${invitationId}`, {
    method: 'DELETE',
  });
}

export function fromApiCalendar(row, fallbackColor) {
  const isPersonalSentinel = row.name === 'Personal' && !row.group_id;
  const isGroup = Boolean(row.group_id);
  return {
    id: isPersonalSentinel ? 'personal' : String(row.id),
    backendId: String(row.id),
    name: row.name,
    color: fallbackColor || (isPersonalSentinel ? '#808080' : '#4F46E5'),
    type: isGroup ? 'group' : 'personal',
    groupId: row.group_id ? String(row.group_id) : null,
    isFavorite: row.is_favorite ?? false,
    visibility: row.visibility || 'private',
    defaultPrivacy: row.default_privacy || 'busy',
    source: row.source || 'local',
    syncUrl: row.sync_url || null,
    lastSyncedAt: row.last_synced_at || null,
  };
}

export function toApiCalendar(calendar) {
  const body = {};
  if (calendar.name !== undefined) body.name = calendar.name.trim();
  if (calendar.isFavorite !== undefined) body.is_favorite = calendar.isFavorite;
  if (calendar.visibility !== undefined) body.visibility = calendar.visibility;
  if (calendar.defaultPrivacy !== undefined) body.default_privacy = calendar.defaultPrivacy;
  if (calendar.source !== undefined) body.source = calendar.source;
  if (calendar.syncUrl !== undefined) body.sync_url = calendar.syncUrl;
  return body;
}

export async function fetchCalendars() {
  const data = await apiFetch('/calendars/');
  return data.calendars || [];
}

export async function createCalendarApi(calendar) {
  const data = await apiFetch('/calendars/', {
    method: 'POST',
    body: toApiCalendar(calendar),
  });
  return data.calendar;
}

export async function updateCalendarApi(calendarId, updates) {
  const data = await apiFetch(`/calendars/${calendarId}`, {
    method: 'PUT',
    body: toApiCalendar(updates),
  });
  return data.calendar;
}

export async function deleteCalendarApi(calendarId) {
  return await apiFetch(`/calendars/${calendarId}`, {
    method: 'DELETE',
  });
}

export async function importCalendarApi({ url, name, color }) {
  const data = await apiFetch('/calendars/import', {
    method: 'POST',
    body: { url, name, color },
  });
  return data;
}

export async function syncCalendarApi(calendarId) {
  const data = await apiFetch(`/calendars/${calendarId}/sync`, {
    method: 'POST',
  });
  return data;
}

export async function toggleGroupFavoriteApi(groupId, isFavorite) {
  const data = await apiFetch(`/groups/${groupId}/favorite`, {
    method: 'PUT',
    body: typeof isFavorite === 'boolean' ? { is_favorite: isFavorite } : {},
  });
  return data;
}

const defaultProfilePicture = require('./default_profile_image.png');

export function fromApiFriend(row, currentUserId) {
  const friendProfile = row.friend || (row.sender?.id ? row.sender : row.receiver) || {};
  const isSender = String(row.sender_id) === String(currentUserId);
  const friendId = friendProfile.id || (isSender ? row.receiver_id : row.sender_id);

  const profilePicture = friendProfile.avatar_url
    ? { uri: friendProfile.avatar_url }
    : defaultProfilePicture;

  return {
    id: String(friendId),
    friendshipId: String(row.id || row.friendship_id || ''),
    name: friendProfile.name || 'Friend',
    username: friendProfile.username || 'user',
    profilePicture,
    status: row.status || 'accepted',
    createdAt: row.created_at,
  };
}

export async function fetchFriendsApi() {
  const data = await apiFetch('/friendships/');
  return data.friendships || [];
}

export async function fetchFriendRequestsApi() {
  const data = await apiFetch('/friendships/requests');
  return data.friendships || [];
}

export async function sendFriendRequestApi(receiverId, status = 'pending') {
  const data = await apiFetch('/friendships/', {
    method: 'POST',
    body: { receiver_id: receiverId, status },
  });
  return data.friendship;
}

export async function respondFriendRequestApi(friendshipId, accepted) {
  const data = await apiFetch(`/friendships/${friendshipId}`, {
    method: 'PUT',
    body: { accepted },
  });
  return data.friendship;
}

export async function deleteFriendshipApi(friendshipOrUserId) {
  return await apiFetch(`/friendships/${friendshipOrUserId}`, {
    method: 'DELETE',
  });
}

export async function getFriendshipStatusApi(userId) {
  const data = await apiFetch(`/friendships/status/${userId}`);
  return data;
}

export async function uploadAvatarApi(avatarData) {
  const data = await apiFetch('/users/avatar', {
    method: 'POST',
    body: { avatar: avatarData },
  });
  return data;
}

export async function deleteAvatarApi() {
  return await apiFetch('/users/avatar', {
    method: 'DELETE',
  });
}

export async function getAvatarApi(userId = 'me') {
  return await apiFetch(`/users/${userId}/avatar`);
}

export function formatRelativeTime(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now - date;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHr / 24);

  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? '' : 's'} ago`;
  if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`;
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString();
}

export function formatNotificationTitle(type, data) {
  if (data?.title) return data.title;
  switch (type) {
    case 'group_event_added':
      return 'Group Event Added';
    case 'group_event_updated':
      return 'Group Event Updated';
    case 'group_event_deleted':
      return 'Group Event Deleted';
    case 'friend_request_received':
      return 'Friend Request';
    case 'friend_request_accepted':
      return 'Friend Request Accepted';
    case 'group_invite_received':
      return 'Group Invitation';
    case 'event_invite_received':
      return 'Event Invitation';
    case 'event_invite_accepted':
      return 'Event Invite Accepted';
    case 'event_invite_rejected':
      return 'Event Invite Declined';
    default:
      return 'Notification';
  }
}

export function fromApiNotification(row) {
  return {
    id: row.id,
    title: formatNotificationTitle(row.type, row.data),
    message: row.message || '',
    time: formatRelativeTime(row.created_at),
    isRead: row.is_read ?? false,
    type: row.type,
    data: row.data || {},
    groupId: row.group_id || null,
    eventId: row.event_id || null,
    createdAt: row.created_at,
  };
}

export async function fetchNotificationsApi() {
  const data = await apiFetch('/notifications/');
  return (data.notifications || []).map(fromApiNotification);
}

export async function getUnreadNotificationsCountApi() {
  const data = await apiFetch('/notifications/unread-count');
  return data.unread_count ?? 0;
}

export async function markNotificationReadApi(notificationId) {
  return await apiFetch(`/notifications/${notificationId}/read`, {
    method: 'PUT',
  });
}

export async function markAllNotificationsReadApi() {
  return await apiFetch('/notifications/read-all', {
    method: 'POST',
  });
}

export async function deleteNotificationApi(notificationId) {
  return await apiFetch(`/notifications/${notificationId}`, {
    method: 'DELETE',
  });
}

export async function registerPushTokenApi(token, devicePlatform = 'ios') {
  return await apiFetch('/notifications/push-token', {
    method: 'POST',
    body: { token, device_platform: devicePlatform },
  });
}

export async function removePushTokenApi(token) {
  return await apiFetch('/notifications/push-token', {
    method: 'DELETE',
    body: token ? { token } : undefined,
  });
}

export async function fetchNotificationPreferencesApi() {
  const data = await apiFetch('/notifications/preferences');
  return data.preferences;
}

export async function updateNotificationPreferencesApi(changes) {
  const data = await apiFetch('/notifications/preferences', {
    method: 'PUT',
    body: changes,
  });
  return data.preferences;
}

// backend route is still a stub, so this rejects until event invitations land
export async function respondEventInviteApi(invitationId, accepted) {
  return await apiFetch(`/events/invitations/${invitationId}`, {
    method: 'PUT',
    body: { accepted },
  });
}

export async function sendTestNotificationApi(payload = {}) {
  return await apiFetch('/notifications/test', {
    method: 'POST',
    body: payload,
  });
}

export async function inviteUserByEmailApi(email) {
  return await apiFetch('/auth/invite', {
    method: 'POST',
    body: { email },
  });
}
