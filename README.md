# Stop! It’s Complete

Open the site on your phone and choose **Create room**. Open the display link on the other screen and keep the host page open. Use the host page to name the two teams, adjust points, and start or stop a 30-second round. Each round draws one category and one letter from the chosen language.

Anyone with the display link can view that room. The room and scores last while the host page is open. Both devices need internet access and a browser with WebRTC. The app uses PeerJS Cloud for signaling. If the devices cannot connect, put them on the same Wi-Fi and try again.

## GitHub Pages

Push this repository to GitHub on the `main` branch and select **GitHub Actions** under **Settings → Pages → Source**. Run **Publish game to GitHub Pages** from the Actions tab if the initial push happened before Pages was enabled. The workflow publishes `dist/` without a build.
