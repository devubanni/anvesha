import "dotenv/config";
import argon2 from "argon2";
import { PrismaClient } from "@prisma/client";
import { env } from "../src/config/env.js";

if (env.NODE_ENV !== "development" && env.NODE_ENV !== "test") {
  throw new Error("Demo data may only be seeded in development or test.");
}

const prisma = new PrismaClient();
const demoPassword = "AnveshaDemo!2025";
const cities = ["Bengaluru", "Mumbai", "Pune", "Delhi", "Hyderabad"];
const userFixtures = [
  {
    email: "demo.host@example.invalid",
    username: "demo-host",
    fullName: "Aarav Mehta",
    role: "USER",
  },
  {
    email: "demo.viewer@example.invalid",
    username: "demo-viewer",
    fullName: "Mira Shah",
    role: "USER",
  },
  {
    email: "demo.member1@example.invalid",
    username: "demo-member1",
    fullName: "Kabir Rao",
    role: "USER",
  },
  {
    email: "demo.member2@example.invalid",
    username: "demo-member2",
    fullName: "Nisha Iyer",
    role: "USER",
  },
  {
    email: "demo.member3@example.invalid",
    username: "demo-member3",
    fullName: "Dev Patel",
    role: "USER",
  },
  {
    email: "demo.admin@example.invalid",
    username: "demo-admin",
    fullName: "Anvesha Admin",
    role: "ADMIN",
  },
] as const;

const activityFixtures = [
  {
    id: "00000000-0000-4000-a000-000000000001",
    title: "Weekend lakeside walk",
    description:
      "Join a relaxed morning walk around the lake and meet friendly neighbours.",
    category: "Hangout/Leisure Activity",
    daysAhead: 4,
    flexibleTiming: false,
    priceMinor: 0,
    status: "PUBLISHED" as const,
    location: "Ulsoor, Bengaluru",
    latitude: 12.9757,
    longitude: 77.6061,
  },
  {
    id: "00000000-0000-4000-a000-000000000002",
    title: "Board games and chai",
    description:
      "A casual board-game afternoon with chai, beginner-friendly games, and good company.",
    category: "Food/Dining",
    daysAhead: 6,
    flexibleTiming: true,
    priceMinor: 0,
    status: "PUBLISHED" as const,
    location: "Indiranagar, Bengaluru",
    latitude: 12.9784,
    longitude: 77.6408,
  },
  {
    id: "00000000-0000-4000-a000-000000000003",
    title: "Neighbourhood garden morning",
    description:
      "Help tidy a community garden, share gardening tips, and enjoy a picnic afterwards.",
    category: "Volunteer/Community Activity",
    daysAhead: 8,
    flexibleTiming: false,
    priceMinor: 0,
    status: "PUBLISHED" as const,
    location: "Cubbon Park, Bengaluru",
    latitude: 12.9763,
    longitude: 77.5929,
  },
  {
    id: "00000000-0000-4000-a000-000000000004",
    title: "Beginner pottery workshop (demo)",
    description:
      "A sample paid workshop listing for administrator review; payment is not enabled.",
    category: "Learning/Skill Sharing",
    daysAhead: 10,
    flexibleTiming: false,
    priceMinor: 120000,
    status: "DRAFT" as const,
    location: "Jubilee Hills, Hyderabad",
    latitude: 17.4314,
    longitude: 78.4071,
  },
  {
    id: "00000000-0000-4000-a000-000000000005",
    title: "Guided city cycling (demo)",
    description:
      "A sample paid cycling listing kept unpublished until a payment provider is configured.",
    category: "Sports/Recreation",
    daysAhead: 12,
    flexibleTiming: true,
    priceMinor: 50000,
    status: "DRAFT" as const,
    location: "Powai, Mumbai",
    latitude: 19.1176,
    longitude: 72.906,
  },
  {
    id: "00000000-0000-4000-a000-000000000006",
    title: "Old-city photo walk (demo)",
    description:
      "A sample paid photography listing for reports; it remains unpublished without payments.",
    category: "Photography/Creative Activity",
    daysAhead: 14,
    flexibleTiming: false,
    priceMinor: 75000,
    status: "DRAFT" as const,
    location: "Shaniwar Wada, Pune",
    latitude: 18.5196,
    longitude: 73.8553,
  },
] as const;

const reportFixtures = [
  {
    id: "00000000-0000-4000-a000-000000000101",
    reporterIndex: 2,
    activityIndex: 0,
    reason: "DEMO_LISTING_REVIEW",
    details:
      "Synthetic development fixture for testing admin review; no real incident was reported.",
    status: "OPEN" as const,
  },
  {
    id: "00000000-0000-4000-a000-000000000102",
    reporterIndex: 3,
    activityIndex: 1,
    reason: "DEMO_LISTING_REVIEW",
    details:
      "Synthetic development fixture for testing report resolution; no real incident was reported.",
    status: "UNDER_REVIEW" as const,
  },
] as const;

