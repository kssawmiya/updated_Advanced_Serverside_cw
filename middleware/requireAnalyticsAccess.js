'use strict';

/**
 * @file middleware/requireAnalyticsAccess.js
 * @description Flexible authentication middleware for the University Analytics API.
 *
 * SECURITY DESIGN — Dual-path authentication:
 * This middleware accepts EITHER of two valid credentials:
 *
 * Path A — JWT Bearer token (university staff / admin):
 *   - Token signed by POST /api/auth/login
 *   - User must have role 'university_staff', 'admin', or 'developer'
 *   - Used by the University Analytics Dashboard web client
 *
 * Path B — API Key Bearer token (scoped client application):
 *   - SHA-256 hashed API key stored in ApiKey collection
 *   - Key must have the required scope ('read:analytics' or 'read:alumni')
 *   - Used by third-party integrations and the mobile AR app
 *
 * This design demonstrates API key scoping: the Analytics Dashboard key holds
 * ["read:alumni", "read:analytics"] while the AR app key holds ["read:alumni_of_day"],
 * preventing cross-client access even if a key is compromised.
 */

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const ApiKey = require('../models/ApiKey');
const ApiLog = require('../models/ApiLog');

/** Roles permitted to access analytics endpoints via JWT */
const ANALYTICS_ROLES = ['university_staff', 'admin', 'developer'];

/**
 * Middleware factory: requireAnalyticsAccess
 *
 * @param {string} requiredScope - The API key scope required for external clients,
 *   e.g. 'read:analytics' or 'read:alumni'. JWT-authenticated staff bypass scope checks.
 * @returns {import('express').RequestHandler} Express middleware
 */
const requireAnalyticsAccess = (requiredScope) => async (req, res, next) => {
  const authHeader = req.headers['authorization'] || req.headers['Authorization'];

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized — Bearer token required (JWT or API key)',
    });
  }

  const token = authHeader.split(' ')[1];

  // ── Path A: Try JWT verification ──────────────────────────────────────────
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (ANALYTICS_ROLES.includes(decoded.role)) {
      req.user = { id: decoded.id, email: decoded.email, role: decoded.role };
      return next();
    }
    // JWT valid but role is 'alumni' — deny without trying API key
    return res.status(403).json({
      success: false,
      error: 'Forbidden — university staff or developer role required',
    });
  } catch (jwtErr) {
    // Not a valid JWT — fall through to API key path
    if (!(jwtErr.name === 'JsonWebTokenError' || jwtErr.name === 'TokenExpiredError')) {
      // Unexpected JWT error
      console.error('[requireAnalyticsAccess] JWT error:', jwtErr.message);
    }
  }

  // ── Path B: Try API key authentication ────────────────────────────────────
  try {
    const keyHash = crypto.createHash('sha256').update(token).digest('hex');
    const apiKey = await ApiKey.findOne({ keyHash, revokedAt: null });

    if (!apiKey) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized — invalid or revoked API key',
      });
    }

    // Enforce scope check
    if (requiredScope && !apiKey.scopes.includes(requiredScope)) {
      return res.status(403).json({
        success: false,
        error: `Forbidden — API key lacks required scope: ${requiredScope}`,
        yourScopes: apiKey.scopes,
        required: requiredScope,
      });
    }

    // Fire-and-forget: update last used timestamp
    ApiKey.updateOne({ _id: apiKey._id }, { $set: { lastUsed: new Date() } }).catch(
      (err) => console.error('[requireAnalyticsAccess] lastUsed update failed:', err.message)
    );

    // Fire-and-forget: log API usage
    ApiLog.create({
      apiKeyId: apiKey._id,
      endpoint: req.path,
      method: req.method,
      statusCode: 200,
      ipAddress: req.ip || req.connection?.remoteAddress || 'unknown',
      timestamp: new Date(),
    }).catch(
      (err) => console.error('[requireAnalyticsAccess] ApiLog failed:', err.message)
    );

    req.apiKey = apiKey;
    return next();
  } catch (err) {
    console.error('[requireAnalyticsAccess] Unexpected error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error during authentication',
    });
  }
};

module.exports = requireAnalyticsAccess;
