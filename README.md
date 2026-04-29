# Alumni Influencers Platform

University Alumni Management & Analytics Dashboard — 6COSC022W Advanced Server-Side Web Development

## Overview

A RESTful web API and analytics dashboard that replaces a static alumni page with a sponsor-funded marketplace. Alumni maintain professional profiles and compete via a blind bidding system for the daily "Alumni of the Day" feature. A University Analytics Dashboard transforms this alumni data into actionable intelligence for curriculum development.

## Tech Stack

| Component        | Technology                     |
|------------------|--------------------------------|
| Runtime          | Node.js 20+ / Express 4.19    |
| Database         | MongoDB Atlas (Mongoose 8.4)   |
| Authentication   | JWT (stateless, 7-day expiry)  |
| API Auth         | SHA-256 hashed API keys        |
| Views            | EJS templates                  |
| Charts           | Chart.js 4.x                  |
| Scheduled Jobs   | node-cron 3.0                  |
| Email            | Nodemailer (Ethereal for dev)  |
| API Docs         | Swagger/OpenAPI 3.0            |
| Security         | Helmet, CORS, bcrypt, CSRF     |

## Prerequisites

- Node.js >= 18.x
- MongoDB Atlas account (or local MongoDB 7+)
- npm >= 9.x

## Setup & Installation

```bash
# 1. Clone the repository
git clone <repo-url>
cd alumni-influencers

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
# Edit .env with your MongoDB URI, JWT secret, email credentials, etc.

# 4. Seed demo data (creates 30 alumni, staff user, API keys)
npm run seed

# 5. Start the development server
npm run dev
```

The server starts at `http://localhost:3000`.

## Environment Variables

See `.env.example` for all required variables with descriptions.

| Variable            | Required | Description                                     |
|---------------------|----------|-------------------------------------------------|
| `MONGODB_URI`       | Yes      | MongoDB connection string                       |
| `JWT_SECRET`        | Yes      | Minimum 32-char random secret for JWT signing   |
| `JWT_EXPIRES_IN`    | No       | Token expiry (default: `7d`)                    |
| `PORT`              | No       | Server port (default: `3000`)                   |
| `NODE_ENV`          | No       | `development` or `production`                   |
| `EMAIL_HOST`        | Yes      | SMTP host (use `smtp.ethereal.email` for dev)   |
| `EMAIL_PORT`        | Yes      | SMTP port (typically `587`)                     |
| `EMAIL_USER`        | Yes      | SMTP username                                   |
| `EMAIL_PASS`        | Yes      | SMTP password                                   |
| `BASE_URL`          | Yes      | App base URL for email links                    |
| `UNIVERSITY_DOMAIN` | Yes      | Domain for email registration restriction       |
| `ALLOWED_ORIGINS`   | No       | Comma-separated CORS origins                    |

## Project Structure

```
alumni-influencers/
├── app.js                    # Express configuration & middleware
├── server.js                 # Entry point, DB connection, cron jobs
├── config/
│   ├── db.js                 # MongoDB connection
│   └── email.js              # Nodemailer transport & utilities
├── models/
│   ├── User.js               # Auth user schema
│   ├── Profile.js            # Alumni profile with analytics fields
│   ├── Bid.js                # Blind bidding entries
│   ├── ApiKey.js             # Scoped API keys (SHA-256 hashed)
│   └── ApiLog.js             # API request audit log (90-day TTL)
├── controllers/
│   ├── authController.js     # Register, verify, login, reset password
│   ├── profileController.js  # Profile CRUD, image upload, sub-resources
│   ├── bidController.js      # Blind bidding logic
│   ├── apiKeyController.js   # API key generation & management
│   ├── developerController.js# Public Alumni of the Day endpoint
│   └── analyticsController.js# 13 analytics aggregation endpoints
├── middleware/
│   ├── auth.js               # JWT verification & role checking
│   ├── rateLimiter.js        # 3-tier rate limiting
│   ├── requireApiKey.js      # API key auth + scope enforcement
│   └── requireAnalyticsAccess.js # Dual-path JWT/API-key auth
├── routes/
│   ├── auth.js               # /api/auth/*
│   ├── profile.js            # /api/profile/*
│   ├── bids.js               # /api/bids/*
│   ├── developer.js          # /api/developer/*
│   ├── api.js                # /api/v1/* (public API)
│   └── analytics.js          # /api/analytics/* (dashboard data)
├── jobs/
│   ├── winnerSelection.js    # Daily midnight winner selection
│   └── monthlyReset.js       # Monthly counter reset
├── views/
│   ├── index.ejs             # Landing page
│   ├── register.ejs          # Alumni registration
│   ├── login.ejs             # Alumni login
│   ├── dashboard.ejs         # Profile management
│   ├── bid.ejs               # Bidding interface
│   └── university/           # Analytics dashboard pages
│       ├── dashboard.ejs     # 9 interactive charts
│       ├── alumni.ejs        # Alumni browser with filters
│       └── usage.ejs         # API usage statistics
├── scripts/
│   └── seed.js               # Demo data seeder
└── public/
    └── uploads/              # Profile images
```

