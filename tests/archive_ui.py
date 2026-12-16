"""Run against a production build served on localhost. All API responses are synthetic."""
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright, expect

SERVER = '000001100000000000000001'
CHANNEL = '000001100000000000000002'
THREAD = '000001100000000000000003'
USER = '000001100000000000000004'
BASE = os.getenv('DCEF_URL', 'http://127.0.0.1:5068')
FORUM = '000001100000000000000005'
POST = '000001100000000000000006'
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
    messages = [
        dict(_id=str(1300000000000000000 + i * 2000000000000).zfill(24), type='Default',
             guildId=SERVER, channelId=channel, channelName='general', timestamp=datetime.fromtimestamp(1730014553 + i * 477, timezone.utc).isoformat(),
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


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROME_BIN'))
    for width in [1280, 390]:
        page = browser.new_page(viewport=dict(width=width, height=780), has_touch=width < 800)
        page.set_default_timeout(4000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.route('**/api/**', api)
        page.goto(f'{BASE}/?guild={SERVER}&channel={CHANNEL}&channelmessage=last')
        expect(page.get_by_text('Welcome everyone!').first).to_be_attached()
        page.get_by_title('Archived authors').click()
        expect(page.locator('aside .author').first).to_be_visible()
        if os.getenv('SCREENSHOTS'):
            page.mouse.move(3, 3)
            page.evaluate('document.fonts.ready')
            page.screenshot(path=f'{os.environ["SCREENSHOTS"]}/{width}.png')
        page.locator('aside .author').first.click()
        expect(page).to_have_url(re.compile('from_id%3A' + str(int(USER))))
        page.go_back()
        page.get_by_label('Jump to date').fill('2024-10-27')
        page.get_by_role('button', name='Go', exact=True).click()
        expect(page).to_have_url(re.compile(r'channelmessage=\d{24}'))
        page.get_by_role('button', name='Oldest').click()
        expect(page).to_have_url(re.compile('channelmessage=first'))
        page.get_by_role('button', name='Latest ↓').click()
        expect(page).to_have_url(re.compile('channelmessage=last'))
        page.locator('.message[data-id]').first.hover()
        more = page.get_by_title('Message actions', exact=True).first
        if more.is_visible():
            more.click()
        page.get_by_title('Save message', exact=True).first.click()
        page.reload()
        page.get_by_title('Saved messages').click()
        page.locator('dialog .destination').click()
        expect(page.locator('.message.target')).to_have_count(1)
        page.keyboard.press('Control+k')
        page.get_by_label('Filter destinations').fill('Weekend')
        page.keyboard.press('Enter')
        expect(page).to_have_url(re.compile('thread=' + THREAD))
        page.go_back()
        page.get_by_title('Channel details and threads').last.click()
        page.get_by_role('button', name='image', exact=True).click()
        expect(page).to_have_url(re.compile('has%3Aimage'))
        page.goto(f'{BASE}/?guild={SERVER}&channel={FORUM}')
        page.get_by_placeholder('Search posts').fill('Summer')
        page.locator('.post').click()
        expect(page).to_have_url(re.compile('thread=' + POST))
        expect(page.locator('.thread-wrapper .message[data-id]').first).to_be_visible()
        assert not errors, errors
        print(width, 'passed')
        page.close()
    browser.close()
