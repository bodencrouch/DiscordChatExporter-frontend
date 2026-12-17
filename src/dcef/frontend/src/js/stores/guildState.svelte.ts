import type { Category, Channel } from "../interfaces";
import { getSearchState } from "../../lib/search/searchState.svelte";
import { isObjectEqual } from "../helpers";
import { fetchCategoriesChannelsThreads, fetchGuilds } from "./api";
import { orderedServers, orderedSidebar } from "./sidebarOrder.svelte";
import { serverRail } from "./serverFolders.svelte";
import { getLayoutState } from "./layoutState.svelte";
import { recordConversationVisit } from "./recentConversations";

let guilds = $state(await fetchGuilds());
const sidebarServers = $derived(orderedServers(guilds));
const serverRailEntries = $derived(serverRail(sidebarServers));
let previousChannel: { guild: string | null, channel: string } | undefined
const lastChannels = new Map<string | null, string>()
let guildRequest = 0
let guildId = $state("nonExistingGuildId");  // will be changed before the first load
let guild = $derived(guilds.find(g => g._id === guildId) || null);

let channelId: string | null = $state(null);
let baseCategories = $state<Category[]>([]);
let categories = $derived(orderedSidebar(guildId, baseCategories));
let channel = $derived(categories.flatMap(c => c.channels).find(c => c._id === channelId) || null);
let channelMessageId = $state<string | null>(null);
let channelMessageRevision = $state(0)

let threadId: string | null  = $state(null);
let thread = $derived(categories.flatMap(c => c.channels).flatMap(c => c.threads).find(t => t._id === threadId) || null);
let threadMessageId: string | null  = $state(null);
let threadMessageRevision = $state(0)

function rememberCurrentConversation() {
	const destination = thread ?? channel
	if (destination) recordConversationVisit(guildId, destination._id)
}

// fast lookups:
// key is channelId, value is channel object
let channelsLookup = $derived.by(() => categories.flatMap(c => c.channels).reduce<Record<string, Category["channels"][number]>>((acc, channel) => {
	acc[channel._id] = channel
	return acc
}, {}));

// key is threadId, value is thread object
let threadsLookup = $derived.by(() => categories.flatMap(c => c.channels).flatMap(c => c.threads).reduce<Record<string, Channel>>((acc, thread) => {
	acc[thread._id] = thread
	return acc
}, {}));


export function isChannel(channelId: string) {
	return channelsLookup[channelId] !== undefined
}
export function isThread(threadId: string) {
	return threadsLookup[threadId] !== undefined
}

export function findChannel(channelId: string) {
	return channelsLookup[channelId]
}

export function findThread(threadId: string) {
	return threadsLookup[threadId]
}

export function findChannelThread(channelOrThreadId: string) {
	if (isChannel(channelOrThreadId)) {
		return findChannel(channelOrThreadId)
	}
	else if (isThread(channelOrThreadId)) {
		return findThread(channelOrThreadId)
	}
	else {
		console.warn("findChannelThread - channel or thread not found", channelOrThreadId)
		return null
	}
}

export function findChannelsByName(channelOrThreadName: string) {
	const lowerCaseName = channelOrThreadName.toLowerCase()
	const foundChannels = categories.flatMap(c => c.channels).filter(c => c.name.toLowerCase().includes(lowerCaseName))
	return foundChannels
}

export function findThreadsByName(channelOrThreadName: string) {
	const lowerCaseName = channelOrThreadName.toLowerCase()
	const foundThreads = categories.flatMap(c => c.channels).flatMap(c => c.threads).filter(t => t.name.toLowerCase().includes(lowerCaseName))
	return foundThreads
}

