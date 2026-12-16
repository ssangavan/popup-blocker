const DEFAULTS = { enabled: true, disabledSites: [] };
const $ = (id) => document.getElementById(id);
let tab = null;
let host = null;
let settings = DEFAULTS;

const isOff = (h) => settings.disabledSites.some((s) => h === s || h.endsWith('.' + s));

const send = (type) =>
  tab ? chrome.tabs.sendMessage(tab.id, { type }).catch(() => null) : Promise.resolve(null);

function render() {
  $('global').checked = settings.enabled;
  if (host) {
    $('host').textContent = host;
    $('site').checked = !isOff(host);
  } else {
    $('siteLabel').classList.add('disabled');
    $('site').disabled = true;
  }
}

async function refreshStatus() {
  const res = await send('getStatus');
  $('status').textContent = res
    ? res.count > 0
      ? `Hid ${res.count} popup${res.count === 1 ? '' : 's'} on this page.`
      : 'No popups hidden on this page.'
    : 'Not available on this page.';
}

$('global').addEventListener('change', async (e) => {
  settings.enabled = e.target.checked;
  await chrome.storage.sync.set({ enabled: settings.enabled });
  setTimeout(refreshStatus, 600);
});

$('site').addEventListener('change', async (e) => {
  if (!host) return;
  let list = settings.disabledSites.filter((s) => !(host === s || host.endsWith('.' + s)));
  if (!e.target.checked) list.push(host);
  settings.disabledSites = list;
  await chrome.storage.sync.set({ disabledSites: list });
  setTimeout(refreshStatus, 600);
});

$('restore').addEventListener('click', async () => {
  await send('restore');
  refreshStatus();
});

$('rescan').addEventListener('click', async () => {
  await send('rescan');
  refreshStatus();
});

(async () => {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const u = new URL(tab.url);
    if (/^https?:$/.test(u.protocol)) host = u.hostname;
  } catch (e) {
    /* no access to this tab's URL */
  }
  settings = await chrome.storage.sync.get(DEFAULTS);
  render();
  refreshStatus();
})();
