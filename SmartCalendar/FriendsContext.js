import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
} from 'react';
import { useAuth } from './AuthContext';
import {
    fetchFriendsApi,
    sendFriendRequestApi,
    deleteFriendshipApi,
    fromApiFriend,
} from './api';

const defaultProfilePicture = require('./default_profile_image.png');
const STALE_TIME_MS = 30000; // 30 seconds

const FriendsContext = createContext(null);

export function FriendsProvider({ children }) {
    const { user } = useAuth();
    const [friends, setFriends] = useState([]);
    const [sentRequestIds, setSentRequestIds] = useState([]);

    const lastFetchedAtRef = useRef(0);
    const inFlightPromiseRef = useRef(null);

    // Fetch friends list from backend (cached for 30s & deduplicated)
    const refreshFriends = useCallback(async (options = {}) => {
        if (!user) return;
        const force = options?.force === true;

        const now = Date.now();
        if (!force && now - lastFetchedAtRef.current < STALE_TIME_MS) {
            return;
        }

        if (inFlightPromiseRef.current) {
            return inFlightPromiseRef.current;
        }

        const fetchPromise = (async () => {
            try {
                const serverFriendships = await fetchFriendsApi();
                const currentUserId = user.id ?? user.user_id;
                const mapped = serverFriendships.map((row) =>
                    fromApiFriend(row, currentUserId)
                );
                setFriends(mapped);
                lastFetchedAtRef.current = Date.now();
            } catch (error) {
                console.error('Failed to load friends:', error.message);
            } finally {
                inFlightPromiseRef.current = null;
            }
        })();

        inFlightPromiseRef.current = fetchPromise;
        return fetchPromise;
    }, [user]);

    // Refresh friends when signed-in user changes or mounts
    useEffect(() => {
        if (user) {
            refreshFriends({ force: true });
        } else {
            setFriends([]);
            setSentRequestIds([]);
        }
    }, [user, refreshFriends]);

    const addFriend = async (person) => {
        const friendObj = {
            ...person,
            id: String(person.id),
            name: person.name,
            username: person.username,
            profilePicture: person.profilePicture || defaultProfilePicture,
        };

        if (user) {
            try {
                setSentRequestIds((prev) => [...prev, String(person.id)]);
                const res = await sendFriendRequestApi(person.id, 'pending');
                lastFetchedAtRef.current = Date.now();

                // If mutually accepted, append to accepted friends list
                if (res?.status === 'accepted') {
                    setFriends((currentFriends) => {
                        const alreadyFriends = currentFriends.some(
                            (friend) => String(friend.id) === String(person.id)
                        );
                        if (alreadyFriends) return currentFriends;
                        return [...currentFriends, friendObj];
                    });
                }
                return res || { status: 'pending' };
            } catch (error) {
                console.error('Failed to send friend request on backend:', error.message);
                setSentRequestIds((prev) =>
                    prev.filter((id) => id !== String(person.id))
                );
                throw error;
            }
        }

        // Guest mode: update locally
        setFriends((currentFriends) => {
            const alreadyFriends = currentFriends.some(
                (friend) => String(friend.id) === String(person.id)
            );

            if (alreadyFriends) {
                return currentFriends;
            }

            return [...currentFriends, friendObj];
        });

        return { status: 'accepted', friend: friendObj };
    };

    const removeFriend = async (friendIds) => {
        const idsToRemove = (Array.isArray(friendIds) ? friendIds : [friendIds]).map(String);

        // Optimistically remove from local state
        setFriends((currentFriends) =>
            currentFriends.filter(
                (friend) => !idsToRemove.includes(String(friend.id))
            )
        );
        setSentRequestIds((prev) =>
            prev.filter((id) => !idsToRemove.includes(String(id)))
        );

        if (user) {
            try {
                await Promise.allSettled(
                    idsToRemove.map((id) => deleteFriendshipApi(id))
                );
                lastFetchedAtRef.current = Date.now();
            } catch (error) {
                console.error('Failed to remove friend(s) on backend:', error.message);
            }
        }
    };

    return (
        <FriendsContext.Provider
            value={{
                friends,
                sentRequestIds,
                addFriend,
                removeFriend,
                refreshFriends,
            }}
        >
            {children}
        </FriendsContext.Provider>
    );
}

export function useFriends() {
    const context = useContext(FriendsContext);

    if (!context) {
        throw new Error('useFriends must be used within FriendsProvider');
    }

    return context;
}
