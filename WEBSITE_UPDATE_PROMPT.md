Update the Babarify Download Manager page at https://babarify.com/bdm. BDM has a new logo and a refreshed interface, so the page needs new images and the new installer checksum.

Attached files (all from the project's website-assets folder):
bdm-icon-160.png, bdm-icon-512.png, 01-main-window.png, 02-main-window-dark.png, 03-download-window.png, 04-download-window-speed-limit.png, 07-video-downloader.png, 09-batch-download.png, 10-queue-schedule.png, 12b-settings-security.png, 16-extension-popup.png, 18-video-panel.png

Make only these changes:

1. BDM icon
   - Replace the BDM app icon (currently bdm-icon-160.png, shown in the hero and in the download section) with the attached bdm-icon-160.png. Use bdm-icon-512.png wherever a larger copy is needed.
   - Don't change the Babarify site logo, the site favicon or any other product's icon.

2. Screenshots: replace each image with the attached file of the same name, keep its place on the page and regenerate the optimized versions so the old pictures are no longer served.
   - Hero, dark main window: 02-main-window-dark.png
   - "Downloads from your browser": 18-video-panel.png and 16-extension-popup.png
   - "Every download, in detail": 03-download-window.png
   - "A Closer Look" gallery: 07-video-downloader.png, 09-batch-download.png, 10-queue-schedule.png, 04-download-window-speed-limit.png, 12b-settings-security.png, 01-main-window.png

3. Alt text: update these three; keep all other alt text and captions as they are.
   - 03-download-window.png: "BDM download window: progress ring, live speed meter, download details and eight connections."
   - 04-download-window-speed-limit.png: "BDM download window with a 5 MB/s speed limit."
   - 18-video-panel.png: "The Download With BDM button inside a video's corner, with 4K to audio-only choices."

4. Installer details, everywhere they appear on the page:
   - Installer SHA-256: ff03bf1acd792ca45714b03eb5d57cb74df65fab9649a51f82f3876c695dcdd1
   - Size: 3.5 MB (was 3.4 MB)
   - Keep the version as 1.0.0.

Do not change anything else. All download links stay exactly as they are: the installer, the Edge extension ZIP and SHA256SUMS.txt keep their addresses, and the Chrome Web Store links stay the same.

When done, publish the page, then tell me:
- that every replaced image shows the new design (blue "B" logo, refreshed screens)
- that no old image is still served
- the checksum and size now shown on the page
- that the download links still work
