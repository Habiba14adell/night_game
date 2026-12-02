# Stop! It’s Complete

Open the site on your phone and choose **Create room**. Open the display link on the other screen and keep the host page open. Use the host page to name the two teams, adjust points, and start or stop rounds. Set the timer before each round. It defaults to 30 seconds and accepts 1–600 seconds. Each round draws one category and one letter from the chosen language.

Anyone with the display link can view that room. The room and scores last while the host page is open. Both devices need internet access and a browser with WebRTC. The app uses PeerJS Cloud for signaling. If the devices cannot connect, put them on the same Wi-Fi and try again.

## GitHub Pages

With **Deploy from a branch**, select `main` and `/(root)` under **Settings → Pages**. The root page opens the game in `dist/`.

With **GitHub Actions** selected as the source, the included **Publish game to GitHub Pages** workflow publishes `dist/` directly.
