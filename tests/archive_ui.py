"""Run against a production build served on localhost. All API responses are synthetic."""
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse
from playwright.sync_api import sync_playwright, expect

SERVER = '000001100000000000000001'
CHANNEL = '000001100000000000000002'
THREAD = '000001100000000000000003'
USER = '000001100000000000000004'
BASE = os.getenv('DCEF_URL', 'http://127.0.0.1:5068')
FORUM = '000001100000000000000005'
POST = '000001100000000000000006'
DM = '000001100000000000000007'
HOME = '0' * 24
channels = [
    dict(_id=FORUM, type='GuildForum', name='reading-list', categoryId='1', category='Community',
         topic='Recommendations', msg_count=0, guildId=SERVER),
    dict(_id=POST, type='GuildPublicThread', name='Summer reading', categoryId=FORUM,
         category='reading-list', msg_count=2, guildId=SERVER),
    dict(_id=CHANNEL, type='GuildTextChat', name='general', categoryId='1', category='Community',
         topic='Share updates and ideas here.', msg_count=8, guildId=SERVER),
    dict(_id=THREAD, type='GuildPublicThread', name='Weekend plans', categoryId=CHANNEL,
         category='general', msg_count=3, guildId=SERVER),
]
avatar = dict(path=BASE + '/favicon.png')
names = ['Robin', 'Avery', 'Sam', 'Jules']
colors = ['#82c7ff', '#f4aa81', '#7ed9aa', '#caa1ff']
authors = [dict(id=str(int(USER) + i).zfill(24), key=name, description=name,
                description2=f'{8-i} messages', icon=dict(path=BASE + '/api/portrait/' + str(i))) for i, name in enumerate(names)]
bodies = [
    'Welcome everyone!', 'Has anyone started **The Time Machine** yet?',
    'I finished the first three chapters on the train today.',
    'I love how the whole story starts with a dinner party.',
    'Should we meet on Saturday or Sunday?',
    'Saturday works for me. Same spot at the library?',
    'Yes! I added the details to the **Weekend plans** thread.',
    'I can bring a couple of extra copies.',
]
categories = Path(__file__).resolve().parents[1] / 'src/dcef/backend/fastapi/src/search/search_categories.json'


def api(route):
    url = urlparse(route.request.url)
    params = parse_qs(url.query)
    channel = params.get('channel_id', [CHANNEL])[0]
    if url.path.endswith('search-categories'):
        return route.fulfill(path=categories)
    def portrait(index):
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="{colors[index]}"/><text x="32" y="43" text-anchor="middle" font-family="sans-serif" font-size="32" fill="#202024">{names[index][0]}</text></svg>'
        return route.fulfill(content_type='image/svg+xml', body=svg)
    if '/portrait/' in url.path:
        return portrait(int(url.path[-1]))
    guild = params.get('guild_id', [SERVER])[0]
    if guild == HOME and url.path.endswith('/channels'):
        return route.fulfill(json=[dict(_id=DM, type='DirectTextChat', name='Avery', guildId=HOME, msg_count=8)])
    messages = [
        dict(_id=str(1300000000000000000 + i * 2000000000000).zfill(24), type='Default',
             guildId=guild, channelId=channel, channelName='general', isPinned=i == 4, timestamp=datetime.fromtimestamp(1730014553 + i * 477, timezone.utc).isoformat(),
             author=dict(_id=authors[i % 4]['id'], nickname=names[i % 4], name=names[i % 4],
                         avatar=dict(path=BASE + '/api/portrait/' + str(i % 4)), color=colors[i % 4]),
             content=[dict(content=body)], attachments=[], embeds=[], reactions=[], stickers=[])
        for i, body in enumerate(bodies)
    ]
    page = dict(messages=messages, prevPage=None, nextPage=None)
    route.fulfill(json={
        'guilds': [dict(_id=SERVER, name='Book Club', icon=avatar)],
        'channels': channels, 'messages': page, 'autocomplete': authors,
        'search': page, 'count': 3,
    }.get(url.path.split('/')[-1], []))


def verify_permalink(page, channel, message_id, guild=SERVER, thread=False):
    params = {'channel': channel, 'channelmessage': message_id}
    if guild:
        params['guild'] = guild
    link = f'{BASE}/?' + urlencode(params)
    page.wait_for_function('async link => (await navigator.clipboard.readText()) === link', arg=link)
    other = page.context.browser.new_page()
    other.route('**/api/**', api)
    try:
        other.goto(link)
        panel = 'main > .thread' if thread else 'main > .channel'
        expect(other.locator(f'{panel} .message.target [data-id="{message_id}"]')).to_be_visible()
    finally:
        other.close()
    page.bring_to_front()


