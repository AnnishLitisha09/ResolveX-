import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { ASSIGNMENT_STATUSES, INCIDENT_STATUSES } from '../config/incidentConstants.js';
import { ROLES } from '../config/roles.js';
import {
  Assignment,
  EscalationRecord,
  Incident,
  IncidentActivity,
  IncidentSla,
  Report,
  User,
} from '../models/index.js';
import { evaluateIncidentPriority } from '../services/intelligence/priorityScoring.service.js';
import {
  ensureDefaultSlaPolicies,
  runSlaEscalationCheck,
  syncIncidentSla,
} from '../services/sla.service.js';
import { hashPassword } from '../utils/password.util.js';
import { seedInitialAdmin } from './seedAdmin.js';

const DEMO_USERS = [
  {
    fullName: 'Demo Department Admin',
    email: 'demo.admin@resolvex.local',
    role: ROLES.DEPARTMENT_ADMIN,
    phone: '+919810000099',
    skills: [],
    isAvailable: true,
  },
  {
    fullName: 'Aarav Mehta (Demo Citizen)',
    email: 'citizen.one@resolvex.local',
    role: ROLES.CITIZEN,
    phone: '+919810000101',
    skills: [],
    isAvailable: true,
  },
  {
    fullName: 'Priya Nair (Demo Citizen)',
    email: 'citizen.two@resolvex.local',
    role: ROLES.CITIZEN,
    phone: '+919810000102',
    skills: [],
    isAvailable: true,
  },
  {
    fullName: 'Rohan Kapoor (Demo Citizen)',
    email: 'citizen.three@resolvex.local',
    role: ROLES.CITIZEN,
    phone: '+919810000103',
    skills: [],
    isAvailable: true,
  },
  {
    fullName: 'Vikram Singh (Field Worker)',
    email: 'worker.roads@resolvex.local',
    role: ROLES.FIELD_WORKER,
    phone: '+919810000201',
    skills: ['Road Damage', 'Drainage Problem'],
    isAvailable: true,
  },
  {
    fullName: 'Meera Krishnan (Field Worker)',
    email: 'worker.water@resolvex.local',
    role: ROLES.FIELD_WORKER,
    phone: '+919810000202',
    skills: ['Water Leakage', 'Drainage Problem'],
    isAvailable: true,
  },
  {
    fullName: 'Kabir Verma (Field Worker)',
    email: 'worker.electrical@resolvex.local',
    role: ROLES.FIELD_WORKER,
    phone: '+919810000203',
    skills: ['Streetlight Failure', 'Public Safety'],
    isAvailable: true,
  },
  {
    fullName: 'Neha Joshi (Field Worker)',
    email: 'worker.sanitation@resolvex.local',
    role: ROLES.FIELD_WORKER,
    phone: '+919810000204',
    skills: ['Garbage / Waste', 'Other'],
    isAvailable: true,
  },
];

async function upsertDemoUser(spec, demoPasswordHash) {
  let user = await User.findOne({ email: spec.email });
  if (!user) {
    user = await User.create({
      ...spec,
      passwordHash: demoPasswordHash,
      isActive: true,
    });
  }
  return user;
}

