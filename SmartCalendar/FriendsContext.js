import React, {createContext, useContext, useState} from "react";

const FriendsContext = createContext(null);

export function FriendsProvider({children}){
    const [friends, setFriends] = useState([]);

    const addFriend = (person) => {
        setFriends((currentFriends) => {
            const alreadyFriends = currentFriends.some(
                (friend) => friend.id === person.id
            );

            if(alreadyFriends) {
                return currentFriends;
            }

            return [...currentFriends, person];
        });
    };

    const removeFriend = (friendIds) => {
        setFriends((currentFriends) =>
            currentFriends.filter(
                (friend) => !friendIds.includes(friend.id)
            )
        );
    };

    return (
        <FriendsContext.Provider value={{ friends, addFriend, removeFriend }}>
            {children}
        </FriendsContext.Provider>
    )
}

export function useFriends(){
    const context = useContext(FriendsContext);

    if (!context) {
        throw new Error('useFriends must be used within FriendsProvider');
    }

    return context;
}