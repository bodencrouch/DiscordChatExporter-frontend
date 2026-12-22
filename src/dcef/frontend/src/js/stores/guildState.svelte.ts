import { tick } from 'svelte'
import type { Category, Channel } from "../interfaces";
import { getSearchState } from "../../lib/search/searchState.svelte";
import { isObjectEqual, type MessageLocation } from "../helpers";
import { fetchCategoriesChannelsThreads, fetchGuilds } from "./api";
import { orderedServers, orderedSidebar } from "./sidebarOrder.svelte";
import { serverRail } from "./serverFolders.svelte";
import { getLayoutState } from "./layoutState.svelte";
import { recordConversationVisit } from "./recentConversations";
import { directMessagesId } from "../channelGroups";
import { isDirectMessageClosed, setDirectMessageClosed } from './closedDirectMessages.svelte'
import { archiveRouteState, beginArchiveReadingRestore, cancelArchiveReadingRestore, pushArchiveHistory, replaceArchiveHistory, restoreArchiveHistory, restoredArchiveReadingPosition, restoreReadingPositionOnInitialMount } from './archiveHistory.svelte'

let guilds = $state(await fetchGuilds());
const sidebarServers = $derived(orderedServers(guilds));
const serverRailEntries = $derived(serverRail(sidebarServers));
let previousChannel: { guild: string | null, channel: string } | undefined
const lastChannels = new Map<string | null, string>()
let guildLoad: Promise<boolean> | undefined
let guildRequest = 0
let navigationRevision = 0
let channelDirectoryFailed = $state(false)
let directoryMessage = $state<MessageLocation>()
let retryDirectory: (() => unknown) | undefined
let guildId = $state<string | null>("nonExistingGuildId");  // will be changed before the first load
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