export function getGuildState() {
	function _getStateObject() {
		return {
			guild: guildId || null,
			channel: channelId || null,
			thread: threadId || null,
			channelmessage: channelMessageId || null,
			threadmessage: threadMessageId || null,
			search: searchState.submittedSearchPrompt || null,
			searchHidden: searchState.searchManuallyHidden,
		}
	}

	function getUrlState() {
		const params = new URLSearchParams(window.location.search)
		function read(key: string) {
			const value = params.get(key)
			return value && value !== "null" && value !== "undefined" ? value : null
		}
		function readId(key: string) {
			const value = read(key)
			// A synthetic channel with ID 0 contains standalone archived threads.
			return value && /^\d{1,24}$/.test(value) && !(key === "channel" && value === "0")
				? value.padStart(24, "0") : value
		}
		return {
			guild: readId("guild"),
			channel: readId("channel"),
			thread: readId("thread"),
			channelmessage: readId("channelmessage"),
			threadmessage: readId("threadmessage"),
			search: read("search")
		}
	}

	/**
	 * Convert the state object to a query string
	 */
	function stateToParams(state) {
		let nonNullState: any = {}  // pretty url without null values
		for (const key in state) {
			if (key === "searchHidden" || (key === "search" && state.searchHidden)) continue
			if (state[key] !== null && state[key] !== undefined) {
				nonNullState[key] = state[key]
			}
		}
		const searchParams = new URLSearchParams(nonNullState);
		const getParams = searchParams.toString()
		return getParams
	}

	/**
	 * Pushes the current state to the browser history if it has changed
	 */
	async function pushState() {
		let state: any = _getStateObject()
		let previousState = window.history.state
		if (isObjectEqual(state, previousState)) {
			console.log("router - no changes detected")
			return
		}
		const getParams = stateToParams(state)
		window.history.pushState(state, `${state.guildId} ${state.channelId}`, `?${getParams}`)
		rememberCurrentConversation()
		console.log("router - pushed", state);
	}

	/**
	 * Replaces the current state in the browser history
	 * Call this after initial app load to set the initial state
	 */
	async function replaceState() {
		const state: any = _getStateObject()
		const getParams = stateToParams(state)
		window.history.replaceState(state, "", `?${getParams}`)
		console.log("router - replaced", state);
	}


	async function changeGuildId(newGuildId: string | null) {
		if (newGuildId === "000000000000000000000000") {
			newGuildId = null
		}
		if (guildId === newGuildId) {
			return;
		}
		const request = ++guildRequest
		if (channelId) {
			lastChannels.set(guildId, channelId)
			previousChannel = { guild: guildId, channel: channelId }
		}
		guildId = newGuildId
		searchState.clearSearch(false)
		searchState.hideSearch()
		baseCategories = []
		await changeChannelId(null, null)
		const loaded = await fetchCategoriesChannelsThreads(newGuildId)
		if (request !== guildRequest) return
		baseCategories = loaded
		console.log("router - changed guildId", guildId);
	}

	// Explicit URL and message jumps retain their own position. Only server
	// navigation restores the previous conversation or opens the first one.
	async function selectServer(id: string | null) {
		await changeGuildId(id)
		if (guildId !== id) return
		const channels = categories.flatMap(c => c.channels)
		const next = channels.find(c => c._id === lastChannels.get(id)) || channels[0]
		if (!channelId && next) await changeChannelId(next._id, null)
		if (channelId) layoutState.hideSidePanel()
		else layoutState.showSidePanel()
		await pushState()
	}

	async function changeChannelId(newChannelId: string | null, newChannelMessageId: string | null) {
		if (channelId === newChannelId && channelMessageId === newChannelMessageId) {
			if (newChannelId && newChannelMessageId) channelMessageRevision++
			return;
		}

		if (channelId !== newChannelId) {
			if (channelId && newChannelId) previousChannel = { guild: guildId, channel: channelId }
			await changeThreadId(null, null)
			layoutState.hideChannelPinned()
		}
		channelId = newChannelId;

		if (channelMessageId !== newChannelMessageId) {
			channelMessageId = newChannelMessageId
			channelMessageRevision++
		}

		if (!newChannelId) {
			channelMessageId = null
		}
		console.log("router - changed channelId", channelId, "messageId", channelMessageId);
	}


	async function changeThreadId(newThreadId: string | null, newThreadMessageId: string | null) {
		if (threadId === newThreadId && threadMessageId === newThreadMessageId) {
			if (newThreadId && newThreadMessageId) threadMessageRevision++
			return;
		}

		if (threadId !== newThreadId) {
			layoutState.hideThreadPinned()
			if (newThreadId && layoutState.mobile) searchState.hideSearch()
		}
		threadId = newThreadId;

		if (threadMessageId !== newThreadMessageId) {
			threadMessageId = newThreadMessageId
			threadMessageRevision++
		}

		if (newThreadId && guildId) {
			layoutState.showThread()
		}
		else {
			threadMessageId = null
			layoutState.hideThread()
		}
		console.log("router - changed threadId", threadId);
	}


	async function comboSetGuildChannelMessage(guildId: string | null, channelOrThreadId: string, messageId: string) {
        await changeGuildId(guildId)
        if (isChannel(channelOrThreadId)) {
          await changeChannelId(channelOrThreadId, messageId)
        //   await changeChannelMessageId(messageId)
        }
        else if (isThread(channelOrThreadId)) {
          await changeThreadId(channelOrThreadId, messageId)
        //   await changeThreadMessageId(messageId)
        }
		else {
		  console.warn("router - comboSetGuildChannelMessage - channel or thread not exported", channelOrThreadId)
		}
    }

	return {
		get guildId() {
			return guildId;
		},
		get guilds() {
			return guilds;
		},
		get sidebarServers() {
			return sidebarServers;
		},
		get serverRail() {
			return serverRailEntries;
		},
		get guild() {
			return guild;
		},
		get channelId() {
			return channelId;
		},
		get categories() {
			return categories;
		},
		get channel() {
			return channel;
		},
		get threadId() {
			return threadId;
		},
		get thread() {
			return thread;
		},
		get channelMessageRevision() {
			return channelMessageRevision
		},
		get channelMessageId() {
			return channelMessageId;
		},
		get threadMessageRevision() {
			return threadMessageRevision
		},
		get threadMessageId() {
			return threadMessageId;
		},
		changeGuildId,
		selectServer,
		async returnToPreviousChannel() {
			if (!previousChannel) return
			const destination = previousChannel
			await changeGuildId(destination.guild)
			if (guildId !== destination.guild || !isChannel(destination.channel)) return
			await changeChannelId(destination.channel, null)
			layoutState.hideSidePanel()
			await pushState()
		},
		changeChannelId,
		changeThreadId,
		comboSetGuildChannelMessage,
		getUrlState,
		pushState,
		replaceState,
	};
}