def controls(page, width):
    menu = page.get_by_role('menu', name='Actions')
    item = lambda label: menu.get_by_role('menuitem', name=label, exact=True)
    row = page.locator('.channel-wrapper .message[data-id]').last
    row.click(button='right', position={'x': 6, 'y': 12})
    expect(item('Copy Message Link')).to_be_visible()
    bounds = menu.bounding_box()
    assert 0 <= bounds['x'] <= width - bounds['width']
    assert 0 <= bounds['y'] <= 780 - bounds['height']
    page.keyboard.press('End')
    expect(item('Copy Message ID')).to_be_focused()
    page.keyboard.press('ArrowDown')
    expect(item('Copy Text')).to_be_focused()
    page.keyboard.press('Escape')
    expect(menu).to_have_count(0)
    expect(row).to_be_focused()
    page.keyboard.press('Shift+F10')
    expect(item('Copy Text')).to_be_visible()
    page.keyboard.press('Enter')
    expect(menu).to_have_count(0)
    page.wait_for_function('async text => (await navigator.clipboard.readText()) === text', arg=bodies[-1])
    body = row.locator('.message-accessories')
    body.evaluate('(el) => window.getSelection().selectAllChildren(el)')
    body.click(button='right')
    expect(item('Copy Selection')).to_be_visible()
    item('Copy Selection').click()
    page.wait_for_function('async text => (await navigator.clipboard.readText()).trim() === text', arg=bodies[-1])
    page.evaluate('window.getSelection().removeAllRanges()')
    row.locator('.username').click(button='right')
    expect(item('Copy User ID')).to_be_visible()
    expect(item('Copy Message ID')).to_have_count(0)
    item('Profile').click()
    expect(page.locator('#profile')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('#profile')).to_have_count(0)
    row.hover()
    row.get_by_title('Message actions').click()
    expect(item('Save Message')).to_be_visible()
    if os.getenv('SCREENSHOTS'):
        page.screenshot(path=f'{os.environ["SCREENSHOTS"]}/menu-{width}.png')
    item('Copy Message Link').click()
    message_id = row.get_attribute('data-id')
    verify_permalink(page, CHANNEL, message_id)
    row.click(button='right', position={'x': 6, 'y': 12})
    expect(item('Open in Discord')).to_have_count(0)
    item('Copy Original Discord Link').click()
    original = f'https://discord.com/channels/{int(SERVER)}/{int(CHANNEL)}/{int(message_id)}'
    page.wait_for_function('async url => (await navigator.clipboard.readText()) === url', arg=original)
    row.click(button='right', position={'x': 6, 'y': 12})
    item('Copy Message Link').click()
    verify_permalink(page, CHANNEL, message_id)
    if width < 800:
        client = page.context.new_cdp_session(page)
        box = row.bounding_box()
        touch = {'x': box['x'] + 10, 'y': box['y'] + 15}
        client.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [touch]})
        expect(item('Copy Message Link')).to_be_visible()
        client.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        expect(item('Copy Message Link')).to_be_visible()
        page.get_by_label('Dismiss actions').tap(position={'x': 10, 'y': 10})
        expect(menu).to_have_count(0)
        client.detach()
        return
    page.locator('.guild.selected').focus()
    page.keyboard.press('F6')
    expect(page.locator('.categories-wrapper .channel.selected')).to_be_focused()
    page.keyboard.press('F6')
    rows = page.locator('main > .channel .message[data-id]')
    expect(rows.first).to_be_focused()
    page.keyboard.press('ArrowDown')
    expect(rows.nth(1)).to_be_focused()
    page.keyboard.press('Control+c')
    page.wait_for_function('async text => (await navigator.clipboard.readText()) === text', arg=bodies[1])
    page.keyboard.press('Shift+F6')
    expect(page.locator('.categories-wrapper .channel.selected')).to_be_focused()
    page.keyboard.press('Control+/')
    expect(page.get_by_role('dialog', name='Keyboard shortcuts')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.get_by_role('dialog')).to_have_count(0)
    category = page.locator('.categories-wrapper .category').first
    category.click(button='right')
    item('Collapse Category').click()
    page.reload()
    expect(page.locator('.categories-wrapper .category').first).to_have_attribute('aria-expanded', 'false')
    category.click()
    for selector, label in [('.guild.selected', 'Copy Server ID'), ('.categories-wrapper .channel.selected', 'Copy Channel Link'), ('.categories-wrapper .thread', 'Copy Thread Link')]:
        page.locator(selector).first.click(button='right')
        expect(item(label)).to_be_visible()
        page.mouse.click(900, 16)
        expect(menu).to_have_count(0)
    page.keyboard.press('Control+f')
    search = page.get_by_placeholder('Search', exact=True)
    expect(search).to_be_focused()
    page.keyboard.press('ArrowDown')
    expect(page.locator('.item.highlighted')).to_have_count(1)
    page.keyboard.press('Enter')
    expect(search).to_have_value(f'in_id:{int(CHANNEL)} from:')
    page.keyboard.press('Escape')
    page.keyboard.press('Control+p')
    pin = page.locator('.pin-messages .message[data-id]').last
    pin.click(button='right')
    item('Jump to Message').click()
    expect(page.locator('.pin-messages')).to_have_count(0)
    expect(page.locator('.message.target')).to_have_count(1)
    page.keyboard.press('Control+p')
    expect(page.locator('.pin-messages')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('.pin-messages')).to_have_count(0)
    page.keyboard.press('Alt+ArrowDown')
    expect(page).to_have_url(re.compile('channel=' + FORUM))
    page.locator('.guild-name').click()
    expect(item('Browse Channels')).to_be_visible()
    page.keyboard.press('Escape')
    page.keyboard.press('Control+Alt+ArrowDown')
    expect(page).to_have_url(re.compile('channel=' + DM))
    page.locator('.categories-wrapper .channel.selected').click(button='right')
    item('Copy Channel Link').click()
    page.wait_for_function('async text => (await navigator.clipboard.readText()) === text', arg=f'{BASE}/?channel={DM}')
    dm_row = page.locator('main > .channel .message[data-id]').last
    dm_row.hover()
    dm_row.get_by_title('Copy message link', exact=True).click()
    verify_permalink(page, DM, dm_row.get_attribute('data-id'), guild=None)
    page.keyboard.press('Control+Alt+ArrowUp')
    expect(page).to_have_url(re.compile('channel=' + FORUM))
    page.keyboard.press('Alt+ArrowUp')
    expect(page).to_have_url(re.compile('channel=' + CHANNEL))
    page.keyboard.press('Control+b')
    expect(page).to_have_url(re.compile('channel=' + FORUM))
    page.keyboard.press('Alt+ArrowRight')
    expect(page).to_have_url(re.compile('channel=' + CHANNEL))
    page.reload()


