/**
 * Purpose: Express application configuration, middleware, and route mounting
 */

const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const authRoutes = require('./routes/auth.routes');
const puzzleRoutes = require('./routes/puzzle.routes');
const gameRoutes = require('./routes/game.routes');
const scoreRoutes = require('./routes/score.routes');
const leaderboardRoutes = require('./routes/leaderboard.routes');
const adminRoutes = require('./routes/admin.routes');

const app = express();

// Parse incoming JSON payloads
app.use(express.json());

// Parse incoming URL-encoded form data
app.use(express.urlencoded({ extended: true }));

// Parse cookies attached to client requests (needed for refresh tokens)
app.use(cookieParser());

// Serve client-side static assets (HTML, CSS, JS) from the client directory
app.use(express.static(path.join(__dirname, '../../client')));

// Mount authentication API routes
app.use('/api/auth', authRoutes);

// Mount puzzle API routes
app.use('/api/puzzle', puzzleRoutes);

// Mount game session API routes
app.use('/api/game', gameRoutes);

// Mount scores API routes
app.use('/api/scores', scoreRoutes);

// Public leaderboard API routes and real-time SSE stream
app.use('/api/leaderboard', leaderboardRoutes);

// Admin API routes (protected by requireAuth + requireRole('admin'))
app.use('/api/admin', adminRoutes);

// Health check endpoint to verify server status without touching the database
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

module.exports = app;
