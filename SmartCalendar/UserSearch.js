import { useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { searchUsers } from './api';

// wait for a typing pause so each keystroke isn't a request
const DEBOUNCE_MS = 300;

export function useUserSearch(query, groupId) {
    const { user } = useAuth();
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        const term = query.trim();

        if (!user || !term) {
            setResults([]);
            setLoading(false);
            setError(null);
            return;
        }

        let active = true;
        setLoading(true);

        const timer = setTimeout(() => {
            searchUsers(term, groupId)
                .then((users) => {
                    if (active) {
                        setResults(users);
                        setError(null);
                    }
                })
                .catch((searchError) => {
                    if (active) setError(searchError.message);
                })
                .finally(() => {
                    if (active) setLoading(false);
                });
        }, DEBOUNCE_MS);

        // drop responses for a query the user has already typed past
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [query, groupId, user]);

    return { results, loading, error };
}
