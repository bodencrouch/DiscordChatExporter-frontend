<script lang="ts">
    import type { Category } from '../../js/interfaces'
    import { archive, markRead } from '../../js/stores/archive.svelte'
    import MenuChannel from "./MenuChannel.svelte";
    import { showMenu, copyItem, type MenuItem } from "../../js/stores/menuStore";
    import { getGuildState } from "../../js/stores/guildState.svelte";
    import Icon from "../icons/Icon.svelte";

	let { category }: { category: Category & { msg_count?: number } } = $props();

	let isOpen = $state(function() {
        /** returns true if category is not closed */

		let json = localStorage.getItem('closedCategoryIds') ?? '[]';
		let closedCategoryIds = JSON.parse(json);
		return !closedCategoryIds.includes(category._id);
	}())

    function toggle() {
        isOpen = !isOpen
		console.log('categories - saving to local storage', isOpen, category._id)
		saveToLocalStorage(isOpen, category._id);
    }

	function saveToLocalStorage(isOpen: boolean, categoryId: string) {
		let json = localStorage.getItem('closedCategoryIds') ?? '[]';
		let closedCategoryIds = JSON.parse(json);
		if (isOpen) {
			closedCategoryIds = closedCategoryIds.filter((id: string) => id != categoryId);
		} else {
			if (!closedCategoryIds.includes(categoryId)) {
				closedCategoryIds.push(categoryId);
			}
		}
		json = JSON.stringify(closedCategoryIds);
		localStorage.setItem('closedCategoryIds', json);
	}

    function onCategoryRightClick(e: MouseEvent, id: string, name: string) {
        const items: MenuItem[] = [
            {name: isOpen ? 'Collapse Category' : 'Expand Category', action: toggle},
            copyItem('Copy Category Name', name || 'Uncategorized', true)
        ]
        const channels = category.channels.flatMap(channel => [channel._id, ...channel.threads.map(thread => thread._id)])
        if (channels.some(channel => archive.unread[channel])) {
            items.unshift({name: 'Mark as Read', action: () => markRead(...channels)})
        }
        if (id && /^\d+$/.test(id) && BigInt(id)) items.push(copyItem('Copy Category ID', BigInt(id).toString()))
        showMenu(e, items)
    }

    const guildState = getGuildState()
</script>


<div data-context data-keyboard-item role="button" tabindex="0" aria-expanded={isOpen} class="category" on:click={toggle} on:contextmenu|preventDefault={(e) => onCategoryRightClick(e, category._id, category.name)}>
    <div  class="icon-dropdown {isOpen? '' : 'rotate'}">
		<Icon name="other/dropdown" width={13} />
	</div>
    <span title={category.msg_count === undefined ? undefined : `${category.msg_count} messages`}>{category.name || "Uncategorized"}</span>
</div>
{#each category.channels as channel}
    {#if isOpen || channel._id == guildState.channelId}
        <MenuChannel channel={channel} />
    {/if}
{/each}


<style>
	.category {
		display: flex;
		align-items: center;
		font-size: 12px;
		text-transform: uppercase;
		color: #80848E;;
		cursor: pointer;
        user-select: none;
		letter-spacing: 0.24px;

        margin: 16px 0px 0px 0px;
        font-weight: 600;
	}
    .category:hover {
        color: #DBDEE1;
    }
    .icon-dropdown {
		margin-right: 2px;
        transition: transform 0.2s ease-in-out;
    }
	.icon-dropdown.rotate {
		transform: rotate(-90deg);
	}
</style>