function beginNavigation(retry?: () => unknown, message?: MessageLocation) {
	cancelArchiveReadingRestore()
	const revision = ++navigationRevision
	retryDirectory = retry
	directoryMessage = message
	return () => revision === navigationRevision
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

export const channelMentionGuildContext = Symbol('channel mention guild')

export function getChannelDirectory() {
    return { channels: channelsLookup, threads: threadsLookup }
}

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

export function findThreadStartedByMessage(message: { _id: string; guildId: string | null; channelId: string }) {
	const thread = findThread(message._id)
	if (thread?.categoryId === message.channelId && thread.guildId === message.guildId) return thread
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

type ArchiveHistoryState = {
	guild: string | null
	channel: string | null
	thread: string | null
	channelmessage: string | null
	threadmessage: string | null
	search: string | null
	searchHidden?: boolean
}

const addressKeys = ["guild", "channel", "thread", "channelmessage", "threadmessage", "search"] as const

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
	function stateToParams(state: ArchiveHistoryState) {
		const params = new URLSearchParams()
		for (const key of addressKeys) {
			const value = state[key]
			if (value !== null && (key !== "search" || !state.searchHidden)) params.set(key, value)
		}
		return params.toString()
	}

	/**
	 * Pushes the current state to the browser history if it has changed
	 */
	async function pushState() {
		const state = _getStateObject()
		const previousState = archiveRouteState()
		if (isObjectEqual(state, previousState)) {
			console.log("router - no changes detected")
			return
		}
		const getParams = stateToParams(state)
		pushArchiveHistory(state, `?${getParams}`)
		rememberCurrentConversation()
		console.log("router - pushed", state);
	}

	/**
	 * Replaces the current state in the browser history
	 * Call this after initial app load to set the initial state
	 */
	async function replaceState() {
		const state = _getStateObject()
		const getParams = stateToParams(state)
		replaceArchiveHistory(state, `?${getParams}`)
		console.log("router - replaced", state);
	}


	async function changeGuildId(newGuildId: string | null) {
		if (newGuildId === directMessagesId) {
			newGuildId = null
		}
		const sameGuild = guildId === newGuildId
		if (sameGuild && guildLoad) return guildLoad
		if (sameGuild && !channelDirectoryFailed) return true
		const request = ++guildRequest
		channelDirectoryFailed = false
		if (!sameGuild) {
			if (channelId) {
				lastChannels.set(guildId, channelId)
				previousChannel = { guild: guildId, channel: channelId }
			}
			guildId = newGuildId
			searchState.clearSearch(false)
			searchState.hideSearch()
			baseCategories = []
		}
		const load = (async () => {
			if (!sameGuild) changeChannelId(null, null)
			const loaded = await fetchCategoriesChannelsThreads(newGuildId)
			if (request !== guildRequest) return false
			channelDirectoryFailed = loaded === null
			if (loaded === null) return false
			baseCategories = loaded
			console.log("router - changed guildId", guildId)
			return true
		})()
		guildLoad = load
		try {
			return await load
		} finally {
			if (request === guildRequest) guildLoad = undefined
		}
	}

	// Explicit URL and message jumps retain their own position. Only server
	// navigation restores the previous conversation or opens the first one.
	async function selectServer(id: string | null) {
		const isCurrent = beginNavigation(() => selectServer(id))
		const loaded = await changeGuildId(id)
		if (!isCurrent() || guildId !== id) return
		if (!loaded) {
			layoutState.hideSidePanel()
			await pushState()
			return
		}
		const channels = categories.flatMap(c => c.channels).filter(channel => id !== null || !isDirectMessageClosed(channel._id))
		const next = channels.find(c => c._id === lastChannels.get(id)) || channels[0]
		if (!channelId && next) changeChannelId(next._id, null)
		if (channelId) layoutState.hideSidePanel()
		else layoutState.showSidePanel()
		await pushState()
	}

	function changeChannelId(newChannelId: string | null, newChannelMessageId: string | null, reuseTimeline = false) {
		const keepTimeline = reuseTimeline && channelId === newChannelId
		if (guildId === null && newChannelId) setDirectMessageClosed(newChannelId, false)
		if (channelId === newChannelId && channelMessageId === newChannelMessageId) {
			if (!keepTimeline && newChannelId && (newChannelMessageId || restoredArchiveReadingPosition(guildId, newChannelId))) channelMessageRevision++
			return;
		}

		if (channelId !== newChannelId) {
			if (channelId && newChannelId) previousChannel = { guild: guildId, channel: channelId }
			changeThreadId(null, null)
			layoutState.hideChannelPinned()
		}
		channelId = newChannelId;

		if (channelMessageId !== newChannelMessageId) {
			channelMessageId = newChannelMessageId
			if (!keepTimeline) channelMessageRevision++
		}

		if (!newChannelId) {
			channelMessageId = null
		}
		console.log("router - changed channelId", channelId, "messageId", channelMessageId);
	}


	function changeThreadId(newThreadId: string | null, newThreadMessageId: string | null, reuseTimeline = false) {
		const keepTimeline = reuseTimeline && threadId === newThreadId
		if (threadId === newThreadId && threadMessageId === newThreadMessageId) {
			if (!keepTimeline && newThreadId && (newThreadMessageId || restoredArchiveReadingPosition(guildId, newThreadId))) threadMessageRevision++
			return;
		}

		if (threadId !== newThreadId) {
			layoutState.hideThreadPinned()
			if (newThreadId && layoutState.mobile) searchState.hideSearch()
		}
		threadId = newThreadId;

		if (threadMessageId !== newThreadMessageId) {
			threadMessageId = newThreadMessageId
			if (!keepTimeline) threadMessageRevision++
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
		beginNavigation,
		get channelDirectoryFailed() {
			return channelDirectoryFailed
		},
	get directoryMessage() {
		return channelDirectoryFailed ? directoryMessage : undefined
	},
		retryChannelDirectory() {
			return retryDirectory?.() ?? selectServer(guildId)
		},
		selectServer,
		async returnToPreviousChannel() {
			if (!previousChannel) return
			const destination = previousChannel
			async function openPrevious() {
				const isCurrent = beginNavigation(openPrevious)
				const loaded = await changeGuildId(destination.guild)
				if (!isCurrent() || guildId !== destination.guild) return
				layoutState.hideSidePanel()
				if (!loaded || !isChannel(destination.channel)) return
				changeChannelId(destination.channel, null)
				await pushState()
			}
			await openPrevious()
		},
		changeChannelId,
		changeThreadId,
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


async function restoreGuildState(state: ArchiveHistoryState, restoreReadingPosition = false): Promise<boolean> {
	const destinationChannel = state.thread ?? state.channel
	const destinationMessage = state.thread ? state.threadmessage : state.channelmessage
	const isCurrent = beginNavigation(async () => {
		if (await restoreGuildState(state, restoreReadingPosition)) await guildState.replaceState()
	}, destinationChannel && destinationMessage
		? {guildId: state.guild, channelId: destinationChannel, _id: destinationMessage}
		: undefined)
	const finish = restoreReadingPosition ? beginArchiveReadingRestore() : undefined
	try {
		return await applyGuildHistoryState(state, isCurrent)
	} finally {
		if (finish) {
			await tick()
			finish()
		}
	}
}

async function applyGuildHistoryState(state: ArchiveHistoryState, isCurrent: () => boolean) {
	const loaded = await guildState.changeGuildId(state.guild)
	if (!isCurrent()) return false
	if (!loaded) {
		layoutState.hideSidePanel()
		return false
	}
	// Current permalinks carry the conversation ID. Legacy URLs use a
	// separate thread parameter and may also have a parent-message position.
	const selectedThread = state.thread ?? (state.channel && isThread(state.channel) ? state.channel : null)
	if (selectedThread && isThread(selectedThread)) {
		const parent = categories.flatMap(category => category.channels)
			.find(channel => channel.threads.some(thread => thread._id === selectedThread))
		guildState.changeChannelId(parent?._id ?? null, state.thread ? state.channelmessage : null)
		guildState.changeThreadId(selectedThread, state.thread ? state.threadmessage : state.channelmessage)
	} else {
		guildState.changeChannelId(state.channel, state.channelmessage)
		guildState.changeThreadId(state.thread, state.threadmessage)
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
	return true
}

const guildState = getGuildState();
const layoutState = getLayoutState()
const searchState = getSearchState()

/**
 * Restore the state from the url on initial load
 */
const urlState = guildState.getUrlState()
if (await restoreGuildState(urlState)) {
	restoreReadingPositionOnInitialMount()
	await guildState.replaceState()
}
else replaceArchiveHistory(urlState)




/**
 * Listen for back/forward navigation events and restore the state
 */
window.addEventListener("popstate", async (e) => {
	restoreArchiveHistory(e.state)
	const state: ArchiveHistoryState = e.state && addressKeys.every(key =>
		e.state[key] === null || typeof e.state[key] === 'string') ? e.state : guildState.getUrlState()
	console.log("router - popped", state)
	await restoreGuildState(state, true)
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
