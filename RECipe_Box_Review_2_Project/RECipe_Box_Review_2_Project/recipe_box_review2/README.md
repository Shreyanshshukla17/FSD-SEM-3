# RECipe Box — Global Kitchen

RECipe Box brings a personal recipe notebook and a food-sharing community together. Keep your own recipes, discover regional dishes, publish recipes with their cultural stories, and connect with cooks around the world.

## Features

- **Personal recipe box:** search, category filters, favourites, details, and full recipe management.
- **Global Kitchen:** explore community recipes from ten countries, search by dish, country, cuisine, contributor, or ingredient, and sort by newest or trending.
- **Cuisine explorer:** choose India, Italy, Japan, Mexico, China, Thailand, France, Turkey, South Korea, or the United States to browse country-specific dishes and stories.
- **Community profiles:** register, sign in, share a profile and optional picture, and browse a cook's contributions.
- **Share recipes:** publish ingredients, step-by-step instructions, timings, servings, a photo, and cultural background.
- **Interactions:** like, save, and comment on community recipes. Recipe and comment edits/deletes are limited to their authors.
- **Discovery:** browse trending and recent recipes, popular cuisines, continents, and recommendations based on saved cuisines.
- **Local persistence:** SQLite stores accounts, recipes, likes, saves, and comments.

## Requirements and setup

- Node.js 20 or later and npm
- Windows, macOS, or Linux

```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). The server creates `data/recipebox.db` and its tables on first start. Ten distinct country-specific community recipes are seeded once and attributed to sample contributor profiles that have no login credentials. The existing personal recipe records are preserved; a fresh database is initialized with the original four personal sample recipes.

Optional configuration: copy `.env.example` to `.env` and set `PORT`, `DB_FILE`, and `AUTH_SECRET`. Use a unique random secret for persistent sessions:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

When `AUTH_SECRET` is omitted during local development, a new in-memory secret is generated each time the server starts, so signing in again may be necessary after a restart. Production mode requires `AUTH_SECRET`; authentication cookies are HTTP-only and secure in production. Do not commit `.env`, the SQLite database, or uploaded images.

Images are stored under `public/uploads/` after validation; JPG, PNG, and WebP files up to 2 MB are accepted.

## Database and migration

The app extends the existing `recipes` table in place. At startup it checks for the community columns and adds only missing columns; it does not drop or replace recipe rows. Community seed data is inserted only when its country/title pair is not already present.

Tables:

- `users`: account credentials (salted scrypt hashes), public profile fields, country, bio, and optional picture.
- `recipes`: personal and community recipes, including country, cuisine, contributor, image, cultural background, and timestamps. `is_community` distinguishes the public feed from the original personal collection.
- `likes`: unique user/recipe pairs.
- `saved_recipes`: unique user/recipe pairs.
- `comments`: recipe comments with author and edit timestamps.

Foreign keys cascade likes, saves, and comments when an account or recipe is deleted. Country/cuisine, feed ordering, likes, saves, and comments have indexes.

## REST API

All request/response bodies are JSON except for static image delivery. Authentication uses the HTTP-only `recipebox_session` cookie. Protected endpoints return `401` if signed out; validation errors return `400`; conflicts such as duplicate registrations return `409`.

### Accounts and profiles

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Register with name, email, username, password, and country |
| POST | `/api/auth/login` | Sign in with email and password |
| POST | `/api/auth/logout` | Clear the session cookie |
| GET | `/api/auth/me` | Get the current public account or `null` |
| PATCH | `/api/profile` | Update the signed-in user's name, country, bio, and picture |
| GET | `/api/users/:id` | View a public profile and its recipes; includes saved recipes for the signed-in owner |
| POST | `/api/uploads/image` | Upload a validated JPG, PNG, or WebP data URL (signed-in users) |

Passwords must be at least 10 characters and are never stored in plaintext.

### Community

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/community/countries` | Country/cuisine cards and recipe counts |
| GET | `/api/community/recipes` | Community feed; supports `q`, `country`, `cuisine`, `sort=recent\|trending`, and signed-in `saved=true` |
| GET | `/api/community/recipes/:id` | Community recipe, contributor, likes, saves, and comments |
| GET | `/api/community/recommendations` | Signed-in user's saved-cuisine recommendations |
| POST | `/api/community/recipes` | Publish a recipe (signed in) |
| PUT | `/api/community/recipes/:id` | Edit your own community recipe |
| DELETE | `/api/community/recipes/:id` | Delete your own community recipe |
| POST / DELETE | `/api/community/recipes/:id/like` | Like or unlike a recipe (signed in) |
| POST / DELETE | `/api/community/recipes/:id/save` | Save or unsave a recipe (signed in) |
| GET | `/api/community/recipes/:id/comments` | List comments |
| POST | `/api/community/recipes/:id/comments` | Add a comment (signed in) |
| PUT / DELETE | `/api/community/comments/:id` | Edit or delete your own comment |

Recipe submission expects `title`, `country`, `cuisine`, `ingredients` (array), and `instructions` (array); description, category, timings, servings, image URL, and cultural background are optional.

### Personal recipe box

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Server/database health |
| GET | `/api/recipes` | Personal recipes; supports `q`, `category`, and `favorite=true` |
| GET | `/api/recipes/:id` | Get one personal recipe |
| POST | `/api/recipes` | Add a personal recipe |
| PUT | `/api/recipes/:id` | Update a personal recipe |
| PATCH | `/api/recipes/:id/favorite` | Toggle its favourite status |
| DELETE | `/api/recipes/:id` | Delete a personal recipe |

## Project structure

```text
recipe_box_review2/
├── public/
│   ├── uploads/       # user-uploaded images, created at runtime
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── data/              # SQLite database, created at runtime
├── server.js
├── package.json
├── package-lock.json
└── README.md
```

## Verify the app

1. Open `/api/health`; expect `{"status":"ok","database":"connected"}`.
2. Register an account, publish a recipe, and confirm it appears in the community feed.
3. Like, save, and comment on a recipe; refresh and confirm the state is persisted.
4. Confirm another account cannot edit or delete the first account's recipe or comment.
5. Try country/cuisine filters and search; then create, edit, favourite, and delete a personal recipe.
