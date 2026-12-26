# Riftn browser extension

Chrome (Manifest V3) extension.

- **Rift it** button on posts on X, Reddit and YouTube videos.
- Right-click → **Share to Riftn** on any selection, link, image, video or page.
- Toolbar badge with unread Riftn notifications.

## How it hands off
The extension never posts by itself. It stores the draft (quote + source link,
500 characters max), opens riftn.com, and `src/riftn-bridge.js` writes it to
`localStorage["dehub.compose.draft"]` before the app boots. `AppLayout` already
opens the composer from that key. Signed out, the draft waits for sign-in.

The badge uses the riftn.com session token, read by the same bridge, against
`/api/notification/unread-count`.

## Load it locally
`chrome://extensions` → Developer mode → Load unpacked → this folder.
CI packages a store-ready zip as the `riftn-extension` artifact.
