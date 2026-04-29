'use strict';

/**
 * @file scripts/seed.js
 * @description Demo data seed script for Part 2 analytics.
 *
 * Creates realistic alumni profiles with varied:
 * - Degree programmes, graduation years
 * - Industry sectors, locations
 * - Certifications, professional courses, employment history
 * - API keys with scoped permissions
 *
 * Usage:
 *   node scripts/seed.js
 *
 * CAUTION: This script creates NEW documents — it does NOT clear existing data.
 * Run only on a development/demo database.
 */

require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const crypto = require('crypto');

const User = require('../models/User');
const Profile = require('../models/Profile');
const ApiKey = require('../models/ApiKey');

// ─── Sample data pools ────────────────────────────────────────────────────────

const PROGRAMMES = [
  'BSc Computer Science',
  'BSc Software Engineering',
  'BSc Business Management',
  'BSc Data Science',
  'BSc Cybersecurity',
  'BSc Artificial Intelligence',
  'BSc Information Systems',
];

const SECTORS = [
  'Technology', 'Finance', 'Healthcare', 'Consulting',
  'E-Commerce', 'Education', 'Government', 'Media', 'Retail',
];

const LOCATIONS = [
  'London, UK', 'Manchester, UK', 'Birmingham, UK', 'Edinburgh, UK',
  'New York, USA', 'Dublin, Ireland', 'Amsterdam, Netherlands',
  'Berlin, Germany', 'Toronto, Canada', 'Sydney, Australia',
];

const CERTIFICATIONS = [
  { title: 'AWS Certified Solutions Architect', body: 'Amazon Web Services' },
  { title: 'Docker Certified Associate', body: 'Docker Inc.' },
  { title: 'Certified Kubernetes Administrator', body: 'CNCF' },
  { title: 'Google Cloud Professional', body: 'Google Cloud' },
  { title: 'Microsoft Azure Fundamentals', body: 'Microsoft' },
  { title: 'CompTIA Security+', body: 'CompTIA' },
  { title: 'Certified Scrum Master', body: 'Scrum Alliance' },
  { title: 'PMP — Project Management Professional', body: 'PMI' },
  { title: 'Tableau Desktop Specialist', body: 'Tableau' },
  { title: 'Python for Data Science', body: 'IBM' },
  { title: 'TensorFlow Developer Certificate', body: 'Google' },
  { title: 'Certified Ethical Hacker', body: 'EC-Council' },
  { title: 'CISSP', body: 'ISC2' },
  { title: 'Azure DevOps Engineer', body: 'Microsoft' },
  { title: 'Agile Practitioner', body: 'ICAgile' },
];

const COURSES = [
  { title: 'Machine Learning Specialization', provider: 'Coursera' },
  { title: 'React — The Complete Guide', provider: 'Udemy' },
  { title: 'Deep Learning with PyTorch', provider: 'fast.ai' },
  { title: 'SQL for Data Analysis', provider: 'Mode Analytics' },
  { title: 'Kubernetes for Developers', provider: 'LinkedIn Learning' },
  { title: 'Product Management Fundamentals', provider: 'Coursera' },
  { title: 'Financial Modelling', provider: 'Wall Street Prep' },
  { title: 'UI/UX Design Bootcamp', provider: 'Udemy' },
  { title: 'Blockchain Fundamentals', provider: 'edX' },
  { title: 'Data Engineering on Google Cloud', provider: 'Google Cloud Skills' },
  { title: 'Agile Project Management', provider: 'Google' },
  { title: 'Advanced Excel for Business', provider: 'LinkedIn Learning' },
];

const EMPLOYERS = [
  'Google', 'Amazon', 'Microsoft', 'Meta', 'Apple',
  'KPMG', 'Deloitte', 'PwC', 'EY', 'Accenture',
  'Barclays', 'HSBC', 'Goldman Sachs', 'JPMorgan',
  'NHS Digital', 'BBC', 'Spotify', 'Monzo', 'Revolut',
  'BT Group', 'Vodafone', 'Thoughtworks', 'Capgemini',
];

const ROLES = [
  'Software Engineer', 'Senior Software Engineer', 'Data Scientist',
  'Cloud Architect', 'DevOps Engineer', 'Product Manager',
  'Business Analyst', 'Cybersecurity Analyst', 'Full Stack Developer',
  'Machine Learning Engineer', 'IT Consultant', 'Systems Administrator',
  'Data Analyst', 'UX Designer', 'Backend Developer',
];

const DOMAIN = process.env.UNIVERSITY_DOMAIN || 'eastminster.ac.uk';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function pick(arr, n = 1) {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return n === 1 ? shuffled[0] : shuffled.slice(0, n);
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pastDate(yearsBack) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - yearsBack);
  d.setMonth(randInt(0, 11));
  return d;
}

// ─── Main seed function ───────────────────────────────────────────────────────