def verify_reading_position(page):
    def message_id(index):
        return str(1300000000000000000 + index * 2000000000000).zfill(24)

    def permalink(channel, index):
        return BASE + '/?' + urlencode(dict(guild=SERVER, channel=channel, channelmessage=message_id(index)))

    def timeline(route):
        channel = parse_qs(urlparse(route.request.url).query)['channel_id'][0]
        messages = []
        for index in range(60):
            body = f'Archive message {index}. ' + 'A long line of archived text. ' * 10
            if channel == CHANNEL and index == 24:
                body += f' [Open the thread]({permalink(THREAD, 8)})'
            message = dict(_id=message_id(index), type='Default', guildId=SERVER, channelId=channel,
                           timestamp='2025-01-02T03:00:05Z',
                           author=dict(_id=USER, name='Robin'), content=[dict(content=body)])
            messages.append(message)
        route.fulfill(json=dict(messages=messages, prevPage=None, nextPage=None))

    def row(panel, index):
        return f'main > .{panel} .scroll-container > [data-messageid="{message_id(index)}"]'

    def scroll_to(panel, index):
        selector = row(panel, index)
        expect(page.locator(f'main > .{panel} .scroll-container')).to_have_attribute('aria-busy', 'false')
        page.locator(selector).evaluate('''(row) => {
            const list = row.parentElement
            list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top + 7
        }''')
        # Let the scroll handler capture the new anchor before navigating.
        page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
        verify_position(panel, index)

    def verify_position(panel, index):
        page.wait_for_function('''selector => {
            const row = document.querySelector(selector)
            if (!row || row.parentElement.getAttribute('aria-busy') !== 'false') return false
            const offset = row.getBoundingClientRect().top - row.parentElement.getBoundingClientRect().top
            return Math.abs(offset + 7) <= 2
        }''', arg=row(panel, index))

    page.route('**/api/guild/messages?*', timeline)
    try:
        page.goto(permalink(CHANNEL, 8))
        expect(page.locator(row('channel', 8) + '.target')).to_be_visible()
        scroll_to('channel', 23)
        page.locator(row('channel', 24)).get_by_role('link', name='Open the thread').click()
        expect(page.locator(row('thread', 8) + '.target')).to_be_visible()
        scroll_to('thread', 25)
        thread_url = page.url
        page.reload()
        verify_position('thread', 25)
        expect(page).to_have_url(thread_url)

        fresh_tab = page.context.new_page()
        try:
            fresh_tab.route('**/api/**', api)
            fresh_tab.route('**/api/guild/messages?*', timeline)
            fresh_tab.goto(thread_url)
            expect(fresh_tab.locator(row('thread', 8) + '.target')).to_be_in_viewport()
        finally:
            fresh_tab.close()
        page.bring_to_front()
        page.go_back()
        verify_position('channel', 23)
        page.go_forward()
        verify_position('thread', 25)
    finally:
        page.unroute('**/api/guild/messages?*', timeline)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROME_BIN'))
    for width in [1280, 390]:
        context = browser.new_context(viewport=dict(width=width, height=780), has_touch=width < 800)
        page = context.new_page()
        context.grant_permissions(['clipboard-read', 'clipboard-write'])
        page.set_default_timeout(6000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.route('**/api/**', api)
        page.goto(f'{BASE}/?guild={SERVER}&channel={CHANNEL}&channelmessage=last')
        expect(page.get_by_text('Welcome everyone!').first).to_be_attached()
        # A failed history request must show a retry action and recover in place.
        def fail_once(route):
            if not getattr(fail_once, 'failed', False):
                fail_once.failed = True
                route.fulfill(status=503, json={'detail': 'Test failure'})
            else:
                route.fallback()
        page.route('**/api/guild/messages?*', fail_once)
        page.reload()
        page.get_by_role('button', name='Could not load messages. Retry').click()
        expect(page.get_by_text('Welcome everyone!').first).to_be_attached()
        page.unroute('**/api/guild/messages?*', fail_once)
        controls(page, width)
        page.get_by_title('Archived authors').click()
        expect(page.locator('aside .author').first).to_be_visible()
        if os.getenv('SCREENSHOTS'):
            page.mouse.move(3, 3)
            page.evaluate('document.fonts.ready')
            page.screenshot(path=f'{os.environ["SCREENSHOTS"]}/{width}.png')
        page.locator('aside .author').first.click(button='right')
        expect(page.get_by_role('menuitem', name='Copy User ID')).to_be_visible()
        page.keyboard.press('Escape')
        page.locator('aside .author').first.click()
        page.get_by_role('dialog', name='Archived profile').get_by_role('button', name='Search Messages').click()
        expect(page).to_have_url(re.compile('from_id%3A' + str(int(USER))))
        page.go_back()
        page.get_by_label('Jump to date').fill('2024-10-27')
        page.get_by_role('button', name='Go', exact=True).click()
        expect(page).to_have_url(re.compile(r'channelmessage=date%3A\d{24}'))
        page.get_by_role('button', name='Oldest').click()
        expect(page).to_have_url(re.compile('channelmessage=first'))
        page.get_by_role('button', name='Latest ↓').click()
        expect(page).to_have_url(re.compile('channelmessage=last'))
        page.locator('.message[data-id]').first.hover()
        more = page.get_by_title('Message actions', exact=True).first
        if width < 800:
            more.tap()
            page.get_by_role('menuitem', name='Save Message').tap()
        else:
            page.get_by_title('Save message', exact=True).first.click()
        page.reload()
        page.get_by_title('Saved messages').click()
        page.locator('dialog .destination').click()
        expect(page.locator('.message.target')).to_have_count(1)
        page.keyboard.press('Control+k')
        page.get_by_label('Filter destinations').fill('Weekend')
        page.keyboard.press('Enter')
        expect(page).to_have_url(re.compile('thread=' + THREAD))
        thread_row = page.locator('main > .thread .message[data-id]').last
        thread_row.click(button='right', position={'x': 7, 'y': 9})
        page.get_by_role('menuitem', name='Copy Message Link').click()
        verify_permalink(page, THREAD, thread_row.get_attribute('data-id'), thread=True)
        page.go_back()
        page.get_by_title('Channel details and threads').last.click()
        page.get_by_role('button', name='image', exact=True).click()
        expect(page).to_have_url(re.compile('has%3Aimage'))
        page.goto(f'{BASE}/?guild={SERVER}&channel={FORUM}')
        page.get_by_placeholder('Search posts').fill('Summer')
        page.locator('.post').click()
        expect(page).to_have_url(re.compile('thread=' + POST))
        expect(page.locator('.thread-wrapper .message[data-id]').first).to_be_visible()
        verify_reading_position(page)
        assert not errors, errors
        print(width, 'passed')
        context.close()
    browser.close()
