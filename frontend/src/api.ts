type ApiSuccess<T> = {
  success: true;
  data: T;
  error: null;
};

type ApiFailure = {
  success: false;
  data: null;
  error: { code: string; message: string };
};

type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure;

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export type ApiUser = {
  id: string;
  email: string;
  username: string;
  fullName: string;
  city?: string | null;
  country?: string | null;
  status: string;
  role: string;
  profile?: {
    bio: string | null;
    interests: string[];
    profilePicture?: string | null;
    reliabilityScore?: number;
    completedActivityCount?: number;
  } | null;
};

export type ApiPublicProfile = {
  bio: string | null;
  interests: string[];
  skills: string[];
  languages: string[];
  profilePicture: string | null;
  reliabilityScore: number;
  completedActivityCount: number;
};

export type AdminMetrics = {
  totalUsers: number;
  verifiedUsers: number;
  activeActivities: number;
  completedActivities: number;
  reports: number;
  suspendedUsers: number;
  pendingVerification: number;
  disputes: number;
  totalActivities: number;
  pendingRequests: number;
  paymentRecords: number;
  adminActions: number;
};

export type AdminUser = {
  id: string;
  email: string;
  username: string;
  fullName: string;
  city: string | null;
  country: string | null;
  status: string;
  suspensionReason: string | null;
  role: string;
  createdAt: string;
  emailVerifiedAt: string | null;
  profile: {
    bio: string | null;
    interests: string[];
    skills: string[];
    languages: string[];
    reliabilityScore: number;
    completedActivityCount: number;
    cancellationRate: number;
  } | null;
  identityVerification: {
    id: string;
    status: string;
    verifiedAt: string | null;
    expiresAt: string | null;
    reviewReason: string | null;
    updatedAt: string;
  } | null;
  _count: { activities: number; requests: number; reportsFiled: number };
};

export type AdminActivity = {
  id: string;
  title: string;
  status: ApiActivity["status"];
  startsAt: string;
  approximateLocation: string;
  priceMinor: number;
  currency: string;
  currentParticipants: number;
  maximumParticipants: number;
  createdAt: string;
  category: { name: string } | null;
  creator: { id: string; username: string };
  _count: { requests: number; reports: number };
};

export type AdminReport = {
  id: string;
  reason: string;
  details: string | null;
  status: "OPEN" | "UNDER_REVIEW" | "RESOLVED" | "DISMISSED";
  createdAt: string;
  reporter: { id: string; username: string };
  subject: { id: string; username: string } | null;
  activity: { id: string; title: string } | null;
};

export type AdminPayment = {
  id: string;
  provider: string;
  status: string;
  amountMinor: number;
  currency: string;
  createdAt: string;
  userId: string;
  _count: { refunds: number; disputes: number };
};

export type AdminVerification = {
  id: string;
  userId: string;
  status: string;
  submittedAt: string;
  user: {
    id: string;
    fullName: string;
    username: string;
    email: string;
    city: string | null;
    country: string | null;
  };
};

export type VerificationStatus = {
  status: string;
  provider: string;
  verifiedAt: string | null;
  expiresAt: string | null;
  reviewReason: string | null;
};

export type ApiConversation = {
  id: string;
  activity: {
    id: string;
    title: string;
    startsAt: string;
    approximateLocation: string;
  };
  participants: {
    userId: string;
    username: string;
    fullName: string;
    city: string | null;
    country: string | null;
    profile: ApiPublicProfile | null;
  }[];
  lastMessage: { body: string; createdAt: string } | null;
};

export type ApiMessage = {
  id: string;
  senderId: string;
  senderUsername: string;
  body: string;
  createdAt: string;
};

export type ApiNotification = {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
};

export type ApiJoinRequest = {
  id: string;
  interestReason: string;
  suitability: string;
  experience: string | null;
  note: string | null;
  createdAt: string;
  user: {
    id: string;
    username: string;
    fullName: string;
    city: string | null;
    country: string | null;
    identityVerification: {
      status: string;
      verifiedAt: string | null;
      expiresAt: string | null;
    } | null;
    profile: ApiPublicProfile | null;
  };
};

