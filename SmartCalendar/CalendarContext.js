import React, {
    createContext,
    useCallback,
    useContext,
    useState,
    useEffect,
    useRef,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './AuthContext';
import {
    apiFetch,
    fromApiGroup,
    fromApiCalendar,
    fetchCalendars,
    createCalendarApi,
    updateCalendarApi,
    deleteCalendarApi,
    importCalendarApi,
    syncCalendarApi,
    toggleGroupFavoriteApi,
    sendGroupInviteApi,
    fetchGroupInvitesApi,
    respondGroupInviteApi,
} from './api';

const CalendarContext = createContext(null);
// Local storage for development and guest-mode calendars
const STORAGE_KEY = '@SmartCalendar:localData:v1';
const STALE_TIME_MS = 30000; // 30 seconds cache/cooldown for group and calendar fetches

// Calculate the relative luminance of a color
const getRelativeLuminance = (hex) => {
    const rgb = hex.match(/[A-Fa-f0-9]{2}/g).map(
        (value) => parseInt(value, 16) / 255
    );

    const linearRGB = rgb.map((value) =>
        value <= 0.04045
            ? value / 12.92
            : Math.pow((value + 0.055) / 1.055, 2.4)
    );

    return (
        0.2126 * linearRGB[0] +
        0.7152 * linearRGB[1] +
        0.0722 * linearRGB[2]
    );
};

// Generate random colors that are accessible with black text
const generateRandomColor = () => {
    const MIN_CONTRAST = 4.5;
    const BLACK_LUMINANCE = 0;

    let color;
    let contrast;

    do {
        color =
            '#' +
            Math.floor(Math.random() * 16777215)
                .toString(16)
                .padStart(6, '0');

        const luminance = getRelativeLuminance(color);

        contrast =
            (luminance + 0.05) /
            (BLACK_LUMINANCE + 0.05);

    } while (contrast < MIN_CONTRAST);

    return color;
};

// Colors assigned to members when they join a group
const MEMBER_COLORS = [
    '#8B5CF6', // Purple
    '#F97316', // Orange
    '#10B981', // Green
    '#3B82F6', // Blue
    '#EC4899', // Pink
    '#EAB308', // Yellow
    '#14B8A6', // Teal
    '#EF4444', // Red
];

// Give each new member a color within their group
const addMemberWithColor = (members, member) => {
    const memberId = member?.id ?? member?.user_id;

    if (memberId == null) return members;

    // Don't add someone twice or change their existing color
    const exists = members.some(
        (existing) =>
            String(existing.id ?? existing.user_id) === String(memberId)
    );

    if (exists) return members;

    // Try not to repeat colors within the same group
    const availableColors = MEMBER_COLORS.filter(
        (color) => !members.some((existing) => existing.color === color)
    );

    const choices = availableColors.length > 0
        ? availableColors
        : MEMBER_COLORS;

    const randomColor =
        choices[Math.floor(Math.random() * choices.length)];

    return [
        ...members,
        {
            ...member,
            id: String(memberId),
            color: member.color || randomColor,
        },
    ];
};



export function CalendarProvider({children}){
    const { user } = useAuth();
    const userId = user?.id ?? user?.user_id ?? null;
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

    // Pending invitations sent to the signed-in user
    const [groupInvites, setGroupInvites] = useState([]);

    //personal is selected by default
    const [selectedCalendarIds, setSelectedCalendarIds] = useState(['personal']);

    // Track when saved data is finished loading
    const [loaded, setLoaded] = useState(false);

    // Keep storage writes in order
    const saveQueue = useRef(Promise.resolve());

    // Latest calendars, for merges that run outside a state update
    const calendarsRef = useRef(calendars);
    calendarsRef.current = calendars;

    // Track fetch timestamps and in-flight requests to deduplicate and throttle
    const lastGroupsFetchedAtRef = useRef(0);
    const inFlightGroupsPromiseRef = useRef(null);

    const lastCalendarsFetchedAtRef = useRef(0);
    const inFlightCalendarsPromiseRef = useRef(null);

    const lastGroupInvitesFetchedAtRef = useRef(0);
    const inFlightGroupInvitesPromiseRef = useRef(null);

    // Restore saved calendars, groups, and member colors
    useEffect(() => {
        let active = true;

        const loadData = async () => {
            try {
                const saved = await AsyncStorage.getItem(STORAGE_KEY);

                if (saved && active) {
                    const data = JSON.parse(saved);

                    if (Array.isArray(data.calendars)) {
                        setCalendars(data.calendars);
                    }

                    if (Array.isArray(data.groups)) {
                        setGroups(data.groups);
                    }

                    if (Array.isArray(data.selectedCalendarIds)) {
                        setSelectedCalendarIds(data.selectedCalendarIds);
                    }
                }
            } catch (error) {
                console.error('Error loading calendar data:', error);
            } finally {
                if (active) {
                    setLoaded(true);
                }
            }
        };

        loadData();

        return () => {
            active = false;
        };
    }, []);

    // Save changes whenever calendars or groups change
    useEffect(() => {
        if (!loaded) return;

        const data = JSON.stringify({
            calendars,
            groups,
            selectedCalendarIds,
        });

        saveQueue.current = saveQueue.current
            .catch(() => {})
            .then(() => AsyncStorage.setItem(STORAGE_KEY, data))
            .catch((error) => {
                console.error('Error saving calendar data:', error);
            });

    }, [calendars, groups, selectedCalendarIds, loaded]);

    const addCalendar = async (calendar) => {
        let newCalendar = {
            id: calendar.id || `calendar-${Date.now()}`,
            name: calendar.name,
            color: calendar.color || generateRandomColor(),
            type: calendar.type || 'personal',
            groupId: calendar.groupId || null,
        };

        if (user) {
            try {
                const body = {
                    name: calendar.name,
                };
                if (calendar.defaultPrivacy) body.default_privacy = calendar.defaultPrivacy;
                if (calendar.visibility) body.visibility = calendar.visibility;
                if (calendar.source) body.source = calendar.source;

                const serverCal = await createCalendarApi(body);
                newCalendar = {
                    ...newCalendar,
                    id: String(serverCal.id),
                    backendId: String(serverCal.id),
                    name: serverCal.name,
                    color: calendar.color || generateRandomColor(),
                    type: 'personal',
                    groupId: null,
                    isFavorite: serverCal.is_favorite ?? false,
                    visibility: serverCal.visibility || 'private',
                    defaultPrivacy: serverCal.default_privacy || 'busy',
                    source: serverCal.source || 'local',
                };
            } catch (error) {
                console.error('Failed to create calendar on backend:', error);
                throw error;
            }
        }

        setCalendars((previous) => {
            if(previous.some((item) => String(item.id) === String(newCalendar.id))) {
                return previous;
            }

            return [...previous, newCalendar];
        });

        setSelectedCalendarIds((previous) =>
            previous.includes(newCalendar.id)
                ? previous
                : [...previous, newCalendar.id]
        );

        return newCalendar;
    };

   // Create a group and assign a random color to its creator
const addGroup = (group) => {
    const creator = {
        id: String(
            group.owner_id ?? user?.id ?? user?.user_id ?? 'guest-owner'
        ),
        name: user?.name || user?.username || 'You',
        role: 'admin',
    };

    setGroups((previous) => {
        // Check if group already exists
        const existing = previous.find(
            (item) => String(item.id) === String(group.id)
        );

        // Don't recreate existing groups or change member colors
        if (existing) {
            return previous;
        }

        // Assign colors to initial members
        let members = (group.members || []).reduce(
            addMemberWithColor,
            []
        );

        // Add the creator and assign their color
        members = addMemberWithColor(members, creator);

        return [
            ...previous,
            {
                ...group,
                members,
            },
        ];
    });
};

    const toggleFavoriteGroup = async (groupId) => {
        const currentGroup = groups.find((group) => String(group.id) === String(groupId));
        const nextFavorite = !currentGroup?.isFavorite;

        setGroups((previous) =>
            previous.map((group) =>
                String(group.id) === String(groupId)
                    ? { ...group, isFavorite: nextFavorite }
                    : group
            )
        );

        if (user) {
            try {
                await toggleGroupFavoriteApi(groupId, nextFavorite);
            } catch (error) {
                console.error(`Failed to update favorite status for group ${groupId}:`, error.message);
                setGroups((previous) =>
                    previous.map((group) =>
                        String(group.id) === String(groupId)
                            ? { ...group, isFavorite: !nextFavorite }
                            : group
                    )
                );
            }
        }
    };

    // Merge groups from the backend into local state.
    // replace drops groups the backend didn't return (a full refresh);
    // otherwise the given groups are added or updated.
    const mergeServerGroups = useCallback((serverGroups, replace) => {
        lastGroupsFetchedAtRef.current = Date.now();
        const serverIds = new Set(serverGroups.map((group) => String(group.id)));

        setGroups((previous) => {
            const merged = serverGroups.map((serverGroup) => {
                const local = previous.find(
                    (item) => String(item.id) === String(serverGroup.id)
                );
                const localMembers = local?.members || [];

                // Keep each member's color from earlier sessions
                const members = serverGroup.members
                    .map((member) => {
                        const existing = localMembers.find(
                            (item) => String(item.id) === String(member.id)
                        );
                        return existing ? { ...member, color: existing.color } : member;
                    })
                    .reduce(addMemberWithColor, []);

                return {
                    ...local,
                    ...serverGroup,
                    members,
                    isFavorite: local?.isFavorite ?? serverGroup.isFavorite ?? false,
                    // Calendar sharing has no backend yet, so it stays local
                    sharedCalendars: local?.sharedCalendars || [],
                };
            });

            if (replace) return merged;

            return [
                ...previous.filter((item) => !serverIds.has(String(item.id))),
                ...merged,
            ];
        });

        const knownIds = new Set(calendarsRef.current.map((calendar) => String(calendar.id)));

        const groupCalendars = serverGroups
            .filter((group) => group.calendarId)
            .map((group) => {
                const existing = calendarsRef.current.find(
                    (calendar) => String(calendar.id) === String(group.calendarId)
                );

                return {
                    id: group.calendarId,
                    name: group.name,
                    color: existing?.color || generateRandomColor(),
                    type: 'group',
                    groupId: String(group.id),
                };
            });

        const groupCalendarIds = new Set(groupCalendars.map((calendar) => String(calendar.id)));

        setCalendars((previous) => [
            ...previous.filter((calendar) => {
                if (calendar.type !== 'group') return true;
                if (groupCalendarIds.has(String(calendar.id))) return false;
                // Old local placeholder calendar for a group the backend now owns
                if (serverIds.has(String(calendar.groupId))) return false;
                return !replace;
            }),
            ...groupCalendars,
        ]);

        // Show new group calendars by default without re-showing ones the user hid
        setSelectedCalendarIds((previous) => [
            ...previous,
            ...groupCalendars
                .map((calendar) => calendar.id)
                .filter((id) => !knownIds.has(String(id)) && !previous.includes(id)),
        ]);
    }, []);

    // Merge calendars from the backend into local state
    const mergeServerCalendars = useCallback((serverCalendars) => {
        lastCalendarsFetchedAtRef.current = Date.now();
        const existingCalendars = calendarsRef.current;
        const knownIds = new Set(existingCalendars.map((c) => String(c.id)));

        const mappedCalendars = serverCalendars.map((serverCal) => {
            const isPersonalSentinel = serverCal.name === 'Personal' && !serverCal.group_id;
            const targetId = isPersonalSentinel ? 'personal' : String(serverCal.id);
            const existing = existingCalendars.find(
                (c) => String(c.id) === targetId || String(c.backendId) === String(serverCal.id)
            );

            return {
                id: targetId,
                backendId: String(serverCal.id),
                name: serverCal.name,
                color: existing?.color || (isPersonalSentinel ? '#808080' : generateRandomColor()),
                type: serverCal.group_id ? 'group' : 'personal',
                groupId: serverCal.group_id ? String(serverCal.group_id) : null,
                isFavorite: serverCal.is_favorite ?? false,
                visibility: serverCal.visibility || 'private',
                defaultPrivacy: serverCal.default_privacy || 'busy',
                source: serverCal.source || 'local',
                syncUrl: serverCal.sync_url || null,
                lastSyncedAt: serverCal.last_synced_at || null,
            };
        });

        // Ensure at least the Personal calendar exists
        if (!mappedCalendars.some((c) => c.id === 'personal')) {
            const existingPersonal = existingCalendars.find((c) => c.id === 'personal');
            mappedCalendars.unshift(existingPersonal || {
                id: 'personal',
                name: 'Personal',
                color: '#808080',
                type: 'personal',
                groupId: null,
            });
        }

        setCalendars((previous) => {
            const previousGroupCalendars = previous.filter((c) => c.type === 'group');
            const merged = [...mappedCalendars];
            for (const prevGroupCal of previousGroupCalendars) {
                if (!merged.some((c) => String(c.id) === String(prevGroupCal.id) || (prevGroupCal.groupId && String(c.groupId) === String(prevGroupCal.groupId)))) {
                    merged.push(prevGroupCal);
                }
            }
            return merged;
        });

        setSelectedCalendarIds((previous) => [
            ...previous,
            ...mappedCalendars
                .map((c) => c.id)
                .filter((id) => !knownIds.has(String(id)) && !previous.includes(id)),
        ]);
    }, []);

    // Load the signed-in user's calendars from the backend (deduplicated & cached for 30s)
    const refreshCalendars = useCallback(async (options) => {
        if (!userId) return;
        const force = options?.force === true;

        const now = Date.now();
        if (!force && now - lastCalendarsFetchedAtRef.current < STALE_TIME_MS) {
            return;
        }

        if (inFlightCalendarsPromiseRef.current) {
            if (!force) {
                return inFlightCalendarsPromiseRef.current;
            }
            await inFlightCalendarsPromiseRef.current.catch(() => {});
        }

        const fetchPromise = (async () => {
            try {
                const serverCalendars = await fetchCalendars();
                mergeServerCalendars(serverCalendars);
            } catch (error) {
                console.error('Failed to load calendars:', error.message);
            } finally {
                inFlightCalendarsPromiseRef.current = null;
            }
        })();

        inFlightCalendarsPromiseRef.current = fetchPromise;
        return fetchPromise;
    }, [userId, mergeServerCalendars]);

    // Load the signed-in user's groups from the backend (deduplicated & cached for 30s)
    const refreshGroups = useCallback(async (options) => {
        if (!userId) return;
        const force = options?.force === true;

        const now = Date.now();
        if (!force && now - lastGroupsFetchedAtRef.current < STALE_TIME_MS) {
            return;
        }

        if (inFlightGroupsPromiseRef.current) {
            return inFlightGroupsPromiseRef.current;
        }

        const fetchPromise = (async () => {
            try {
                const data = await apiFetch('/groups/');
                mergeServerGroups(data.groups.map(fromApiGroup), true);
            } catch (error) {
                console.error('Failed to load groups:', error.message);
            } finally {
                inFlightGroupsPromiseRef.current = null;
            }
        })();

        inFlightGroupsPromiseRef.current = fetchPromise;
        return fetchPromise;
    }, [userId, mergeServerGroups]);

    const refreshGroupInvites = useCallback(async (options) => {
        if (!userId) return;
        const force = options?.force === true;

        const now = Date.now();
        if (!force && now - lastGroupInvitesFetchedAtRef.current < STALE_TIME_MS) {
            return;
        }

        if (inFlightGroupInvitesPromiseRef.current) {
            return inFlightGroupInvitesPromiseRef.current;
        }

        const fetchPromise = (async () => {
            try {
                setGroupInvites(await fetchGroupInvitesApi());
                lastGroupInvitesFetchedAtRef.current = Date.now();
            } catch (error) {
                console.error('Failed to load group invites:', error.message);
            } finally {
                inFlightGroupInvitesPromiseRef.current = null;
            }
        })();

        inFlightGroupInvitesPromiseRef.current = fetchPromise;
        return fetchPromise;
    }, [userId]);

    // Wait for saved data first so it doesn't overwrite the fresh calendars & groups
    useEffect(() => {
        if (loaded) {
            if (userId) {
                refreshCalendars();
                refreshGroups();
                refreshGroupInvites();
            } else {
                setGroupInvites([]);
                lastGroupInvitesFetchedAtRef.current = 0;
            }
        }
    }, [loaded, userId, refreshCalendars, refreshGroups, refreshGroupInvites]);

    // Create a group on the backend, or locally in guest mode
    const createGroup = async ({ name, description }) => {
        if (!user) {
            const group = {
                id: Date.now().toString(),
                name,
                description,
                createdAt: new Date().toISOString(),
                image: null,
                role: 'admin',
                members: [],
            };

            addGroup(group);
            addGroupCalendar(group);
            return group;
        }

        const data = await apiFetch('/groups/', {
            method: 'POST',
            body: { name, description },
        });

        // The create response has no member list; the creator is the only member
        const group = fromApiGroup({
            ...data.group,
            members: [{
                user_id: user.id,
                username: user.username,
                name: user.name,
                role: 'admin',
            }],
        });

        mergeServerGroups([group], false);
        return group;
    };

    // Invite a friend to a group. They join once they accept, so local members don't change.
    const inviteGroupMember = async (groupId, member) => {
        return await sendGroupInviteApi(groupId, member.id);
    };

    // Accept or decline an invitation, then load the group and its calendar if accepted
    const respondToGroupInvite = async (invitationId, accepted) => {
        await respondGroupInviteApi(invitationId, accepted);
        await refreshGroupInvites({ force: true });
        if (accepted) {
            await Promise.all([
                refreshGroups({ force: true }),
                refreshCalendars({ force: true }),
            ]);
        }
    };

    // Add a member locally and assign a random color (guest mode only).
    const addGroupMember = async (groupId, member) => {
        setGroups((previous) =>
            previous.map((group) => {
                // Only update the selected group
                if (String(group.id) !== String(groupId)) {
                    return group;
                }

                return {
                    ...group,
                    members: addMemberWithColor(
                        group.members || [],
                        member
                    ),
                };
            })
        );

        return member;
    };


    // Remove a member from a group.
    // Signed-in users use the backend; both update local state directly without re-fetching.
    const removeGroupMember = async (groupId, memberId) => {
        if (user) {
            await apiFetch(
                `/groups/${groupId}/members/${memberId}`,
                { method: 'DELETE' }
            );
        }

        const currentUserId = String(user?.id ?? user?.user_id ?? '');
        const isSelf = String(memberId) === currentUserId;

        if (isSelf) {
            // User left or was removed: remove group and its calendar locally
            setGroups((previous) =>
                previous.filter((group) => String(group.id) !== String(groupId))
            );

            const groupCalendarIds = calendarsRef.current
                .filter(
                    (calendar) =>
                        calendar.type === 'group' &&
                        String(calendar.groupId) === String(groupId)
                )
                .map((calendar) => String(calendar.id));

            setCalendars((previous) =>
                previous.filter(
                    (calendar) =>
                        !(
                            calendar.type === 'group' &&
                            String(calendar.groupId) === String(groupId)
                        )
                )
            );

            setSelectedCalendarIds((previous) =>
                previous.filter((id) => !groupCalendarIds.includes(String(id)))
            );
        } else {
            // Another member was removed: update member list locally
            setGroups((previous) =>
                previous.map((group) => {
                    if (String(group.id) !== String(groupId)) {
                        return group;
                    }

                    return {
                        ...group,
                        members: (group.members || []).filter(
                            (member) =>
                                String(member.id ?? member.user_id) !== String(memberId)
                        ),
                    };
                })
            );
        }
    };


    // Share a personal calendar with a group
    const shareCalendarWithGroup = (groupId, calendarId, permission = 'view') => {
        // Only allow valid permissions
        if (permission !== 'view' && permission !== 'edit') {
            return;
        }

        // Make sure this is a personal calendar
        const calendar = calendars.find(
            (item) =>
                String(item.id) === String(calendarId) &&
                item.type === 'personal'
        );

        if (!calendar) {
            console.warn('Personal calendar not found.');
            return;
        }

        setGroups((previous) =>
            previous.map((group) => {
                if (String(group.id) !== String(groupId)) {
                    return group;
                }

                const sharedCalendars = group.sharedCalendars || [];

                const existingShare = sharedCalendars.some(
                    (item) =>
                        String(item.calendarId) === String(calendarId)
                );

                const updatedShare = {
                    calendarId: String(calendarId),
                    permission,
                    ownerId: String(user?.id ?? user?.user_id ?? 'guest-owner'),
                };

                return {
                    ...group,
                    sharedCalendars: existingShare
                        ? sharedCalendars.map((item) =>
                            String(item.calendarId) === String(calendarId)
                                ? { ...item, ...updatedShare }
                                : item
                        )
                        : [...sharedCalendars, updatedShare],
                };
            })
        );
    };


    // Promote a group member to admin
    const makeGroupAdmin = async (groupId, memberId) => {
        if (user) {
            // Real user: update role through the backend
            await apiFetch(`/groups/${groupId}/members/${memberId}`, {
                method: 'PUT',
                body: { role: 'admin' },
            });
        }

        // Update member role locally in state without re-fetching all groups
        setGroups((previous) =>
            previous.map((group) =>
                String(group.id) !== String(groupId)
                    ? group
                    : {
                        ...group,
                        members: (group.members || []).map((member) =>
                            String(member.id ?? member.user_id) === String(memberId)
                                ? { ...member, role: 'admin' }
                                : member
                        ),
                    }
            )
        );
    };

    // TEMPORARY: Demote a guest test admin
    const removeTestAdmin = (groupId, memberId) => {
        if (user || !__DEV__) {
            throw new Error('Temporary guest testing only.');
        }

        if (String(memberId) === 'guest-owner') {
            throw new Error('Cannot demote the group creator.');
        }

        setGroups((previous) =>
            previous.map((group) =>
                String(group.id) === String(groupId)
                    ? {
                        ...group,
                        members: (group.members || []).map((member) =>
                            String(member.id) === String(memberId)
                                ? { ...member, role: 'member' }
                                : member
                        ),
                    }
                    : group
            )
        );
    };


    const leaveGroup = async (groupId) => {
        if (!user) {
            throw new Error('Guest groups cannot be left. Delete the test group instead.');
        }

        // Remove the signed-in user's membership
        await removeGroupMember(groupId, user.id ?? user.user_id);
    };

    const deleteGroup = async (groupId) => {
        if (user) {
            // Delete from the backend first
            await apiFetch(`/groups/${groupId}`, {
                method: 'DELETE',
            });
        }

        // Remove the group locally
        setGroups((previous) =>
            previous.filter(
                (group) => String(group.id) !== String(groupId)
            )
        );

        // Remove its associated group calendar
        const groupCalendarIds = calendarsRef.current
            .filter(
                (calendar) =>
                    calendar.type === 'group' &&
                    String(calendar.groupId) === String(groupId)
            )
            .map((calendar) => String(calendar.id));

        setCalendars((previous) =>
            previous.filter(
                (calendar) =>
                    !(
                        calendar.type === 'group' &&
                        String(calendar.groupId) === String(groupId)
                    )
            )
        );

        setSelectedCalendarIds((previous) =>
            previous.filter(
                (id) => !groupCalendarIds.includes(String(id))
            )
        );
    };


    // Remove an imported calendar from a group without deleting its events
    const unshareCalendarFromGroup = (groupId, calendarId) => {
        setGroups((previous) =>
            previous.map((group) => {
                if (String(group.id) !== String(groupId)) {
                    return group;
                }

                return {
                    ...group,
                    sharedCalendars: (group.sharedCalendars || []).filter(
                        (item) =>
                            String(item.calendarId) !== String(calendarId)
                    ),
                };
            })
        );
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

    const updateCalendar = async (calendarId, updates) => {
        const target = calendarsRef.current.find(
            (c) => String(c.id) === String(calendarId) || String(c.backendId) === String(calendarId)
        );
        const backendId = target?.backendId || (target?.id !== 'personal' ? target?.id : null);

        if (user && backendId) {
            try {
                await updateCalendarApi(backendId, updates);
            } catch (error) {
                console.error(`Failed to update calendar ${backendId}:`, error.message);
                throw error;
            }
        }

        setCalendars((previous) =>
            previous.map((c) =>
                String(c.id) === String(calendarId) || String(c.backendId) === String(calendarId)
                    ? { ...c, ...updates }
                    : c
            )
        );
    };

    const deleteCalendars = async (calendarIds) => {
        const idsToDelete = new Set(calendarIds.map(String));

        if (user) {
            const deletePromises = [];
            for (const cal of calendarsRef.current) {
                if (idsToDelete.has(String(cal.id)) && cal.type === 'personal') {
                    const backendId = cal.backendId || (cal.id !== 'personal' ? cal.id : null);
                    // Do not delete root personal calendar on backend
                    if (backendId && cal.id !== 'personal') {
                        deletePromises.push(
                            deleteCalendarApi(backendId).catch((error) => {
                                console.error(`Failed to delete calendar ${backendId}:`, error.message);
                            })
                        );
                    }
                }
            }
            if (deletePromises.length > 0) {
                await Promise.all(deletePromises);
            }
        }

        setCalendars((previous) =>
            previous.filter(
                (calendar) =>
                    !(
                        idsToDelete.has(String(calendar.id)) &&
                        calendar.type === 'personal' &&
                        calendar.id !== 'personal'
                    )
            )
        );

        setSelectedCalendarIds((previous) =>
            previous.filter((id) => !idsToDelete.has(String(id)))
        );
    };

    const importCalendar = async ({ url, name, color }) => {
        if (!user) {
            throw new Error('You must be logged in to import an external calendar.');
        }

        const data = await importCalendarApi({ url, name, color });
        const created = data.calendar;
        const newCal = {
            id: String(created.id),
            backendId: String(created.id),
            name: created.name,
            color: color || '#3B82F6',
            type: 'personal',
            groupId: null,
            source: created.source || 'ics_feed',
            syncUrl: created.sync_url || url,
            lastSyncedAt: created.last_synced_at || new Date().toISOString(),
        };

        // Cache the newly created calendar with chosen color so mergeServerCalendars preserves it
        calendarsRef.current = [
            ...calendarsRef.current.filter(
                (c) => String(c.id) !== String(newCal.id) && String(c.backendId) !== String(newCal.id)
            ),
            newCal,
        ];
        setCalendars(calendarsRef.current);
        setSelectedCalendarIds((previous) =>
            previous.includes(newCal.id) ? previous : [...previous, newCal.id]
        );

        // Mark fetch timestamp fresh since newCal is already merged into local state
        lastCalendarsFetchedAtRef.current = Date.now();

        return { ...data, calendar: newCal };
    };

    const syncCalendar = async (calendarId) => {
        const target = calendarsRef.current.find(
            (c) => String(c.id) === String(calendarId) || String(c.backendId) === String(calendarId)
        );
        const backendId = target?.backendId || (target?.id !== 'personal' ? target?.id : null);

        if (!user || !backendId) {
            throw new Error('Cannot sync this calendar.');
        }

        const data = await syncCalendarApi(backendId);

        const nowIso = new Date().toISOString();
        setCalendars((previous) =>
            previous.map((c) =>
                String(c.id) === String(calendarId) || String(c.backendId) === String(calendarId)
                    ? { ...c, lastSyncedAt: nowIso }
                    : c
            )
        );

        return data;
    };

    // Wait until saved data is restored
    if (!loaded) {
        return null;
    }

    return (
        <CalendarContext.Provider
            value={{
                calendars,
                addCalendar,
                updateCalendar,
                deleteCalendars,
                importCalendar,
                syncCalendar,
                refreshCalendars,
                groups,
                addGroup,
                createGroup,
                refreshGroups,
                addGroupMember,
                inviteGroupMember,
                groupInvites,
                refreshGroupInvites,
                respondToGroupInvite,
                removeGroupMember,
                makeGroupAdmin,
                removeTestAdmin,
                leaveGroup,
                deleteGroup,
                toggleFavoriteGroup,
                shareCalendarWithGroup,
                unshareCalendarFromGroup,
                addGroupCalendar,
                selectedCalendarIds,
                toggleCalendar,
            }}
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