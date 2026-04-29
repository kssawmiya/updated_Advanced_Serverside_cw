'use strict';

/**
 * @file controllers/analyticsController.js
 * @description University Analytics Dashboard — data aggregation controllers.
 *
 * All handlers query the Profile collection using MongoDB aggregation pipelines.
 * Supports filtering by programme and graduationYear via query parameters.
 *
 * Analytics available:
 *   1. Overview KPIs
 *   2. Curriculum Skills Gap (top certifications alumni gained post-graduation)
 *   3. Employment by Industry Sector
 *   4. Most Common Job Titles
 *   5. Top N Employers
 *   6. Geographic Distribution
 *   7. Certification Growth Trends (monthly)
 *   8. Post-Graduation Course Providers
 *   9. Alumni by Graduation Year
 *  10. Browse Alumni list (paginated, filterable)
 *  11. Export Alumni CSV
 *  12. API Usage Statistics
 *  13. Programme list (for filter dropdowns)
 */

const Profile = require('../models/Profile');
const ApiKey = require('../models/ApiKey');
const ApiLog = require('../models/ApiLog');

/**
 * Build a MongoDB match query from request query parameters.
 * All filters are optional — omit a param to return all data.
 *
 * @param {Object} query - Express req.query
 * @returns {Object} MongoDB match document
 */
function buildProfileFilter(query) {
  const match = {};
  if (query.programme && query.programme.trim()) {
    match.programme = new RegExp(query.programme.trim(), 'i');
  }
  if (query.graduationYear && !isNaN(parseInt(query.graduationYear))) {
    match.graduationYear = parseInt(query.graduationYear);
  }
  if (query.sector && query.sector.trim()) {
    match.industrySector = new RegExp(query.sector.trim(), 'i');
  }
  return match;
}

/**
 * GET /api/analytics/overview
 * Summary KPI statistics for the dashboard header cards.
 */
const getOverview = async (req, res) => {
  try {
    const match = buildProfileFilter(req.query);

    const [stats] = await Profile.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalAlumni: { $sum: 1 },
          totalCertifications: { $sum: { $size: { $ifNull: ['$certifications', []] } } },
          totalCourses: { $sum: { $size: { $ifNull: ['$professionalCourses', []] } } },
          totalLicences: { $sum: { $size: { $ifNull: ['$licences', []] } } },
          totalEmploymentEntries: { $sum: { $size: { $ifNull: ['$employmentHistory', []] } } },
          withLinkedin: { $sum: { $cond: [{ $gt: ['$linkedinUrl', ''] }, 1, 0] } },
          withLocation: { $sum: { $cond: [{ $gt: ['$currentLocation', ''] }, 1, 0] } },
          withSector: { $sum: { $cond: [{ $gt: ['$industrySector', ''] }, 1, 0] } },
        },
      },
    ]);

    const result = stats || {
      totalAlumni: 0,
      totalCertifications: 0,
      totalCourses: 0,
      totalLicences: 0,
      totalEmploymentEntries: 0,
      withLinkedin: 0,
      withLocation: 0,
      withSector: 0,
    };

    if (result._id !== undefined) delete result._id;

    res.json({ success: true, data: result });
  } catch (err) {
    console.error('[analyticsController.getOverview]', err.message);
    res.status(500).json({ success: false, error: 'Failed to load overview stats' });
  }
};

/**
 * GET /api/analytics/skills-gap
 * Post-graduation certifications and courses alumni independently acquired.
 * Identifies curriculum gaps: skills graduates need but weren't taught.
 *
 * Color-coded gap severity:
 *   count >= 5  → critical (red)
 *   count >= 3  → significant (amber)
 *   count >= 1  → emerging (green)
 */
