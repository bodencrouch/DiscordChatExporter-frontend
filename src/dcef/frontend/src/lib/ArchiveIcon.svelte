<script lang="ts">
    const paths = {
        bell: 'M18 8a6 6 0 0 0-12 0c0 6-3 8-3 8h18s-3-2-3-8zM10 20a2 2 0 0 0 4 0',
        bellOff: 'M3 3l18 18M7 7a5 5 0 0 0-1 3c0 5-3 6-3 8h15M11 4a6 6 0 0 1 7 6c0 1.5.3 2.8.8 3.7M10 21a2 2 0 0 0 4 0',
        inbox: 'M3 14l3-9h12l3 9v5H3zM3 14h5l2 3h4l2-3h5',
        media: 'M3 4h18v16H3zM3 17l5-5 4 4 3-3 6 6M16 8h.01',
        play: 'M8 5l12 7-12 7z',
        fullscreen: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
        fullscreenExit: 'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3',
        saved: 'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z',
        members: 'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M16 4a3.5 3.5 0 0 1 0 7m1 3a5 5 0 0 1 5 5v2',
        premium: 'M3 9l4-5h10l4 5-9 11zM3 9h18M9 9l3 11 3-11',
        shop: 'M4 8h16l1 13H3zM8 9V6a4 4 0 0 1 8 0v3',
        addMember: 'M14 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M19 7v8m-4-4h8',
        phone: 'M6.2 3H4.5A1.5 1.5 0 0 0 3 4.6C3.8 13 11 20.2 19.4 21a1.5 1.5 0 0 0 1.6-1.5v-1.7a1.5 1.5 0 0 0-1-1.4l-3.3-1.2a1.5 1.5 0 0 0-1.6.4l-1.2 1.2a15.9 15.9 0 0 1-6.7-6.7l1.2-1.2a1.5 1.5 0 0 0 .4-1.6L7.6 4a1.5 1.5 0 0 0-1.4-1z',
        video: 'M3 6h12a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM16 10l6-4v12l-6-4',
        copy: 'M9 9h11v12H9zM15 6V3H4v12h2',
        link: 'M10 13a4.5 4.5 0 0 0 6 .5l4-4a4.5 4.5 0 0 0-6-6l-2 2M14 11a4.5 4.5 0 0 0-6-.5l-4 4a4.5 4.5 0 0 0 6 6l2-2',
        more: 'M5 12h.01M12 12h.01M19 12h.01',
        folder: 'M3 6h6l2 2h10v11H3z',
        reaction: 'M21 13a9 9 0 1 1-10-10M16 6h6m-3-3v6M8 10h.01M14 10h.01M8 14c1.5 3 5 3 7 0',
        emoji: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM9 10h.01m5.99 0h.01M8.5 14a4 4 0 0 0 7 0',
        gift: 'M4 10h16v11H4zM3 6h18v4H3zM12 6v15m0-15H8.5a2 2 0 1 1 1.7-3L12 6l1.8-3a2 2 0 1 1 1.7 3H12',
        sticker: 'M14 21H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8zm0 0v-4a3 3 0 0 1 3-3h4M8 9h.01m4.99 0h.01M8 13c1 1.5 3 2 4.5.5',
        apps: 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
        unread: 'M12 5H4v14h16v-7M4 7l8 6 3-2M20 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
        close: 'M6 6l12 12M18 6 6 18',
        back: 'M19 12H5m6-6-6 6 6 6',
        forward: 'M5 12h14m-6-6 6 6-6 6',
        edit: 'm14 5 5 5M4 20l5-1L21 7l-4-4L5 15z',
        trash: 'M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7',
        flag: 'M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0',
        reply: 'M10 6l-6 6 6 6m-6-6h9a6 6 0 0 1 6 6v1',
        forwardMessage: 'M14 6l6 6-6 6m6-6h-9a6 6 0 0 0-6 6v1',
        search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
        help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 8a3 3 0 0 1 6 1c0 2-3 2.5-3 5m0 3h.01',
        info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.5',
        mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3m-7 9a7 7 0 0 0 14 0m-7 7v4m-4 0h8',
        headphones: 'M4 14v-2a8 8 0 0 1 16 0v2m-16 0v4a2 2 0 0 0 2 2h1v-6H6a2 2 0 0 0-2 2m16-2v4a2 2 0 0 1-2 2h-1v-6h1a2 2 0 0 1 2 2'
    }
    let { name, size = 20, filled = false }: {name: keyof typeof paths, size?: number, filled?: boolean} = $props()
</script>
<svg width={size} height={size} viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill={filled ? 'currentColor' : 'none'} aria-hidden="true">
    <path d={paths[name]} />
</svg>