async function seed() {
  console.log('[Seed] Connecting to MongoDB…');
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('[Seed] Connected.');

  const domain = DOMAIN;
  const passwordHash = await bcrypt.hash('Seed@Password1!', 12);

  // 1. Create university staff user (for testing the dashboard)
  const staffEmail = `analytics.admin@${domain}`;
  let staffUser = await User.findOne({ email: staffEmail });
  if (!staffUser) {
    staffUser = await User.create({
      email: staffEmail,
      passwordHash,
      isVerified: true,
      role: 'university_staff',
    });
    console.log(`[Seed] Created staff user: ${staffEmail} / Seed@Password1!`);
  } else {
    console.log(`[Seed] Staff user already exists: ${staffEmail}`);
  }

  // 2. Create developer user (for API key generation)
  const devEmail = `api.developer@${domain}`;
  let devUser = await User.findOne({ email: devEmail });
  if (!devUser) {
    devUser = await User.create({
      email: devEmail,
      passwordHash,
      isVerified: true,
      role: 'developer',
    });
    console.log(`[Seed] Created developer user: ${devEmail} / Seed@Password1!`);
  } else {
    console.log(`[Seed] Developer user already exists: ${devEmail}`);
  }

  // 3. Create scoped API keys
  const analyticsRawKey = 'analytics-dashboard-key-' + crypto.randomBytes(16).toString('hex');
  const analyticsHash = crypto.createHash('sha256').update(analyticsRawKey).digest('hex');

  const arRawKey = 'ar-app-key-' + crypto.randomBytes(16).toString('hex');
  const arHash = crypto.createHash('sha256').update(arRawKey).digest('hex');

  const existingKeys = await ApiKey.find({ developerId: devUser._id });
  if (!existingKeys.length) {
    await ApiKey.create([
      {
        developerId: devUser._id,
        keyHash: analyticsHash,
        name: 'University Analytics Dashboard',
        scopes: ['read:alumni', 'read:analytics'],
      },
      {
        developerId: devUser._id,
        keyHash: arHash,
        name: 'Mobile AR App',
        scopes: ['read:alumni_of_day'],
      },
    ]);
    console.log('[Seed] Created API keys:');
    console.log(`  Analytics Dashboard key: ${analyticsRawKey}`);
    console.log(`  Mobile AR App key:       ${arRawKey}`);
    console.log('  (Save these — raw keys are shown only once)');
  } else {
    console.log('[Seed] API keys already exist, skipping.');
  }

  // 4. Create 30 alumni profiles with realistic data
  let created = 0;
  for (let i = 0; i < 30; i++) {
    const programme = pick(PROGRAMMES);
    const gradYear = randInt(2019, 2024);
    const sector = pick(SECTORS);
    const location = pick(LOCATIONS);
    const firstName = ['Alice','Bob','Carol','David','Emma','Frank','Grace','Henry','Iris','James','Kate','Liam','Maya','Noah','Olivia','Peter','Quinn','Rose','Sam','Tara'][i % 20];
    const lastName = ['Smith','Jones','Williams','Brown','Taylor','Davies','Evans','Thomas','Roberts','Johnson','Lee','Clark','Walker','Hall','Young','King','Wright','Lopez','Hill','Moore'][i % 20];
    const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${i}@${domain}`;

    const existingUser = await User.findOne({ email });
    if (existingUser) continue;

    const user = await User.create({
      email,
      passwordHash,
      isVerified: true,
      role: 'alumni',
    });

    // Pick random certs/courses/jobs
    const numCerts = randInt(1, 5);
    const certData = pick(CERTIFICATIONS, numCerts).map((c) => ({
      ...c,
      completionDate: pastDate(randInt(0, 2)),
    }));

    const numCourses = randInt(1, 4);
    const courseData = pick(COURSES, numCourses).map((c) => ({
      ...c,
      completionDate: pastDate(randInt(0, 3)),
    }));

    const numJobs = randInt(1, 3);
    const empHistory = [];
    for (let j = 0; j < numJobs; j++) {
      empHistory.push({
        company: pick(EMPLOYERS),
        role: pick(ROLES),
        startDate: pastDate(randInt(1, 4)),
        endDate: j === 0 ? undefined : pastDate(j - 1),
        location: location,
      });
    }

    await Profile.create({
      userId: user._id,
      fullName: `${firstName} ${lastName}`,
      bio: `${programme} graduate (${gradYear}), now working in ${sector}. Passionate about continuous professional development.`,
      programme,
      graduationYear: gradYear,
      industrySector: sector,
      currentLocation: location,
      degrees: [{
        title: programme,
        institution: 'Eastminster University',
        completionDate: new Date(gradYear, 5, 15),
      }],
      certifications: certData,
      professionalCourses: courseData,
      employmentHistory: empHistory,
    });

    created++;
  }

  console.log(`[Seed] Created ${created} alumni profiles.`);
  console.log('[Seed] Done. You can now log in at:');
  console.log(`  Alumni:     http://localhost:3000/login`);
  console.log(`  University: http://localhost:3000/university/login`);
  console.log(`  Staff creds: ${staffEmail} / Seed@Password1!`);

  await mongoose.disconnect();
  console.log('[Seed] Disconnected.');
}

seed().catch((err) => {
  console.error('[Seed] Fatal error:', err.message);
  process.exit(1);
});
