# Eco-AI architecture

React (Vite + Tailwind) -> services layer -> Supabase (optional) or local JSON.

- `pollutionService.js`  loads the 100 sites and computes dashboard statistics
- `predictionEngine.js`  forward and backward drift maths (distance = speed x time)
- `aiService.js`         calls the `ai-explain` Edge Function (OpenAI); falls back to a built-in explanation
- `storage.js`           observations and admin approval (Supabase or browser storage)
- `supabase/functions`   `ai-explain` (OpenAI) and `predict` (server-side drift)

Interview talking points: separation of UI and services, graceful fallbacks when keys are missing,
row-level security on every table, and a simple physical model with stated limitations.