export async function seedDemoDataset({ resetDemo = false } = {}) {
  if (env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error(
      'Refusing to run demo seed in production without ALLOW_DEMO_SEED=true.'
    );
  }

  if (resetDemo) {
    const existingDemo = await Incident.find({ title: /^\[DEMO\]/ }).select('_id');
    const demoIds = existingDemo.map((doc) => doc._id);
    if (demoIds.length > 0) {
      await Promise.all([
        Incident.deleteMany({ _id: { $in: demoIds } }),
        Report.deleteMany({ incidentId: { $in: demoIds } }),
        Assignment.deleteMany({ incidentId: { $in: demoIds } }),
        IncidentActivity.deleteMany({ incidentId: { $in: demoIds } }),
        IncidentSla.deleteMany({ incidentId: { $in: demoIds } }),
        EscalationRecord.deleteMany({ incidentId: { $in: demoIds } }),
      ]);
    }
  }

  await ensureDefaultSlaPolicies();

  // Reuse configured seed admin if set, otherwise create standard dev admin
  const adminResult = await seedInitialAdmin({
    fullName: env.SEED_ADMIN_NAME || 'Department Administrator',
    email: env.SEED_ADMIN_EMAIL || 'admin@resolvex.local',
    password: env.SEED_ADMIN_PASSWORD || 'AdminDemo123!',
    phone: env.SEED_ADMIN_PHONE || '+919810000001',
  });
  const adminUser = await User.findOne({ email: adminResult.user.email });

  const demoAdminHash = await hashPassword('AdminDemo123!');
  const demoCitizenHash = await hashPassword('CitizenDemo123!');
  const demoWorkerHash = await hashPassword('WorkerDemo123!');

  const createdUsers = {};
  for (const spec of DEMO_USERS) {
    const hash =
      spec.role === ROLES.DEPARTMENT_ADMIN
        ? demoAdminHash
        : spec.role === ROLES.FIELD_WORKER
          ? demoWorkerHash
          : demoCitizenHash;
    createdUsers[spec.email] = await upsertDemoUser(spec, hash);
  }

  const c1 = createdUsers['citizen.one@resolvex.local'];
  const c2 = createdUsers['citizen.two@resolvex.local'];
  const c3 = createdUsers['citizen.three@resolvex.local'];
  const wRoads = createdUsers['worker.roads@resolvex.local'];
  const wWater = createdUsers['worker.water@resolvex.local'];
  const wSanitation = createdUsers['worker.sanitation@resolvex.local'];

  // Prevent duplicating seeded demo incidents across repeat runs
  const existingOverdueDemo = await Incident.findOne({
    title: '[DEMO] Burst Main Pipeline Flooding Connaught Outer Circle',
  });

  if (existingOverdueDemo) {
    return {
      seeded: false,
      message: 'Demo incidents already exist; users ensured idempotently.',
    };
  }

  const now = new Date();
  const hoursAgo = (h) => new Date(now.getTime() - h * 60 * 60 * 1000);

  // 1. Overdue & Escalated CRITICAL/HIGH incident (created 16h ago -> exceeds 125% of both 4h CRITICAL and 12h HIGH SLAs)
  const burstCreated = hoursAgo(16);
  const burstEval = evaluateIncidentPriority(
    {
      category: 'Water Leakage',
      impactLevel: 'SEVERE',
      affectedPopulation: 1500,
      reportedRisk: 'IMMEDIATE',
      createdAt: burstCreated,
      reportCount: 3,
    },
    { now }
  );
  const overdueIncident = await Incident.create({
    title: '[DEMO] Burst Main Pipeline Flooding Connaught Outer Circle',
    description:
      'High-pressure municipal supply main ruptured near Gate 4 causing severe roadway flooding and service disruption across adjacent blocks.',
    category: 'Water Leakage',
    location: {
      address: 'Connaught Outer Circle, Block B, New Delhi',
      latitude: 28.6328,
      longitude: 77.2197,
    },
    citizenId: c1._id,
    impactLevel: 'SEVERE',
    affectedPopulation: 500,
    reportedRisk: 'IMMEDIATE',
    priorityScore: burstEval.priorityScore,
    priorityLevel: burstEval.priorityLevel,
    priorityBreakdown: burstEval.priorityBreakdown,
    status: INCIDENT_STATUSES.IN_PROGRESS,
    reportCount: 3,
    assignedWorkerId: wWater._id,
    slaDeadline: burstEval.slaDeadline,
    createdAt: burstCreated,
    updatedAt: hoursAgo(5),
  });

  // 3 distinct preserved Reports linked to the same consolidated incident
  await Report.insertMany([
    {
      incidentId: overdueIncident._id,
      citizenId: c1._id,
      title: '[DEMO] Burst Main Pipeline Flooding Connaught Outer Circle',
      description: 'Major pipeline burst flooding road junction near Connaught Place.',
      category: 'Water Leakage',
      location: overdueIncident.location,
      createdAt: burstCreated,
    },
    {
      incidentId: overdueIncident._id,
      citizenId: c2._id,
      title: '[DEMO] Severe Water Main Leak at Connaught Circle Gate 4',
      description: 'Water gushing over asphalt near bus stop; traffic backed up.',
      category: 'Water Leakage',
      location: {
        address: 'Gate 4, Connaught Outer Circle, New Delhi',
        latitude: 28.6331,
        longitude: 77.2194,
      },
      createdAt: hoursAgo(6),
    },
    {
      incidentId: overdueIncident._id,
      citizenId: c3._id,
      title: '[DEMO] Flooding From Broken Pipe Outside Block B',
      description: 'Footpath submerged and zero water pressure inside shops.',
      category: 'Water Leakage',
      location: {
        address: 'Block B Pavement, Connaught Place, New Delhi',
        latitude: 28.6325,
        longitude: 77.2201,
      },
      createdAt: hoursAgo(5.5),
    },
  ]);

  await Assignment.create({
    incidentId: overdueIncident._id,
    workerId: wWater._id,
    assignedBy: adminUser._id,
    status: ASSIGNMENT_STATUSES.IN_PROGRESS,
    assignedAt: hoursAgo(6),
    acceptedAt: hoursAgo(5.8),
    notes: 'Valve shutoff crew dispatched; awaiting main clamp installation.',
  });

  await IncidentActivity.create([
    {
      incidentId: overdueIncident._id,
      actorId: c1._id,
      actorRole: ROLES.CITIZEN,
      actionType: 'REPORT_SUBMITTED',
      toStatus: INCIDENT_STATUSES.SUBMITTED,
      note: 'Initial citizen report submitted.',
    },
    {
      incidentId: overdueIncident._id,
      actorId: adminUser._id,
      actorRole: ROLES.DEPARTMENT_ADMIN,
      actionType: 'REPORT_LINKED',
      fromStatus: INCIDENT_STATUSES.SUBMITTED,
      toStatus: INCIDENT_STATUSES.UNDER_REVIEW,
      note: 'Confirmed and linked 2 duplicate citizen reports to preserve original submissions.',
    },
    {
      incidentId: overdueIncident._id,
      actorId: wWater._id,
      actorRole: ROLES.FIELD_WORKER,
      actionType: 'STATUS_CHANGED',
      fromStatus: INCIDENT_STATUSES.ASSIGNED,
      toStatus: INCIDENT_STATUSES.IN_PROGRESS,
      note: 'On-site containment started.',
    },
  ]);
  await syncIncidentSla(overdueIncident, { now });

  // 2. Active HIGH road damage incident assigned to wRoads (1/2)
  const roadCreated = hoursAgo(3);
  const roadEval = evaluateIncidentPriority(
    {
      category: 'Road Damage',
      impactLevel: 'HIGH',
      affectedPopulation: 180,
      reportedRisk: 'HIGH',
      createdAt: roadCreated,
      reportCount: 1,
    },
    { now }
  );
  const roadIncident = await Incident.create({
    title: '[DEMO] Deep Sinkhole Along Janpath Arterial Lane',
    description:
      'Collapsed asphalt edge measuring roughly 1.5m wide creating hazard for two-wheelers.',
    category: 'Road Damage',
    location: {
      address: 'Janpath Road near Windsor Place, New Delhi',
      latitude: 28.6219,
      longitude: 77.2183,
    },
    citizenId: c2._id,
    impactLevel: 'HIGH',
    affectedPopulation: 180,
    reportedRisk: 'HIGH',
    priorityScore: roadEval.priorityScore,
    priorityLevel: roadEval.priorityLevel,
    priorityBreakdown: roadEval.priorityBreakdown,
    status: INCIDENT_STATUSES.ASSIGNED,
    reportCount: 1,
    assignedWorkerId: wRoads._id,
    slaDeadline: roadEval.slaDeadline,
    createdAt: roadCreated,
  });
  await Report.create({
    incidentId: roadIncident._id,
    citizenId: c2._id,
    title: roadIncident.title,
    description: roadIncident.description,
    category: roadIncident.category,
    location: roadIncident.location,
    createdAt: roadCreated,
  });
  await Assignment.create({
    incidentId: roadIncident._id,
    workerId: wRoads._id,
    assignedBy: adminUser._id,
    status: ASSIGNMENT_STATUSES.ASSIGNED,
    assignedAt: hoursAgo(2),
    notes: 'Barricade and cold-mix patching assigned.',
  });
  await syncIncidentSla(roadIncident, { now });

  // 3. Second active task for wRoads (gives wRoads higher workload = 2 active tasks)
  const drainCreated = hoursAgo(4);
  const drainEval = evaluateIncidentPriority(
    {
      category: 'Drainage Problem',
      impactLevel: 'MODERATE',
      affectedPopulation: 90,
      reportedRisk: 'MODERATE',
      createdAt: drainCreated,
      reportCount: 1,
    },
    { now }
  );
  const drainIncident = await Incident.create({
    title: '[DEMO] Blocked Stormwater Drain Behind Civic Market',
    description:
      'Silt buildup blocking rainwater runoff grating along the back service lane.',
    category: 'Drainage Problem',
    location: {
      address: 'Minto Road Service Lane, New Delhi',
      latitude: 28.6361,
      longitude: 77.2248,
    },
    citizenId: c3._id,
    impactLevel: 'MODERATE',
    affectedPopulation: 90,
    reportedRisk: 'MODERATE',
    priorityScore: drainEval.priorityScore,
    priorityLevel: drainEval.priorityLevel,
    priorityBreakdown: drainEval.priorityBreakdown,
    status: INCIDENT_STATUSES.IN_PROGRESS,
    reportCount: 1,
    assignedWorkerId: wRoads._id,
    slaDeadline: drainEval.slaDeadline,
    createdAt: drainCreated,
  });
  await Report.create({
    incidentId: drainIncident._id,
    citizenId: c3._id,
    title: drainIncident.title,
    description: drainIncident.description,
    category: drainIncident.category,
    location: drainIncident.location,
    createdAt: drainCreated,
  });
  await Assignment.create({
    incidentId: drainIncident._id,
    workerId: wRoads._id,
    assignedBy: adminUser._id,
    status: ASSIGNMENT_STATUSES.ACCEPTED,
    assignedAt: hoursAgo(3),
    acceptedAt: hoursAgo(2.5),
    notes: 'Desilting unit en route.',
  });
  await syncIncidentSla(drainIncident, { now });

  // 4. Open unassigned Streetlight incident (demonstrates duplicate candidate + worker recommendation for wElectrical)
  const lightCreated = hoursAgo(1.5);
  const lightEval = evaluateIncidentPriority(
    {
      category: 'Streetlight Failure',
      impactLevel: 'HIGH',
      affectedPopulation: 120,
      reportedRisk: 'HIGH',
      createdAt: lightCreated,
      reportCount: 1,
    },
    { now }
  );
  const lightIncident = await Incident.create({
    title: '[DEMO] Dark Pedestrian Stretch Near Metro Gate 2',
    description:
      'Four consecutive LED streetlamp poles are unpowered along the main pedestrian walkway after sunset.',
    category: 'Streetlight Failure',
    location: {
      address: 'Barakhamba Road Metro Gate 2, New Delhi',
      latitude: 28.6295,
      longitude: 77.2241,
    },
    citizenId: c1._id,
    impactLevel: 'HIGH',
    affectedPopulation: 120,
    reportedRisk: 'HIGH',
    priorityScore: lightEval.priorityScore,
    priorityLevel: lightEval.priorityLevel,
    priorityBreakdown: lightEval.priorityBreakdown,
    status: INCIDENT_STATUSES.SUBMITTED,
    reportCount: 1,
    slaDeadline: lightEval.slaDeadline,
    createdAt: lightCreated,
  });
  await Report.create({
    incidentId: lightIncident._id,
    citizenId: c1._id,
    title: lightIncident.title,
    description: lightIncident.description,
    category: lightIncident.category,
    location: lightIncident.location,
    createdAt: lightCreated,
  });
  await syncIncidentSla(lightIncident, { now });

  // 5. Similar open Streetlight incident nearby (demonstrates duplicate detection suggestion!)
  const lightDupCreated = hoursAgo(1);
  const lightDupIncident = await Incident.create({
    title: '[DEMO] Metro Gate 2 Pedestrian Streetlight Poles Outage',
    description:
      'Streetlamp feeder pole tripped near Barakhamba Metro Gate 2 leaving pedestrian sidewalk dark.',
    category: 'Streetlight Failure',
    location: {
      address: 'Barakhamba Road near Gate 2, New Delhi',
      latitude: 28.6298,
      longitude: 77.2244,
    },
    citizenId: c2._id,
    impactLevel: 'MODERATE',
    affectedPopulation: 80,
    reportedRisk: 'HIGH',
    priorityScore: lightEval.priorityScore - 6,
    priorityLevel: lightEval.priorityLevel,
    priorityBreakdown: lightEval.priorityBreakdown,
    status: INCIDENT_STATUSES.UNDER_REVIEW,
    reportCount: 1,
    slaDeadline: lightEval.slaDeadline,
    createdAt: lightDupCreated,
  });
  await Report.create({
    incidentId: lightDupIncident._id,
    citizenId: c2._id,
    title: lightDupIncident.title,
    description: lightDupIncident.description,
    category: lightDupIncident.category,
    location: lightDupIncident.location,
    createdAt: lightDupCreated,
  });
  await syncIncidentSla(lightDupIncident, { now });

  // 6. Resolved LOW Garbage / Waste incident (gives real avgResolutionHours & completed stats)
  const wasteCreated = hoursAgo(18);
  const wasteResolved = hoursAgo(12);
  const wasteEval = evaluateIncidentPriority(
    {
      category: 'Garbage / Waste',
      impactLevel: 'LOW',
      affectedPopulation: 25,
      reportedRisk: 'LOW',
      createdAt: wasteCreated,
      status: INCIDENT_STATUSES.RESOLVED,
      reportCount: 1,
    },
    { now: wasteResolved }
  );
  const resolvedWaste = await Incident.create({
    title: '[DEMO] Overflowing Community Waste Bin Cleared',
    description:
      'Sanitation container near park entrance overflowed after weekend market; cleared and sanitized.',
    category: 'Garbage / Waste',
    location: {
      address: 'Lodhi Colony Park Gate 1, New Delhi',
      latitude: 28.5918,
      longitude: 77.2239,
    },
    citizenId: c3._id,
    impactLevel: 'LOW',
    affectedPopulation: 25,
    reportedRisk: 'LOW',
    priorityScore: wasteEval.priorityScore,
    priorityLevel: wasteEval.priorityLevel,
    priorityBreakdown: wasteEval.priorityBreakdown,
    status: INCIDENT_STATUSES.RESOLVED,
    reportCount: 1,
    assignedWorkerId: wSanitation._id,
    resolvedAt: wasteResolved,
    resolutionNote: 'Waste compactor cleared overflow and disinfected pad.',
    slaDeadline: wasteEval.slaDeadline,
    createdAt: wasteCreated,
    updatedAt: wasteResolved,
  });
  await Report.create({
    incidentId: resolvedWaste._id,
    citizenId: c3._id,
    title: resolvedWaste.title,
    description: resolvedWaste.description,
    category: resolvedWaste.category,
    location: resolvedWaste.location,
    createdAt: wasteCreated,
  });
  await Assignment.create({
    incidentId: resolvedWaste._id,
    workerId: wSanitation._id,
    assignedBy: adminUser._id,
    status: ASSIGNMENT_STATUSES.COMPLETED,
    assignedAt: hoursAgo(17),
    acceptedAt: hoursAgo(16.5),
    completedAt: wasteResolved,
    notes: 'Collection completed.',
  });
  await syncIncidentSla(resolvedWaste, { now });

  // Trigger initial SLA check so overdue incident records SLA_WARNING / SLA_OVERDUE / SLA_ESCALATED
  const slaSummary = await runSlaEscalationCheck({
    now,
    triggeredBy: 'seed_demo',
    triggeredByUser: adminUser,
  });

  return {
    seeded: true,
    adminEmail: adminUser.email,
    citizensCreated: [c1.email, c2.email, c3.email],
    workersCreated: [wRoads.email, wWater.email, createdUsers['worker.electrical@resolvex.local'].email, wSanitation.email],
    incidentsCreated: 6,
    slaSummary,
  };
}

async function runCli() {
  if (!env.MONGO_URI) {
    console.error('[SeedDemo] MONGO_URI is required in server/.env before running seed:demo.');
    process.exit(1);
  }

  const resetDemo = process.argv.includes('--reset');

  try {
    await connectDatabase(env.MONGO_URI);
    const result = await seedDemoDataset({ resetDemo });
    console.info('[SeedDemo] Result:', JSON.stringify(result, null, 2));
  } catch (err) {
    console.error('[SeedDemo] Failed:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

const currentFileUrl = pathToFileURL(path.resolve(process.argv[1] || '')).href;
if (import.meta.url === currentFileUrl) {
  runCli();
}
