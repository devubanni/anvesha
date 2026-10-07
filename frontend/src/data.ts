export type Activity = {
  id: string;
  title: string;
  category: string;
  description: string;
  neighborhood: string;
  latitude?: number;
  longitude?: number;
  startsAt: string;
  participants: number;
  capacity: number;
  price: number;
  host: string;
  hostInitials: string;
  verified: boolean;
  image?: string;
  tag: string;
  state?:
    | "DRAFT"
    | "HELD_VERIFICATION"
    | "PUBLISHED"
    | "ACTIVE"
    | "FULL"
    | "IN_PROGRESS"
    | "COMPLETED"
    | "CANCELLED"
    | "ARCHIVED";
  relationship?: "JOINED" | "CREATED" | "REQUESTED";
  hostUserId?: string;
  pendingRequestId?: string | null;
};

export const initialActivities: Activity[] = [
  {
    id: "a1",
    title: "Sunrise trail & coffee",
    category: "Outdoors",
    description:
      "An easy-paced morning walk through the greenway, finishing with coffee and a view. All walking levels welcome.",
    neighborhood: "Lalbagh area",
    startsAt: "Today, 6:45 AM",
    participants: 4,
    capacity: 7,
    price: 0,
    host: "Maya R.",
    hostInitials: "MR",
    verified: true,
    image:
      "https://images.unsplash.com/photo-1472396961693-142e6e269027?auto=format&fit=crop&w=900&q=85",
    tag: "Almost full",
  },
  {
    id: "a2",
    title: "Clay & chai workshop",
    category: "Creative",
    description:
      "Try your hand at hand-building pottery in a friendly studio. Materials, a beginner demo and chai are included.",
    neighborhood: "Indiranagar",
    startsAt: "Today, 4:00 PM",
    participants: 5,
    capacity: 9,
    price: 450,
    host: "Studio Sundays",
    hostInitials: "SS",
    verified: true,
    image:
      "https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?auto=format&fit=crop&w=900&q=85",
    tag: "Popular",
    relationship: "JOINED",
  },
  {
    id: "a3",
    title: "Easy city cycle",
    category: "Sports",
    description:
      "A relaxed group ride on quiet roads. Bring a helmet and a working bike; we will stop for breakfast along the way.",
    neighborhood: "Cubbon Park",
    startsAt: "Tomorrow, 7:00 AM",
    participants: 3,
    capacity: 8,
    price: 0,
    host: "Arjun K.",
    hostInitials: "AK",
    verified: true,
    image:
      "https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=900&q=85",
    tag: "Free",
  },
  {
    id: "a4",
    title: "Neighborhood supper club",
    category: "Food",
    description:
      "Good food and easy conversation around a shared table. Dietary preferences welcome when you RSVP.",
    neighborhood: "Jayanagar",
    startsAt: "Sat, 7:30 PM",
    participants: 6,
    capacity: 10,
    price: 700,
    host: "Nisha P.",
    hostInitials: "NP",
    verified: true,
    image:
      "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=85",
    tag: "4 spots left",
  },
  {
    id: "a5",
    title: "Street photography walk",
    category: "Creative",
    description:
      "Explore old Bengaluru and practice noticing the little details. Phone cameras are absolutely welcome.",
    neighborhood: "Malleshwaram",
    startsAt: "Sun, 9:00 AM",
    participants: 2,
    capacity: 6,
    price: 0,
    host: "Dev S.",
    hostInitials: "DS",
    verified: true,
    image:
      "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=900&q=85",
    tag: "New",
  },
];