const getSkillsGap = async (req, res) => {
  try {
    const match = buildProfileFilter(req.query);
    const limit = Math.min(parseInt(req.query.limit) || 15, 50);

    const [certData, courseData] = await Promise.all([
      Profile.aggregate([
        { $match: match },
        { $unwind: '$certifications' },
        { $match: { 'certifications.title': { $exists: true, $ne: '' } } },
        { $group: { _id: '$certifications.title', count: { $sum: 1 }, body: { $first: '$certifications.body' } } },
        { $sort: { count: -1 } },
        { $limit: limit },
      ]),
      Profile.aggregate([
        { $match: match },
        { $unwind: '$professionalCourses' },
        { $match: { 'professionalCourses.title': { $exists: true, $ne: '' } } },
        { $group: { _id: '$professionalCourses.title', count: { $sum: 1 }, provider: { $first: '$professionalCourses.provider' } } },
        { $sort: { count: -1 } },
        { $limit: limit },
      ]),
    ]);

    const addSeverity = (item) => {
      const severity = item.count >= 5 ? 'critical' : item.count >= 3 ? 'significant' : 'emerging';
      return { ...item, severity };
    };

    res.json({
      success: true,
      data: {
        certifications: certData.map((d) => addSeverity({ label: d._id, count: d.count, body: d.body || '' })),
        courses: courseData.map((d) => addSeverity({ label: d._id, count: d.count, provider: d.provider || '' })),
      },
    });
  } catch (err) {
    console.error('[analyticsController.getSkillsGap]', err.message);
    res.status(500).json({ success: false, error: 'Failed to load skills gap data' });
  }
};

/**
 * GET /api/analytics/employment-sectors
 * Distribution of alumni across industry sectors.
 */
