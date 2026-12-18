# ufdr-light

Lightweight, browser-only viewer for Cellebrite UFDR phone extractions. Built for a quick first look by non-technical users (lawyers). The file is read locally with byte-range reads; nothing is uploaded and the original is never modified.

## Run

```
npm install
npm run dev        # http://localhost:5173 (use Chrome)
npm run build      # static files in dist/
```

## What v1 does

- Opens a `.ufdr` (ZIP/ZIP64) without loading it into memory (a 27 GB report opens in about 14 s on a laptop).
- One streaming pass over `report.xml` in a Web Worker.
- WhatsApp and WhatsApp Business summary (the "Status" feed is excluded): top one-to-one chats, groups, deleted-message counts, a paged conversation reader.
- Places: location records (split into in-period / outside period / undated) with Google Maps links, plus the phone's saved Wi-Fi networks with dates.
- English and Brazilian Portuguese.

## Layout

- `src/core/` engine (no browser-only APIs): `zip.ts`, `report.ts` (streaming parser), `bplist.ts`, `wifi.ts`, `analyze.ts`.
- `src/workers/ufdr.worker.ts` runs the engine off the UI thread.
- `src/views/`, `src/components/` Vue + shadcn-vue UI; `src/i18n/` strings.

## Check the engine against a real file (Node, read-only)

```
node scripts/check.ts "/path/to/report.ufdr"
```

## Known v1 limits

See `V2_FEATURES.md` ("Known v1 limits").

## Run with Docker (VPS or local)

```
docker compose up -d --build     # then open http://<server>:8080
```

It is a static site served by nginx. Evidence files are opened in the user's browser and are never sent to the server. Put it behind HTTPS (Caddy, Traefik or your provider's proxy) when exposing it on the internet.

## License

MIT, see [LICENSE](LICENSE).

## Roadmap

Planned and possible features, plus known v1 limits, are in [V2_FEATURES.md](V2_FEATURES.md).

## Hosted version

The app is a static site: https://cesarbhering.github.io/ufdr-light/ . The UFDR is read locally in your browser and is never uploaded.
