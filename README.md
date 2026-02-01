# Real-Time Chat Application

Real-time chat application with AI-powered features.

## Quick Start

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env` and configure all variables
3. Start server: `npm start`

## Environment Variables

All configuration is done via `.env` file. See `.env.example` for complete list:

- **PORT** - Server port (default: 5000)
- **NODE_ENV** - Environment (development/production)
- **DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, DB_SCHEMA** - Database configuration
- **JWT_SECRET** - Secret key for JWT tokens
- **GEMINI_API_KEY** - Gemini AI API key (required for AI features)
- **EMAIL_USER, EMAIL_PASS, SENDER_EMAIL** - Email configuration
- **ALLOWED_ORIGINS** - CORS allowed origins (comma-separated)

## Deployment

All URLs are relative - works on any domain/port. Just update:
- `PORT` in `.env` for your server port
- `ALLOWED_ORIGINS` in `.env` for your production domain(s)

## Technologies

Node.js, Express, Socket.IO, MySQL, Sequelize, Gemini AI
# chat-app