const getEmploymentSectors = async (req, res) => {
  try {
    const match = buildProfileFilter(req.query);

    const data = await Profile.aggregate([
      { $match: { ...match, industrySector: { $exists: true, $ne: '' } } },
      { $group: { _id: '$industrySector', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    res.json({
      success: true,
      data: data.map((d) => ({ label: d._id, count: d.count })),
    });
  } catch (err) {
    console.error('[analyticsController.getEmploymentSectors]', err.message);
    res.status(500).json({ success: false, error: 'Failed to load sector data' });
  }
};

/**
 * GET /api/analytics/job-titles
 * Most common job roles/titles held by alumni.
 * Query param: ?limit=10
 */
const getJobTitles = async (req, res) => {
  try {
    const match = buildProfileFilter(req.query);
    const limit = Math.min(parseInt(req.query.limit) || 10, 50);

    const data = await Profile.aggregate([
      { $match: match },
      { $unwind: '$employmentHistory' },
      { $match: { 'employmentHistory.role': { $exists: true, $ne: '' } } },
      { $group: { _id: '$employmentHistory.role', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: limit },
    ]);

    res.json({
      success: true,
      data: data.map((d) => ({ label: d._id, count: d.count })),
    });
  } catch (err) {
    console.error('[analyticsController.getJobTitles]', err.message);
    res.status(500).json({ success: false, error: 'Failed to load job title data' });
  }
};

/**
 * GET /api/analytics/top-employers
 * Top N companies that hire the most alumni.
 * Query param: ?n=10
 */
const getTopEmployers = async (req, res) => {
  try {
    const match = buildProfileFilter(req.query);
    const limit = Math.min(parseInt(req.query.n) || 10, 50);

    const data = await Profile.aggregate([
      { $match: match },
      { $unwind: '$employmentHistory' },
      { $match: { 'employmentHistory.company': { $exists: true, $ne: '' } } },
      { $group: { _id: '$employmentHistory.company', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: limit },
    ]);

    res.json({
      success: true,
      data: data.map((d) => ({ label: d._id, count: d.count })),
    });
  } catch (err) {
    console.error('[analyticsController.getTopEmployers]', err.message);
    res.status(500).json({ success: false, error: 'Failed to load employer data' });
  }
};

/**
 * GET /api/analytics/geographic-distribution
 * Where alumni are currently located (city/country).
 */
const getGeographicDistribution = async (req, res) => {
  try {
    const match = buildProfileFilter(req.query);

    const data = await Profile.aggregate([
      { $match: { ...match, currentLocation: { $exists: true, $ne: '' } } },
      { $group: { _id: '$currentLocation', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 25 },
    ]);

    res.json({
      success: true,
      data: data.map((d) => ({ label: d._id, count: d.count })),
    });
  } catch (err) {
    console.error('[analyticsController.getGeographicDistribution]', err.message);
    res.status(500).json({ success: false, error: 'Failed to load geographic data' });
  }
};

/**
 * GET /api/analytics/certification-trends
 * Monthly count of certifications completed over time.
 * Shows whether alumni certification activity is growing or declining.
 * Query param: ?months=24 (default: 24 months back)
 */
const getCertificationTrends = async (req, res) => {
  try {
    const match = buildProfileFilter(req.query);
    const months = Math.min(parseInt(req.query.months) || 24, 60);
    const since = new Date();
    since.setMonth(since.getMonth() - months);

    const data = await Profile.aggregate([
      { $match: match },
      { $unwind: '$certifications' },
      { $match: { 'certifications.completionDate': { $gte: since, $lte: new Date() } } },
      {
        $group: {
          _id: {
            year: { $year: '$certifications.completionDate' },
            month: { $month: '$certifications.completionDate' },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    res.json({
      success: true,
      data: data.map((d) => ({
        label: `${d._id.year}-${String(d._id.month).padStart(2, '0')}`,
        count: d.count,
      })),
    });
  } catch (err) {
    console.error('[analyticsController.getCertificationTrends]', err.message);
    res.status(500).json({ success: false, error: 'Failed to load trend data' });
  }
};

/**
 * GET /api/analytics/course-providers
 * Most popular professional course providers alumni use post-graduation.
 * e.g. Coursera, Udemy, AWS Training, LinkedIn Learning
 */
const getCourseProviders = async (req, res) => {
  try {
    const match = buildProfileFilter(req.query);
    const limit = Math.min(parseInt(req.query.limit) || 10, 30);

    const data = await Profile.aggregate([
      { $match: match },
      { $unwind: '$professionalCourses' },
      { $match: { 'professionalCourses.provider': { $exists: true, $ne: '' } } },
      { $group: { _id: '$professionalCourses.provider', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: limit },
    ]);

    res.json({
      success: true,
      data: data.map((d) => ({ label: d._id, count: d.count })),
    });
  } catch (err) {
    console.error('[analyticsController.getCourseProviders]', err.message);
    res.status(500).json({ success: false, error: 'Failed to load course provider data' });
  }
};

/**
 * GET /api/analytics/graduation-years
 * Number of alumni by graduation year — shows which cohorts are represented.
 */
const getGraduationYears = async (req, res) => {
  try {
    const match = buildProfileFilter(req.query);

    const data = await Profile.aggregate([
      { $match: { ...match, graduationYear: { $exists: true, $ne: null } } },
      { $group: { _id: '$graduationYear', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);

    res.json({
      success: true,
      data: data.map((d) => ({ label: String(d._id), count: d.count })),
    });
  } catch (err) {
    console.error('[analyticsController.getGraduationYears]', err.message);
    res.status(500).json({ success: false, error: 'Failed to load graduation year data' });
  }
};

/**
 * GET /api/analytics/alumni
 * Paginated, filterable list of alumni profiles.
 * Requires 'read:alumni' scope for API key clients.
 *
 * Query params: programme, graduationYear, sector, page (default 1), limit (default 20, max 100)
 */
const getAlumniList = async (req, res) => {
  try {
    const match = buildProfileFilter(req.query);
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const skip = (page - 1) * limit;

    const [alumni, total] = await Promise.all([
      Profile.find(match)
        .select(
          'fullName bio programme graduationYear industrySector currentLocation ' +
          'degrees certifications licences professionalCourses employmentHistory linkedinUrl profileImage'
        )
        .skip(skip)
        .limit(limit)
        .lean(),
      Profile.countDocuments(match),
    ]);

    res.json({
      success: true,
      data: alumni,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    console.error('[analyticsController.getAlumniList]', err.message);
    res.status(500).json({ success: false, error: 'Failed to load alumni list' });
  }
};

/**
 * GET /api/analytics/export/csv
 * Export filtered alumni data as a CSV file.
 */
const exportAlumniCsv = async (req, res) => {
  try {
    const match = buildProfileFilter(req.query);
    const alumni = await Profile.find(match)
      .select(
        'fullName bio programme graduationYear industrySector currentLocation ' +
        'certifications professionalCourses licences employmentHistory linkedinUrl'
      )
      .lean();

    const headers = [
      'Name', 'Programme', 'Graduation Year', 'Industry Sector',
      'Location', 'LinkedIn', 'Certifications', 'Professional Courses',
      'Licences', 'Current Employer', 'Current Role',
    ];

    const rows = alumni.map((a) => {
      const currentJob = (a.employmentHistory || []).find((e) => !e.endDate)
        || (a.employmentHistory || [])[0];
      const certs = (a.certifications || []).map((c) => c.title).filter(Boolean).join('; ');
      const courses = (a.professionalCourses || []).map((c) => c.title).filter(Boolean).join('; ');
      const licences = (a.licences || []).map((l) => l.title).filter(Boolean).join('; ');

      return [
        a.fullName || '',
        a.programme || '',
        a.graduationYear || '',
        a.industrySector || '',
        a.currentLocation || '',
        a.linkedinUrl || '',
        certs,
        courses,
        licences,
        currentJob?.company || '',
        currentJob?.role || '',
      ];
    });

    const escape = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [headers, ...rows].map((row) => row.map(escape).join(',')).join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="alumni-export-${Date.now()}.csv"`);
    res.send('\uFEFF' + csv); // UTF-8 BOM for Excel compatibility
  } catch (err) {
    console.error('[analyticsController.exportAlumniCsv]', err.message);
    res.status(500).json({ success: false, error: 'Failed to export CSV' });
  }
};

/**
 * GET /api/analytics/usage-stats
 * API key usage statistics for all keys: request counts, timestamps, endpoints accessed.
 * Restricted to university_staff and admin roles (or developer viewing own keys).
 */
const getUsageStats = async (req, res) => {
  try {
    const apiKeys = await ApiKey.find({}).lean();

    const stats = await Promise.all(
      apiKeys.map(async (key) => {
        const [totalRequests, recentActivity, topEndpoints] = await Promise.all([
          ApiLog.countDocuments({ apiKeyId: key._id }),
          ApiLog.find({ apiKeyId: key._id })
            .sort({ timestamp: -1 })
            .limit(5)
            .select('endpoint method statusCode timestamp ipAddress')
            .lean(),
          ApiLog.aggregate([
            { $match: { apiKeyId: key._id } },
            { $group: { _id: '$endpoint', count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $limit: 5 },
          ]),
        ]);

        return {
          keyId: key._id,
          keyName: key.name,
          scopes: key.scopes,
          isActive: !key.revokedAt,
          revokedAt: key.revokedAt,
          createdAt: key.createdAt,
          lastUsed: key.lastUsed,
          totalRequests,
          recentActivity,
          topEndpoints: topEndpoints.map((e) => ({ endpoint: e._id, count: e.count })),
        };
      })
    );

    res.json({ success: true, data: stats });
  } catch (err) {
    console.error('[analyticsController.getUsageStats]', err.message);
    res.status(500).json({ success: false, error: 'Failed to load usage statistics' });
  }
};

/**
 * GET /api/analytics/programmes
 * Distinct list of programmes for filter dropdown.
 */
const getProgrammes = async (req, res) => {
  try {
    const programmes = await Profile.distinct('programme', {
      programme: { $exists: true, $ne: '' },
    });
    res.json({ success: true, data: programmes.sort() });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to load programmes' });
  }
};

/**
 * GET /api/analytics/programme-distribution
 * Alumni count by degree programme for the pie chart.
 */
const getProgrammeDistribution = async (req, res) => {
  try {
    const match = buildProfileFilter(req.query);

    const data = await Profile.aggregate([
      { $match: { ...match, programme: { $exists: true, $ne: '' } } },
      { $group: { _id: '$programme', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 15 },
    ]);

    res.json({
      success: true,
      data: data.map((d) => ({ label: d._id, count: d.count })),
    });
  } catch (err) {
    console.error('[analyticsController.getProgrammeDistribution]', err.message);
    res.status(500).json({ success: false, error: 'Failed to load programme distribution data' });
  }
};

module.exports = {
  getOverview,
  getSkillsGap,
  getEmploymentSectors,
  getJobTitles,
  getTopEmployers,
  getGeographicDistribution,
  getCertificationTrends,
  getCourseProviders,
  getGraduationYears,
  getAlumniList,
  exportAlumniCsv,
  getUsageStats,
  getProgrammes,
  getProgrammeDistribution,
};