export type ApiActivityRequests = {
  activity: {
    id: string;
    title: string;
    description: string;
    startsAt: string;
    endsAt: string | null;
    approximateLocation: string;
    priceMinor: number;
    currency: string;
    currentParticipants: number;
    maximumParticipants: number;
    category: { name: string } | null;
  };
  requests: ApiJoinRequest[];
};

export type ApiActivity = {
  id: string;
  status:
    | "DRAFT"
    | "HELD_VERIFICATION"
    | "PUBLISHED"
    | "ACTIVE"
    | "FULL"
    | "IN_PROGRESS"
    | "COMPLETED"
    | "CANCELLED"
    | "ARCHIVED";
  title: string;
  description: string;
  startsAt: string;
  endsAt: string | null;
  participants: { current: number; maximum: number };
  availableSpots: number;
  price: { amountMinor: number; currency: string };
  approximateLocation: string;
  approximateCoordinates: { latitude: number; longitude: number } | null;
  category: string;
  creator: {
    id: string;
    username: string;
    city: string | null;
    identityVerified: boolean;
    reliabilityScore: number;
    completedActivityCount: number;
  };
  relationship?: "CREATED" | "JOINED" | "REQUESTED";
  requestPending?: boolean;
  pendingRequestId?: string | null;
};

export type ApiHealth = {
  status: string;
  mode: string;
  verificationMode: string;
  paymentMode: string;
  callingMode: string;
  mapMode: string;
};

