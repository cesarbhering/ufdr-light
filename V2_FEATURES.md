# ufdr-light — Feature backlog

## v1 scope (minimal, must work)

- Open a local UFDR (ZIP/ZIP64) in Chrome via range reads. Nothing is uploaded, and the evidence file is never written to.
- One streaming pass over `report.xml` builds a small index and summary, cached locally.
- **WhatsApp summary:** top contacts and chats by message count, and the chats with the most deleted messages.
- **Locations timeline (table, no map):** coordinates, a Google Maps link, datetime, and source info (e.g. cell tower).
  - The link is built as a plain string, `https://www.google.com/maps?q=LAT,LON`, with `rel="noopener noreferrer"`.
  - No third-party request is made unless the user clicks.
- **Inside a chat:** text search (accent- and case-insensitive) and a from/to date filter. Attachments open inline (images, video, audio) and can be downloaded. The files are read straight from the UFDR on click.
- Schema adapter layer, so each Cellebrite version family maps to one normalized model (`Chat`, `Message`, `Contact`, `Location`). Unknown fields are shown raw.

## v2 ideas

### Deep recovery (opt-in, slow)
- **Raw database carving** for deleted WhatsApp messages. Read the app databases inside the UFDR (`files/Database`, `ChatStorage.sqlite` and its WAL and free pages) and recover text that the Cellebrite report did not.
  - The user starts it from a button, never automatically.
  - A warning appears before it runs: it can take a long time, runs only on this machine, and its results are "recovered from raw data" and less certain than the report.
  - Needs progress, cancel, and results labelled by source (report vs carved).
  - **Spike result (CTF iOS Advanced Logical sample):** nothing to carve. Both `ChatStorage*.sqlite` have 0 free-list pages, the unused space inside pages is zeroed (17 non-zero bytes in 589 KB) and no `-wal` file was extracted. The databases hold 24,917 messages against 25,107 in the report. So carving only pays off on other extraction types (Android `msgstore.db` with WAL, iOS full-file-system with free pages, backups). Build it against those, not this sample.
    - **Built (v2):** opt-in "Deep recovery" screen. Scans free-list pages, unused space in pages and WAL frames of `ChatStorage*.sqlite` and `msgstore*.db`, compares with the report, lists only new text, clearly labelled as raw. Tested on a synthetic database (446 of 498 deleted rows and 798 of 800 older WAL versions recovered) and on the CTF sample (0 results, 0 false positives). Not yet tested on a real Android or full-file-system extraction.
  - Not done: tying carved text to a chat or date (needs record-level parsing with the table schema), encrypted `.crypt` databases, and Android `-journal` files.
- **Type 14 resolved:** these 3,038 messages are WhatsApp's "delete for everyone". The report keeps only a placeholder line (and marks it intact), and the database holds no content for them. The viewer now counts them as deleted (3,233 in total here) and labels them "Deleted for everyone · content not kept". Detection is by the placeholder text (English, Portuguese, Spanish), because the report does not expose the message type.
- **Approximate dates for undated deleted messages**, inferred from neighbouring messages' database order. Always labelled as an estimate ("between X and Y"), never as a recorded date.

### "Enrich" menu (opt-in, may be slow or call third parties)
- Parse EXIF headers from images and videos, to extract GPS, device and timestamps, and merge them into the locations timeline.
- Map plotting. Options: no basemap, online tiles (explicit warning that coordinates are sent to the tile provider), offline tiles.
- Other enrichers (to be defined as we go).

### Contacts and names
- ~~Resolve phone numbers to contact names~~ Done: saved contacts from the report, with a fallback to names seen on incoming messages. Brazilian numbers match with or without the extra 9. Still open: contacts that exist only in the WhatsApp database.
- Show group names and participants for group chats.

### Locations (more sources)
- Cell tower and Wi-Fi positions when a report contains them (this iOS sample has none, but Android and other versions may).
- Dated EXIF GPS from photos and videos, merged into the timeline.
- `Journey` records and WhatsApp live-location shares.
- Optional map plotting (see Enrich).

### Coverage
- Other apps: Telegram, Signal, SMS/iMessage, and others, using the app-agnostic model.
- More artifact types: calls, contacts, browser history, installed apps.

### Analysis
- Full-text search across all chats (v1 searches inside one chat only).
- Per-contact and per-chat timelines.
- Activity heatmap (by hour and weekday).
- Media gallery with lazy thumbnails (v1 opens attachments one by one, in the chat).

### Integrity and workflow
- Print / save as PDF of any view (print stylesheet first, proper export later).
- On-demand SHA-256 of the UFDR.
- Bookmarks and notes, exported as Markdown or CSV.
- Export a chat or a selection.

### Performance and platform
- Partial results while indexing is still running.
- Move the parser to a local backend (Rust/Python) or Tauri if browser speed is not enough.
- Support for non-Chrome browsers.

## Known v1 limits (fix when needed)

- Message text is kept in worker memory (about 400 MB for a 25k-message report). Very large reports need a byte-offset index into `report.xml` and on-demand reads instead.
- No cached index: reopening a file re-reads `report.xml` (about 14 s here).
- The conversation reader is paged (200 per page), not virtualized.
- Deleted messages have no date in the reports seen so far, so they are listed first, undated.
- Parsed only against one Cellebrite 7.x iOS Advanced Logical report. Other versions and Android reports need adapter work (paths in `src/core/report.ts`).
- Wi-Fi networks are read from the iOS `com.apple.wifi.known-networks.plist` only.
- Chrome only (needs `DecompressionStream` and large-file support).
- Attachments were verified with images only. Video, audio and documents use the same path but have had less testing. Some WhatsApp videos are stored only as a thumbnail image.
- The date filter hides undated (deleted) messages, because they have no date to compare.
