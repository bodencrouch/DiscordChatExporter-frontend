import { derived, readable, writable } from "svelte/store";
import { emojiSkinTones, type EmojiSkinTone } from '../emojis/emojiSkinTones'

export const nameRenderer = writable("nickname");
export const startingDayOfTheWeek = writable(0);
export const locale = writable(navigator.languages[0]?.split('-')[0] || 'en');
export const dateFormat = writable('DD/MM/YYYY');
export const timeFormat = writable('HH:mm');

export const currentUserId = writable('');
export const currentUserName1 = writable('Anonymous');
export const currentUserName2 = writable('click to change');
export const currentUserPhoto = writable('/favicon.png');

export function setCurrentUser(id: string, name1: string, name2: string, photo: string) {
    currentUserId.set(id);
    currentUserName1.set(name1);
    currentUserName2.set(name2);
    currentUserPhoto.set(photo);
}

// for {#key} blocks
export const timestampFormat = derived([dateFormat, timeFormat, locale], ([dateFormat, timeFormat, locale]) => {
    return dateFormat + ' ' + timeFormat + ' ' + locale;
});

export const developerMode = writable(false);
export const theme = writable<"dark" | "midnight" | "light" | "system">("dark");
export const online = writable(false);
export const gifs = writable(true);
export const channelScrollPosition = writable("bottom");
export const hideSpoilers = writable(true);
export const font = writable("ggsans");
export const messageDisplay = writable<"cozy" | "compact">("cozy");
export const chatFontSize = writable(16);
export const messageGroupSpacing = writable(17);
export const motionPreference = writable<'system' | 'reduce' | 'allow'>('system');
export const roleColorDisplay = writable<'name' | 'dot' | 'none'>('name');
export const emojiSkinTone = writable<EmojiSkinTone>('');

const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const deviceReducedMotion = readable(motionQuery.matches, set => {
    const update = () => set(motionQuery.matches);
    update();
    motionQuery.addEventListener('change', update);
    return () => motionQuery.removeEventListener('change', update);
});
export const reducedMotion = derived([motionPreference, deviceReducedMotion], ([preference, device]) =>
    preference === 'reduce' || (preference === 'system' && device));

function withLocalStorage(store, localstorageKey: string, type = "string", normalize?: (value: string) => unknown) {
    const restoredValue = localStorage.getItem(localstorageKey);
    if (restoredValue) {
        if (normalize) {
            store.set(normalize(restoredValue));
        }
        else if (type === "int") {
            store.set(parseInt(restoredValue));
        }
        else if (type === "bool") {
            store.set(restoredValue === "true");
        }
        else {
            store.set(restoredValue);
        }
        console.log("settingsStore - restored", localstorageKey, "from local storage", restoredValue);
    }
    store.subscribe((value) => {
        localStorage.setItem(localstorageKey, value);
    });
}



withLocalStorage(nameRenderer, "nameRenderer", "string");
withLocalStorage(startingDayOfTheWeek, "startingDayOfTheWeek", "int");
withLocalStorage(locale, "locale", "string");
withLocalStorage(dateFormat, "dateFormat2", "string");
withLocalStorage(timeFormat, "timeFormat2", "string");
withLocalStorage(developerMode, "developerMode", "bool");
withLocalStorage(theme, "theme", "string", value => ["midnight", "light", "system"].includes(value) ? value : "dark");
withLocalStorage(online, "online", "bool");
withLocalStorage(gifs, "gifs", "bool");
withLocalStorage(channelScrollPosition, "channelScrollPosition", "string");
withLocalStorage(hideSpoilers, "hideSpoilers", "bool");
withLocalStorage(font, "font", "string");
withLocalStorage(messageDisplay, "messageDisplay", "string", value => value === "compact" ? value : "cozy");
withLocalStorage(motionPreference, "motionPreference", "string", value => value === 'allow' || value === 'reduce' ? value : 'system');
withLocalStorage(roleColorDisplay, 'roleColorDisplay', 'string', value => value === 'dot' || value === 'none' ? value : 'name');
withLocalStorage(emojiSkinTone, 'emojiSkinTone', 'string', value => emojiSkinTones.find(tone => tone.code === value)?.code ?? '');
withLocalStorage(chatFontSize, "chatFontSize", "int", value => {
    const size = Number(value);
    return Number.isInteger(size) && size >= 12 && size <= 24 ? size : 16;
});
withLocalStorage(messageGroupSpacing, "messageGroupSpacing", "int", value => {
    const spacing = Number(value);
    return Number.isInteger(spacing) && spacing >= 0 && spacing <= 24 ? spacing : 17;
});
withLocalStorage(currentUserId, "currentUserId", "string");
withLocalStorage(currentUserName1, "currentUserName1", "string");
withLocalStorage(currentUserName2, "currentUserName2", "string");
withLocalStorage(currentUserPhoto, "currentUserPhoto", "string");


// old localstorage keys that should never be used again for backwards compatibility:
// `dateFormat`, `timeFormat`
