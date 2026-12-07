# YouTube upload: BDM Global Promo

Video file: `BDM-promo-global-1080p.mp4` (76.8 s, 1080p, 16:9).

## Title (68 characters)

```text
Babarify Download Manager: Faster Downloads for Windows | Free & Private
```

Shorter alternatives:

- `Babarify Download Manager (BDM): Download Faster on Windows 10 & 11`
- `Meet Babarify Download Manager: Fast, Free and Private`

## Description

The first two lines show above "Show more", so they carry the pitch and the link.

```text
Download faster, keep everything in one place, and watch videos while they download. Babarify Download Manager (BDM) is free for Windows 10 and 11.
Get it: https://babarify.com/babarify-download-manager

CHAPTERS
0:00 Faster downloads
0:14 Every download in one place
0:31 One-click video downloads and live preview
0:48 Browser extension and privacy
1:02 Features and download

WHAT BDM DOES
• Up to 16 connections per file, with pause, resume and automatic retries
• Queues, schedules, categories and a live speed meter for each file
• Pick 4K, 1080p or audio only from the "Download With BDM" button on videos
• Watch a video while it's still downloading in Babarify Media Player
• Batch downloads, copied links, subtitles and chapters
• SHA-256 checksums and a virus scan with Microsoft Defender
• Dark and light themes, plus a command line and bdm:// links

BROWSER EXTENSION
Chrome: https://chromewebstore.google.com/detail/babarify-download-manager/kamcoajmedllmkajbgjenlbajkbilgie
Also available for Microsoft Edge.

PRIVATE BY DESIGN
No ads, no account, no tracking. Your downloads stay between your browser and the app on your own PC.
Privacy policy: https://babarify.com/babarify-download-manager/privacy

ALSO FROM BABARIFY
Babarify Media Player: https://babarify.com/babarify-media-player

CREDITS
Music: original, made for this video.
Video shown in the media player: Big Buck Bunny (c) copyright 2008, Blender Foundation, www.bigbuckbunny.org, CC BY 3.0.

#DownloadManager #Windows #Babarify
```

## Tags (about 390 characters, within the 500 limit)

```text
Babarify Download Manager, BDM, Babarify, download manager, free download manager, download manager for Windows, Windows 11 download manager, Windows 10 download manager, fast downloads, download accelerator, pause and resume downloads, video downloader, Chrome extension, Edge extension, download scheduler, batch download, Babarify Media Player, private download manager, no ads
```

## Settings

| Field | Value |
| --- | --- |
| Category | Science & Technology |
| Audience | No, it's not made for kids |
| Video language / Title and description language | English |
| Caption certification | This content has never aired on TV in the U.S. |
| Altered or synthetic content | No (screen recordings of the real app and motion graphics) |
| Paid promotion | No. It's your own product, so the checkbox isn't needed. |
| License | Standard YouTube License |
| Comments | On |
| Shorts remixing | Allow only audio remixing, or don't allow |
| Visibility | Unlisted first to check it, then Public |

## Thumbnail

`thumbnail.jpg` (1280×720) is a frame from the end card at 1:12. Another good choice is the "One click on any video" scene at 0:33.
To save a different frame, run this from `video/`:

```powershell
ffmpeg -ss 72 -i BDM-promo-global-1080p.mp4 -frames:v 1 -vf scale=1280:720 thumbnail.jpg
```

## Notes

- Chapters need the first one at 0:00 and each one at least 10 s long, so the ten scenes are grouped into five.
- Don't add "YouTube downloader" to the title or tags. YouTube's rules don't allow promoting tools that download
  from YouTube, and the video doesn't show YouTube.
- The Edge Add-ons link isn't in the project yet. Add it to the description when you have it.
