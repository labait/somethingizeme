# Elf Yourself

App **Vue 3 + Vite + Tailwind CSS** deployata su **Netlify**. La generazione video passa da **Netlify Functions** verso le API x.ai / Grok (niente chiave nel browser, niente CORS).

## Funzionalità

1. UI tematica via `STYLE` (default GTA VI)
2. Upload: drag & drop, file dal disco, fotocamera mobile
3. Function `generate-video` → `POST https://api.x.ai/v1/videos/generations`
4. Polling via function `video-status` → `GET /v1/videos/{request_id}`
5. Spinner natalizio in attesa
6. Video con Scarica / Condividi / Rigenera
7. Limite **3 generazioni/giorno** tramite cookie `elfyourself-generations` (`YYYY-MM-DD:count`)
8. Debug: apri qualsiasi URL con `?debug` → imposta `elfyourself-debug=1` e disattiva il limite

## Setup locale

```bash
npm install
cp .env.example .env   # inserisci XAI_API_KEY
npm run dev
```

In locale Vite espone `/api/*` con lo stesso codice delle Netlify Functions (middleware in `vite.config.js`). In produzione le richieste vanno alle Functions su Netlify.

## Deploy Netlify

1. Collega il repo a Netlify (build: `npm run build`, publish: `dist`)
2. In **Site settings → Environment variables** aggiungi `XAI_API_KEY`
3. Deploy

`netlify.toml` è già configurato con rewrite SPA e `/api/*` → Functions.

## Stile (`STYLE`)

La variabile d'ambiente `STYLE` (default `gta6`) seleziona la cartella `public/styles/[STYLE]/` con:

- `config.json` — prompt + immagini di riferimento
- `style.css` — tema UI
- `logo.png` — titolo/brand dell'app
- file immagine elencati in `references`

`GET /config` restituisce la config con `{references}` espanso in URL assoluti nel prompt.

## API frontend

| Endpoint | Function | Ruolo |
|----------|----------|--------|
| `GET /config` | `config` | Config stile + prompt con URL reference |
| `POST /api/generate-video` | `generate-video` | Avvia image-to-video |
| `GET /api/video-status?id=…` | `video-status` | Polling stato job |
| `GET /api/download-video?url=…` | `download-video` | Proxy download con `Content-Disposition: attachment` |

Body di generazione:

```json
{
  "imageDataUrl": "data:image/jpeg;base64,...",
  "prompt": "...",
  "model": "grok-imagine-video-1.5-lite",
  "duration": 8,
  "resolution": "720p"
}
```

## Struttura

```
src/                 Vue app
netlify/functions/   Proxy x.ai
netlify.toml         Build + redirects
```