export function channelOrThreadIdToName(channelId: string) {
	if (!channelId) {
		return null
	}
	const channel = categories.flatMap(c => c.channels).find(c => c._id === channelId)
	if (channel) {
		return channel.name
	}
	const thread = categories.flatMap(c => c.channels).flatMap(c => c.threads).find(t => t._id === channelId)
	if (thread) {
		return thread.name
	}
	return null
}


async function restoreGuildState(state) {
	await guildState.changeGuildId(state.guild);
	// Current permalinks carry the conversation ID. Legacy URLs use a
	// separate thread parameter and may also have a parent-message position.
	const selectedThread = state.thread ?? (state.channel && isThread(state.channel) ? state.channel : null)
	if (selectedThread && isThread(selectedThread)) {
		const parent = categories.flatMap(category => category.channels)
			.find(channel => channel.threads.some(thread => thread._id === selectedThread))
		await guildState.changeChannelId(parent?._id ?? null, state.thread ? state.channelmessage : null)
		await guildState.changeThreadId(selectedThread, state.thread ? state.threadmessage : state.channelmessage)
	} else {
		await guildState.changeChannelId(state.channel, state.channelmessage)
		await guildState.changeThreadId(state.thread, state.threadmessage)
	}

	searchState.setSearchPrompt(state.search, false)
	searchState.search(false)
	if (state.searchHidden || !state.search) searchState.hideSearch()

	if (state.search !== null || state.channel !== null || state.thread !== null) {
		layoutState.hideSidePanel()
	}
	else {
		layoutState.showSidePanel()
	}

	rememberCurrentConversation()
	console.log("router - restored", state);
}

const guildState = getGuildState();
const layoutState = getLayoutState()
const searchState = getSearchState()

/**
 * Restore the state from the url on initial load
 */
let urlState = guildState.getUrlState();
await restoreGuildState(urlState);
await guildState.replaceState()  // set the initial state




/**
 * Listen for back/forward navigation events and restore the state
 */
window.addEventListener("popstate", async (e) => {
	if (e.state) {
		console.log("router - popped", e.state);
		await restoreGuildState(e.state);
	}
})


export async function changeMessageId(channelOrThreadId: string, messageId: string) {
	if (isChannel(channelOrThreadId)) {
		await guildState.changeChannelId(channelOrThreadId, messageId);
		// guildState.changeChannelMessageId(messageId)
		guildState.pushState()
	}
	else if (isThread(channelOrThreadId)) {
		await guildState.changeThreadId(channelOrThreadId, messageId);
		// guildState.changeThreadMessageId(messageId)
		guildState.pushState()
	}
	else {
		console.warn('MessageTimestamp - unknown channel or thread id', channelOrThreadId)
	}
}
