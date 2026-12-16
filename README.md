# Popup Fixer

A Chrome extension that hides annoying overlay popups such as:

- "Please disable your ad blocker" / "Enable ads to continue"
- "Subscribe to continue reading" / "You've reached your free article limit"
- "Sign up to see more" / "Create a free account to continue"
- Newsletter sign-up modals
- "Get the app" and "Enable notifications" nags

It also removes the dark backdrop behind the popup and unlocks page scrolling.

## Installation

Popup Fixer is not in the Chrome Web Store, so you load it manually.

1. Unzip `popup-fixer.zip` somewhere permanent (Chrome reads the files from this folder, so don't delete or move it afterwards).
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked**.
5. Select the `popup-fixer` folder (the one containing `manifest.json`).
6. Optional: click the puzzle-piece icon in the toolbar and pin **Popup Fixer**.

Works in Chrome and other Chromium browsers (Edge, Brave, Opera, Vivaldi) using the same steps on their extensions page.

## Usage

Once installed it works automatically on every http/https page. No setup needed.

- **Badge number** on the toolbar icon = how many popups were hidden on the current page.
- Click the toolbar icon to open the control panel:
  - **Enabled everywhere**: master on/off switch.
  - **Enabled on this site**: turn it off for just the current site (useful if it hides something you want).
  - **Show hidden**: brings back everything it hid on this page and pauses it until you reload.
  - **Rescan**: resumes and checks the page again right now.

## How it works

The content script scans the page for elements that float over the content (fixed or high z-index positioned) and cover a big part of the screen, or form a banner along the top or bottom edge. If the element's text matches one of the built-in patterns, it is hidden. It then removes leftover dark backdrops and restores scrolling (`overflow: hidden` on the page, scroll-lock classes).

It deliberately skips overlays that contain the page's `<main>` or `<article>` content or a password field, so login forms and real content are left alone.

Everything runs locally in your browser. The extension only uses the `storage` permission (to save your settings) and `activeTab` (to read the current site's name in the control panel). It sends no data anywhere.

## Customizing

### Add or change what gets hidden

Open `content.js` and edit the `RULES` list at the top. Each rule is an array of regular expressions that must **all** match the popup's lowercase text:

```js
// Hides popups containing both "premium" and "offer"
[/premium/, /offer/],
```

After editing, go to `chrome://extensions` and click the reload icon on Popup Fixer, then refresh the page you're testing.

### Other tweaks

- **Detection size**: in `isOverlayBox()`, `coverage >= 0.15` is the minimum share of the screen an overlay must cover.
- **Scroll-lock classes**: add names to `SCROLL_CLASSES` if a site still won't scroll after its popup is hidden.

## Troubleshooting

| Problem | Fix |
|---|---|
| A popup isn't hidden | Click **Rescan**. If it still shows, add a rule for its wording (see above). |
| The popup is inside an iframe | Not supported; the extension can't read text inside iframes. |
| A page looks broken or something useful vanished | Click **Show hidden**, or switch off **Enabled on this site**. |
| Page is still blurred or the article is cut off | That's a server-side paywall: the content was never sent to your browser, so nothing can reveal it. |
| Nothing happens on a page | The extension doesn't run on `chrome://` pages, the Chrome Web Store, or local `file://` pages unless you enable "Allow access to file URLs" in the extension's details. |
| Changes to the code have no effect | Reload the extension at `chrome://extensions`, then refresh the tab. |

## Uninstalling

Go to `chrome://extensions`, find Popup Fixer and click **Remove**.

## Files

| File | Purpose |
|---|---|
| `manifest.json` | Extension configuration (Manifest V3) |
| `content.js` | Detects and hides popups on pages |
| `background.js` | Updates the toolbar badge count |
| `popup.html` / `popup.js` | The control panel shown when you click the icon |
| `icons/` | Toolbar and extension icons |