## Database Schema

### Collections (5)

| Collection | Key Fields                                          | Relationships        |
|------------|-----------------------------------------------------|----------------------|
| User       | email, passwordHash, role, verificationToken        | 1:1 → Profile        |
| Profile    | fullName, programme, graduationYear, industrySector | 1:N → Bid            |
| Bid        | alumniId, amount, bidDate, isActive, isWinner       | N:1 → Profile, User  |
| ApiKey     | keyHash, scopes, revokedAt, lastUsed                | 1:N → ApiLog         |
| ApiLog     | apiKeyId, endpoint, method, timestamp (TTL: 90d)    | N:1 → ApiKey         |

## API Endpoints

### Authentication — `/api/auth`
| Method | Endpoint                 | Auth | Description                    |
|--------|--------------------------|------|--------------------------------|
| POST   | `/register`              | —    | Register with university email |
| GET    | `/verify/:token`         | —    | Verify email address           |
| POST   | `/login`                 | —    | Login → JWT token              |
| POST   | `/forgot-password`       | —    | Request password reset         |
| POST   | `/reset-password/:token` | —    | Reset password                 |

### Profile — `/api/profile`
| Method | Endpoint               | Auth | Description                          |
|--------|------------------------|------|--------------------------------------|
| GET    | `/`                    | JWT  | Get own profile                      |
| PUT    | `/`                    | JWT  | Update profile                       |
| POST   | `/image`               | JWT  | Upload profile image (2MB, JPEG/PNG) |
| GET    | `/completion`          | JWT  | Profile completion percentage        |
| POST   | `/degrees`             | JWT  | Add degree                           |
| POST   | `/certifications`      | JWT  | Add certification                    |
| POST   | `/employment-history`  | JWT  | Add employment record                |

### Blind Bidding — `/api/bids`
| Method | Endpoint         | Auth | Description                 |
|--------|------------------|------|-----------------------------|
| POST   | `/`              | JWT  | Place bid for tomorrow      |
| PUT    | `/:id`           | JWT  | Increase bid (increase-only)|
| DELETE | `/:id`           | JWT  | Cancel bid                  |
| GET    | `/status`        | JWT  | Win/lose status (blind)     |
| GET    | `/history`       | JWT  | Bid history                 |

### Developer API — `/api/developer`
| Method | Endpoint  | Auth | Description             |
|--------|-----------|------|-------------------------|
| POST   | `/keys`   | JWT  | Generate API key        |
| GET    | `/keys`   | JWT  | List API keys           |
| DELETE | `/keys/:id`| JWT | Revoke API key          |

### Public API — `/api/v1`
| Method | Endpoint         | Auth    | Description           |
|--------|------------------|---------|-----------------------|
| GET    | `/alumni-of-day` | API Key | Alumni of the Day     |

### Analytics — `/api/analytics`
| Method | Endpoint                  | Auth         | Description                 |
|--------|---------------------------|--------------|-----------------------------|
| GET    | `/overview`               | JWT/API Key  | KPI summary                 |
| GET    | `/skills-gap`             | JWT/API Key  | Curriculum gap analysis     |
| GET    | `/employment-sectors`     | JWT/API Key  | Industry distribution       |
| GET    | `/job-titles`             | JWT/API Key  | Common job titles           |
| GET    | `/top-employers`          | JWT/API Key  | Top employers               |
| GET    | `/geographic-distribution`| JWT/API Key  | Alumni locations            |
| GET    | `/certification-trends`   | JWT/API Key  | Monthly cert trends         |
| GET    | `/programme-distribution` | JWT/API Key  | Programme distribution      |
| GET    | `/alumni`                 | JWT/API Key  | Browse alumni (paginated)   |
| GET    | `/export/csv`             | JWT/API Key  | Export alumni as CSV         |
| GET    | `/usage-stats`            | JWT/API Key  | API key usage statistics    |

