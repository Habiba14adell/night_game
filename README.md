# Stop! It’s Complete

Open the homepage on your phone, choose **Stop! It’s Complete**, then choose **Create room**. Open the display link on the other screen and keep the host page open. Use the host page to add up to four teams, edit their names, adjust points, and start or stop rounds. Set the timer before each round. It defaults to 30 seconds and accepts 1–600 seconds. Each round draws one category and one letter from the chosen language.

Anyone with the display link can view that room. The room and scores last while the host page is open. Tabs in the same browser sync locally. Separate devices connect through the public EMQX WebSocket relay and can use different networks. The app encrypts room updates in the browser with a key carried in the display link. Share the link only with your family.

## GitHub Pages

With **Deploy from a branch**, select `main` and `/(root)` under **Settings → Pages**. The homepage links to the game in `dist/`.

With **GitHub Actions** selected as the source, the included **Publish game to GitHub Pages** workflow publishes the homepage and the game files.
