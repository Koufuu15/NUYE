# NUYE

**Make knowledge easier to understand.** NUYE is an article platform for people who want to learn about technology and people who want to teach it. Combine writing with diagrams, code, and speech bubbles to explain ideas in your own way.

[日本語版](./README.md)

## What you can do with NUYE

### Read and discover

- Browse published articles and search by keyword or tag.
- Check an article's summary, then learn from its code, diagrams, tables, and quizzes.
- Find articles you've read in your reading history and return to them later.
- Start with a ready-made outline: **Technical explainer**, **Code tutorial**, or **Visual summary**.

### Write and explain

- Use the visual editor to combine headings, text, quotes, lists, tables, code, and images—no Markdown knowledge required.
- Arrange text, speech bubbles, shapes, drawings, images, code, and quizzes on a free-position canvas. Move and resize items to build your layout. Canvas text also supports Markdown.
- Add a title, summary, category, tags, and cover image. Preview the reader's view before publishing.
- Your edits are saved automatically. Publishing creates an article URL you can share.

### Make more of what you read

- Try commenting, liking, following an author, saving an article, and sharing its link from an article page.
- Save glossary terms to your personal page.
- Article quizzes support multiple-choice and short-answer questions.

## Getting started

1. Choose **Read articles** to browse, or **Write an article** to create.
2. Sign up or log in to view your articles, reading history, and saved glossary terms on your personal page.
3. Choose a template or create an article in the editor. Preview it before publishing.

On a phone, use your browser's **Share** menu (iPhone/iPad) or browser menu (Android) and select **Add to Home Screen** to add NUYE's icon to your home screen.

## Saving and demo features

Without a Supabase connection, NUYE runs in demo mode and saves accounts, articles, reading history, and related data in that browser. This data is not shared with another browser or device. To keep demo data, continue using the same browser.

With Supabase configured, email/password authentication and Google, GitHub, and Discord sign-in are available. Comments are still stored in the browser, and likes, follows, article saves, and quiz responses are currently demo interactions. They are not shared with other readers or guaranteed to persist between visits.

## For operators and developers

Install Node.js, then start the app locally:

```sh
npm install
npm run dev
```

### Supabase and social sign-in

1. Create a Supabase project and add its Project URL and Publishable/Anon key to GitHub Actions secrets as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Set the Supabase Site URL to your production domain and add `https://YOUR_DOMAIN/auth` and `http://localhost:5173/auth` to Authentication Redirect URLs.
3. Enable Google, GitHub, and Discord under Authentication > Sign In / Providers. Create OAuth apps in each provider's developer console and use the callback URL shown by Supabase.
4. For local development, run `supabase start`, then copy `.env.example` to `.env.local` and `.dev.vars.example` to `.dev.vars`. Put the local Supabase URL and Anon key in `.env.local`, and the same local URL, Anon key, and Service Role Key in `.dev.vars`. Do not put staging or production Supabase values in these local files.

For Cloudflare Pages, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as GitHub Actions secrets for a separate Supabase project, and set that project's `SUPABASE_URL` and `SUPABASE_ANON_KEY` as Pages Functions variables. Set `SUPABASE_SERVICE_ROLE_KEY` as a Functions secret for account deletion. Never put the Service Role Key in frontend code or `.env.local`.

### Database migrations and staging/production

The database schema, Storage bucket, and RLS policies are managed in [`supabase/migrations/`](./supabase/migrations/). Add a migration for every schema change instead of editing hosted databases manually.

1. Create separate Supabase projects for staging and production. Keep their project refs and database passwords separate.
2. For local testing, install the Supabase CLI and Docker Desktop, then run `supabase start` and `supabase db reset`. Copy the local API URL and Anon key from `supabase status` into `.env.local`. To test OAuth locally, copy [`supabase/.env.example`](./supabase/.env.example) to `supabase/.env.local`, enable the provider in `config.toml`, and fill in its client ID and secret.
3. Create GitHub Environments named `staging` and `production`. In each environment, add the `SUPABASE_PROJECT_REF` variable and `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` secrets, pointing each environment at its own Supabase project.
4. Migration changes pushed to `develop` are applied to staging; changes merged to `main` are applied to production. Add required reviewers to the production environment if desired, and promote the same migration to `main` only after staging validation.
5. Create new SQL files with `supabase migration new <description>` and commit them to Git. Do not edit migrations that have already been applied; create a follow-up migration instead.

Configure production email confirmation/SMTP and Google, GitHub, and Discord providers in each Supabase Dashboard. Keep OAuth client secrets out of Git.

### AI providers

AI summary generation uses the Vercel AI SDK for both environments. Locally it uses Ollama's `qwen3.5:4b`; Cloudflare Pages uses `openai/gpt-5-nano` through Vercel AI Gateway. To run locally, start Ollama and run `ollama pull qwen3.5:4b`, then copy `.dev.vars.example` to `.dev.vars`. Its `AI_PROVIDER=ollama`, `OLLAMA_BASE_URL`, and `OLLAMA_MODEL` values select the local model.

Set `AI_PROVIDER=gateway` as a Cloudflare Pages Functions variable and add the Vercel AI Gateway API key as the `VERCEL_AI_GATEWAY_API_KEY` Functions secret. The key stays server-side. Users must be signed in to generate a summary.

To run Cloudflare Functions locally, run `npm run build`, then run `npx wrangler pages dev dist`. `.dev.vars` is for local Functions and is not used by Cloudflare Pages.

### Cloudflare Pages and a custom domain

1. Buy your domain in Cloudflare Dashboard > Domain Registration. A Cloudflare account and payment method are required.
2. Create a Cloudflare Pages Direct Upload project named `nuye`.
3. Add `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` as GitHub Actions secrets. Give the API token Cloudflare Pages edit permissions.
4. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `AI_PROVIDER=gateway` as Cloudflare Pages Functions variables, and `SUPABASE_SERVICE_ROLE_KEY` and `VERCEL_AI_GATEWAY_API_KEY` as Functions secrets.
5. Push to `main` to deploy through GitHub Actions. Add your purchased domain to the project under Cloudflare Pages > Custom domains and follow the setup instructions.

All keys and tokens are blank in the example files. Do not commit `.env.local` or `.dev.vars`.