## API Key Scoping

| Client Platform       | Scopes                         | Cannot Access         |
|-----------------------|--------------------------------|-----------------------|
| Analytics Dashboard   | `read:alumni`, `read:analytics`| AR app endpoints      |
| Mobile AR App         | `read:alumni_of_day`           | Analytics endpoints   |

A compromised key from one client cannot access endpoints of another client (enforced by middleware with HTTP 403).

## Security Features

- **Password Hashing**: bcrypt with 12 salt rounds
- **JWT Authentication**: Stateless tokens, 7-day expiry, signed with HS256
- **API Key Security**: SHA-256 hashed (raw key shown once at creation)
- **CSRF Protection**: Double-submit cookie pattern for form submissions
- **Rate Limiting**: 3-tier system (auth: 5/15min, API: 100/15min, general: 200/15min)
- **Input Validation**: express-validator on all inputs
- **Security Headers**: Helmet.js (CSP, X-Frame-Options, HSTS, X-Content-Type-Options)
- **CORS**: Allowlist-based origin validation
- **File Upload**: Multer with 2MB limit, JPEG/PNG only

## Scheduled Jobs

| Job               | Schedule              | Description                              |
|-------------------|-----------------------|------------------------------------------|
| Winner Selection  | Daily at midnight     | Select highest eligible bidder           |
| Monthly Reset     | 1st of month, 00:00  | Reset monthlyWinCount, event attendance  |
| Token Cleanup     | Daily at 2:00 AM     | Remove expired verification/reset tokens |

## Data Visualization (Charts)

The University Analytics Dashboard includes **9 interactive charts**:

1. **Skills Gap** (horizontal bar) — colour-coded by severity
2. **Employment Sectors** (doughnut) — industry distribution
3. **Job Titles** (horizontal bar) — most common roles
4. **Top Employers** (horizontal bar) — companies hiring alumni
5. **Certification Trends** (line chart) — monthly growth over 24 months
6. **Geographic Distribution** (bar) — alumni locations
7. **Learning Platforms** (radar) — post-grad course providers
8. **Graduation Years** (bar) — cohort sizes
9. **Programme Distribution** (pie) — degree programme breakdown

All charts support:
- Tooltips with detailed information
- Legend display
- Proper axis labelling
- Individual PNG download
- Full PDF report export
- Programme and year filter application

## Export Features

- **CSV Export**: Download filtered alumni data as UTF-8 CSV
- **PDF Report**: Generate a full analytics report with all charts as PDF
- **Chart Images**: Download individual charts as PNG
- **Print View**: Browser print with optimised layout (hides sidebar/nav)
- **Filter Presets**: Save and load filter combinations via localStorage

## Scripts

```bash
npm start          # Production server
npm run dev        # Development with auto-restart (nodemon)
npm run seed       # Seed 30 alumni + staff user + API keys
```

## Demo Credentials (after seeding)

| Role             | Email                               | Password         |
|------------------|-------------------------------------|-------------------|
| University Staff | `analytics.admin@eastminster.ac.uk` | `Seed@Password1!` |
| Developer        | `api.developer@eastminster.ac.uk`   | `Seed@Password1!` |
| Alumni           | `alice.smith0@eastminster.ac.uk`    | `Seed@Password1!` |

## URLs

| Page                  | URL                                   |
|-----------------------|---------------------------------------|
| Landing Page          | `http://localhost:3000/`              |
| Alumni Login          | `http://localhost:3000/login`         |
| Alumni Dashboard      | `http://localhost:3000/dashboard`     |
| Bidding               | `http://localhost:3000/bid`           |
| University Login      | `http://localhost:3000/university/login` |
| Analytics Dashboard   | `http://localhost:3000/university/dashboard` |
| Browse Alumni         | `http://localhost:3000/university/alumni` |
| API Usage Stats       | `http://localhost:3000/university/usage` |
| Swagger API Docs      | `http://localhost:3000/api-docs`      |
| Health Check          | `http://localhost:3000/health`        |
