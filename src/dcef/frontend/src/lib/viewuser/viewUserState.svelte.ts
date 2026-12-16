import type { Author, ReactionUser } from "../../js/interfaces";

let user: Author | ReactionUser | null = $state(null);

export function getViewUserState() {
    return {
        get user() { return user; },
        get shown() { return user !== null; },
        setUser(newUser: Author | ReactionUser | null) { user = newUser; },
    };
}
