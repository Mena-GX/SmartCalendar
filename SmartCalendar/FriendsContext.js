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
    fetchFriendRequestsApi,
    sendFriendRequestApi,
    respondFriendRequestApi,
    deleteFriendshipApi,
} from './api';

const defaultProfilePicture = require('./default_profile_image.png');
const STALE_TIME_MS = 30000; // 30 seconds

const FriendsContext = createContext(null);

function mapFriendship(row, currentUserId) {
    const senderId = String(row.sender_id ?? row.sender?.id ?? '');
    const receiverId = String(row.receiver_id ?? row.receiver?.id ?? '');
    const userId = String(currentUserId);

    let otherPerson;

    if(senderId === userId){
        otherPerson = row.receiver || row.friend || {};
    } else if (receiverId === userId){
        otherPerson = row.sender || row.friend || {};
    } else {
        otherPerson = row.friend || row.receiver || row.sender || {};
    }

    const otherPersonId = 
        otherPerson.id ??
        otherPerson.user_id ??
        (senderId === userId ? receiverId : senderId);

    return {
        id: String(otherPersonId),
        friendshipId: String(row.id ?? row.friendship_id ?? ''),
        name: otherPerson.name || 'Friend',
        username: otherPerson.username || 'user',
        profilePicture: otherPerson.avatar_url
            ? { uri: otherPerson.avatar_url }
            : defaultProfilePicture,
        status: row.status || 'pending',
        createdAt: row.created_at || null,
    };

}

 const getUserId = (user) => user?.id ?? user?.user_id;

export function FriendsProvider({ children }) {
    const { user } = useAuth();
    const currentUserId = user?.id ?? user?.user_id ?? null;

    const [friends, setFriends] = useState([]);
    const [sentRequests, setSentRequests] = useState([]);
    const [pendingRequests, setPendingRequests] = useState([]);

    const lastFetchedAtRef = useRef(0);
    const inFlightPromiseRef = useRef(null);

    // Fetch friends list from backend (cached for 30s & deduplicated)
    const refreshFriends = useCallback(async (options = {}) => {
        if (!currentUserId) return;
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
                const userIdStr = String(currentUserId);

                const [friendshipRows, requestRows] = await Promise.all([
                    fetchFriendsApi(),
                    fetchFriendRequestsApi(),
                ]);

                const mappedFriends = friendshipRows
                    .map((row) => mapFriendship(row, userIdStr))
                    .filter((friend) => friend.status === 'accepted');

                const mappedRequests = requestRows
                    .filter((row) => row.status === 'pending')
                    .map((row) => ({
                        ...mapFriendship(row, userIdStr),
                        senderId: String(
                            row.sender_id ?? row.sender?.id ?? ''
                        ),
                        receiverId: String(
                            row.receiver_id ?? row.receiver?.id ?? ''
                        ),
                    }));

                const outgoing = mappedRequests.filter(
                    (request) => request.senderId === userIdStr
                );

                const incoming = mappedRequests.filter(
                    (request) => request.receiverId === userIdStr
                );

                setFriends(mappedFriends);
                setSentRequests(outgoing);
                setPendingRequests(incoming);

                lastFetchedAtRef.current = Date.now();
            } catch (error) {
                console.error(
                    'Failed to load friends and requests:',
                    error.message
                );
            } finally {
                inFlightPromiseRef.current = null;
            }
        })();

        inFlightPromiseRef.current = fetchPromise;
        return fetchPromise;
    }, [currentUserId]);

    // Refresh friends when signed-in user changes or mounts
    useEffect(() => {
        if (currentUserId) {
            lastFetchedAtRef.current = 0;
            refreshFriends({ force: true });
        } else {
            setFriends([]);
            setSentRequests([]);
            setPendingRequests([]);
            lastFetchedAtRef.current = 0;
            inFlightPromiseRef.current = null;
        }
    }, [currentUserId, refreshFriends]);

    const addFriend = async (person) => {
        if (!user) {
            throw new Error('You must be logged in to add friends');
        }

        try {
            const response = await sendFriendRequestApi(person.id, 'pending');

            await refreshFriends({force: true});

            return response || { status: 'pending'};
        } catch (error) {
            console.error('Failed to send friend request:', error.message);
            throw error;
        }
    };

    const acceptFriendRequest = async (friendshipId) => {
        try {
            await respondFriendRequestApi(friendshipId, true);
            await refreshFriends({force: true});
        } catch (error) {
            console.error('Failed to accept friend request:', error.message);
            throw error;
        }
    };

    const declineFriendRequest = async (friendshipId) => {
        try{
            await respondFriendRequestApi(friendshipId, false);
            await refreshFriends({force: true});
        } catch (error) {
            console.error('Failed to decline friend request:', error.message);
            throw error;
        }
    };

    const removeFriend = async (friendIds) => {
        const idsToRemove = (
            Array.isArray(friendIds) ? friendIds : [friendIds]
        ).map(String);

       const removedFriends = friends.filter((friend) => 
            idsToRemove.includes(String(friend.id))
        );

        setFriends((currentFriends) => 
            currentFriends.filter(
                (friend) => !idsToRemove.includes(String(friend.id))
            )
        );

        if (!user) return;

        try{
            await Promise.all(
                removedFriends.map((friend) =>
                    deleteFriendshipApi(
                        friend.friendshipId || friend.id
                    )
                )
            );

            await refreshFriends({force : true});
        } catch (error) {
            console.error('Failed to remove friend(s):', error.message);

            await refreshFriends({force: true});
            throw error;
        }
    };

    const sentRequestIds = sentRequests.map((request) =>
        String(request.id)
    );

    return (
        <FriendsContext.Provider
            value={{
                friends,
                sentRequests,
                pendingRequests,
                sentRequestIds,
                addFriend,
                removeFriend,
                acceptFriendRequest,
                declineFriendRequest,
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
