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

const activitySamples = [
  [
    "Hangout/Leisure Activity",
    "Sunset rooftop social",
    "Meet nearby residents for a relaxed sunset gathering with conversation and city views.",
  ],
  [
    "Hangout/Leisure Activity",
    "Sunday neighbourhood stroll",
    "Take an easy-paced walk through the neighbourhood and stop for refreshments along the way.",
  ],
  [
    "Food/Dining",
    "South Indian breakfast club",
    "Share a casual breakfast, discover local favourites, and meet people from the neighbourhood.",
  ],
  [
    "Food/Dining",
    "Home-style cooking exchange",
    "Bring a favourite recipe to share and enjoy a friendly, beginner-welcome cooking session.",
  ],
  [
    "Volunteer/Community Activity",
    "Weekend lake clean-up",
    "Help collect litter around a public lakeside path and leave the shared space cleaner.",
  ],
  [
    "Volunteer/Community Activity",
    "Community book-sorting morning",
    "Sort donated books with local volunteers and prepare them for a neighbourhood book exchange.",
  ],
  [
    "Learning/Skill Sharing",
    "Kannada conversation circle",
    "Practice everyday Kannada phrases in a welcoming small group; all levels are welcome.",
  ],
  [
    "Learning/Skill Sharing",
    "Personal finance basics",
    "Join a peer-led introduction to budgeting, saving, and building practical money habits.",
  ],
  [
    "Sports/Recreation",
    "Beginner badminton doubles",
    "Play friendly doubles games with loaner shuttlecocks and rotating teams for all skill levels.",
  ],
  [
    "Sports/Recreation",
    "Park yoga and stretching",
    "Enjoy a gentle outdoor yoga and stretching session suitable for first-time participants.",
  ],
  [
    "Photography/Creative Activity",
    "Phone photography basics",
    "Learn simple composition and lighting techniques, then practice them on a short photo walk.",
  ],
  [
    "Photography/Creative Activity",
    "Bengaluru architecture photo walk",
    "Explore local streets and practice capturing architectural details with any camera or phone.",
  ],
  [
    "Paid Activity",
    "Guided heritage walk",
    "Join a small-group guided walk through historic landmarks with a local walking guide.",
  ],
  [
    "Paid Activity",
    "Handmade pottery workshop",
    "Try a guided pottery session with materials and a beginner demonstration included.",
  ],
  [
    "Paid Activity",
    "Weekend cooking class",
    "Learn to prepare a regional meal in a hands-on class with ingredients provided.",
  ],
  [
    "Promotion/Marketing Activity",
    "Local makers pop-up showcase",
    "Meet independent makers and browse a small community showcase of locally made goods.",
  ],
  [
    "Promotion/Marketing Activity",
    "Neighbourhood cafe tasting",
    "Sample a local cafe's seasonal menu and share feedback in a relaxed group setting.",
  ],
  [
    "Promotion/Marketing Activity",
    "Small business photo morning",
    "Help local shop owners create simple product photos using a phone and natural light.",
  ],
  [
    "Accompany/Companion Activity",
    "Museum visit companion",
    "Visit a public museum together, explore at an easy pace, and share lunch nearby.",
  ],
  [
    "Accompany/Companion Activity",
    "Grocery run companion",
    "Walk to a busy local market together and pick up everyday groceries at a comfortable pace.",
  ],
  [
    "Accompany/Companion Activity",
    "Garden centre outing",
    "Browse a public garden centre together and trade tips for caring for easy-to-grow plants.",
  ],
  [
    "Travel Activity",
    "Day trip to Nandi Hills",
    "Plan a daytime group outing to Nandi Hills with a shared travel plan and scenic walk.",
  ],
  [
    "Travel Activity",
    "Weekend heritage-town visit",
    "Explore a nearby heritage town on a planned daytime trip with stops for local food.",
  ],
  [
    "Travel Activity",
    "Nature trail day outing",
    "Take a short day trip for an easy nature walk, with transport and timing coordinated in advance.",
  ],
  [
    "Event Participation",
    "Open-air music evening",
    "Attend a public outdoor music event together and meet at the venue entrance before it starts.",
  ],
  [
    "Event Participation",
    "Community arts festival visit",
    "Explore a public arts festival, visit a few exhibits, and take a break at the food stalls.",
  ],
  [
    "Event Participation",
    "Weekend book fair meetup",
    "Browse a public book fair together and share recommendations over a coffee nearby.",
  ],
  [
    "Professional/Networking",
    "Product builders coffee meetup",
    "Exchange ideas and experience with local product builders in an informal coffee meetup.",
  ],
  [
    "Professional/Networking",
    "Design portfolio feedback circle",
    "Share work in progress and get constructive feedback from a small group of local designers.",
  ],
  [
    "Professional/Networking",
    "Freelancer coworking morning",
    "Work alongside other independent professionals and make time for a casual introductions round.",
  ],
  [
    "Other Lawful Activity",
    "Neighbourhood board game hour",
    "Bring a favourite tabletop game or try one provided during this relaxed community meetup.",
  ],
  [
    "Other Lawful Activity",
    "Community language exchange",
    "Practice a language you are learning and help another participant practice yours.",
  ],
  [
    "Other Lawful Activity",
    "Public park sketching session",
    "Bring a sketchbook for a relaxed outdoor drawing session; beginners and observers are welcome.",
  ],
] as const;

