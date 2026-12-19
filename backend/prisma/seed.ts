import "dotenv/config";
import argon2 from "argon2";
import { writeFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { env } from "../src/config/env.js";

if (env.NODE_ENV !== "development" && env.NODE_ENV !== "test") {
  throw new Error("Demo data may only be seeded in development or test.");
}

const prisma = new PrismaClient();
const demoPassword = "AnveshaDemo!2025";
const adminPassword = process.env.DEMO_ADMIN_PASSWORD ?? "";
if (
  adminPassword.length < 12 ||
  /replace-with|change-me|example/i.test(adminPassword)
) {
  throw new Error(
    "Set a private DEMO_ADMIN_PASSWORD (at least 12 characters) in backend/.env before seeding.",
  );
}
const userFixtures = [
  {
    email: "user01@anvesha.com",
    username: "demo-host",
    fullName: "Aarav Mehta",
    role: "USER",
  },
  {
    email: "user02@anvesha.com",
    username: "demo-viewer",
    fullName: "Mira Shah",
    role: "USER",
  },
  {
    email: "user03@anvesha.com",
    username: "demo-member1",
    fullName: "Kabir Rao",
    role: "USER",
  },
  {
    email: "user04@anvesha.com",
    username: "demo-member2",
    fullName: "Nisha Iyer",
    role: "USER",
  },
  {
    email: "user05@anvesha.com",
    username: "demo-member3",
    fullName: "Dev Patel",
    role: "USER",
  },
  {
    email: "user06@anvesha.com",
    username: "demo-member4",
    fullName: "Ishita Rao",
    role: "USER",
  },
  {
    email: "user07@anvesha.com",
    username: "demo-member5",
    fullName: "Rohan Nair",
    role: "USER",
  },
  {
    email: "user08@anvesha.com",
    username: "demo-member6",
    fullName: "Anika Das",
    role: "USER",
  },
  {
    email: "user09@anvesha.com",
    username: "demo-member7",
    fullName: "Vihaan Shah",
    role: "USER",
  },
  {
    email: "user10@anvesha.com",
    username: "demo-member8",
    fullName: "Tara Menon",
    role: "USER",
  },
  {
    email: "admin@anvesha.com",
    username: "admin",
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
    location: "Jayanagar, Bengaluru",
    latitude: 12.925,
    longitude: 77.5838,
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
    location: "Malleshwaram, Bengaluru",
    latitude: 13.0031,
    longitude: 77.5643,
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
    location: "Basavanagudi, Bengaluru",
    latitude: 12.9435,
    longitude: 77.5688,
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
  { name: "Koramangala", latitude: 12.9352, longitude: 77.6245 },
  { name: "HSR Layout", latitude: 12.9116, longitude: 77.6389 },
  { name: "Whitefield", latitude: 12.9698, longitude: 77.75 },
  { name: "Yelahanka", latitude: 13.1007, longitude: 77.5963 },
  { name: "Rajajinagar", latitude: 13.0108, longitude: 77.555 },
  { name: "Hebbal", latitude: 13.0358, longitude: 77.597 },
  { name: "JP Nagar", latitude: 12.9102, longitude: 77.5857 },
] as const;

type SeedActivityFixture = {
  id: string;
  title: string;
  description: string;
  category: string;
  daysAhead: number;
  flexibleTiming: boolean;
  priceMinor: number;
  status: "DRAFT" | "PUBLISHED";
  location: string;
  latitude: number;
  longitude: number;
  creatorUsername?: string;
};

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
  const adminPasswordHash = await argon2.hash(adminPassword);
  const existingAdminUsername = await prisma.user.findUnique({
    where: { username: "admin" },
    select: { email: true, role: true, fullName: true },
  });
  if (
    existingAdminUsername &&
    existingAdminUsername.email !== "admin@anvesha.com" &&
    (existingAdminUsername.role !== "ADMIN" ||
      existingAdminUsername.fullName !== "Anvesha Admin")
  ) {
    throw new Error(
      "The username 'admin' is already used by another account; seed stopped without changing it.",
    );
  }

  for (const fixture of userFixtures) {
    const existing = await prisma.user.findUnique({
      where: { username: fixture.username },
      select: { id: true, email: true },
    });
    if (existing && existing.email !== fixture.email) {
      const emailOwner = await prisma.user.findUnique({
        where: { email: fixture.email },
        select: { id: true },
      });
      if (emailOwner && emailOwner.id !== existing.id) {
        throw new Error(
          `The requested email for ${fixture.username} is already used by another account.`,
        );
      }
      await prisma.user.update({
        where: { id: existing.id },
        data: { email: fixture.email },
      });
    }
  }

  const users = [];
  for (const fixture of userFixtures) {
    const isAdmin = fixture.role === "ADMIN";
    const verifiedAt = new Date();
    const identityVerification = {
      provider: "development-seed-mock",
      status: "VERIFIED" as const,
      verifiedAt,
    };
    const user = await prisma.user.upsert({
      where: { email: fixture.email },
      update: {
        username: fixture.username,
        passwordHash: isAdmin ? adminPasswordHash : passwordHash,
        fullName: fixture.fullName,
        role: fixture.role,
        city: "Bengaluru",
        status: isAdmin ? "ACTIVE" : "IDENTITY_VERIFIED",
        emailVerifiedAt: verifiedAt,
        ...(isAdmin
          ? {}
          : {
              identityVerification: {
                upsert: {
                  create: identityVerification,
                  update: identityVerification,
                },
              },
            }),
      },
      create: {
        email: fixture.email,
        username: fixture.username,
        passwordHash: isAdmin ? adminPasswordHash : passwordHash,
        fullName: fixture.fullName,
        dateOfBirth: new Date("1995-01-15T00:00:00.000Z"),
        country: "India",
        city: "Bengaluru",
        role: fixture.role,
        status: isAdmin ? "ACTIVE" : "IDENTITY_VERIFIED",
        emailVerifiedAt: verifiedAt,
        profile: {
          create: {
            bio: "Development-only sample account. This profile does not represent a real person.",
            interests: ["Community", "Outdoors"],
            skills: [],
            languages: ["English"],
          },
        },
        ...(isAdmin
          ? {}
          : {
              identityVerification: {
                create: identityVerification,
              },
            }),
      },
    });
    users.push(user);
  }

  const host = users[0];
  if (!host) throw new Error("Demo host fixture was not created.");

  const demoUsers = users.filter((user) => user.role !== "ADMIN");
  if (demoUsers.length !== 10) {
    throw new Error(
      `Expected 10 verified demo users; found ${demoUsers.length}.`,
    );
  }

  const userActivityFixtures: SeedActivityFixture[] = [];
  for (const [userIndex, user] of demoUsers.entries()) {
    for (const [categoryIndex, category] of categories.entries()) {
      const samples = activitySamples
        .filter(([sampleCategory]) => sampleCategory === category)
        .slice(0, 2);
      if (samples.length !== 2) {
        throw new Error(
          `Expected two activity templates for ${category}; found ${samples.length}.`,
        );
      }

      for (const [sampleIndex, sample] of samples.entries()) {
        const [sampleCategory, title, description] = sample;
        const location =
          sampleLocations[
            (userIndex * 2 + categoryIndex + sampleIndex) %
              sampleLocations.length
          ]!;
        const isPaid = sampleCategory === "Paid Activity";
        const activityNumber =
          1000 +
          userIndex * categories.length * 2 +
          categoryIndex * 2 +
          sampleIndex;
        userActivityFixtures.push({
          id: `00000000-0000-4000-a000-${String(activityNumber).padStart(12, "0")}`,
          title: `${title} - ${user.username} - ${sampleIndex + 1}`,
          description: `${description} Synthetic development activity posted by ${user.username}.`,
          category: sampleCategory,
          daysAhead:
            46 +
            userIndex * categories.length * 2 +
            categoryIndex * 2 +
            sampleIndex,
          flexibleTiming: sampleIndex === 1,
          priceMinor: isPaid ? 15000 + userIndex * 1000 + sampleIndex * 500 : 0,
          status: isPaid ? "DRAFT" : "PUBLISHED",
          location: `${location.name}, Bengaluru`,
          latitude: location.latitude,
          longitude: location.longitude,
          creatorUsername: user.username,
        });
      }
    }
  }

  const allActivityFixtures: SeedActivityFixture[] = [
    ...activityFixtures,
    ...additionalActivityFixtures,
    ...userActivityFixtures,
  ];
  const expectedUserActivityCount = demoUsers.length * categories.length * 2;
  if (userActivityFixtures.length !== expectedUserActivityCount) {
    throw new Error(
      `Expected ${expectedUserActivityCount} user activities; found ${userActivityFixtures.length}.`,
    );
  }
  const perUserCategoryCounts = new Map<string, number>();
  for (const fixture of userActivityFixtures) {
    const key = `${fixture.creatorUsername}:${fixture.category}`;
    perUserCategoryCounts.set(key, (perUserCategoryCounts.get(key) ?? 0) + 1);
  }
  for (const user of demoUsers) {
    for (const category of categories) {
      const count =
        perUserCategoryCounts.get(`${user.username}:${category}`) ?? 0;
      if (count !== 2) {
        throw new Error(
          `Expected 2 activities for ${user.username} in ${category}; found ${count}.`,
        );
      }
    }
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
    const expectedCount = 3 + demoUsers.length * 2;
    if (count !== expectedCount) {
      throw new Error(
        `Expected ${expectedCount} demo activities for ${category}; found ${count}.`,
      );
    }
  }

  for (const [index, fixture] of allActivityFixtures.entries()) {
    const creator =
      "creatorUsername" in fixture
        ? users.find((user) => user.username === fixture.creatorUsername)
        : host;
    if (!creator) {
      throw new Error(
        `Demo activity references an unknown creator: ${"creatorUsername" in fixture ? fixture.creatorUsername : "host"}.`,
      );
    }
    const category = await prisma.activityCategory.findUniqueOrThrow({
      where: { name: fixture.category },
      select: { id: true },
    });
    const start = new Date(Date.now() + fixture.daysAhead * 86_400_000);
    start.setUTCHours(10, 0, 0, 0);
    const activityData = {
      creatorId: creator.id,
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
    };
    const activity = await prisma.activity.upsert({
      where: { id: fixture.id },
      update: activityData,
      create: {
        id: fixture.id,
        ...activityData,
      },
      select: { id: true },
    });
    await prisma.activityParticipant.upsert({
      where: {
        activityId_userId: { activityId: activity.id, userId: creator.id },
      },
      update: {},
      create: { activityId: activity.id, userId: creator.id },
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

  const [
    seededUsers,
    seededActivities,
    seededReports,
    exportUsers,
    userActivities,
  ] = await Promise.all([
    prisma.user.count({
      where: { email: { in: userFixtures.map(({ email }) => email) } },
    }),
    prisma.activity.count({
      where: { id: { in: allActivityFixtures.map(({ id }) => id) } },
    }),
    prisma.report.count({
      where: { id: { in: reportFixtures.map(({ id }) => id) } },
    }),
    prisma.user.findMany({
      where: { email: { in: userFixtures.map(({ email }) => email) } },
      orderBy: { username: "asc" },
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        role: true,
        status: true,
        passwordHash: true,
        identityVerification: { select: { status: true } },
      },
    }),
    prisma.activity.findMany({
      where: { id: { in: userActivityFixtures.map(({ id }) => id) } },
      select: {
        id: true,
        approximateLocation: true,
        creator: { select: { username: true } },
        category: { select: { name: true } },
      },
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

  const adminUser = exportUsers.find(({ role }) => role === "ADMIN");
  const verifiedUsers = exportUsers.filter(({ role }) => role === "USER");
  const passwordsValid = await Promise.all(
    exportUsers.map((user) =>
      argon2.verify(
        user.passwordHash,
        user.role === "ADMIN" ? adminPassword : demoPassword,
      ),
    ),
  );
  const activityCounts = new Map<string, number>();
  for (const activity of userActivities) {
    const key = `${activity.creator.username}:${activity.category?.name}`;
    activityCounts.set(key, (activityCounts.get(key) ?? 0) + 1);
  }
  const userActivityCountsValid =
    userActivities.length === expectedUserActivityCount &&
    userActivities.every((activity) =>
      activity.approximateLocation.endsWith(", Bengaluru"),
    ) &&
    demoUsers.every((user) =>
      categories.every(
        (category) => activityCounts.get(`${user.username}:${category}`) === 2,
      ),
    );
  if (
    !adminUser ||
    adminUser.username !== "admin" ||
    verifiedUsers.length !== 10 ||
    verifiedUsers.some(
      (user) =>
        user.status !== "IDENTITY_VERIFIED" ||
        user.identityVerification?.status !== "VERIFIED",
    ) ||
    passwordsValid.some((valid) => !valid) ||
    !userActivityCountsValid
  ) {
    throw new Error(
      "Demo account or per-user activity verification failed; export was not written.",
    );
  }

  const [exportActivities, exportReports] = await Promise.all([
    prisma.activity.findMany({
      where: { id: { in: allActivityFixtures.map(({ id }) => id) } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        title: true,
        description: true,
        status: true,
        startsAt: true,
        priceMinor: true,
        approximateLocation: true,
        creator: { select: { username: true } },
        category: { select: { name: true } },
      },
    }),
    prisma.report.findMany({
      where: { id: { in: reportFixtures.map(({ id }) => id) } },
      orderBy: { id: "asc" },
      select: {
        id: true,
        reason: true,
        details: true,
        status: true,
        reporter: { select: { username: true } },
        subject: { select: { username: true } },
      },
    }),
  ]);
  const exportLines = [
    "ANVESHA DEVELOPMENT / TEST SEED DATA",
    "Synthetic records only. Do not use these accounts or passwords in production.",
    "All ten demo users share the user password listed below.",
    "",
    `Admin username: admin`,
    `Admin email: ${adminUser.email}`,
    `Admin password: ${adminPassword}`,
    "",
    "USER ACCOUNTS",
    ...exportUsers.map((user) =>
      [
        user.id,
        user.role,
        user.username,
        user.email,
        user.fullName,
        user.status,
        user.identityVerification?.status ?? "N/A",
        `password=${user.role === "ADMIN" ? adminPassword : demoPassword}`,
      ].join("\t"),
    ),
    "",
    `ACTIVITIES (${exportActivities.length} total; each of 10 users has 2 in each of ${categories.length} categories)`,
    "ID\tCreator\tCategory\tTitle\tStatus\tStarts at\tPrice (INR)\tApproximate location\tDescription",
    ...exportActivities.map((activity) =>
      [
        activity.id,
        activity.creator.username,
        activity.category?.name ?? "Uncategorized",
        activity.title,
        activity.status,
        activity.startsAt.toISOString(),
        (activity.priceMinor / 100).toFixed(2),
        activity.approximateLocation,
        activity.description,
      ].join("\t"),
    ),
    "",
    "SYNTHETIC REPORTS",
    "ID\tReporter\tSubject\tReason\tStatus\tDetails",
    ...exportReports.map((report) =>
      [
        report.id,
        report.reporter.username,
        report.subject?.username ?? "N/A",
        report.reason,
        report.status,
        report.details ?? "",
      ].join("\t"),
    ),
    "",
    `USER PASSWORD: ${demoPassword}`,
    `CATEGORIES: ${categories.join(", ")}`,
  ];
  await writeFile(
    new URL("../../demo-seed-data.txt", import.meta.url),
    `${exportLines.join("\n")}\n`,
    { encoding: "utf8", mode: 0o600 },
  );

  console.info(
    `Verified 10 identity-verified users, admin username "admin", 2 user activities per category across ${categories.length} categories, ${seededActivities} total activities, ${seededReports} synthetic reports, and Bengaluru locations. Wrote demo-seed-data.txt.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
