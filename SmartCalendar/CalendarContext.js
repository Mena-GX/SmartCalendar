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
import { apiFetch, fromApiGroup, fromApiMember } from './api';

const CalendarContext = createContext(null);
// Local storage for development and guest-mode calendars
const STORAGE_KEY = '@SmartCalendar:localData:v1';

const generateRandomColor = () => {
    return(
        '#' +
        Math.floor(Math.random() * 16777215)
            .toString(16)
            .padStart(6, '0')
    );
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

    // Track when saved data is finished loading
    const [loaded, setLoaded] = useState(false);

    // Keep storage writes in order
    const saveQueue = useRef(Promise.resolve());

    // Latest calendars, for merges that run outside a state update
    const calendarsRef = useRef(calendars);
    calendarsRef.current = calendars;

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

   // Create a group and assign a random color to its creator
const addGroup = (group) => {
    const creator = {
        id: String(
            group.owner_id ?? user?.id ?? user?.user_id ?? 'guest-owner'
        ),
        name: user?.name || user?.username || 'You',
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

    // Merge groups from the backend into local state.
    // replace drops groups the backend didn't return (a full refresh);
    // otherwise the given groups are added or updated.
    const mergeServerGroups = useCallback((serverGroups, replace) => {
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

    // Load the signed-in user's groups from the backend
    const refreshGroups = useCallback(async () => {
        if (!user) return;

        try {
            const data = await apiFetch('/groups/');
            mergeServerGroups(data.groups.map(fromApiGroup), true);
        } catch (error) {
            console.error('Failed to load groups:', error.message);
        }
    }, [user, mergeServerGroups]);

    // Wait for saved data first so it doesn't overwrite the fresh groups
    useEffect(() => {
        if (loaded) {
            refreshGroups();
        }
    }, [loaded, refreshGroups]);

    // Create a group on the backend, or locally in guest mode
    const createGroup = async ({ name, description }) => {
        if (!user) {
            const group = {
                id: Date.now().toString(),
                name,
                description,
                createdAt: new Date().toISOString(),
                image: null,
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

    // Add a new member and assign a random color.
    // Signed-in users add through the backend; guests add locally.
    const addGroupMember = async (groupId, member) => {
        let newMember = member;

        if (user) {
            const data = await apiFetch(`/groups/${groupId}/members`, {
                method: 'POST',
                body: { user_id: member.id },
            });
            newMember = fromApiMember(data.member);
        }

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
                        newMember
                    ),
                };
            })
        );

        return newMember;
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
                };

                return {
                    ...group,
                    sharedCalendars: existingShare
                        ? sharedCalendars.map((item) =>
                            String(item.calendarId) === String(calendarId)
                                ? { ...item, permission }
                                : item
                        )
                        : [...sharedCalendars, updatedShare],
                };
            })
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

    // Wait until saved data is restored
    if (!loaded) {
        return null;
    }

    return (
        <CalendarContext.Provider
            value={{
                calendars, 
                addCalendar,
                groups,
                addGroup,
                createGroup,
                refreshGroups,
                addGroupMember,
                shareCalendarWithGroup,
                unshareCalendarFromGroup,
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