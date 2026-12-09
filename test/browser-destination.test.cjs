const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-ts.cjs');
const { browserAccount, validBrowserDestination } = load('src/shared/browserSession.ts');
const page = (url, body) => `### Page URL: ${url}\n${body}`;
const facebook = url => page(url, '- heading "Logica"\n- button "Manage Page"\n- link "Professional Dashboard"\n- button "Edit Page"');
const youtube = (url, extra = '') => page(url, '- button "Search"\n- button "Create"\n- generic: Your channel\n- generic: Logica\n' + extra);
const destination = (kind, url) => ({ kind, identity: url, url });

test('equal Facebook Page names retain different canonical destination IDs', () => {
  const first = browserAccount('facebook', facebook('https://www.facebook.com/profile.php?id=111&sk=about#details'));
  const second = browserAccount('facebook', facebook('https://m.facebook.com/profile.php?id=222'));
  assert.equal(first.state, 'signed-in');
  assert.equal(first.name, second.name);
  assert.deepEqual(first.destination, destination('page', 'https://www.facebook.com/profile.php?id=111'));
  assert.deepEqual(second.destination, destination('page', 'https://www.facebook.com/profile.php?id=222'));
  assert.notEqual(first.destination.identity, second.destination.identity);
  assert.equal(validBrowserDestination('facebook', first.destination), true);
});

test('Facebook vanity destinations are canonical but generic navigation and unresolved me are not approval identities', () => {
  assert.deepEqual(browserAccount('facebook', facebook('https://www.facebook.com/Logica.Brand/?ref=bookmarks')).destination,
    destination('page', 'https://www.facebook.com/logica.brand'));
  const personal = page('https://www.facebook.com/profile.php?id=333&sk=about', '- button "Account, your profile"\n- button "Edit profile"\n- heading "Logica"');
  assert.deepEqual(browserAccount('facebook', personal).destination, destination('profile', 'https://www.facebook.com/profile.php?id=333'));
  for (const path of ['/me', '/', '/feed', '/home.php', '/groups', '/pages', '/settings', '/profile.php?id=111&id=222']) {
    const account = browserAccount('facebook', facebook('https://www.facebook.com' + path));
    assert.equal(account.state, 'signed-in', path);
    assert.equal(account.destination, undefined, path);
  }
});

test('equal YouTube names retain different Studio channel IDs and remove dashboard URL noise', () => {
  const first = browserAccount('youtube', youtube('https://studio.youtube.com/channel/UC111/analytics?c=one#tab'));
  const second = browserAccount('youtube', youtube('https://studio.youtube.com/channel/UC222'));
  assert.equal(first.name, second.name);
  assert.deepEqual(first.destination, destination('channel', 'https://www.youtube.com/channel/UC111'));
  assert.deepEqual(second.destination, destination('channel', 'https://www.youtube.com/channel/UC222'));
  assert.notEqual(first.destination.identity, second.destination.identity);
});

test('an authenticated own-channel link resolves a Studio landing page but unrelated or conflicting links do not', () => {
  const own = '- link "View channel":\n  - /url: https://www.youtube.com/@Logica.Brand?view_as=subscriber';
  const checked = browserAccount('youtube', youtube('https://studio.youtube.com/', own));
  assert.equal(checked.state, 'signed-in');
  assert.deepEqual(checked.destination, destination('channel', 'https://www.youtube.com/@logica.brand'));
  const unrelated = browserAccount('youtube', youtube('https://studio.youtube.com/', own.replace('View channel', 'Featured channel')));
  assert.equal(unrelated.destination, undefined);
  const conflicting = own + '\n- link "Your channel":\n  - /url: https://www.youtube.com/channel/UCother';
  assert.equal(browserAccount('youtube', youtube('https://studio.youtube.com/', conflicting)).destination, undefined);
  assert.deepEqual(browserAccount('youtube', youtube('https://studio.youtube.com/channel/UC111', own)).destination,
    destination('channel', 'https://www.youtube.com/channel/UC111'));
  const differentId = '- link "View channel":\n  - /url: https://www.youtube.com/channel/UCother';
  assert.equal(browserAccount('youtube', youtube('https://studio.youtube.com/channel/UC111', differentId)).destination, undefined);
});

test('TikTok and Instagram destinations come only from authenticated own handle evidence', () => {
  const tk = browserAccount('tiktok', page('https://www.tiktok.com/tiktokstudio', '- button "Key metrics"\n- link "Logica.Brand":\n  - /url: /@Logica.Brand?lang=en'));
  assert.deepEqual(tk.destination, destination('handle', 'https://www.tiktok.com/@logica.brand'));
  const ig = browserAccount('instagram', page('https://www.instagram.com/', '- navigation:\n  - link:\n    - /url: /direct/inbox/\n  - link:\n    - /url: /Logica_Brand/?hl=en\n    - img "Logica_Brand\'s profile picture"\n- main:\n  - link "Other":\n    - /url: /other/'));
  assert.deepEqual(ig.destination, destination('handle', 'https://www.instagram.com/logica_brand/'));
  assert.equal(browserAccount('tiktok', page('https://www.tiktok.com/@logica.brand', '- link "Logica.Brand":\n  - /url: /@Logica.Brand')).destination, undefined);
  assert.equal(browserAccount('instagram', page('https://www.instagram.com/', '- main:\n  - link:\n    - /url: /logica_brand/\n    - img "logica_brand\'s profile picture"')).destination, undefined);
});

test('destination validation rejects mismatched provider, kind, identity, noise, credentials and navigation URLs', () => {
  assert.equal(typeof validBrowserDestination, 'function');
  const fb = destination('page', 'https://www.facebook.com/profile.php?id=111');
  const yt = destination('channel', 'https://www.youtube.com/channel/UC111');
  const ig = destination('handle', 'https://www.instagram.com/logica_brand/');
  const tk = destination('handle', 'https://www.tiktok.com/@logica.brand');
  for (const [provider, value] of [['facebook', fb], ['youtube', yt], ['instagram', ig], ['tiktok', tk]]) {
    assert.equal(validBrowserDestination(provider, value), true);
    assert.equal(validBrowserDestination(provider, { ...value, identity: value.identity + 'other' }), false);
    assert.equal(validBrowserDestination(provider, { ...value, url: value.url + '?tracking=noise' }), false);
    assert.equal(validBrowserDestination(provider, { ...value, kind: provider === 'facebook' ? 'channel' : 'page' }), false);
    assert.equal(validBrowserDestination(provider, destination(value.kind, value.url.replace('www.', 'evil.'))), false);
    assert.equal(validBrowserDestination(provider, destination(value.kind, value.url.replace('https://', 'https://user@'))), false);
  }
  for (const value of [null, [], {}, 'Logica', { kind: 'page', identity: 'Logica', url: 123 }]) assert.equal(validBrowserDestination('facebook', value), false);
  assert.equal(validBrowserDestination('youtube', fb), false);
  assert.equal(validBrowserDestination('facebook', destination('page', 'https://www.facebook.com/me')), false);
  assert.equal(validBrowserDestination('facebook', destination('page', 'https://www.facebook.com/profile.php?id=111&id=222')), false);
  assert.equal(validBrowserDestination('instagram', destination('handle', 'https://www.instagram.com/accounts/')), false);
  assert.equal(validBrowserDestination('youtube', destination('channel', 'https://www.youtube.com/feed')), false);
});
