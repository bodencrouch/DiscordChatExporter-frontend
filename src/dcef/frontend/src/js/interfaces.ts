export interface Guild {
	_id: string;
	name: string;
	icon: Asset;
	msg_count: number;
}

export interface ConversationDestination {
	categoryId?: string;
	parentId?: string;
	guild: string | null;
	channel?: string;
	name: string;
	detail: string;
	kind: 'server' | 'home' | 'channel' | 'forum' | 'thread' | 'post' | 'dm';
}

export interface Category {
	_id: string;
	name: string;
	position?: number | null;
	msg_count?: number;
	channels: (Channel & { threads: Channel[] })[]
}

export interface Asset {
	id?: string;
	fileName?: string;
	durationSecs?: number;
	waveform?: string;
	spoiler?: boolean;
	_id: string;
	originalPath: string;
	localPath: string;
	remotePath: string;
	path: string;
	extension: string;
	type: "image" | "video" | "audio" | "unknown";
	width: number;
	height: number;
	sizeBytes: number;
	filenameWithHash: string;
	filenameWithoutHash: string;
	colorDominant: null | [number, number, number];
	colorPalette: null | [number, number, number][];
}

export interface ForumTag {
	id: string;
	name: string;
	emoji?: string;
}

export interface Channel {
	_id: string;
	type: string | number;
	position?: number | null;
	categoryPosition?: number | null;
	lastMessageId?: string | null;
	forumTags?: ForumTag[];
	appliedForumTagIds?: string[];
	forumLayout?: 'list' | 'gallery';
	forumSort?: 'activity' | 'newest';
	categoryId: string;
	category: string;
	name: string;
	topic: string | null;
	guildId: string;
	msg_count: number;
}

export type ChannelMention = Pick<Channel, '_id' | 'type' | 'name' | 'guildId'>

export interface Role {
	_id: string;
	name: string;
	color: null | string;
	position: number;
	hoist?: boolean;
	isHoisted?: boolean;
}

export interface Author {
	name: string;
	nickname: string;
	color: string;
	isBot: boolean;
	avatar: Asset | null;
	roles?: Role[];
	_id: string;
}

export interface Sticker {
	name: string;
	format: "Png" | "Apng" | "Lottie";
	_id: string;
	source: Asset;
}

export interface Emoji {
	_id: string;
	name: string;
	isAnimated: boolean;
	image: Asset | null;
	source: "default" | "custom";
	guildId: string | null;
}

export interface ReactionUser {
	name: string;
	nickname: string;
	isBot: boolean;
	avatar: Asset | null;
	_id: string;
}

export interface Reaction {
	emoji: Emoji;
	count: number;
	local?: boolean;
	users?: ReactionUser[] | null;
}

export interface Mention {
	avatar?: Asset | null;
	color?: string | null;
	roles?: Role[];
	name: string;
	discriminator: string;
	nickname: string;
	isBot: boolean;
	_id: string;
}

export interface Embed {
	title: string;
	url: string;
	timestamp: string | null;
	description: string;
	thumbnail: Asset;
	images: Asset[];
	image?: Asset;
	video?: Asset;
	inlineEmojis?: Emoji[];
	emotes?: Emoji[];
	fields: {
		name: string;
		value: string;
		isInline: boolean;
	}[];
	color?: string;
	author?: {
		name: string;
		url: string;
		icon?: Asset;
	};
	footer?: {
		text: string;
		icon: Asset;
	};
}

export interface PollAnswer {
	answer_id?: string | number;
	id?: string | number;
	text?: string;
	poll_media?: {
		text?: string;
		emoji?: {
			id?: string | number;
			name?: string;
		};
	};
	emoji?: {
		id?: string | number;
		name?: string;
	};
}

export interface PollResultsAnswerCount {
	answer_id?: string | number;
	id?: string | number;
	count?: number;
	votes?: number;
}

export interface Poll {
	allow_multiselect?: boolean;
	expiry?: string | null;
	question?: {
		text?: string;
	};
	answers?: PollAnswer[];
	results?: {
		is_finalized?: boolean;
		total_votes?: number;
		answer_counts?: PollResultsAnswerCount[];
	};
}

export interface ForwardedMessage {
	components?: unknown[] | null;
	componentText?: string;
	flags?: number | string;
	poll?: Poll | null;
	timestamp?: string | null;
	timestampEdited?: string | null;
	content: string;
	attachments?: Asset[];
	embeds?: Embed[];
	stickers?: Sticker[];
	emotes?: Emoji[];
	roles?: Role[];
	channels?: ChannelMention[];
}

export interface MessageContent {
	timestamp: string;
	content: string;
}


export interface Message {
	flags?: number | string;
	_id: string;
	type: string | number;
	timestamp: string;
	timestampEdited: string | null;
	callEndedTimestamp: string | null;
	isPinned: boolean;
	isDeleted?: boolean;
	content: MessageContent[];
	author: Author;
	stickers: Sticker[] | null;
	reactions?: Reaction[] | null;
	emotes?: Emoji[] | null;
	roles?: Role[];
	channels?: ChannelMention[];
	mentions: Mention[] | null;
	attachments: Asset[] | null;
	embeds: Embed[] | null;
	reference: {
		type?: string;
		messageId: string;
		channelId: string;
		guildId: string | null;
		message?: Message | null;
	} | null;
	referencedMessage?: Message | null;
	forwardedMessage?: ForwardedMessage | null;
	interaction?: {
		name?: string | null;
		user?: (Partial<Author> & { id?: string }) | null;
	} | null;
	poll?: Poll | null;
	components?: unknown[] | null;
	componentText?: string;
	inlineEmojis?: any[] | null;
	guildId: string;
	channelId: string;
	channelName: string;
	thread?: Channel;            // if message type is "ThreadCreated"
}

export interface MessageIdLoad {
	_id: string;
	loaded: boolean;
}
