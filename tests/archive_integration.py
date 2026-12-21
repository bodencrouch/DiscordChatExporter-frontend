"""Run against a started DCEF server with a copy of the bundled example imported."""
import argparse
from base64 import b64decode
from copy import deepcopy
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import re
import shutil
from urllib.parse import urlencode
from playwright.sync_api import expect, sync_playwright

BASE = os.getenv('DCEF_URL', 'http://127.0.0.1:21011')
EXAMPLE = 'DiscordChatExporter-frontend'
EXTENDED = os.getenv('DCEF_LONG_FIXTURE') == '1'
FORWARD_TEXT = 'A **forwarded** map for the reading group <a:readingbell:1200000000000000270>'


def create_fixture(destination):
    source = Path(__file__).resolve().parents[1] / 'release/exports/example_guild'
    example = destination / 'example_guild'
    shutil.copytree(source, example)
    path = next(example.glob('*.json'))
    export = json.loads(path.read_text())
    seed = export['messages'][0]
    emoji_file = example / 'readingbell-AB89F.gif'
    emoji_file.write_bytes(b64decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'))
    bell = {
        'id': '1200000000000000270', 'name': 'readingbell', 'code': ':readingbell:',
        'isAnimated': True, 'imageUrl': emoji_file.name,
    }
    remote_emoji = {
        'id': '1200000000000000271', 'name': 'remoteonly', 'code': ':remoteonly:',
        'isAnimated': False, 'imageUrl': 'https://cdn.discordapp.com/emojis/1200000000000000271.png',
    }
    mark_file = example / 'mapmark-CB89F.png'
    shutil.copyfile(next(example.glob('*_Files/*.png')), mark_file)
    map_mark = {
        'id': '1200000000000000272', 'name': 'mapmark', 'code': ':mapmark:',
        'isAnimated': False, 'imageUrl': mark_file.name,
    }
    start = datetime(2024, 1, 1, tzinfo=timezone.utc)
    for number in range(1, 121):
        timestamp = start + timedelta(minutes=10 * number)
        snowflake = (int(timestamp.timestamp() * 1000) - 1420070400000) << 22
        message = deepcopy(seed)
        message.update(id=str(snowflake), timestamp=timestamp.isoformat(),
                       content=f'Archive replay {number:03d}', isPinned=number == 80)
        if number == 120:
            message['content'] += ' <a:readingbell:1200000000000000270> :readingbell: <:remoteonly:1200000000000000271>'
            message['inlineEmojis'] = [bell, remote_emoji]
        export['messages'].append(message)
    export['messageCount'] = len(export['messages'])
    path.write_text(json.dumps(export), encoding='utf-8')

    attachment = example / 'Map #1 % crop-A7E1C.png'
    shutil.copyfile(next(example.glob('*_Files/*.png')), attachment)
    forum_id = '1200000000000000100'
    thread_id = '1200000000000000110'
    dm_id = '1200000000000000120'
    for channel_id, kind, name, parent in (
        (forum_id, 'GuildForum', 'Reading list', export['channel']['categoryId']),
        (thread_id, 'GuildPublicThread', 'First forum post', forum_id),
        (dm_id, 'DirectTextChat', 'Adam', None),
    ):
        extra = deepcopy(export)
        extra['channel'].update(id=channel_id, type=kind, name=name, categoryId=parent)
        if parent == forum_id:
            extra['channel']['category'] = 'Reading list'
        if kind == 'DirectTextChat':
            extra['guild'].update(id='0', name='Direct Messages')
        message = deepcopy(seed)
        message.update(id=str(int(channel_id) + 1000), content=f'Message in {name}', isPinned=False)
        if channel_id == thread_id:
            message['reference'] = {
                'type': 'Forward',
                'guildId': export['guild']['id'],
                'channelId': export['channel']['id'],
                'messageId': seed['id'],
            }
            message['forwardedMessage'] = {
                'timestamp': seed['timestamp'],
                'timestampEdited': None,
                'content': FORWARD_TEXT,
                'attachments': [{
                    'id': '1200000000000000250',
                    'url': attachment.name,
                    'fileName': attachment.name,
                    'fileSizeBytes': attachment.stat().st_size,
                }],
                'embeds': [{
                    'title': 'Trail map',
                    'description': 'Read the map key <:mapmark:1200000000000000272>',
                    'fields': [],
                    'inlineEmojis': [map_mark],
                }],
                'stickers': [],
            }
            message['interaction'] = {
                'id': '1200000000000000260',
                'name': 'route',
                'user': deepcopy(seed['author']),
            }
        extra['messages'] = [] if kind == 'GuildForum' else [message]
        extra['messageCount'] = len(extra['messages'])
        (example / f'{name}.json').write_text(json.dumps(extra), encoding='utf-8')



def verify(browser, width):
    page = browser.new_page(viewport={'width': width, 'height': 780}, has_touch=width < 800)
    chromium = browser.browser_type.name == 'chromium'
    if chromium:
        page.context.grant_permissions(['clipboard-read', 'clipboard-write'])
    failures = []
    remote_emoji_requests = []
    if EXTENDED:
        page.add_init_script("localStorage.setItem('online', 'false')")
        page.on('request', lambda request: remote_emoji_requests.append(request.url)
                if 'cdn.discordapp.com/emojis/' in request.url else None)
    page.on('pageerror', lambda error: failures.append(error.stack or str(error)))
    page.on('response', lambda response: failures.append(f'{response.status} {response.url}')
            if response.status >= 400 and response.url.startswith(BASE) else None)
    page.goto(BASE)
    servers = page.request.get(f'{BASE}/api/guilds').json()
    guild = next(item for item in servers if item['name'] == 'Example server')
    channels = page.request.get(f'{BASE}/api/guild/channels', params={'guild_id': guild['_id']}).json()
    channel = next(item for item in channels if item['name'] == 'general')
    page.goto(f"{BASE}/?guild={guild['_id']}&channel={channel['_id']}")
    rows = page.locator('main > .channel .message[data-id]')
    expect(rows.last).to_be_visible()
    page.wait_for_function("Array.from(document.querySelectorAll('main > .channel .avatar img')).some(img => img.naturalWidth > 0)")

    if EXTENDED:
        expect(rows.last).to_contain_text('Archive replay 120')
        images = rows.last.get_by_alt_text('readingbell', exact=True)
        expect(images).to_have_count(2)
        expect(images.first).to_have_attribute('src', re.compile(r'^/input/.+readingbell-AB89F.gif$'))
        expect(rows.last.get_by_text(':remoteonly:', exact=True)).to_be_visible()
        expect(rows).to_have_count(50)
        scroller = page.locator('main > .channel .scroll-container')
        assert scroller.evaluate('(el) => el.scrollTop > 0')
        page.keyboard.press('PageUp')
        page.wait_for_function("(old) => document.querySelector('main > .channel .scroll-container').scrollTop < old",
                               arg=scroller.evaluate('(el) => el.scrollHeight - el.clientHeight'))
        for size in [75, 100, 121]:
            scroller.evaluate('(el) => el.scrollTop = 0')
            expect(rows).to_have_count(size)
        expect(rows.nth(1)).to_contain_text('Archive replay 001')
        page.get_by_role('button', name='Oldest').click()
        expect(rows.first).to_contain_text(EXAMPLE)
        expect(rows).to_have_count(50)
        scroller.evaluate('(el) => el.scrollTop = el.scrollHeight')
        expect(rows).to_have_count(75)
        page.get_by_role('button', name='Latest ↓').click()
        expect(rows.last).to_contain_text('Archive replay 120')

    page.get_by_title('Pinned messages', exact=True).click()
    pin = page.locator('.pin-messages .message[data-id]').filter(has_text=EXAMPLE)
    expect(pin).to_contain_text(EXAMPLE)
    pin.click(button='right', position={'x': 8, 'y': 8})
    page.get_by_role('menuitem', name='Jump to Message').click()
    expect(page.locator('.pin-messages')).to_have_count(0)
    selected = page.locator('.message.target .message[data-id]')
    expect(selected).to_contain_text(EXAMPLE)

    selected.focus()
    page.keyboard.press('Shift+F10')
    menu = page.get_by_role('menu')
    expect(menu.get_by_role('menuitem', name='Copy Message Link')).to_be_visible()
    if chromium:
        menu.get_by_role('menuitem', name='Copy Message Link').click()
        message_id = selected.get_attribute('data-id')
        expected = f'{BASE}/?' + urlencode({
            'guild': guild['_id'], 'channel': channel['_id'], 'channelmessage': message_id
        })
        page.wait_for_function('async expected => (await navigator.clipboard.readText()) === expected', arg=expected)
        selected.press('Shift+F10')
        menu.get_by_role('menuitem', name='Copy Original Discord Link', exact=True).click()
        original_url = f"https://discord.com/channels/{int(guild['_id'])}/{int(channel['_id'])}/{int(message_id)}"
        page.wait_for_function('async expected => (await navigator.clipboard.readText()) === expected', arg=original_url)
        other = page.context.browser.new_page()
        other.goto(expected)
        expect(other.locator(f'.message.target [data-id="{message_id}"]')).to_contain_text(EXAMPLE)
        other.close()
        page.bring_to_front()
    else:
        page.keyboard.press('Escape')
        expect(selected).to_be_focused()
    selected.click(button='right', position={'x': 8, 'y': 8})
    menu.get_by_role('menuitem', name='Save Message').click()
    page.reload()
    page.get_by_title('Saved messages', exact=True).click()
    expect(page.get_by_role('dialog', name='Saved messages')).to_contain_text('Adam')
    page.keyboard.press('Escape')

    page.get_by_title('Archived authors', exact=True).click()
    page.locator('aside .author').filter(has_text='Adam').click()
    page.get_by_role('dialog', name='Archived profile').get_by_role('button', name='Search Messages').click()
    expect(page).to_have_url(re.compile('search=from_id%3A'))
    expect(page.locator('.search-results .message[data-id]').first).to_be_visible()
    if EXTENDED:
        page.goto(f"{BASE}/?guild={guild['_id']}")
        if width < 800:
            # The sidebar starts open when the URL specifies only a server.
            expect(page.locator('.categories-wrapper')).to_be_visible()
        page.locator('.categories-wrapper .channel').filter(has_text='Reading list').click()
        page.locator('main > .channel .post').filter(has_text='First forum post').click()
        thread_row = page.locator('main > .thread .message[data-id]').first
        expect(thread_row).to_contain_text('Message in First forum post')
        expect(thread_row).to_contain_text('Adam used /route')
        forward = thread_row.get_by_role('figure', name='Forwarded message')
        expect(forward).to_contain_text('A forwarded map for the reading group')
        expect(forward).to_contain_text('Trail map')
        expect(forward.get_by_alt_text('readingbell', exact=True)).to_have_attribute('src', re.compile('readingbell-AB89F.gif$'))
        expect(forward.get_by_alt_text('mapmark', exact=True)).to_have_attribute('src', re.compile('mapmark-CB89F.png$'))
        page.wait_for_function("Array.from(document.querySelectorAll('[data-forwarded] img.message-emoji')).every(img => img.naturalWidth > 0)")
        original = forward.get_by_role('link', name='View original message').get_attribute('href')
        assert original.startswith(BASE + '/?guild=')
        original_tab = browser.new_page()
        original_tab.goto(original)
        expect(original_tab.locator('.message.target')).to_contain_text(EXAMPLE)
        original_tab.close()
        page.bring_to_front()
        thread_id = page.evaluate("new URLSearchParams(location.search).get('thread')")
        for prompt in ('reading group', 'has:file', 'has:image', 'has:embed', 'file:Map', 'extension:png'):
            result_count = page.request.get(f'{BASE}/api/guild/search/count', params={
                'guild_id': guild['_id'], 'prompt': f"in_id:{thread_id} {prompt}",
            })
            assert result_count.json() == 1, prompt
        image = forward.locator('.image-attachments-wrapper img')
        expect(image).to_have_attribute('src', re.compile(r'Map%20%231%20%25%20crop'))
        page.wait_for_function("document.querySelector('.image-attachments-wrapper img')?.naturalWidth > 0")
        if chromium:
            image.click(button='right')
            menu = page.get_by_role('menu', name='Actions')
            menu.get_by_role('menuitem', name='Copy Text', exact=True).click()
            page.wait_for_function(
                'async text => (await navigator.clipboard.readText()) === text',
                arg=FORWARD_TEXT,
            )
        image.click()
        expect(page.locator('.gallery-wrapper .imgbox img')).to_be_visible()
        page.keyboard.press('Escape')
        expect(page.locator('.gallery-wrapper .imgbox img')).to_have_count(0)
        if chromium:
            thread_row.click(button='right', position={'x': 8, 'y': 8})
            page.get_by_role('menuitem', name='Copy Message Link', exact=True).click()
            link = page.evaluate('navigator.clipboard.readText()')
            assert link.startswith(BASE)
            page.goto(link)
            expect(page.locator('main > .thread .message.target')).to_contain_text('Message in First forum post')

        home = '0' * 24
        dms = page.request.get(f'{BASE}/api/guild/channels', params={'guild_id': home}).json()
        dm = next(item for item in dms if item['name'] == 'Adam')
        page.goto(f"{BASE}/?channel={dm['_id']}")
        dm_row = page.locator('main > .channel .message[data-id]').first
        expect(dm_row).to_contain_text('Message in Adam')
        if chromium:
            dm_row.click(button='right', position={'x': 8, 'y': 8})
            page.get_by_role('menuitem', name='Copy Message Link', exact=True).click()
            link = page.evaluate('navigator.clipboard.readText()')
            assert link.startswith(BASE + '/?channel=')
            page.goto(link)
            expect(page.locator('main > .channel .message.target')).to_contain_text('Message in Adam')

    assert not failures, failures
    assert not remote_emoji_requests, remote_emoji_requests
    page.close()
    print(f'{browser.browser_type.name} {width}px real server: import, media, pins, menus, bookmarks, author search'
          + (', clipboard' if chromium else '')
          + (', bidirectional pagination, forum and DM navigation' if EXTENDED else ''))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--prepare', type=Path, metavar='EXPORTS', help='Create an expanded fixture and exit')
    options = parser.parse_args()
    if options.prepare:
        create_fixture(options.prepare)
        raise SystemExit
    with sync_playwright() as playwright:
        browser_type = getattr(playwright, os.getenv('DCEF_BROWSER', 'chromium'))
        browser = browser_type.launch(executable_path=os.getenv('CHROME_BIN'))
        for width in (1280, 390):
            verify(browser, width)
        browser.close()
