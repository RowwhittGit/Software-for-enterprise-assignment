# Banana Game

A web-based mathematical puzzle game where players solve visual equations powered by the Banana API under timed conditions, track scores, and compete on a global leaderboard.

Built for university assignment CIS046-3 (Software for Enterprise).

## Tech Stack
- **Server**: Node.js (18+), Express
- **Database**: MongoDB Atlas via Mongoose
- **Client**: Vanilla HTML5, CSS3, JavaScript (ES6+)
- **External API**: Banana Puzzle API

## Prerequisites
- [Node.js](https://nodejs.org/) (v18 or higher)
- [npm](https://www.npmjs.com/) (bundled with Node.js)
- A MongoDB Atlas account and cluster

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to create your local `.env` file:
```bash
cp .env.example .env
```
Open `.env` and fill in your details:
- `PORT`: Server port (default: 3000)
- `NODE_ENV`: Runtime environment (`development` or `production`)
- `MONGODB_URI`: Your MongoDB Atlas connection string
- `JWT_ACCESS_SECRET`: A secure random secret string for access tokens
- `ACCESS_TOKEN_TTL`: Access token expiration duration (e.g., `15m`)
- `REFRESH_TOKEN_TTL_DAYS`: Refresh token lifetime in days (e.g., `7`)

### 3. Run the Application
- **Development mode (with auto-restart)**:
  ```bash
  npm run dev
  ```
- **Production mode**:
  ```bash
  npm start
  ```

### 4. Health Check
Once the server is running, verify the status at:
```
http://localhost:3000/api/health
```

## UI and Pages
The client uses vanilla HTML, CSS, and JavaScript organized into modular stylesheets (`tokens.css`, `base.css`, `components.css`, `landing.css`, `game.css`, and `pages.css`):
- **`/` (`index.html`)**: Public landing page with rules, difficulty multipliers, streak bonus details, and a Top-5 leaderboard preview.
- **`/login.html`**: Sign-in and registration tabs with inline validation and password visibility toggles.
- **`/game.html`**: Authenticated game arena featuring a crossword-style HUD, timer progress bar, on-screen `0-9` keypad with keyboard shortcuts, live SSE leaderboard, and game-over summary modal.
- **`/profile.html`**: Player career statistics, best scores per difficulty, and recent match history.
- **`/admin.html`**: Role-protected admin dashboard for user management, score moderation, and audit log viewing.

Design choices: high-contrast `#121212` ink on `#ffffff` backgrounds, `Libre Franklin` for UI text and `Zilla Slab` for titles and numeric HUD counters, bordered square keypad cells, CSS-only life and rank indicators (no emoji), and `prefers-reduced-motion` support.