export type ApiLocationResult = {
  name: string;
  label: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  type: string;
};

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") ?? "";

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/api${path}`, {
      method: options.method ?? "GET",
      credentials: "include",
      headers: {
        ...(options.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        `Cannot connect to the API${apiBaseUrl ? ` at ${apiBaseUrl}` : ""}. Check that the backend is running and reachable. If the frontend and API are hosted separately, set VITE_API_BASE_URL to the API origin or configure your host to proxy /api requests.`,
      );
    }
    throw error;
  }

  let envelope: ApiEnvelope<T>;
  try {
    envelope = JSON.parse(await response.text()) as ApiEnvelope<T>;
  } catch {
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("retry-after"));
      const waitMessage =
        Number.isFinite(retryAfter) && retryAfter > 0
          ? ` Try again in ${Math.ceil(retryAfter)} seconds.`
          : "";
      throw new ApiRequestError(
        `Too many requests. Please wait before trying again.${waitMessage}`,
        response.status,
        "RATE_LIMITED",
      );
    }
    throw new Error(
      `The API returned an unreadable response (${response.status}).`,
    );
  }

  if (!response.ok || !envelope.success) {
    const retryAfter = Number(response.headers.get("retry-after"));
    const waitMessage =
      response.status === 429 && Number.isFinite(retryAfter) && retryAfter > 0
        ? ` Try again in ${Math.ceil(retryAfter)} seconds.`
        : "";
    throw new ApiRequestError(
      envelope.success
        ? `Request failed (${response.status}).`
        : `${envelope.error.message}${waitMessage}`,
      response.status,
      envelope.success ? "REQUEST_FAILED" : envelope.error.code,
    );
  }
  return envelope.data;
}

const locationSearchCache = new Map<
  string,
  { expiresAt: number; response: { results: ApiLocationResult[] } }
>();
const locationSearchRequests = new Map<
  string,
  Promise<{ results: ApiLocationResult[] }>
>();

function searchLocationsCached(query: string) {
  const key = query.trim().toLocaleLowerCase();
  const cached = locationSearchCache.get(key);
  if (cached && cached.expiresAt > Date.now())
    return Promise.resolve(cached.response);
  const existing = locationSearchRequests.get(key);
  if (existing) return existing;

  const pending = request<{ results: ApiLocationResult[] }>(
    `/locations/search?q=${encodeURIComponent(query.trim())}`,
  )
    .then((response) => {
      if (locationSearchCache.size >= 100)
        locationSearchCache.delete(locationSearchCache.keys().next().value!);
      locationSearchCache.set(key, {
        expiresAt: Date.now() + 10 * 60 * 1000,
        response,
      });
      return response;
    })
    .finally(() => locationSearchRequests.delete(key));
  locationSearchRequests.set(key, pending);
  return pending;
}

let publicActivitiesRequest: Promise<{
  items: ApiActivity[];
  nextCursor: string | null;
}> | null = null;

function loadPublicActivities() {
  if (!publicActivitiesRequest) {
    publicActivitiesRequest = request<{
      items: ApiActivity[];
      nextCursor: string | null;
    }>("/activities?limit=50").finally(() => {
      publicActivitiesRequest = null;
    });
  }
  return publicActivitiesRequest;
}

async function downloadAdminReport(
  token: string,
  dataset: "users" | "activities" | "reports" | "payments",
): Promise<Blob> {
  const response = await fetch(`/api/admin/export/${dataset}`, {
    credentials: "include",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    let envelope: ApiEnvelope<never>;
    try {
      envelope = JSON.parse(await response.text()) as ApiEnvelope<never>;
    } catch {
      throw new ApiRequestError(
        `The report could not be downloaded (${response.status}).`,
        response.status,
        "REPORT_DOWNLOAD_FAILED",
      );
    }
    throw new ApiRequestError(
      envelope.success
        ? "The report could not be downloaded."
        : envelope.error.message,
      response.status,
      envelope.success ? "REPORT_DOWNLOAD_FAILED" : envelope.error.code,
    );
  }
  return response.blob();
}

async function uploadVerificationDocument(
  token: string,
  kind: "government-proof" | "selfie",
  file: File,
) {
  const response = await fetch(`/api/verification/documents/${kind}`, {
    method: "POST",
    credentials: "include",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": file.type,
    },
    body: file,
  });
  const envelope = (await response.json()) as ApiEnvelope<{
    status: string;
    submitted: boolean;
    notice: string;
  }>;
  if (!response.ok || !envelope.success) {
    throw new ApiRequestError(
      envelope.success
        ? `Document upload failed (${response.status}).`
        : envelope.error.message,
      response.status,
      envelope.success ? "DOCUMENT_UPLOAD_FAILED" : envelope.error.code,
    );
  }
  return envelope.data;
}

async function fetchAdminVerificationDocument(
  token: string,
  userId: string,
  kind: "government-proof" | "selfie",
): Promise<Blob> {
  const response = await fetch(
    `/api/admin/verifications/${encodeURIComponent(userId)}/documents/${kind}`,
    {
      credentials: "include",
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!response.ok) {
    let message = `Document could not be loaded (${response.status}).`;
    try {
      const envelope = (await response.json()) as ApiEnvelope<never>;
      if (!envelope.success) message = envelope.error.message;
    } catch {
      // Keep the status-based message when the server response is not JSON.
    }
    throw new ApiRequestError(
      message,
      response.status,
      "VERIFICATION_DOCUMENT_FAILED",
    );
  }
  return response.blob();
}

let refreshRequest: Promise<{ accessToken: string }> | null = null;

function refreshSession(): Promise<{ accessToken: string }> {
  if (!refreshRequest) {
    refreshRequest = request<{ accessToken: string }>("/auth/refresh", {
      method: "POST",
    }).finally(() => {
      refreshRequest = null;
    });
  }
  return refreshRequest;
}

export const api = {
  health: () => request<ApiHealth>("/health"),
  adminMetrics: (token: string) =>
    request<{ metrics: AdminMetrics }>("/admin/metrics", { token }),
  adminUsers: (token: string, page = 1) =>
    request<{ items: AdminUser[]; page: number; limit: number; total: number }>(
      `/admin/users?limit=100&page=${page}`,
      { token },
    ),
  adminActivities: (token: string, page = 1) =>
    request<{
      items: AdminActivity[];
      page: number;
      limit: number;
      total: number;
    }>(`/admin/activities?limit=100&page=${page}`, { token }),
  adminReports: (token: string, page = 1) =>
    request<{
      items: AdminReport[];
      page: number;
      limit: number;
      total: number;
    }>(`/admin/reports?limit=100&page=${page}`, { token }),
  adminPayments: (token: string, page = 1) =>
    request<{
      items: AdminPayment[];
      page: number;
      limit: number;
      total: number;
    }>(`/admin/payments?limit=100&page=${page}`, { token }),
  adminVerifications: (token: string) =>
    request<{ items: AdminVerification[]; total: number }>(
      "/admin/verifications",
      { token },
    ),
  adminVerificationDocument: fetchAdminVerificationDocument,
  adminReviewVerification: (
    token: string,
    userId: string,
    decision: "APPROVE" | "REJECT",
    reason: string,
  ) =>
    request<{ userId: string; status: string }>(
      `/admin/verifications/${encodeURIComponent(userId)}/review`,
      { method: "POST", token, body: { decision, reason } },
    ),
  adminUserAction: (
    token: string,
    userId: string,
    action: "suspend" | "restore",
    reason: string,
  ) =>
    request<{ id: string; status: string }>(
      `/admin/users/${encodeURIComponent(userId)}/${action}`,
      { method: "POST", token, body: { reason } },
    ),
  adminDeleteUser: (token: string, userId: string, reason: string) =>
    request<{ id: string; deleted: boolean }>(
      `/admin/users/${encodeURIComponent(userId)}`,
      { method: "DELETE", token, body: { reason } },
    ),
  adminActivityStatus: (
    token: string,
    activityId: string,
    status: "ARCHIVED" | "CANCELLED",
    reason: string,
  ) =>
    request<{ id: string; status: string }>(
      `/admin/activities/${encodeURIComponent(activityId)}/status`,
      { method: "POST", token, body: { status, reason } },
    ),
  adminReportStatus: (
    token: string,
    reportId: string,
    status: AdminReport["status"],
    reason: string,
  ) =>
    request<{ id: string; status: string }>(
      `/admin/reports/${encodeURIComponent(reportId)}/status`,
      { method: "POST", token, body: { status, reason } },
    ),
  downloadAdminReport,
  searchLocations: searchLocationsCached,
  reverseLocation: (latitude: number, longitude: number) =>
    request<{
      city: string;
      country: string;
      label: string;
      latitude: number;
      longitude: number;
    }>(
      `/locations/reverse?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`,
    ),
  activities: loadPublicActivities,
  myActivities: (token: string) =>
    request<{ items: ApiActivity[] }>("/activities/mine", { token }),
  updateProfile: (
    token: string,
    body: {
      fullName: string;
      city: string;
      country: string;
      bio: string;
      interests: string[];
      profilePicture: string | null;
    },
  ) =>
    request<{ user: ApiUser }>("/auth/me", {
      method: "PATCH",
      token,
      body,
    }),
  register: (body: {
    email: string;
    username: string;
    fullName: string;
    password: string;
    dateOfBirth: string;
    country: string;
    city: string;
    phone: string;
    termsAccepted: true;
    guidelinesAccepted: true;
    privacyConsent: true;
  }) =>
    request<{
      user: ApiUser;
      accessToken: string;
    }>("/auth/register", { method: "POST", body }),
  login: (identifier: string, password: string) =>
    request<{ user: ApiUser; accessToken: string }>("/auth/login", {
      method: "POST",
      body: { identifier, password },
    }),
  requestPasswordReset: (email: string) =>
    request<{ notice: string; resetToken?: string }>("/auth/forgot-password", {
      method: "POST",
      body: { email },
    }),
  resetPassword: (token: string, password: string) =>
    request<{ passwordReset: boolean }>("/auth/reset-password", {
      method: "POST",
      body: { token, password },
    }),
  refresh: refreshSession,
  me: (token: string) => request<{ user: ApiUser }>("/auth/me", { token }),
  logout: (token?: string) =>
    request<{ loggedOut: boolean }>("/auth/logout", {
      method: "POST",
      ...(token ? { token } : {}),
    }),
  createActivity: (
    token: string,
    body: {
      category: string;
      title: string;
      description: string;
      startsAt: string;
      endsAt?: string;
      flexibleTiming: boolean;
      approximateLocation: string;
      approximateLatitude?: number;
      approximateLongitude?: number;
      minimumParticipants: number;
      maximumParticipants: number;
      priceMinor: number;
      currency: string;
      requirements: Record<string, unknown>;
      safetyRequirements: Record<string, unknown>;
    },
  ) =>
    request<{ activity: ApiActivity; heldForVerification: boolean }>(
      "/activities",
      {
        method: "POST",
        token,
        body,
      },
    ),
    cancelActivity: (token: string, activityId: string) =>
      request<{
        activity: {
          id: string;
          status: ApiActivity["status"];
          cancelledRequestCount: number;
          notifiedParticipantCount: number;
          cancelledMatchCount: number;
        };
      }>(`/activities/${encodeURIComponent(activityId)}/cancel`, {
        method: "POST",
        token,
        body: {},
      }),
    withdrawActivityRequest: (token: string, requestId: string) =>
      request<{ request: { id: string; status: string } }>(
        `/activities/requests/${encodeURIComponent(requestId)}/withdraw`,
        { method: "POST", token, body: {} },
      ),
  joinActivity: (
    token: string,
    activityId: string,
    body: {
      interestReason: string;
      suitability: string;
      rulesAccepted: true;
    },
  ) =>
    request<{ request: { id: string; status: string } }>(
      `/activities/${encodeURIComponent(activityId)}/requests`,
      { method: "POST", token, body },
    ),
  activityRequests: (token: string, activityId: string) =>
    request<ApiActivityRequests>(
      `/activities/${encodeURIComponent(activityId)}/requests`,
      { token },
    ),
  acceptRequest: (token: string, requestId: string) =>
    request<{
      match: { id: string };
      participant: { userId: string };
      conversationId: string;
    }>(`/activities/requests/${encodeURIComponent(requestId)}/accept`, {
      method: "POST",
      token,
      body: {},
    }),
  rejectRequest: (token: string, requestId: string) =>
    request<{ request: { id: string; status: string } }>(
      `/activities/requests/${encodeURIComponent(requestId)}/reject`,
      { method: "POST", token, body: {} },
    ),
  conversations: (token: string) =>
    request<{ conversations: ApiConversation[] }>("/conversations", { token }),
  messages: (token: string, conversationId: string) =>
    request<{ messages: ApiMessage[] }>(
      `/conversations/${encodeURIComponent(conversationId)}/messages`,
      { token },
    ),
  sendMessage: (token: string, conversationId: string, body: string) =>
    request<{ message: ApiMessage }>(
      `/conversations/${encodeURIComponent(conversationId)}/messages`,
      { method: "POST", token, body: { body } },
    ),
  notifications: (token: string) =>
    request<{ items: ApiNotification[]; unreadCount: number }>(
      "/notifications",
      { token },
    ),
  markNotificationRead: (token: string, notificationId: string) =>
    request<{ id: string; read: true }>(
      `/notifications/${encodeURIComponent(notificationId)}/read`,
      { method: "POST", token, body: {} },
    ),
  markAllNotificationsRead: (token: string) =>
    request<{ updated: number }>("/notifications/read-all", {
      method: "POST",
      token,
      body: {},
    }),
  reportActivity: (token: string, activityId: string, details: string) =>
    request<{ report: { id: string; status: string } }>("/reports", {
      method: "POST",
      token,
      body: { activityId, reason: "UNSAFE_ACTIVITY", details },
    }),
  blockUser: (token: string, userId: string) =>
    request<{ block: { id: string; blockedId: string } }>(
      `/users/${encodeURIComponent(userId)}/block`,
      { method: "POST", token },
    ),
  emergencyContact: (token: string) =>
    request<{ contact: { name: string; phone: string } | null }>(
      "/emergency-contact",
      { token },
    ),
  saveEmergencyContact: (token: string, name: string, phone: string) =>
    request<{ contact: { name: string; updatedAt: string } }>(
      "/emergency-contact",
      { method: "PUT", token, body: { name, phone } },
    ),
  deleteEmergencyContact: (token: string) =>
    request<{ deleted: boolean }>("/emergency-contact", {
      method: "DELETE",
      token,
    }),
  verificationStatus: (token: string) =>
    request<{ verification: VerificationStatus; mode: string }>(
      "/verification/status",
      { token },
    ),
  submitVerificationDocuments: async (
    token: string,
    governmentProof: File,
    selfie: File,
  ) => {
    await uploadVerificationDocument(
      token,
      "government-proof",
      governmentProof,
    );
    return uploadVerificationDocument(token, "selfie", selfie);
  },
};
