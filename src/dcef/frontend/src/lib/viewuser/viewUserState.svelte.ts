import type { Author, ReactionUser } from "../../js/interfaces";

let user: Author | ReactionUser | null = $state(null);
let anchor: HTMLElement | null = $state.raw(null)

export function getViewUserState() {
    return {
        get user() { return user; },
        get anchor() { return anchor },
        get shown() { return user !== null; },
        setUser(newUser: Author | ReactionUser | null, opener: HTMLElement | null = null) {
            if (opener && opener === anchor && user?._id === newUser?._id) {
                user = null
                anchor = null
                return
            }
            user = newUser
            anchor = newUser ? opener : null
        },
    };
}
