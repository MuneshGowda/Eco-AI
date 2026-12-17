# Eco-AI · Microplastic Tracker

An interactive ocean microplastic tracking and drift-prediction web app built with React, Vite, Tailwind CSS, Leaflet, and optional Supabase integration.

## Project Structure

- `frontend/` — React + Vite application (`src/pages`, `src/components`, `src/services`, `src/hooks`)
- `data/` — Local sample dataset (`microplastic_dataset.json`, 100 ocean sites)
- `supabase/` — Database migration (`migrations/001_init.sql`) and Edge Functions (`functions/ai-explain`, `functions/predict`)
- `docs/` — Architecture notes (`architecture.md`)

## Getting Started

Run the frontend from the `frontend` directory:

```bash
cd frontend
npm install
npm run dev
```

Other scripts available in `frontend/`:

- `npm run build` — Build the production bundle to `frontend/dist/`
- `npm run preview` — Preview the production build locally

## Optional Supabase Setup

The app works out of the box using `data/microplastic_dataset.json` and browser `localStorage`. To connect Supabase:

1. Copy `frontend/.env.example` to `frontend/.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Run `supabase/migrations/001_init.sql` in your Supabase SQL Editor.
3. Deploy the Edge Functions in `supabase/functions/` if needed (`ai-explain` requires `OPENAI_API_KEY`).
