# FE Timetable

Next.js App Router, TypeScript and Tailwind CSS frontend. The current screen demonstrates editing and deleting posts using JSONPlaceholder.

## Requirements

- Node.js 22.x
- npm

## Run locally

```bash
npm ci
npm run dev
```

Open http://localhost:3000. On Windows, use npm.cmd if PowerShell cannot invoke npm.

## Run with Docker

Use Docker so everyone on the team gets the same environment (Node 22) without installing Node locally.

Requirements: [Docker Desktop](https://www.docker.com/products/docker-desktop/) (running) with Docker Compose v2.

### Development (hot reload)

```bash
docker compose up --build
```

Open http://localhost:3000. Source code is mounted into the container, so edits in `src/` reload automatically.

- Stop: `Ctrl+C`, or `docker compose down`
- Run in background: `docker compose up -d --build` and view logs with `docker compose logs -f web`
- After changing `package.json` / `package-lock.json`: `docker compose up --build -V` (the `-V` renews the container's `node_modules`)
- Run commands inside the container: `docker compose exec web npm run lint` (or `typecheck`)

### Production-like build

```bash
docker compose --profile prod up --build web-prod
```

This builds a small standalone image (Next.js `output: "standalone"`, non-root user). Or without compose:

```bash
docker build -t fe-timetable --target runner .
docker run --rm -p 3000:3000 fe-timetable
```

### Environment variables

Copy `.env.example` to `.env` (Compose reads it automatically) to override values:

```
NEXT_PUBLIC_API_BASE_URL=https://jsonplaceholder.typicode.com
```

`NEXT_PUBLIC_*` values are baked into the browser bundle at build time, so after changing one for the production image, rebuild with `--build`.

### Docker files

| File | Purpose |
| --- | --- |
| `Dockerfile` | Multi-stage: `deps` -> `dev` (hot reload) / `builder` -> `runner` (production) |
| `docker-compose.yml` | `web` (dev) and `web-prod` (profile `prod`), plus commented-out `api` / `db` placeholders |
| `.dockerignore` | Keeps `node_modules`, `.next`, `.git`, `.env*` out of the build context |

### Connecting BE & DB later

There is no database now. When BE is ready:

1. **Same compose file (recommended for local dev):** uncomment the `api` and `db` services in `docker-compose.yml`, point `build:` at the BE repo (or use its image), and set the DB credentials. All services share `app-network`, so they reach each other by service name (e.g. `http://api:8080`, `db:5432`). Uncomment the `db-data` volume too.
2. **Set the API URL for FE:** the browser calls the API from the user's machine, not from inside Docker, so use the published host port:
   `NEXT_PUBLIC_API_BASE_URL=http://localhost:8080`
   (Server-side calls from Next.js inside the container could use `http://api:8080` instead; add a separate non-public variable for that when needed.)
3. Update `src/services/posts-api.ts` and `src/types/post.ts` to the agreed endpoints, then rebuild: `docker compose up --build`.
4. If BE and FE stay in separate repos, give BE its own compose with `networks: app-network: external: true` (or just use `localhost` ports), and enable CORS on BE for `http://localhost:3000`.

### Troubleshooting

- `failed to connect to the docker API` - start Docker Desktop first.
- Port 3000 already in use - stop the local `npm run dev`, or change the left side of `"3000:3000"`.
- Hot reload not working on Windows/macOS - already handled via `WATCHPACK_POLLING=true`; make sure the project is not inside a restricted/synced folder.
- Weird dependency errors - `docker compose down -v` then `docker compose up --build`.

## Commands

- npm run lint - run ESLint
- npm run typecheck - check TypeScript
- npm run build - create a production build
- npm run start - start the production server

## API demo

The browser calls the JSONPlaceholder API by default. JSONPlaceholder simulates writes, so changes disappear when the list is reloaded.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | /posts?_limit=5 | Load the list |
| PUT | /posts/:id | Send the full post |
| PATCH | /posts/:id | Send changed title or body fields |
| DELETE | /posts/:id | Delete the selected post |

The API Log displays the most recent request and response.

## Files

- src/services/posts-api.ts contains API paths and the fetch request/response handling.
- src/types/post.ts contains request and response types.
- src/components/posts-manager.tsx contains the UI and action handlers.

To connect the real backend later, agree on endpoints and data shapes with BE, then update the service and types. The optional NEXT_PUBLIC_API_BASE_URL environment variable can override the dummy base URL. See .env.example. No real backend or database is configured.