async function main() {
  const categories = [
    "Paid Activity",
    "Promotion/Marketing Activity",
    "Hangout/Leisure Activity",
    "Accompany/Companion Activity",
    "Travel Activity",
    "Sports/Recreation",
    "Food/Dining",
    "Learning/Skill Sharing",
    "Event Participation",
    "Photography/Creative Activity",
    "Volunteer/Community Activity",
    "Professional/Networking",
    "Other Lawful Activity",
  ];
  for (const name of categories) {
    await prisma.activityCategory.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  const passwordHash = await argon2.hash(demoPassword);
  const users = [];
  for (const [index, fixture] of userFixtures.entries()) {
    const user = await prisma.user.upsert({
      where: { email: fixture.email },
      update: {},
      create: {
        email: fixture.email,
        username: fixture.username,
        passwordHash,
        fullName: fixture.fullName,
        dateOfBirth: new Date("1995-01-15T00:00:00.000Z"),
        country: "India",
        city: cities[index % cities.length],
        role: fixture.role,
        status:
          fixture.username === "demo-host" ? "IDENTITY_VERIFIED" : "REGISTERED",
        emailVerifiedAt: new Date(),
        profile: {
          create: {
            bio: "Development-only sample account. This profile does not represent a real person.",
            interests: ["Community", "Outdoors"],
            skills: [],
            languages: ["English"],
          },
        },
        ...(fixture.username === "demo-host"
          ? {
              identityVerification: {
                create: {
                  provider: "development-seed-mock",
                  status: "VERIFIED",
                  verifiedAt: new Date(),
                },
              },
            }
          : {}),
      },
    });
    users.push(user);
  }

  const host = users[0];
  if (!host) throw new Error("Demo host fixture was not created.");

  for (const [index, fixture] of activityFixtures.entries()) {
    const category = await prisma.activityCategory.findUniqueOrThrow({
      where: { name: fixture.category },
      select: { id: true },
    });
    const start = new Date(Date.now() + fixture.daysAhead * 86_400_000);
    start.setUTCHours(10, 0, 0, 0);
    const activity = await prisma.activity.upsert({
      where: { id: fixture.id },
      update: {},
      create: {
        id: fixture.id,
        creatorId: host.id,
        categoryId: category.id,
        title: fixture.title,
        description: fixture.description,
        status: fixture.status,
        startsAt: start,
        endsAt: new Date(start.getTime() + 2 * 60 * 60 * 1000),
        flexibleTiming: fixture.flexibleTiming,
        minimumParticipants: 2,
        maximumParticipants: 8,
        currentParticipants: 1,
        priceMinor: fixture.priceMinor,
        currency: "INR",
        requirements: { experience: "All experience levels welcome" },
        safetyRequirements: { publicMeetup: true, daylight: true },
        approximateLocation: fixture.location,
        approximateLatitude: fixture.latitude,
        approximateLongitude: fixture.longitude,
        privacyRadiusMeters: 1000,
      },
      select: { id: true },
    });
    await prisma.activityParticipant.upsert({
      where: {
        activityId_userId: { activityId: activity.id, userId: host.id },
      },
      update: {},
      create: { activityId: activity.id, userId: host.id },
    });
    if (index === 0) {
      const viewer = users[1];
      if (!viewer) throw new Error("Demo viewer fixture was not created.");
      await prisma.activityParticipant.upsert({
        where: {
          activityId_userId: { activityId: activity.id, userId: viewer.id },
        },
        update: {},
        create: { activityId: activity.id, userId: viewer.id },
      });
      await prisma.activity.update({
        where: { id: activity.id },
        data: { currentParticipants: 2 },
      });
    }
  }

  for (const fixture of reportFixtures) {
    const reporter = users[fixture.reporterIndex];
    const activity = activityFixtures[fixture.activityIndex];
    if (!reporter || !activity) {
      throw new Error("Demo report references a missing user or activity.");
    }
    await prisma.report.upsert({
      where: { id: fixture.id },
      update: {
        reporterId: reporter.id,
        subjectUserId: host.id,
        activityId: activity.id,
        reason: fixture.reason,
        details: fixture.details,
        status: fixture.status,
      },
      create: {
        id: fixture.id,
        reporterId: reporter.id,
        subjectUserId: host.id,
        activityId: activity.id,
        reason: fixture.reason,
        details: fixture.details,
        status: fixture.status,
      },
    });
  }

  const [seededUsers, seededActivities, seededReports] = await Promise.all([
    prisma.user.count({
      where: { email: { in: userFixtures.map(({ email }) => email) } },
    }),
    prisma.activity.count({
      where: { id: { in: activityFixtures.map(({ id }) => id) } },
    }),
    prisma.report.count({
      where: { id: { in: reportFixtures.map(({ id }) => id) } },
    }),
  ]);
  if (
    seededUsers !== userFixtures.length ||
    seededActivities !== activityFixtures.length ||
    seededReports !== reportFixtures.length
  ) {
    throw new Error(
      `Demo seed verification failed (users: ${seededUsers}/${userFixtures.length}, activities: ${seededActivities}/${activityFixtures.length}, reports: ${seededReports}/${reportFixtures.length}).`,
    );
  }

  console.info(
    `Verified ${categories.length} categories, ${seededUsers} demo users, ${seededActivities} activities (${activityFixtures.filter((activity) => activity.priceMinor === 0).length} free published, ${activityFixtures.filter((activity) => activity.priceMinor > 0).length} paid drafts), and ${seededReports} synthetic reports.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