const sampleLocations = [
  { name: "Indiranagar", latitude: 12.9784, longitude: 77.6408 },
  { name: "Jayanagar", latitude: 12.925, longitude: 77.5838 },
  { name: "Malleshwaram", latitude: 13.0031, longitude: 77.5643 },
  { name: "Cubbon Park", latitude: 12.9763, longitude: 77.5929 },
  { name: "Ulsoor", latitude: 12.9757, longitude: 77.6061 },
  { name: "Basavanagudi", latitude: 12.9435, longitude: 77.5688 },
] as const;

const additionalActivityFixtures = activitySamples.map(
  ([category, title, description], index) => {
    const location = sampleLocations[index % sampleLocations.length]!;
    const isPaid = category === "Paid Activity";
    return {
      id: `00000000-0000-4000-a000-${String(index + 7).padStart(12, "0")}`,
      title,
      description,
      category,
      daysAhead: 16 + index,
      flexibleTiming: index % 2 === 0,
      priceMinor: isPaid ? 15000 + index * 1000 : 0,
      status: isPaid ? ("DRAFT" as const) : ("PUBLISHED" as const),
      location: `${location.name}, Bengaluru`,
      latitude: location.latitude,
      longitude: location.longitude,
    };
  },
);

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

  const allActivityFixtures = [
    ...activityFixtures,
    ...additionalActivityFixtures,
  ];
  if (allActivityFixtures.length !== categories.length * 3) {
    throw new Error(
      `Expected ${categories.length * 3} demo activities; found ${allActivityFixtures.length}.`,
    );
  }
  const categoryActivityCounts = new Map<string, number>();
  for (const fixture of allActivityFixtures) {
    categoryActivityCounts.set(
      fixture.category,
      (categoryActivityCounts.get(fixture.category) ?? 0) + 1,
    );
  }
  for (const category of categories) {
    const count = categoryActivityCounts.get(category) ?? 0;
    if (count !== 3) {
      throw new Error(
        `Expected exactly 3 demo activities for ${category}; found ${count}.`,
      );
    }
  }

  for (const [index, fixture] of allActivityFixtures.entries()) {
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
      where: { id: { in: allActivityFixtures.map(({ id }) => id) } },
    }),
    prisma.report.count({
      where: { id: { in: reportFixtures.map(({ id }) => id) } },
    }),
  ]);
  if (
    seededUsers !== userFixtures.length ||
    seededActivities !== allActivityFixtures.length ||
    seededReports !== reportFixtures.length
  ) {
    throw new Error(
      `Demo seed verification failed (users: ${seededUsers}/${userFixtures.length}, activities: ${seededActivities}/${allActivityFixtures.length}, reports: ${seededReports}/${reportFixtures.length}).`,
    );
  }

  console.info(
    `Verified ${categories.length} categories with 3 demo activities each, ${seededUsers} demo users, ${seededActivities} activities (${allActivityFixtures.filter((activity) => activity.priceMinor === 0).length} free published, ${allActivityFixtures.filter((activity) => activity.priceMinor > 0).length} paid drafts), and ${seededReports} synthetic reports.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
