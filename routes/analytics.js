'use strict';

/**
 * @file routes/analytics.js
 * @description University Analytics Dashboard API routes.
 *
 * Base path: /api/analytics
 *
 * Authentication: Dual-path (see requireAnalyticsAccess middleware):
 *   - JWT Bearer token with role 'university_staff', 'admin', or 'developer'
 *   - API key Bearer token with the required scope
 *
 * API Key Permission Scoping:
 *   Analytics Dashboard key: ["read:alumni", "read:analytics"]
 *   Mobile AR App key:       ["read:alumni_of_day"]
 *
 * The Analytics Dashboard key CANNOT access AR-specific endpoints,
 * and the AR App key CANNOT access analytics aggregation endpoints.
 * This prevents privilege escalation if any single key is compromised.
 */

const express = require('express');
const router = express.Router();
const requireAnalyticsAccess = require('../middleware/requireAnalyticsAccess');
const { apiLimiter } = require('../middleware/rateLimiter');
const analytics = require('../controllers/analyticsController');

// Apply API rate limiting to all analytics routes
router.use(apiLimiter);

// ─── Filter/Metadata Endpoints ────────────────────────────────────────────────

/**
 * @swagger
 * /api/analytics/programmes:
 *   get:
 *     summary: Get list of distinct programmes (for filter dropdowns)
 *     tags: [Analytics]
 *     security:
 *       - BearerAuth: []
 */
router.get('/programmes', requireAnalyticsAccess('read:analytics'), analytics.getProgrammes);

// ─── Overview ─────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /api/analytics/overview:
 *   get:
 *     summary: Get summary KPI statistics
 *     tags: [Analytics]
 *     description: Returns aggregate counts — total alumni, certifications, courses, etc.
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: programme
 *         schema: { type: string }
 *         description: Filter by degree programme
 *       - in: query
 *         name: graduationYear
 *         schema: { type: integer }
 *         description: Filter by graduation year
 */
router.get('/overview', requireAnalyticsAccess('read:analytics'), analytics.getOverview);

// ─── Chart Data Endpoints ─────────────────────────────────────────────────────

/**
 * @swagger
 * /api/analytics/skills-gap:
 *   get:
 *     summary: Curriculum skills gap — top certifications and courses alumni acquired post-graduation
 *     tags: [Analytics]
 *     security:
 *       - BearerAuth: []
 */
router.get('/skills-gap', requireAnalyticsAccess('read:analytics'), analytics.getSkillsGap);

/**
 * @swagger
 * /api/analytics/employment-sectors:
 *   get:
 *     summary: Employment by industry sector distribution
 *     tags: [Analytics]
 *     security:
 *       - BearerAuth: []
 */
router.get('/employment-sectors', requireAnalyticsAccess('read:analytics'), analytics.getEmploymentSectors);

/**
 * @swagger
 * /api/analytics/job-titles:
 *   get:
 *     summary: Most common job titles held by alumni
 *     tags: [Analytics]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 10 }
 */
router.get('/job-titles', requireAnalyticsAccess('read:analytics'), analytics.getJobTitles);

/**
 * @swagger
 * /api/analytics/top-employers:
 *   get:
 *     summary: Top N employers of alumni
 *     tags: [Analytics]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: n
 *         schema: { type: integer, default: 10 }
 *         description: Number of top employers to return
 */
router.get('/top-employers', requireAnalyticsAccess('read:analytics'), analytics.getTopEmployers);

/**
 * @swagger
 * /api/analytics/geographic-distribution:
 *   get:
 *     summary: Geographic distribution of alumni by location
 *     tags: [Analytics]
 *     security:
 *       - BearerAuth: []
 */
router.get('/geographic-distribution', requireAnalyticsAccess('read:analytics'), analytics.getGeographicDistribution);

/**
 * @swagger
 * /api/analytics/certification-trends:
 *   get:
 *     summary: Monthly certification completion trends over time
 *     tags: [Analytics]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: months
 *         schema: { type: integer, default: 24 }
 *         description: Number of months to look back
 */
router.get('/certification-trends', requireAnalyticsAccess('read:analytics'), analytics.getCertificationTrends);

/**
 * @swagger
 * /api/analytics/course-providers:
 *   get:
 *     summary: Most popular professional course providers used by alumni
 *     tags: [Analytics]
 *     security:
 *       - BearerAuth: []
 */
router.get('/course-providers', requireAnalyticsAccess('read:analytics'), analytics.getCourseProviders);

/**
 * @swagger
 * /api/analytics/graduation-years:
 *   get:
 *     summary: Alumni count by graduation year
 *     tags: [Analytics]
 *     security:
 *       - BearerAuth: []
 */
router.get('/graduation-years', requireAnalyticsAccess('read:analytics'), analytics.getGraduationYears);

/**
 * @swagger
 * /api/analytics/programme-distribution:
 *   get:
 *     summary: Alumni count grouped by degree programme (for pie chart)
 *     tags: [Analytics]
 *     security:
 *       - BearerAuth: []
 */
router.get('/programme-distribution', requireAnalyticsAccess('read:analytics'), analytics.getProgrammeDistribution);

// ─── Alumni Browse (requires read:alumni scope) ───────────────────────────────

/**
 * @swagger
 * /api/analytics/alumni:
 *   get:
 *     summary: Browse alumni profiles with filters
 *     tags: [Analytics]
 *     description: >
 *       Requires 'read:alumni' scope for API key clients.
 *       Supports pagination and filtering by programme, graduationYear, sector.
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: programme
 *         schema: { type: string }
 *       - in: query
 *         name: graduationYear
 *         schema: { type: integer }
 *       - in: query
 *         name: sector
 *         schema: { type: string }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20, maximum: 100 }
 */
router.get('/alumni', requireAnalyticsAccess('read:alumni'), analytics.getAlumniList);

// ─── Export Endpoints ─────────────────────────────────────────────────────────

/**
 * @swagger
 * /api/analytics/export/csv:
 *   get:
 *     summary: Export filtered alumni data as CSV
 *     tags: [Analytics]
 *     description: Downloads a UTF-8 CSV file of alumni profiles matching the current filters.
 *     security:
 *       - BearerAuth: []
 */
router.get('/export/csv', requireAnalyticsAccess('read:alumni'), analytics.exportAlumniCsv);

/**
 * @swagger
 * /api/analytics/export/pdf:
 *   get:
 *     summary: Export filtered alumni data as JSON for client-side PDF generation
 *     tags: [Analytics]
 *     security:
 *       - BearerAuth: []
 */
router.get('/export/pdf', requireAnalyticsAccess('read:alumni'), analytics.exportAlumniCsv);

// ─── Usage Statistics ─────────────────────────────────────────────────────────

/**
 * @swagger
 * /api/analytics/usage-stats:
 *   get:
 *     summary: API key usage statistics — request counts, timestamps, endpoints accessed
 *     tags: [Analytics]
 *     security:
 *       - BearerAuth: []
 */
router.get('/usage-stats', requireAnalyticsAccess('read:analytics'), analytics.getUsageStats);

module.exports = router;
