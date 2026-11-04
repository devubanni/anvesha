import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bell,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  CircleHelp,
  Compass,
  CreditCard,
  EyeOff,
  Flag,
  HeartHandshake,
  Home,
  LogOut,
  LocateFixed,
  MapPin,
  Minus,
  MessageCircle,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
  UserRound,
  X,
} from "lucide-react";
import { AdminPage } from "./AdminPage";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import type { FormEvent } from "react";
import {
  api,
  ApiRequestError,
  type ApiActivity,
  type ApiActivityRequests,
  type ApiConversation,
  type ApiJoinRequest,
  type ApiLocationResult,
  type ApiMessage,
  type ApiNotification,
  type ApiPublicProfile,
  type ApiUser,
  type VerificationStatus,
} from "./api";
import type { Activity } from "./data";

const navItems = [
  { label: "Home", path: "/", icon: Home },
  { label: "Explore", path: "/explore", icon: Compass },
  {
    label: "My activities",
    path: "/activities",
    icon: CalendarDays,
  },
  { label: "Messages", path: "/messages", icon: MessageCircle },
];
const activityCategories = [
  "Outdoors",
  "Creative",
  "Sports",
  "Food",
  "Learning",
  "Community",
];
const adminNavItems = [
  { label: "Overview", path: "/admin?tab=Overview", icon: ShieldCheck },
  { label: "Users", path: "/admin?tab=Users", icon: Users },
  { label: "Activities", path: "/admin?tab=Activities", icon: CalendarDays },
  { label: "Reports", path: "/admin?tab=Reports", icon: Flag },
  {
    label: "Verifications",
    path: "/admin?tab=Verifications",
    icon: BadgeCheck,
  },
  { label: "Payments", path: "/admin?tab=Payments", icon: CreditCard },
];

type ActivityCreateInput = {
  category: string;
  title: string;
  description: string;
  startsAt: string;
  flexibleTiming: boolean;
  approximateLocation: string;
  minimumParticipants: number;
  maximumParticipants: number;
  priceMinor: number;
  currency: string;
  requirements: Record<string, unknown>;
  safetyRequirements: Record<string, unknown>;
};

function App() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const myActivityDtos = useRef<ApiActivity[]>([]);
  const [user, setUser] = useState<ApiUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [selected, setSelected] = useState<Activity | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [openCreateAfterSignIn, setOpenCreateAfterSignIn] = useState(false);
  const [createDraftVersion, setCreateDraftVersion] = useState(0);
  const [neighborhoodOpen, setNeighborhoodOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [apiError, setApiError] = useState("");
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [requestRefreshVersion, setRequestRefreshVersion] = useState(0);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [loadingActivities, setLoadingActivities] = useState(true);
  const topActionsRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const identityVerified =
    user !== null && ["IDENTITY_VERIFIED", "ACTIVE"].includes(user.status);
  const isAdmin = user?.role === "ADMIN";
  const visibleNavItems = isAdmin ? adminNavItems : navItems;
  const title =
    (location.pathname === "/admin"
      ? (new URLSearchParams(location.search).get("tab") ?? "Overview")
      : visibleNavItems.find((item) => item.path === location.pathname)
          ?.label) ??
    (location.pathname.startsWith("/requests/")
      ? "Join request"
      : (
          {
            "/safety": "Safety center",
            "/profile": "Your profile",
            "/wallet": "Wallet",
            "/terms": "Terms & conditions",
            "/contact": "Contact us",
          } as Record<string, string>
        )[location.pathname]) ??
    "Anvesha";

  useEffect(() => {
    let active = true;
    void api
      .activities()
      .then(({ items }) => {
        if (active)
          setActivities(
            mergeMyActivities(items.map(toActivity), myActivityDtos.current),
          );
      })
      .catch((error: unknown) => {
        if (active)
          setApiError(
            error instanceof Error
              ? error.message
              : "Activities could not be loaded.",
          );
      })
      .finally(() => {
        if (active) setLoadingActivities(false);
      });

    void api
      .refresh()
      .then(async ({ accessToken: refreshedToken }) => {
        const { user: currentUser } = await api.me(refreshedToken);
        if (active) {
          setAccessToken(refreshedToken);
          setUser(currentUser);
        }
        const { items: mine } = await api.myActivities(refreshedToken);
        if (active) {
          myActivityDtos.current = mine;
          setActivities((current) => mergeMyActivities(current, mine));
        }
      })
      .catch((error: unknown) => {
        if (
          active &&
          !(error instanceof ApiRequestError && error.status === 401)
        )
          setApiError(
            error instanceof Error
              ? error.message
              : "Your session could not be restored.",
          );
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isAdmin && location.pathname === "/") {
      navigate("/admin", { replace: true });
    }
  }, [isAdmin, location.pathname, navigate]);

  useEffect(() => {
    if (!accessToken) {
      setNotifications([]);
      return;
    }
    const token = accessToken;
    let active = true;
    async function loadNotifications() {
      try {
        const { items } = await api.notifications(token);
        if (active) {
          setNotifications(items);
          setNotificationError("");
        }
      } catch (error) {
        if (active)
          setNotificationError(
            error instanceof Error
              ? error.message
              : "Notifications could not be loaded.",
          );
      }
    }
    void loadNotifications();
    const timer = window.setInterval(() => void loadNotifications(), 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [accessToken]);

  useEffect(() => {
    if (!profileMenuOpen && !notificationOpen) return;
    function closeMenusOutside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !topActionsRef.current?.contains(event.target)
      ) {
        setProfileMenuOpen(false);
        setNotificationOpen(false);
      }
    }
    document.addEventListener("pointerdown", closeMenusOutside);
    return () => document.removeEventListener("pointerdown", closeMenusOutside);
  }, [profileMenuOpen, notificationOpen]);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  }

  function requestCreateActivity() {
    if (!user || !accessToken) {
      setOpenCreateAfterSignIn(true);
      setAuthOpen(true);
      return;
    }
    setCreateOpen(true);
  }

  async function addActivity(input: ActivityCreateInput): Promise<void> {
    if (!accessToken) {
      setAuthOpen(true);
      throw new Error("Sign in to publish an activity.");
    }
    const { activity, heldForVerification } = await api.createActivity(
      accessToken,
      input,
    );
    setActivities((current) => [
      { ...toActivity(activity), relationship: "CREATED" },
      ...current,
    ]);
    myActivityDtos.current = [
      { ...activity, relationship: "CREATED" },
      ...myActivityDtos.current,
    ];
    setCreateOpen(false);
    setCreateDraftVersion((version) => version + 1);
    notify(
      heldForVerification
        ? "Activity saved and held until identity verification is approved."
        : "Your activity was published.",
    );
  }

  async function submitJoin(
    activityId: string,
    interestReason: string,
    suitability: string,
  ): Promise<void> {
    if (!accessToken) {
      setAuthOpen(true);
      throw new Error("Sign in before requesting to join.");
    }
    await api.joinActivity(accessToken, activityId, {
      interestReason,
      suitability,
      rulesAccepted: true,
    });
    const { items } = await api.myActivities(accessToken);
    myActivityDtos.current = items;
    setActivities((current) => mergeMyActivities(current, items));
    notify("Your request was sent to the host.");
  }

  async function cancelActivity(activityId: string): Promise<void> {
    if (!accessToken) throw new Error("Sign in to manage your activity.");
    await api.cancelActivity(accessToken, activityId);
    const [{ items: mine }, { items: publicItems }] = await Promise.all([
      api.myActivities(accessToken),
      api.activities(),
    ]);
    myActivityDtos.current = mine;
    setActivities(mergeMyActivities(publicItems.map(toActivity), mine));
    setSelected(null);
    notify("Your activity was taken down.");
  }

  async function withdrawActivityRequest(requestId: string): Promise<void> {
    if (!accessToken) throw new Error("Sign in to manage your request.");
    await api.withdrawActivityRequest(accessToken, requestId);
    const { items } = await api.myActivities(accessToken);
    myActivityDtos.current = items;
    setActivities((current) => mergeMyActivities(current, items));
    notify("Your join request was withdrawn.");
  }

  async function saveProfile(input: {
    fullName: string;
    city: string;
    country: string;
    bio: string;
    interests: string[];
    profilePicture: string | null;
  }): Promise<void> {
    if (!accessToken) {
      setAuthOpen(true);
      throw new Error("Sign in to edit your profile.");
    }
    const { user: updatedUser } = await api.updateProfile(accessToken, input);
    setUser(updatedUser);
    notify("Your profile was updated.");
  }

  async function markNotificationRead(notificationId: string): Promise<void> {
    if (!accessToken) return;
    try {
      await api.markNotificationRead(accessToken, notificationId);
      setNotifications((current) =>
        current.map((item) =>
          item.id === notificationId
            ? { ...item, readAt: new Date().toISOString() }
            : item,
        ),
      );
    } catch (error) {
      setNotificationError(
        error instanceof Error
          ? error.message
          : "Notification could not be marked as read.",
      );
    }
  }

  async function markAllNotificationsRead(): Promise<void> {
    if (!accessToken) return;
    try {
      await api.markAllNotificationsRead(accessToken);
      const readAt = new Date().toISOString();
      setNotifications((current) =>
        current.map((item) => ({ ...item, readAt })),
      );
    } catch (error) {
      setNotificationError(
        error instanceof Error
          ? error.message
          : "Notifications could not be marked as read.",
      );
    }
  }

  function openNotification(item: ApiNotification): void {
    void markNotificationRead(item.id);
    setNotificationOpen(false);
    const activityId = item.payload.activityId;
    const conversationId = item.payload.conversationId;
    if (
      item.type === "ACTIVITY_JOIN_REQUEST" &&
      typeof activityId === "string"
    ) {
      navigate(`/requests/${encodeURIComponent(activityId)}`);
    } else if (
      (item.type === "ACTIVITY_REQUEST_ACCEPTED" ||
        item.type === "NEW_MESSAGE") &&
      typeof conversationId === "string"
    ) {
      navigate(
        `/messages?conversationId=${encodeURIComponent(conversationId)}`,
      );
    } else if (
      item.type === "ACTIVITY_REQUEST_REJECTED" ||
      item.type === "ACTIVITY_CANCELLED" ||
      item.type === "ACTIVITY_REQUEST_WITHDRAWN"
    ) {
      if (item.type === "ACTIVITY_REQUEST_WITHDRAWN")
        setRequestRefreshVersion((version) => version + 1);
      navigate("/activities");
      if (accessToken) {
        void Promise.all([api.activities(), api.myActivities(accessToken)])
          .then(([{ items: publicItems }, { items: mine }]) => {
            myActivityDtos.current = mine;
            setActivities(mergeMyActivities(publicItems.map(toActivity), mine));
          })
          .catch((error: unknown) => {
            setApiError(
              error instanceof Error
                ? error.message
                : "Activity status could not be refreshed.",
            );
          });
      }
    } else if (item.type === "IDENTITY_REVIEW_SUBMITTED") {
      navigate("/admin?tab=Verifications");
    } else if (item.type.startsWith("IDENTITY_VERIFICATION_")) {
      navigate("/profile");
      if (accessToken) {
        void Promise.all([api.me(accessToken), api.myActivities(accessToken)])
          .then(([{ user: currentUser }, { items }]) => {
            setUser(currentUser);
            myActivityDtos.current = items;
            setActivities((current) => mergeMyActivities(current, items));
          })
          .catch((error: unknown) => {
            setApiError(
              error instanceof Error
                ? error.message
                : "Your account and activity status could not be refreshed.",
            );
          });
      }
    } else if (
      item.type === "ACTIVITY_PUBLISHED_AFTER_VERIFICATION" ||
      item.type === "ACTIVITY_HELD_FOR_VERIFICATION"
    ) {
      navigate("/activities");
      if (accessToken) {
        void api
          .myActivities(accessToken)
          .then(({ items }) => {
            myActivityDtos.current = items;
            setActivities((current) => mergeMyActivities(current, items));
          })
          .catch((error: unknown) => {
            setApiError(
              error instanceof Error
                ? error.message
                : "Your activities could not be refreshed.",
            );
          });
      }
    }
  }

  async function reportActivity(
    activityId: string,
    details: string,
  ): Promise<void> {
    if (!accessToken) {
      setAuthOpen(true);
      throw new Error("Sign in before submitting a report.");
    }
    await api.reportActivity(accessToken, activityId, details);
    notify("Your safety report was submitted.");
  }

  async function blockUser(userId: string): Promise<void> {
    if (!accessToken) {
      setAuthOpen(true);
      throw new Error("Sign in before blocking an account.");
    }
    await api.blockUser(accessToken, userId);
    setActivities((current) =>
      current.filter((activity) => activity.hostUserId !== userId),
    );
    setSelected((current) => (current?.hostUserId === userId ? null : current));
    notify("This account has been blocked.");
  }

  function signIn(token: string, account: ApiUser): Promise<void> {
    setAccessToken(token);
    setUser(account);
    if (openCreateAfterSignIn) {
      setOpenCreateAfterSignIn(false);
      setCreateOpen(true);
    }
    myActivityDtos.current = [];
    setAuthOpen(false);
    setApiError("");
    notify(`Signed in as ${account.username}.`);
    return api
      .myActivities(token)
      .then(({ items }) => {
        myActivityDtos.current = items;
        setActivities((current) => mergeMyActivities(current, items));
      })
      .catch((error: unknown) => {
        setApiError(
          error instanceof Error
            ? error.message
            : "Your activities could not be loaded.",
        );
      });
  }

  async function submitIdentityDocuments(governmentProof: File, selfie: File) {
    if (!accessToken || !user) {
      setAuthOpen(true);
      throw new Error("Sign in before uploading verification documents.");
    }
    const result = await api.submitVerificationDocuments(
      accessToken,
      governmentProof,
      selfie,
    );
    const { user: refreshedUser } = await api.me(accessToken);
    setUser(refreshedUser);
    notify(result.notice);
    return result;
  }

  async function signOut(): Promise<void> {
    try {
      await api.logout(accessToken ?? undefined);
    } catch (error) {
      setApiError(
        error instanceof Error ? error.message : "Could not sign out.",
      );
      return;
    }
    setAccessToken(null);
    setUser(null);
    setCreateOpen(false);
    setCreateDraftVersion((version) => version + 1);
    setProfileMenuOpen(false);
    setNotificationOpen(false);
    myActivityDtos.current = [];
    setActivities((current) =>
      current.map((activity) => ({ ...activity, relationship: undefined })),
    );
    navigate("/", { replace: true });
    notify("You have signed out.");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link to="/" className="brand" aria-label="Anvesha home">
          <span className="brand-mark">
            <HeartHandshake size={21} strokeWidth={2.2} />
          </span>
          <span>
            anvesha<span className="brand-period">.</span>
          </span>
        </Link>
        {!isAdmin && (
          <button
            className="city-picker"
            type="button"
            onClick={() => {
              if (user) setNeighborhoodOpen(true);
              else setAuthOpen(true);
            }}
            aria-label={
              user
                ? "Set your neighborhood"
                : "Sign in to set your neighborhood"
            }
          >
            <MapPin size={15} />
            <span>
              {user?.city
                ? `${user.city}${user.country ? `, ${user.country}` : ""}`
                : "Your neighborhood"}
            </span>
            <ChevronDown size={14} />
          </button>
        )}
        <div className="nav-label">
          {isAdmin ? "ADMINISTRATION" : "YOUR SPACE"}
        </div>
        <nav
          className="primary-nav"
          aria-label={isAdmin ? "Admin navigation" : "Main navigation"}
        >
          {isAdmin
            ? adminNavItems.map(({ label, path, icon: Icon }) => {
                const itemTab =
                  new URLSearchParams(path.split("?")[1] ?? "").get("tab") ??
                  "Overview";
                const active =
                  location.pathname === "/admin" && title === itemTab;
                return (
                  <Link
                    key={path}
                    to={path}
                    className={`nav-link ${active ? "active" : ""}`}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon size={19} strokeWidth={1.9} />
                    <span>{label}</span>
                  </Link>
                );
              })
            : visibleNavItems.map(({ label, path, icon: Icon }) => (
                <NavLink
                  key={path}
                  to={path}
                  end={path === "/"}
                  className={({ isActive }) =>
                    `nav-link ${isActive ? "active" : ""}`
                  }
                >
                  <Icon size={19} strokeWidth={1.9} />
                  <span>{label}</span>
                </NavLink>
              ))}
        </nav>
        {!isAdmin && (
          <button
            className="nav-link nav-create"
            onClick={requestCreateActivity}
          >
            <span className="nav-create-icon">
              <Plus size={17} />
            </span>
            <span>Create activity</span>
          </button>
        )}
        {!isAdmin && (
          <>
            <div className="nav-label nav-label-later">YOUR ACCOUNT</div>
            <nav className="primary-nav">
              <NavLink
                to="/safety"
                className={({ isActive }) =>
                  `nav-link ${isActive ? "active" : ""}`
                }
              >
                <ShieldCheck size={19} />
                <span>Safety center</span>
              </NavLink>
              <NavLink
                to="/wallet"
                className={({ isActive }) =>
                  `nav-link ${isActive ? "active" : ""}`
                }
              >
                <CreditCard size={19} />
                <span>Payments</span>
              </NavLink>
              <NavLink
                to="/terms"
                className={({ isActive }) =>
                  `nav-link ${isActive ? "active" : ""}`
                }
              >
                <Shield size={19} />
                <span>Terms &amp; conditions</span>
              </NavLink>
              <NavLink
                to="/contact"
                className={({ isActive }) =>
                  `nav-link ${isActive ? "active" : ""}`
                }
              >
                <CircleHelp size={19} />
                <span>Contact us</span>
              </NavLink>
            </nav>
          </>
        )}
        <div className="sidebar-spacer" />
        {neighborhoodOpen && user && (
          <NeighborhoodDialog
            user={user}
            onClose={() => setNeighborhoodOpen(false)}
            onSave={async (city, country) => {
              await saveProfile({
                fullName: user.fullName,
                city,
                country,
                bio: user.profile?.bio ?? "",
                interests: user.profile?.interests ?? [],
                profilePicture: user.profile?.profilePicture ?? null,
              });
              setNeighborhoodOpen(false);
            }}
          />
        )}
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="mobile-brand">
            <span className="brand-mark">
              <HeartHandshake size={20} />
            </span>
            anvesha<span className="brand-period">.</span>
          </div>
          {isAdmin ? (
            <div className="breadcrumbs">
              <span>Admin workspace</span>
              <span className="crumb-slash">/</span>
              <strong>{title}</strong>
            </div>
          ) : (
            <nav className="top-category-nav" aria-label="Activity categories">
              {activityCategories.map((category) => (
                <Link
                  key={category}
                  to={`/explore?category=${encodeURIComponent(category)}`}
                >
                  {category}
                </Link>
              ))}
            </nav>
          )}
          <div className="top-actions" ref={topActionsRef}>
            {!user && (
              <button
                className="button button-primary"
                onClick={() => setAuthOpen(true)}
              >
                Sign in
              </button>
            )}
            <button
              className="icon-button notification-button"
              aria-label="Notifications"
              aria-expanded={notificationOpen}
              onClick={() => {
                setNotificationOpen((open) => !open);
                setProfileMenuOpen(false);
              }}
            >
              <Bell size={19} />
              {notifications.some((item) => item.readAt === null) && <i />}
            </button>
            {notificationOpen && user && (
              <div
                className="notification-popover"
                role="region"
                aria-label="Notifications"
              >
                <div className="notification-popover-heading">
                  <strong>Notifications</strong>
                  <button
                    className="text-link"
                    onClick={() => void markAllNotificationsRead()}
                  >
                    Mark all read
                  </button>
                </div>
                {notificationError && (
                  <p className="form-error">{notificationError}</p>
                )}
                {notifications.length ? (
                  notifications.map((item) => (
                    <button
                      key={item.id}
                      className={`notification-row ${item.readAt ? "" : "unread"}`}
                      onClick={() => openNotification(item)}
                    >
                      <strong>{notificationLabel(item.type)}</strong>
                      {item.type === "ACCOUNT_SUSPENDED" &&
                        typeof item.payload.reason === "string" && (
                          <span>Reason: {item.payload.reason}</span>
                        )}
                      <span>{new Date(item.createdAt).toLocaleString()}</span>
                    </button>
                  ))
                ) : (
                  <p className="notification-empty">No notifications yet.</p>
                )}
              </div>
            )}
            {notificationOpen && !user && (
              <div
                className="notification-popover"
                role="region"
                aria-label="Notifications"
              >
                <p className="notification-empty">
                  Sign in to view your notifications.
                </p>
                <button
                  className="button button-primary"
                  onClick={() => {
                    setNotificationOpen(false);
                    setAuthOpen(true);
                  }}
                >
                  Sign in
                </button>
              </div>
            )}
            <div className="top-divider" />
            {user ? (
              <div className="account-control">
                <button
                  className="top-user"
                  type="button"
                  aria-label={`Account menu${identityVerified ? ", identity verified" : ""}`}
                  aria-expanded={profileMenuOpen}
                  onClick={() => {
                    setProfileMenuOpen((open) => !open);
                    setNotificationOpen(false);
                  }}
                >
                  <span className="profile-name">
                    {user.fullName.trim().split(/\s+/)[0]}
                  </span>
                  {identityVerified && (
                    <span
                      className="verification-indicator verified"
                      title="Identity verified"
                      aria-label="Identity verified"
                    >
                      <BadgeCheck size={17} />
                    </span>
                  )}
                  <ChevronDown size={14} />
                </button>
                {profileMenuOpen && (
                  <div className="account-menu" role="menu">
                    <Link
                      to="/profile"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                    >
                      <UserRound size={15} /> My profile
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void signOut();
                      }}
                    >
                      <LogOut size={15} /> Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link className="top-user" to="/profile" aria-label="Profile">
                <span className="avatar avatar-top">?</span>
                <ChevronDown size={14} />
              </Link>
            )}
          </div>
        </header>
        <div className="page-content">
          {apiError && (
            <div className="api-error-banner" role="alert">
              <span>{apiError}</span>
              <button
                onClick={() => setApiError("")}
                aria-label="Dismiss error"
              >
                <X size={15} />
              </button>
            </div>
          )}
          {loadingActivities && (
            <div className="api-loading" role="status">
              Loading activities…
            </div>
          )}
          <Routes>
            <Route
              path="/"
              element={
                <HomePage
                  activities={activities.filter(isPostedActivity)}
                  onSelect={setSelected}
                  onCreate={requestCreateActivity}
                  hasActivities={activities.some(isPostedActivity)}
                  user={user}
                  isAdmin={isAdmin}
                />
              }
            />
            <Route
              path="/explore"
              element={
                <ExplorePage
                  activities={activities.filter(isPostedActivity)}
                  onSelect={setSelected}
                  city={user?.city ?? "Bengaluru"}
                />
              }
            />
            <Route
              path="/activities"
              element={
                <MyActivities
                  activities={activities}
                  onSelect={setSelected}
                  onCreate={requestCreateActivity}
                  onCancelActivity={cancelActivity}
                  onWithdrawRequest={withdrawActivityRequest}
                  requestRefreshVersion={requestRefreshVersion}
                  user={user}
                  accessToken={accessToken}
                  onSignIn={() => setAuthOpen(true)}
                />
              }
            />
            <Route
              path="/requests/:activityId"
              element={
                <RequestReviewPage
                  accessToken={accessToken}
                  user={user}
                  onSignIn={() => setAuthOpen(true)}
                  onApproved={(conversationId) =>
                    navigate(
                      `/messages?conversationId=${encodeURIComponent(conversationId)}`,
                    )
                  }
                />
              }
            />
            <Route
              path="/messages"
              element={
                <MessagesPage
                  accessToken={accessToken}
                  user={user}
                  onSignIn={() => setAuthOpen(true)}
                />
              }
            />
            <Route
              path="/safety"
              element={
                <SafetyPage
                  activities={activities.filter(isPostedActivity)}
                  isAuthenticated={Boolean(user)}
                  accessToken={accessToken}
                  onSignIn={() => setAuthOpen(true)}
                  onReport={reportActivity}
                />
              }
            />
            <Route
              path="/policies/activity"
              element={<PolicyPage kind="activity" />}
            />
            <Route
              path="/policies/community-safety"
              element={<PolicyPage kind="community" />}
            />
            <Route
              path="/profile"
              element={
                <ProfilePage
                  user={user}
                  accessToken={accessToken}
                  onSave={saveProfile}
                  onSignIn={() => setAuthOpen(true)}
                  onSubmitVerification={submitIdentityDocuments}
                  isAdmin={isAdmin}
                />
              }
            />
            <Route
              path="/wallet"
              element={
                <WalletPage
                  isAuthenticated={Boolean(user && accessToken)}
                  onSignIn={() => setAuthOpen(true)}
                />
              }
            />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route
              path="/admin"
              element={
                <AdminPage
                  user={user}
                  token={accessToken}
                  onSignIn={() => setAuthOpen(true)}
                />
              }
            />
            <Route
              path="*"
              element={
                <HomePage
                  activities={activities}
                  onSelect={setSelected}
                  onCreate={requestCreateActivity}
                  hasActivities={activities.length > 0}
                  user={user}
                  isAdmin={isAdmin}
                />
              }
            />
          </Routes>
          <footer className="site-footer">
            <Link to="/wallet">Payments</Link>
            <Link to="/terms">Terms &amp; conditions</Link>
            <Link to="/contact">Contact us</Link>
          </footer>
        </div>
      </main>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {isAdmin
          ? adminNavItems.map(({ label, path, icon: Icon }) => (
              <Link
                key={path}
                to={path}
                className={`mobile-nav-link ${title === label ? "active" : ""}`}
              >
                <Icon size={20} />
                <span>{label}</span>
              </Link>
            ))
          : navItems.slice(0, 4).map(({ label, path, icon: Icon }) => (
              <NavLink
                key={path}
                to={path}
                end={path === "/"}
                className={({ isActive }) =>
                  `mobile-nav-link ${isActive ? "active" : ""}`
                }
              >
                <Icon size={20} />
                <span>{label === "My activities" ? "Activities" : label}</span>
              </NavLink>
            ))}
        {!isAdmin && (
          <button
            className="mobile-nav-link"
            onClick={requestCreateActivity}
          >
            <Plus size={20} />
            <span>Create</span>
          </button>
        )}
      </nav>
      {selected && (
        <ActivityDialog
          activity={selected}
          onClose={() => setSelected(null)}
          isAuthenticated={Boolean(user && accessToken)}
          isIdentityVerified={identityVerified}
          onSignIn={() => setAuthOpen(true)}
          onJoin={submitJoin}
          onCancelActivity={cancelActivity}
          onReport={reportActivity}
          onBlock={blockUser}
        />
      )}
      <CreateActivityModal
        key={createDraftVersion}
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={addActivity}
        accountAuthenticated={Boolean(user && accessToken)}
        identityVerified={identityVerified || isAdmin}
      />
      {authOpen && (
        <AuthDialog
          onClose={() => {
            setAuthOpen(false);
            setOpenCreateAfterSignIn(false);
          }}
          onSignedIn={signIn}
        />
      )}
      {toast && (
        <div role="status" className="toast">
          <Check size={17} />
          {toast}
        </div>
      )}
    </div>
  );
}

function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

function defaultActivityImage(category: string): string {
  const defaultImages: Record<string, string> = {
    Outdoors:
      "https://images.unsplash.com/photo-1527631746610-bca00a040d60?auto=format&fit=crop&w=1200&q=80",
    Creative:
      "https://images.unsplash.com/photo-1517048676732-d65bc937f952?auto=format&fit=crop&w=1200&q=80",
    Sports:
      "https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=1200&q=80",
    Food: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80",
    Learning:
      "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1200&q=80",
    Community:
      "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1200&q=80",
    Travel:
      "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1200&q=80",
    Professional:
      "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1200&q=80",
  };

  const normalized = category.toLowerCase();
  if (normalized.includes("food")) return defaultImages.Food;
  if (normalized.includes("creative") || normalized.includes("photography"))
    return defaultImages.Creative;
  if (normalized.includes("sport")) return defaultImages.Sports;
  if (normalized.includes("travel")) return defaultImages.Travel;
  if (
    normalized.includes("learning") ||
    normalized.includes("professional") ||
    normalized.includes("network")
  )
    return defaultImages.Learning;
  if (
    normalized.includes("community") ||
    normalized.includes("volunteer") ||
    normalized.includes("hangout") ||
    normalized.includes("leisure") ||
    normalized.includes("other")
  )
    return defaultImages.Community;
  return defaultImages.Outdoors;
}

function toActivity(activity: ApiActivity): Activity {
  const categoryNames: Record<string, string> = {
    "Hangout/Leisure Activity": "Outdoors",
    "Photography/Creative Activity": "Creative",
    "Sports/Recreation": "Sports",
    "Food/Dining": "Food",
    "Learning/Skill Sharing": "Learning",
    "Volunteer/Community Activity": "Community",
    "Professional/Networking": "Professional",
    "Travel Activity": "Travel",
    "Promotion/Marketing Activity": "Professional",
    "Accompany/Companion Activity": "Community",
    "Event Participation": "Community",
    "Other Lawful Activity": "Community",
  };
  const category = categoryNames[activity.category] ?? activity.category;
  const start = new Date(activity.startsAt);
  const startsAt = Number.isNaN(start.getTime())
    ? activity.startsAt
    : start.toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
  const initials = activity.creator.username.slice(0, 2).toUpperCase();
  return {
    id: activity.id,
    state: activity.status,
    title: activity.title,
    category,
    description: activity.description,
    neighborhood: activity.approximateLocation,
    latitude: activity.approximateCoordinates?.latitude,
    longitude: activity.approximateCoordinates?.longitude,
    startsAt,
    participants: activity.participants.current,
    capacity: activity.participants.maximum,
    price: Math.round(activity.price.amountMinor / 100),
    host: activity.creator.username,
    hostInitials: initials,
    hostUserId: activity.creator.id,
    relationship: activity.relationship,
    pendingRequestId: activity.pendingRequestId,
    verified: false,
    image: defaultActivityImage(category),
    tag:
      activity.status === "HELD_VERIFICATION"
        ? "Verification hold"
        : activity.availableSpots <= 2
          ? "Almost full"
          : "Open",
  };
}

function isPostedActivity(activity: Activity): boolean {
  return (
    activity.state === "PUBLISHED" ||
    activity.state === "ACTIVE" ||
    activity.state === "FULL"
  );
}

function mergeMyActivities(
  activities: Activity[],
  mine: ApiActivity[],
): Activity[] {
  const mineById = new Map(
    mine.map((activity) => [activity.id, toActivity(activity)]),
  );
  const merged = activities.map((activity) => {
    const mineActivity = mineById.get(activity.id);
    return mineActivity
      ? { ...activity, ...mineActivity }
      : { ...activity, relationship: undefined };
  });
  const knownIds = new Set(merged.map((activity) => activity.id));
  return [
    ...merged,
    ...[...mineById.values()].filter((activity) => !knownIds.has(activity.id)),
  ];
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

type ProfilePreviewData = {
  id: string;
  fullName: string;
  username: string;
  city: string | null;
  country: string | null;
  profile: ApiPublicProfile | null;
};

function ProfileAvatar({
  name,
  picture,
  className = "",
}: {
  name: string;
  picture?: string | null;
  className?: string;
}) {
  return picture ? (
    <img
      className={`avatar profile-photo ${className}`}
      src={picture}
      alt={`${name}'s profile`}
    />
  ) : (
    <span className={`avatar ${className}`}>{initials(name)}</span>
  );
}

function ProfilePreviewDialog({
  profile,
  onClose,
}: {
  profile: ProfilePreviewData;
  onClose: () => void;
}) {
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="create-modal profile-preview-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-preview-title"
      >
        <button
          className="modal-close inline-close"
          onClick={onClose}
          aria-label="Close profile"
        >
          <X size={19} />
        </button>
        <header className="profile-preview-heading">
          <ProfileAvatar
            name={profile.fullName}
            picture={profile.profile?.profilePicture}
            className="profile-preview-avatar"
          />
          <div>
            <span className="eyebrow">COMMUNITY PROFILE</span>
            <h2 id="profile-preview-title">{profile.fullName}</h2>
            <p>
              @{profile.username} ·{" "}
              {[profile.city, profile.country].filter(Boolean).join(", ") ||
                "Location not provided"}
            </p>
          </div>
        </header>
        <div className="profile-preview-details">
          <section>
            <h3>About</h3>
            <p>{profile.profile?.bio || "No bio added yet."}</p>
          </section>
          <section>
            <h3>Interests</h3>
            <p>
              {profile.profile?.interests.join(", ") || "Not provided"}
            </p>
          </section>
          <section>
            <h3>Activities</h3>
            <p>
              {profile.profile?.completedActivityCount ?? 0} completed ·{" "}
              {profile.profile?.reliabilityScore ?? 0} reliability score
            </p>
          </section>
          {!!profile.profile?.skills.length && (
            <section>
              <h3>Skills</h3>
              <p>{profile.profile.skills.join(", ")}</p>
            </section>
          )}
          {!!profile.profile?.languages.length && (
            <section>
              <h3>Languages</h3>
              <p>{profile.profile.languages.join(", ")}</p>
            </section>
          )}
        </div>
      </section>
    </div>
  );
}

function notificationLabel(type: string): string {
  const labels: Record<string, string> = {
    ACTIVITY_JOIN_REQUEST: "Someone requested to join your activity",
    ACTIVITY_REQUEST_ACCEPTED: "Your activity request was accepted",
    ACTIVITY_REQUEST_REJECTED: "Your activity request was declined",
    ACTIVITY_CANCELLED: "An activity you were connected to was cancelled",
    ACTIVITY_REQUEST_WITHDRAWN: "A participant withdrew a join request",
    IDENTITY_REVIEW_SUBMITTED: "A user submitted identity documents for review",
    IDENTITY_VERIFICATION_APPROVED: "Your identity verification was approved",
    IDENTITY_VERIFICATION_REJECTED: "Your identity verification needs changes",
    ACTIVITY_HELD_FOR_VERIFICATION:
      "Your activity is on hold until your identity is verified",
    ACTIVITY_PUBLISHED_AFTER_VERIFICATION:
      "Your held activity is now published",
    NEW_MESSAGE: "You received a new activity message",
    ACCOUNT_SUSPENDED: "Your account was suspended",
  };
  return labels[type] ?? "You have a new account notification";
}

function AuthDialog({
  onClose,
  onSignedIn,
}: {
  onClose: () => void;
  onSignedIn: (token: string, user: ApiUser) => Promise<void>;
}) {
  const [mode, setMode] = useState<"login" | "register" | "forgot" | "reset">(
    "login",
  );
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [country, setCountry] = useState("India");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "register" && !isValidSignupDate(dateOfBirth)) {
      setError(
        "Enter a valid date of birth using a four-digit year. Future dates are not allowed.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (mode === "login") {
        const session = await api.login(identifier, password);
        await onSignedIn(session.accessToken, session.user);
        return;
      }
      if (mode === "forgot") {
        const result = await api.requestPasswordReset(resetEmail);
        setNotice(result.notice);
        setResetToken(result.resetToken ?? "");
        setMode("reset");
        return;
      }
      if (mode === "reset") {
        await api.resetPassword(resetToken, password);
        setMode("login");
        setPassword("");
        setResetToken("");
        setNotice(
          "Your password has been reset. Sign in with your new password.",
        );
        return;
      }

      const registration = await api.register({
        email,
        username,
        fullName,
        password,
        dateOfBirth,
        country,
        city,
        phone,
        termsAccepted: true,
        guidelinesAccepted: true,
        privacyConsent: true,
      });
      await onSignedIn(registration.accessToken, registration.user);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Authentication failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="create-modal auth-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Account access"
      >
        <div className="create-head">
          <div>
            <div className="eyebrow">ANVESHA ACCOUNT</div>
            <h2>
              {mode === "login"
                ? "Welcome back"
                : mode === "register"
                  ? "Create your account"
                  : mode === "forgot"
                    ? "Reset your password"
                    : "Choose a new password"}
            </h2>
          </div>
          <button
            className="modal-close inline-close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={19} />
          </button>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="api-info-message" role="status">
            {notice}
          </p>
        )}
        <form className="auth-form" onSubmit={(event) => void submit(event)}>
          {mode === "register" && (
            <>
              <label>
                Full name
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  autoComplete="name"
                />
              </label>
              <label>
                Username
                <input
                  required
                  minLength={3}
                  maxLength={30}
                  pattern={"[A-Za-z0-9_.\\-]+"}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                />
              </label>
            </>
          )}
          {mode === "forgot" ? (
            <label>
              Email address
              <input
                required
                type="email"
                maxLength={254}
                value={resetEmail}
                onChange={(event) => setResetEmail(event.target.value)}
                autoComplete="email"
              />
            </label>
          ) : (
            mode !== "reset" && (
              <label>
                {mode === "login" ? "Email or username" : "Email"}
                <input
                  required
                  type={mode === "login" ? "text" : "email"}
                  value={mode === "login" ? identifier : email}
                  onChange={(event) =>
                    mode === "login"
                      ? setIdentifier(event.target.value)
                      : setEmail(event.target.value)
                  }
                  autoComplete={mode === "login" ? "username" : "email"}
                  placeholder={
                    mode === "login" ? "Email or username" : undefined
                  }
                />
              </label>
            )
          )}
          {mode === "reset" && (
            <label>
              Reset token
              <input
                required
                minLength={20}
                maxLength={200}
                value={resetToken}
                onChange={(event) => setResetToken(event.target.value)}
                autoComplete="one-time-code"
              />
            </label>
          )}
          {(mode === "login" || mode === "register" || mode === "reset") && (
            <label>
              {mode === "reset" ? "New password" : "Password"}
              <input
                required
                type="password"
                minLength={12}
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
              />
            </label>
          )}
          {mode === "register" && (
            <>
              <label>
                Date of birth
                <input
                  required
                  type="date"
                  max={localDateString(new Date())}
                  value={dateOfBirth}
                  onChange={(event) => setDateOfBirth(event.target.value)}
                />
              </label>
              <label>
                Country
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={country}
                  onChange={(event) => setCountry(event.target.value)}
                  autoComplete="country-name"
                />
              </label>
              <label>
                City
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  autoComplete="address-level2"
                />
              </label>
              <label>
                Phone
                <input
                  required
                  type="tel"
                  minLength={7}
                  maxLength={30}
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  autoComplete="tel"
                />
              </label>
              <label className="rules-check">
                <input
                  type="checkbox"
                  required
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                />
                I accept the terms, community guidelines, and privacy policy.
              </label>
            </>
          )}
          <button
            className="button button-primary"
            type="submit"
            disabled={busy || (mode === "register" && !consent)}
          >
            {busy
              ? "Please wait…"
              : mode === "login"
                ? "Sign in"
                : mode === "register"
                  ? "Create account"
                  : mode === "forgot"
                    ? "Send reset instructions"
                    : "Reset password"}
          </button>
        </form>
        {mode === "login" && (
          <button
            className="auth-mode-toggle"
            onClick={() => {
              setMode("forgot");
              setError("");
              setNotice("");
            }}
          >
            Forgot password?
          </button>
        )}
        {mode === "login" || mode === "register" ? (
          <button
            className="auth-mode-toggle"
            onClick={() => {
              setMode((current) =>
                current === "login" ? "register" : "login",
              );
              setError("");
              setNotice("");
            }}
          >
            {mode === "login"
              ? "New here? Create an account"
              : "Already registered? Sign in"}
          </button>
        ) : (
          <button
            className="auth-mode-toggle"
            onClick={() => {
              setMode("login");
              setError("");
              setNotice("");
            }}
          >
            Back to sign in
          </button>
        )}
      </section>
    </div>
  );
}

function HomePage({
  activities,
  onSelect,
  onCreate,
  hasActivities,
  user,
  isAdmin,
}: {
  activities: Activity[];
  onSelect: (activity: Activity) => void;
  onCreate: () => void;
  hasActivities: boolean;
  user: ApiUser | null;
  isAdmin: boolean;
}) {
  return (
    <>
      <PageHeading
        eyebrow="A PLACE TO CONNECT"
        title={
          <>
            {user
              ? `Welcome, ${user.fullName.split(" ")[0]}`
              : "Welcome to Anvesha"}{" "}
            <span className="wave">✳</span>
          </>
        }
        description="A little time well spent can make a big difference."
        action={
          <button className="button button-primary" onClick={onCreate}>
            <Plus size={17} /> Create an activity
          </button>
        }
      />
      {user &&
        !isAdmin &&
        !["IDENTITY_VERIFIED", "ACTIVE"].includes(user.status) && (
          <div className="verification-banner">
            <div className="verification-icon">
              <ShieldCheck size={21} />
            </div>
            <div className="verification-copy">
              <strong>
                {user.status === "IDENTITY_VERIFICATION_PENDING"
                  ? "Identity documents are under review"
                  : "Submit identity documents for review"}
              </strong>
              <span>
                Upload a government proof image and selfie for administrator
                review.
              </span>
            </div>
            <Link to="/profile" className="button button-outline">
              {user.status === "IDENTITY_VERIFICATION_PENDING"
                ? "View review status"
                : "Submit documents"}
            </Link>
            <Link to="/safety" className="banner-link">
              Safety info <ArrowRight size={15} />
            </Link>
          </div>
        )}
      <div className="dashboard-grid">
        <section className="main-column">
          <div className="section-heading">
            <div>
              <div className="eyebrow">MADE FOR YOUR NEIGHBORHOOD</div>
              <h2>Find your next thing</h2>
            </div>
            <Link to="/explore" className="text-link">
              Explore all <ArrowRight size={15} />
            </Link>
          </div>
          <div className="feature-map">
            <div className="map-overlay-top">
              <div>
                <span className="map-live-dot" />{" "}
                <strong>Location preview</strong>
                <span className="map-muted">· OpenStreetMap search</span>
              </div>
              <Link to="/explore" className="map-filter">
                <SlidersHorizontal size={15} /> Filters
              </Link>
            </div>
            <MapCanvas
              location={user?.city ?? "Bengaluru"}
              activities={activities.slice(0, 6)}
              onSelect={onSelect}
            />
            <div className="map-footer">
              <span>
                <MapPin size={13} />
                Browse approximate areas
              </span>
              <span className="map-caption">
                <ShieldCheck size={13} /> Exact locations stay private
              </span>
              <Link to="/explore" className="map-open">
                Browse activities <ArrowUpRight size={15} />
              </Link>
            </div>
          </div>
          <div className="section-heading activity-heading">
            <div>
              <div className="eyebrow">A GOOD PLACE TO START</div>
              <h2>Picked for you</h2>
            </div>
            <Link to="/explore" className="text-link">
              See all <ArrowRight size={15} />
            </Link>
          </div>
          <div className="activity-grid">
            {activities.slice(0, 3).map((activity) => (
              <ActivityCard
                key={activity.id}
                activity={activity}
                onClick={() => onSelect(activity)}
              />
            ))}
            {!hasActivities && (
              <div className="empty-state">
                <Compass size={27} />
                <strong>No published activities yet</strong>
                <span>
                  Sign in and complete the required checks to create one.
                </span>
              </div>
            )}
          </div>
        </section>
        <aside className="right-column">
          <div className="side-card plan-card">
            <div className="side-card-heading">
              <div>
                <div className="eyebrow">YOUR WEEK</div>
                <h3>Activities nearby</h3>
              </div>
            </div>
            <div className="plan-item">
              <div className="request-pulse">
                <Compass size={17} />
              </div>
              <div className="plan-details">
                <strong>{activities.length} published activities</strong>
                <span>Start your Anvesha.</span>
              </div>
            </div>
            <Link to="/activities" className="full-card-link">
              View your activities <ArrowRight size={15} />
            </Link>
          </div>
          <div className="side-card community-card">
            <div className="community-top">
              <span className="community-illustration">
                <Users size={20} />
              </span>
              <span className="online-count">
                <i /> {activities.length} plans
              </span>
            </div>
            <div className="eyebrow">COMMUNITY, AT A GLANCE</div>
            <h3>
              Good things happen
              <br />
              when we show up.
            </h3>
            <p>Find welcoming plans made by people in your neighborhood.</p>
            <Link to="/explore" className="button button-dark">
              Meet your community <ArrowRight size={15} />
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}

function localDateString(date: Date) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isValidSignupDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    value <= localDateString(new Date())
  );
}

function MapCanvas({
  location,
  activities = [],
  onSelect,
}: {
  location: string;
  activities?: Activity[];
  onSelect?: (activity: Activity) => void;
}) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    centerX: number;
    centerY: number;
  } | null>(null);
  const suppressPinClickRef = useRef(false);
  const [zoom, setZoom] = useState(13);
  const [mapSize, setMapSize] = useState({ width: 0, height: 0 });
  const [center, setCenter] = useState({
    latitude: 12.9716,
    longitude: 77.5946,
  });
  const [legacyCoordinates, setLegacyCoordinates] = useState<
    Record<string, { latitude: number; longitude: number }>
  >({});
  const [mapError, setMapError] = useState("");
  const missingCoordinatesKey = activities
    .filter(
      (activity) =>
        activity.latitude === undefined || activity.longitude === undefined,
    )
    .map((activity) => `${activity.id}:${activity.neighborhood}`)
    .join("|");
  useEffect(() => {
    let active = true;
    void api.searchLocations(location).then(
      ({ results }) => {
        const result = results[0];
        if (active && result) {
          setCenter({
            latitude: result.latitude,
            longitude: result.longitude,
          });
          setMapError("");
        }
      },
      (error: unknown) => {
        if (active)
          setMapError(
            error instanceof Error
              ? error.message
              : "Map center could not be loaded.",
          );
      },
    );
    return () => {
      active = false;
    };
  }, [location]);
  useEffect(() => {
    if (!missingCoordinatesKey) {
      setLegacyCoordinates({});
      return;
    }
    let active = true;
    const missingActivities = activities.filter(
      (activity) =>
        activity.latitude === undefined || activity.longitude === undefined,
    );
    void Promise.all(
      missingActivities.map(async (activity) => {
        const { results } = await api.searchLocations(
          [activity.neighborhood, location].filter(Boolean).join(", "),
        );
        const result = results[0];
        return result
          ? ([
              activity.id,
              {
                latitude: result.latitude,
                longitude: result.longitude,
              },
            ] as const)
          : null;
      }),
    )
      .then((items) => {
        if (active)
          setLegacyCoordinates(
            Object.fromEntries(items.filter((item) => item !== null)),
          );
      })
      .catch((error: unknown) => {
        if (active)
          setMapError(
            error instanceof Error
              ? error.message
              : "Some activity locations could not be mapped.",
          );
      });
    return () => {
      active = false;
    };
  }, [location, missingCoordinatesKey]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry)
        setMapSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  const worldSize = 256 * 2 ** zoom;
  const project = (latitude: number, longitude: number) => ({
    x: ((longitude + 180) / 360) * worldSize,
    y:
      ((1 -
        Math.asinh(
          Math.tan((Math.max(-85, Math.min(85, latitude)) * Math.PI) / 180),
        ) /
          Math.PI) /
        2) *
      worldSize,
  });
  const unproject = (x: number, y: number, zoomLevel = zoom) => {
    const projectionWorldSize = 256 * 2 ** zoomLevel;
    const wrappedX =
      ((x % projectionWorldSize) + projectionWorldSize) % projectionWorldSize;
    const boundedY = Math.max(0, Math.min(projectionWorldSize, y));
    return {
      longitude: (wrappedX / projectionWorldSize) * 360 - 180,
      latitude:
        (Math.atan(
          Math.sinh(Math.PI - (2 * Math.PI * boundedY) / projectionWorldSize),
        ) *
          180) /
        Math.PI,
    };
  };
  const centerPoint = project(center.latitude, center.longitude);
  const centerX = centerPoint.x;
  const centerY = centerPoint.y;
  const tileRange =
    mapSize.width > 0 && mapSize.height > 0
      ? {
          left: Math.floor((centerX - mapSize.width / 2) / 256) - 1,
          right: Math.floor((centerX + mapSize.width / 2) / 256) + 1,
          top: Math.max(
            0,
            Math.floor((centerY - mapSize.height / 2) / 256) - 1,
          ),
          bottom: Math.min(
            2 ** zoom - 1,
            Math.floor((centerY + mapSize.height / 2) / 256) + 1,
          ),
        }
      : null;
  const tiles = tileRange
    ? Array.from(
        {
          length:
            (tileRange.right - tileRange.left + 1) *
            (tileRange.bottom - tileRange.top + 1),
        },
        (_, index) => {
          const columns = tileRange.right - tileRange.left + 1;
          const tileX = tileRange.left + (index % columns);
          const tileY = tileRange.top + Math.floor(index / columns);
          const wrappedTileX = ((tileX % 2 ** zoom) + 2 ** zoom) % 2 ** zoom;
          return {
            key: `${zoom}/${wrappedTileX}/${tileY}`,
            src: `https://tile.openstreetmap.org/${zoom}/${wrappedTileX}/${tileY}.png`,
            left: tileX * 256 - centerX + mapSize.width / 2,
            top: tileY * 256 - centerY + mapSize.height / 2,
          };
        },
      )
    : [];
  function panTo(centerPixelX: number, centerPixelY: number) {
    setCenter(unproject(centerPixelX, centerPixelY));
  }
  function zoomAt(nextZoom: number, clientX?: number, clientY?: number) {
    const boundedZoom = Math.max(3, Math.min(19, nextZoom));
    if (boundedZoom === zoom) return;
    if (clientX === undefined || clientY === undefined || !canvasRef.current) {
      setZoom(boundedZoom);
      return;
    }
    const rect = canvasRef.current.getBoundingClientRect();
    const factor = 2 ** (boundedZoom - zoom);
    const anchorX = centerX + clientX - rect.left - rect.width / 2;
    const anchorY = centerY + clientY - rect.top - rect.height / 2;
    const nextCenterX =
      anchorX * factor - (clientX - rect.left - rect.width / 2);
    const nextCenterY =
      anchorY * factor - (clientY - rect.top - rect.height / 2);
    setZoom(boundedZoom);
    setCenter(unproject(nextCenterX, nextCenterY, boundedZoom));
  }
  function handleMapPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (
      event.button !== 0 ||
      (event.target instanceof Element && event.target.closest("button, a"))
    )
      return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      centerX,
      centerY,
    };
    suppressPinClickRef.current = false;
  }
  function handleMapPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaX) + Math.abs(deltaY) > 3)
      suppressPinClickRef.current = true;
    panTo(drag.centerX - deltaX, drag.centerY - deltaY);
  }
  function handleMapPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if (suppressPinClickRef.current) {
      window.setTimeout(() => {
        suppressPinClickRef.current = false;
      }, 0);
    }
  }
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (event.deltaY !== 0)
        zoomAt(
          zoom + (event.deltaY < 0 ? 1 : -1),
          event.clientX,
          event.clientY,
        );
    };
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, [zoom, centerX, centerY]);
  const pins = activities.flatMap((activity) => {
    const coordinates =
      activity.latitude !== undefined && activity.longitude !== undefined
        ? {
            latitude: activity.latitude,
            longitude: activity.longitude,
          }
        : legacyCoordinates[activity.id];
    if (!coordinates || mapSize.width === 0) return [];
    const point = project(coordinates.latitude, coordinates.longitude);
    const pointX = point.x;
    const pointY = point.y;
    let offsetX = pointX - centerX;
    if (offsetX > worldSize / 2) offsetX -= worldSize;
    if (offsetX < -worldSize / 2) offsetX += worldSize;
    const left = mapSize.width / 2 + offsetX;
    const top = mapSize.height / 2 + pointY - centerY;
    if (
      left < -18 ||
      left > mapSize.width + 18 ||
      top < -18 ||
      top > mapSize.height + 18
    )
      return [];
    return [{ activity, left, top }];
  });
  return (
    <div
      className="map-canvas"
      ref={canvasRef}
      role="application"
      aria-label={`Interactive map around ${location}`}
      onPointerDown={handleMapPointerDown}
      onPointerMove={handleMapPointerMove}
      onPointerUp={handleMapPointerUp}
      onPointerCancel={handleMapPointerUp}
    >
      <div className="map-tile-layer" aria-hidden="true">
        {tiles.map((tile) => (
          <img
            key={tile.key}
            className="map-tile"
            src={tile.src}
            alt=""
            draggable={false}
            style={{ left: tile.left, top: tile.top }}
          />
        ))}
      </div>
      {pins.map((pin) => (
        <button
          key={pin.activity.id}
          type="button"
          className="map-pin"
          style={{ left: pin.left, top: pin.top }}
          aria-label={`View ${pin.activity.title} at ${pin.activity.neighborhood}`}
          title={`${pin.activity.title} · ${pin.activity.neighborhood}`}
          onClick={() => {
            if (suppressPinClickRef.current) return;
            onSelect?.(pin.activity);
          }}
        >
          <MapPin size={15} />
        </button>
      ))}
      <div className="map-zoom-controls" aria-label="Map zoom controls">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => zoomAt(zoom + 1)}
          disabled={zoom >= 19}
        >
          <Plus size={15} />
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => zoomAt(zoom - 1)}
          disabled={zoom <= 3}
        >
          <Minus size={15} />
        </button>
      </div>
      {mapError && <span className="map-error">{mapError}</span>}
      <a
        className="map-open-link"
        href={`https://www.openstreetmap.org/?mlat=${center.latitude}&mlon=${center.longitude}#map=${zoom}/${center.latitude}/${center.longitude}`}
        target="_blank"
        rel="noreferrer"
      >
        Open in OpenStreetMap <ArrowUpRight size={13} />
      </a>
      <a
        className="map-attribution"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
      >
        © OpenStreetMap contributors
      </a>
    </div>
  );
}

function ActivityCard({
  activity,
  onClick,
}: {
  activity: Activity;
  onClick: () => void;
}) {
  const available = activity.capacity - activity.participants;
  return (
    <article className="activity-card">
      <button className="activity-card-main" onClick={onClick}>
        <div
          className="activity-image"
          style={
            activity.image
              ? { backgroundImage: `url("${activity.image}")` }
              : undefined
          }
        >
          <span className="activity-tag">{activity.tag}</span>
        </div>
        <div className="activity-card-body">
          <div className="activity-category">
            {activity.category}
            <span className="category-dot">·</span>
            {activity.neighborhood}
          </div>
          <h3>{activity.title}</h3>
          <div className="activity-meta">
            <span>
              <CalendarDays size={14} />
              {activity.startsAt}
            </span>
            <span>
              <Users size={14} />
              {available} spots left
            </span>
          </div>
          <div className="activity-card-bottom">
            <span className="host-mini">
              <span className="host-avatar">{activity.hostInitials}</span>
              <span>
                {activity.host}{" "}
                {activity.verified && (
                  <BadgeCheck size={13} className="inline-verified" />
                )}
              </span>
            </span>
            <strong>
              {activity.price ? `₹${activity.price}` : "Free"}
              <small>{activity.price ? " / person" : ""}</small>
            </strong>
          </div>
        </div>
      </button>
    </article>
  );
}

function ExplorePage({
  activities,
  onSelect,
  city,
}: {
  activities: Activity[];
  onSelect: (activity: Activity) => void;
  city: string;
}) {
  const [searchParams] = useSearchParams();
  const requestedCategory = searchParams.get("category");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(
    requestedCategory && activityCategories.includes(requestedCategory)
      ? requestedCategory
      : "All",
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [priceFilter, setPriceFilter] = useState("any");
  const [spotsFilter, setSpotsFilter] = useState("any");
  const [sortBy, setSortBy] = useState("Recommended");
  const categories = ["All", ...activityCategories];
  useEffect(() => {
    setCategory(
      requestedCategory && activityCategories.includes(requestedCategory)
        ? requestedCategory
        : "All",
    );
  }, [requestedCategory]);
  const filtered = useMemo(() => {
    const matches = activities.filter(
      (item) =>
        (category === "All" || item.category === category) &&
        `${item.title} ${item.neighborhood} ${item.category}`
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        (priceFilter === "any" ||
          (priceFilter === "free" ? item.price === 0 : item.price > 0)) &&
        (spotsFilter === "any" ||
          item.capacity - item.participants >= Number(spotsFilter)),
    );
    if (sortBy === "Most spots")
      return matches.sort(
        (a, b) => b.capacity - b.participants - (a.capacity - a.participants),
      );
    if (sortBy === "Paid first")
      return matches.sort((a, b) => b.price - a.price);
    return matches;
  }, [activities, category, priceFilter, query, sortBy, spotsFilter]);
  return (
    <>
      <PageHeading
        eyebrow="FIND SOMETHING TO LOOK FORWARD TO"
        title="Explore activities"
        description="Real plans, in real places, with people who are glad you came."
        action={
          <button
            className="button button-outline"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
          >
            <SlidersHorizontal size={16} /> All filters
          </button>
        }
      />
      <div className="explore-search">
        <Search size={18} />
        <input
          aria-label="Search activities or areas"
          placeholder="Try “weekend outdoors” or a neighborhood"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {filtersOpen && (
        <div className="filter-panel">
          <label>
            Price
            <select
              value={priceFilter}
              onChange={(event) => setPriceFilter(event.target.value)}
            >
              <option value="any">Any price</option>
              <option value="free">Free</option>
              <option value="paid">Paid</option>
            </select>
          </label>
          <label>
            Open spots
            <select
              value={spotsFilter}
              onChange={(event) => setSpotsFilter(event.target.value)}
            >
              <option value="any">Any availability</option>
              <option value="2">At least 2 spots</option>
              <option value="4">At least 4 spots</option>
            </select>
          </label>
          <button
            className="text-link"
            onClick={() => {
              setPriceFilter("any");
              setSpotsFilter("any");
            }}
          >
            Clear filters
          </button>
        </div>
      )}
      <div className="explore-layout">
        <div className="explore-list">
          <div className="chip-row">
            {categories.map((item) => (
              <button
                key={item}
                className={`filter-chip ${category === item ? "selected" : ""}`}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="results-caption">
            <strong>
              {filtered.length} posted{" "}
              {filtered.length === 1 ? "activity" : "activities"}
            </strong>
            <label className="sort-select">
              <span className="sr-only">Sort activities</span>
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
              >
                <option>Recommended</option>
                <option>Most spots</option>
                <option>Paid first</option>
              </select>
              <ChevronDown size={14} />
            </label>
          </div>
          <div className="explore-cards">
            {filtered.map((activity) => (
              <ActivityCard
                key={activity.id}
                activity={activity}
                onClick={() => onSelect(activity)}
              />
            ))}
          </div>
          {filtered.length === 0 && (
            <div className="empty-state">
              <Compass size={27} />
              <strong>No plans found just yet</strong>
              <span>Try another search or category.</span>
            </div>
          )}
        </div>
        <div className="explore-map-panel">
          <div className="map-panel-heading">
            <div>
              <strong>Posted areas near {city}</strong>
              <span>
                <MapPin size={13} /> Approximate locations
              </span>
            </div>
          </div>
          <MapCanvas
            location={city || "Bengaluru"}
            activities={filtered.slice(0, 8)}
            onSelect={onSelect}
          />
          <div className="privacy-note">
            <ShieldCheck size={15} />
            <span>
              Map searches use approximate areas only. Private meeting details
              stay hidden until you're accepted.
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

function MyActivities({
  activities,
  onSelect,
  onCreate,
  onCancelActivity,
  onWithdrawRequest,
  requestRefreshVersion,
  user,
  accessToken,
  onSignIn,
}: {
  activities: Activity[];
  onSelect: (activity: Activity) => void;
  onCreate: () => void;
  onCancelActivity: (activityId: string) => Promise<void>;
  onWithdrawRequest: (requestId: string) => Promise<void>;
  requestRefreshVersion: number;
  user: ApiUser | null;
  accessToken: string | null;
  onSignIn: () => void;
}) {
  const [tab, setTab] = useState("Upcoming");
  const [requestsByActivity, setRequestsByActivity] = useState<
    Record<string, ApiJoinRequest[]>
  >({});
  const [requestError, setRequestError] = useState("");
  const [activityActionError, setActivityActionError] = useState("");
  const [activityActionBusy, setActivityActionBusy] = useState("");
  const createdActivitiesKey = activities
    .filter((activity) => activity.relationship === "CREATED")
    .map((activity) => `${activity.id}:${activity.state ?? ""}`)
    .join(",");
  useEffect(() => {
    if (!accessToken || !createdActivitiesKey) {
      setRequestsByActivity({});
      return;
    }
    let active = true;
    const ids = createdActivitiesKey
      .split(",")
      .map((item) => item.split(":")[0]!);
    void Promise.all(
      ids.map(async (activityId) => ({
        activityId,
        requests: (await api.activityRequests(accessToken, activityId))
          .requests,
      })),
    )
      .then((results) => {
        if (active)
          setRequestsByActivity(
            Object.fromEntries(
              results.map(({ activityId, requests }) => [activityId, requests]),
            ),
          );
      })
      .catch((error: unknown) => {
        if (active)
          setRequestError(
            error instanceof Error
              ? error.message
              : "Join requests could not be loaded.",
          );
      });
    return () => {
      active = false;
    };
  }, [accessToken, createdActivitiesKey, requestRefreshVersion]);

  async function performActivityAction(
    key: string,
    action: () => Promise<void>,
  ) {
    setActivityActionBusy(key);
    setActivityActionError("");
    try {
      await action();
    } catch (error) {
      setActivityActionError(
        error instanceof Error ? error.message : "The activity action failed.",
      );
    } finally {
      setActivityActionBusy("");
    }
  }
  const mine = activities.filter((activity) => activity.relationship);
  const visible = mine.filter((activity) =>
    tab === "Created by me"
      ? activity.relationship === "CREATED"
      : activity.relationship === "JOINED" ||
        activity.relationship === "REQUESTED",
  );
  return (
    <>
      <PageHeading
        eyebrow="YOUR PLANS, ALL IN ONE PLACE"
        title="My activities"
        description="Track activities you have requested to join, joined, or created."
        action={
          <button className="button button-primary" onClick={onCreate}>
            <Plus size={17} /> Create activity
          </button>
        }
      />
      <div className="tab-bar">
        {["Upcoming", "Created by me"].map((item) => (
          <button
            key={item}
            className={tab === item ? "selected" : ""}
            onClick={() => setTab(item)}
          >
            {item}
            <span>
              {item === "Upcoming"
                ? mine.filter((activity) => activity.relationship !== "CREATED")
                    .length
                : mine.filter((activity) => activity.relationship === "CREATED")
                    .length}
            </span>
          </button>
        ))}
      </div>
      <div className="my-activities-content">
        {requestError && (
          <p className="form-error" role="alert">
            {requestError}
          </p>
        )}
        {activityActionError && (
          <p className="form-error" role="alert">
            {activityActionError}
          </p>
        )}
        <h2 className="list-title">
          {tab} plans <span>{visible.length}</span>
        </h2>
        {visible.map((activity) => (
          <div className="activity-review-block" key={activity.id}>
            <div className="activity-list-header">
              <button
                className="activity-list-row"
                onClick={() => onSelect(activity)}
              >
                <div
                  className="list-thumb"
                  style={{
                    ...(activity.image
                      ? { backgroundImage: `url("${activity.image}")` }
                      : {}),
                  }}
                />
                <div className="activity-list-copy">
                  <strong>{activity.title}</strong>
                  <span>
                    {activity.startsAt} · {activity.neighborhood}
                  </span>
                  <small>
                    <Users size={13} /> {activity.participants}/
                    {activity.capacity} participants ·{" "}
                    {activity.price ? `₹${activity.price}` : "Free"}
                  </small>
                </div>
                <span
                  className={`status-pill ${activity.state === "HELD_VERIFICATION" ? "on-hold" : ""}`}
                >
                  <i />
                  {activity.state === "CANCELLED"
                    ? "Cancelled"
                    : activity.relationship === "CREATED"
                      ? activity.state === "HELD_VERIFICATION"
                        ? "On hold · verification"
                        : isPostedActivity(activity)
                          ? "Public"
                          : "Created"
                      : activity.relationship === "REQUESTED"
                        ? "Request pending"
                        : "Joined"}
                </span>
                <ArrowUpRight size={17} />
              </button>
              {activity.relationship === "CREATED" &&
                ["PUBLISHED", "ACTIVE", "FULL", "HELD_VERIFICATION"].includes(
                  activity.state ?? "",
                ) && (
                  <div className="activity-management-actions">
                    <button
                      className="activity-management-button activity-take-down-button"
                      aria-label={`Take down ${activity.title}`}
                      title="Take down activity"
                      disabled={activityActionBusy === activity.id}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Take down this activity? Joined participants will be notified, and pending requests will be closed.",
                          )
                        )
                          void performActivityAction(activity.id, () =>
                            onCancelActivity(activity.id),
                          );
                      }}
                    >
                      <EyeOff size={17} aria-hidden="true" />
                    </button>
                  </div>
                )}
              {activity.relationship === "REQUESTED" &&
                activity.pendingRequestId && (
                  <div className="activity-management-actions">
                    <button
                      className="activity-management-button"
                      disabled={
                        activityActionBusy === activity.pendingRequestId
                      }
                      onClick={() => {
                        if (
                          window.confirm(
                            "Withdraw your pending request to join this activity?",
                          )
                        )
                          void performActivityAction(
                            activity.pendingRequestId!,
                            () => onWithdrawRequest(activity.pendingRequestId!),
                          );
                      }}
                    >
                      {activityActionBusy === activity.pendingRequestId
                        ? "Withdrawing…"
                        : "Withdraw"}
                    </button>
                  </div>
                )}
            </div>
            {activity.relationship === "CREATED" &&
              (requestsByActivity[activity.id] ?? []).map((joinRequest) => (
                <div className="join-request-card" key={joinRequest.id}>
                  <div>
                    <strong>{joinRequest.user.fullName}</strong>
                    <span>
                      @{joinRequest.user.username} ·{" "}
                      {joinRequest.user.city ?? "Location not provided"} ·{" "}
                      {new Date(joinRequest.createdAt).toLocaleDateString()}
                    </span>
                    <p>{joinRequest.interestReason}</p>
                  </div>
                  <Link
                    className="button button-primary"
                    to={`/requests/${encodeURIComponent(activity.id)}`}
                  >
                    Review request
                  </Link>
                </div>
              ))}
          </div>
        ))}
        {visible.length === 0 && (
          <div className="empty-state">
            <CalendarDays size={27} />
            {!user ? (
              <>
                <strong>Sign in to view your activities</strong>
                <span>Activities you join or create will appear here.</span>
                <button className="button button-primary" onClick={onSignIn}>
                  Sign in
                </button>
              </>
            ) : (
              <>
                <strong>No {tab.toLowerCase()} plans</strong>
                <span>Activities you join or create will appear here.</span>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function RequestReviewPage({
  accessToken,
  user,
  onSignIn,
  onApproved,
}: {
  accessToken: string | null;
  user: ApiUser | null;
  onSignIn: () => void;
  onApproved: (conversationId: string) => void;
}) {
  const { activityId = "" } = useParams();
  const [reviewData, setReviewData] = useState<ApiActivityRequests | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [busyRequestId, setBusyRequestId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [viewingProfile, setViewingProfile] =
    useState<ProfilePreviewData | null>(null);

  useEffect(() => {
    if (!accessToken || !activityId) {
      setReviewData(null);
      return;
    }
    let active = true;
    setLoading(true);
    void api
      .activityRequests(accessToken, activityId)
      .then((data) => {
        if (active) {
          setReviewData(data);
          setError("");
        }
      })
      .catch((cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Join request details could not be loaded.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken, activityId]);

  async function decide(requestId: string, accept: boolean) {
    if (!accessToken) return;
    setBusyRequestId(requestId);
    setError("");
    setNotice("");
    try {
      if (accept) {
        const result = await api.acceptRequest(accessToken, requestId);
        onApproved(result.conversationId);
      } else {
        await api.rejectRequest(accessToken, requestId);
        setReviewData((current) =>
          current
            ? {
                ...current,
                requests: current.requests.filter(
                  (item) => item.id !== requestId,
                ),
              }
            : current,
        );
        setNotice("The request was declined. The requester has been notified.");
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The request could not be reviewed.",
      );
    } finally {
      setBusyRequestId("");
    }
  }

  if (!user || !accessToken) {
    return (
      <section className="request-review-page">
        <PageHeading
          eyebrow="ACTIVITY REQUEST"
          title="Review join request"
          description="Sign in as the activity host to review requester details."
        />
        <div className="empty-state">
          <strong>Host sign-in required</strong>
          <button className="button button-primary" onClick={onSignIn}>
            Sign in
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
    <section className="request-review-page">
      <PageHeading
        eyebrow="ACTIVITY REQUEST"
        title="Review join requests"
        description="Check each person's profile and activity details before deciding."
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="request-review-notice" role="status">
          {notice}
        </p>
      )}
      {reviewData && (
        <>
          <div className="request-activity-summary">
            <div>
              <span>{reviewData.activity.category?.name ?? "Activity"}</span>
              <h2>{reviewData.activity.title}</h2>
              <p>{reviewData.activity.description}</p>
            </div>
            <dl>
              <div>
                <dt>When</dt>
                <dd>
                  {new Date(reviewData.activity.startsAt).toLocaleString()}
                </dd>
              </div>
              <div>
                <dt>Where</dt>
                <dd>{reviewData.activity.approximateLocation}</dd>
              </div>
              <div>
                <dt>Price</dt>
                <dd>
                  {reviewData.activity.priceMinor === 0
                    ? "Free"
                    : new Intl.NumberFormat("en-IN", {
                        style: "currency",
                        currency: reviewData.activity.currency,
                      }).format(reviewData.activity.priceMinor / 100)}
                </dd>
              </div>
              <div>
                <dt>Capacity</dt>
                <dd>
                  {reviewData.activity.currentParticipants}/
                  {reviewData.activity.maximumParticipants} people
                </dd>
              </div>
            </dl>
          </div>
          <div className="request-review-heading">
            <h2>People requesting to join</h2>
            <span>{reviewData.requests.length} pending</span>
          </div>
          {loading ? (
            <p className="api-loading" role="status">
              Loading request details…
            </p>
          ) : reviewData.requests.length ? (
            <div className="request-review-list">
              {reviewData.requests.map((joinRequest) => {
                const profile = joinRequest.user.profile;
                const verification = joinRequest.user.identityVerification;
                const verified =
                  verification?.status === "VERIFIED" &&
                  verification.verifiedAt !== null &&
                  new Date(verification.verifiedAt) <= new Date() &&
                  (!verification.expiresAt ||
                    new Date(verification.expiresAt) > new Date());
                return (
                  <article className="request-profile" key={joinRequest.id}>
                    <header className="request-profile-heading">
                      <button
                        className="request-profile-trigger"
                        type="button"
                        onClick={() => setViewingProfile(joinRequest.user)}
                        aria-label={`View ${joinRequest.user.fullName}'s profile`}
                      >
                        <ProfileAvatar
                          name={joinRequest.user.fullName}
                          picture={profile?.profilePicture}
                        />
                        <span>
                          <strong>{joinRequest.user.fullName}</strong>
                          <small>
                            @{joinRequest.user.username} ·{" "}
                            {[joinRequest.user.city, joinRequest.user.country]
                              .filter(Boolean)
                              .join(", ") || "Location not provided"}
                          </small>
                        </span>
                      </button>
                      <span
                        className={`request-verification ${verified ? "verified" : ""}`}
                      >
                        {verified ? "Identity verified" : "Not verified"}
                      </span>
                    </header>
                    <div className="request-profile-details">
                      <div>
                        <strong>About</strong>
                        <p>{profile?.bio || "No bio added yet."}</p>
                      </div>
                      <div>
                        <strong>Interests</strong>
                        <p>{profile?.interests.join(", ") || "Not provided"}</p>
                      </div>
                      <div>
                        <strong>Experience</strong>
                        <p>
                          {profile?.completedActivityCount ?? 0} completed ·{" "}
                          {profile?.reliabilityScore ?? 0} reliability score
                        </p>
                      </div>
                      {profile?.skills.length ? (
                        <div>
                          <strong>Skills</strong>
                          <p>{profile.skills.join(", ")}</p>
                        </div>
                      ) : null}
                      {profile?.languages.length ? (
                        <div>
                          <strong>Languages</strong>
                          <p>{profile.languages.join(", ")}</p>
                        </div>
                      ) : null}
                    </div>
                    <div className="request-answers">
                      <div>
                        <strong>Why they want to join</strong>
                        <p>{joinRequest.interestReason}</p>
                      </div>
                      <div>
                        <strong>Why they are a good fit</strong>
                        <p>{joinRequest.suitability}</p>
                      </div>
                      {joinRequest.experience && (
                        <div>
                          <strong>Relevant experience</strong>
                          <p>{joinRequest.experience}</p>
                        </div>
                      )}
                      {joinRequest.note && (
                        <div>
                          <strong>Note</strong>
                          <p>{joinRequest.note}</p>
                        </div>
                      )}
                    </div>
                    <footer className="request-review-actions">
                      <span>
                        Requested{" "}
                        {new Date(joinRequest.createdAt).toLocaleString()}
                      </span>
                      <div>
                        <button
                          className="button button-outline"
                          disabled={busyRequestId === joinRequest.id}
                          onClick={() => void decide(joinRequest.id, false)}
                        >
                          Reject
                        </button>
                        <button
                          className="button button-primary"
                          disabled={busyRequestId === joinRequest.id}
                          onClick={() => void decide(joinRequest.id, true)}
                        >
                          {busyRequestId === joinRequest.id
                            ? "Saving…"
                            : "Accept"}
                        </button>
                      </div>
                    </footer>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty-state">
              <Users size={27} />
              <strong>No pending requests</strong>
              <span>New requests will appear here for your review.</span>
            </div>
          )}
        </>
      )}
      {!reviewData && loading && (
        <p className="api-loading" role="status">
          Loading activity request…
        </p>
      )}
    </section>
    {viewingProfile && (
      <ProfilePreviewDialog
        profile={viewingProfile}
        onClose={() => setViewingProfile(null)}
      />
    )}
    </>
  );
}

function ActivityDialog({
  activity,
  onClose,
  isAuthenticated,
  isIdentityVerified,
  onSignIn,
  onJoin,
  onCancelActivity,
  onReport,
  onBlock,
}: {
  activity: Activity;
  onClose: () => void;
  isAuthenticated: boolean;
  isIdentityVerified: boolean;
  onSignIn: () => void;
  onJoin: (
    activityId: string,
    reason: string,
    suitable: string,
  ) => Promise<void>;
  onCancelActivity: (activityId: string) => Promise<void>;
  onReport: (activityId: string, details: string) => Promise<void>;
  onBlock: (userId: string) => Promise<void>;
}) {
  const [requestOpen, setRequestOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [suitable, setSuitable] = useState("");
  const [sent, setSent] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportDetails, setReportDetails] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const spots = activity.capacity - activity.participants;
  const isOwnActivity = activity.relationship === "CREATED";
  const requestPending = activity.relationship === "REQUESTED";
  const isParticipant = activity.relationship === "JOINED";
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="activity-modal"
        role="dialog"
        aria-modal="true"
        aria-label={activity.title}
      >
        <button className="modal-close" onClick={onClose} aria-label="Close">
          <X size={19} />
        </button>
        <div
          className="detail-hero"
          style={{
            ...(activity.image
              ? {
                  backgroundImage: `linear-gradient(0deg,rgba(15,28,23,.55),transparent 75%),url("${activity.image}")`,
                }
              : {}),
          }}
        >
          <span className="detail-category">{activity.category}</span>
          <h2>{activity.title}</h2>
        </div>
        <div className="detail-content">
          <div className="detail-host">
            <span className="host-avatar host-avatar-large">
              {activity.hostInitials}
            </span>
            <div>
              <strong>
                {activity.host}{" "}
                {activity.verified && (
                  <BadgeCheck size={15} className="inline-verified" />
                )}
              </strong>
              <span>
                {activity.verified
                  ? "Identity verification recorded"
                  : "Identity verification not available"}
              </span>
            </div>
            <span className="verified-host">
              <ShieldCheck size={14} />{" "}
              {activity.verified ? "Verified" : "Unverified"}
            </span>
          </div>
          <div className="detail-facts">
            <div>
              <CalendarDays size={17} />
              <span>
                <b>{activity.startsAt}</b>
                <small>Start time</small>
              </span>
            </div>
            <div>
              <MapPin size={17} />
              <span>
                <b>{activity.neighborhood}</b>
                <small>Approximate meeting area</small>
              </span>
            </div>
            <div>
              <Users size={17} />
              <span>
                <b>
                  {activity.participants} of {activity.capacity} going
                </b>
                <small>{spots} spots remaining</small>
              </span>
            </div>
          </div>
          <div className="detail-section">
            <h3>About this activity</h3>
            <p>{activity.description}</p>
          </div>
          <div className="detail-note">
            <ShieldCheck size={17} />
            <span>
              <strong>Your exact meeting point stays private.</strong> It’s
              shared with confirmed participants closer to the activity.
            </span>
          </div>
          <div className="detail-price">
            <span>Contribution</span>
            <strong>
              {activity.price ? `₹${activity.price}` : "Free"}
              {activity.price > 0 && (
                <small> / person · payment provider unavailable</small>
              )}
            </strong>
          </div>
          {!requestOpen && (
            <button
              className="button button-primary detail-cta"
              disabled={
                spots <= 0 ||
                activity.state === "DRAFT" ||
                activity.state === "HELD_VERIFICATION" ||
                activity.state === "CANCELLED" ||
                isOwnActivity ||
                requestPending ||
                isParticipant ||
                (isAuthenticated && !isIdentityVerified)
              }
              onClick={() => {
                if (!isAuthenticated) {
                  onSignIn();
                  return;
                }
                if (!isIdentityVerified) {
                  setFormError(
                    "Complete identity verification before requesting to join an activity.",
                  );
                  return;
                }
                setRequestOpen(true);
              }}
            >
              {isOwnActivity
                ? "Your activity"
                : requestPending
                  ? "Request pending"
                  : isParticipant
                    ? "Already joined"
                    : activity.state === "DRAFT"
                      ? "Draft — not accepting participants"
                      : activity.state === "HELD_VERIFICATION"
                        ? "Held for identity verification"
                        : activity.state === "CANCELLED"
                          ? "Activity cancelled"
                          : spots <= 0
                            ? "Activity full"
                            : !isAuthenticated
                              ? "Sign in to request"
                              : !isIdentityVerified
                                ? "Verify identity to join"
                                : "Request to join"}
              <ArrowRight size={17} />
            </button>
          )}
          {!requestOpen &&
            isAuthenticated &&
            !isIdentityVerified &&
            !isOwnActivity && (
              <p className="form-error" role="alert">
                Complete identity verification before requesting to join an
                activity.
              </p>
            )}
          {!requestOpen &&
            isOwnActivity &&
            ["PUBLISHED", "ACTIVE", "FULL", "HELD_VERIFICATION"].includes(
              activity.state ?? "",
            ) && (
              <button
                className="button button-outline detail-cta"
                type="button"
                disabled={saving}
                onClick={async () => {
                  if (
                    !window.confirm(
                      "Take down this activity? Joined participants will be notified, and pending requests will be closed.",
                    )
                  )
                    return;
                  setSaving(true);
                  setFormError("");
                  try {
                    await onCancelActivity(activity.id);
                  } catch (error) {
                    setFormError(
                      error instanceof Error
                        ? error.message
                        : "The activity could not be taken down.",
                    );
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                {saving ? "Taking down…" : "Take down activity"}
              </button>
            )}
          {requestOpen && !sent && (
            <form
              className="join-form"
              onSubmit={async (e) => {
                e.preventDefault();
                setSaving(true);
                setFormError("");
                try {
                  await onJoin(activity.id, reason, suitable);
                  setSent(true);
                } catch (error) {
                  setFormError(
                    error instanceof Error
                      ? error.message
                      : "Your request could not be sent.",
                  );
                } finally {
                  setSaving(false);
                }
              }}
            >
              {formError && (
                <p className="form-error" role="alert">
                  {formError}
                </p>
              )}
              <h3>Introduce yourself</h3>
              <label>
                Why are you interested?
                <textarea
                  required
                  minLength={8}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="What sounds good about this plan?"
                />
              </label>
              <label>
                Why are you a good fit?
                <textarea
                  required
                  minLength={8}
                  value={suitable}
                  onChange={(e) => setSuitable(e.target.value)}
                  placeholder="Share relevant experience, skills or what you can bring."
                />
              </label>
              <label className="rules-check">
                <input type="checkbox" required /> I agree to follow the
                activity rules and community guidelines.
              </label>
              <button
                className="button button-primary detail-cta"
                disabled={saving}
              >
                {saving ? "Sending…" : "Send request"} <ArrowRight size={16} />
              </button>
            </form>
          )}
          {sent && (
            <div className="request-sent">
              <CheckCheck size={20} />
              <span>
                <strong>Request sent</strong>
                <small>The host will let you know when they respond.</small>
              </span>
            </div>
          )}
          {isAuthenticated && !isOwnActivity && (
            <div className="activity-safety-actions">
              {!reportOpen ? (
                <button
                  className="text-link"
                  onClick={() => setReportOpen(true)}
                >
                  <Flag size={14} /> Report this activity
                </button>
              ) : (
                <form
                  className="join-form"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    setSaving(true);
                    setFormError("");
                    try {
                      await onReport(activity.id, reportDetails);
                      setReportOpen(false);
                      setReportDetails("");
                    } catch (error) {
                      setFormError(
                        error instanceof Error
                          ? error.message
                          : "Report could not be sent.",
                      );
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  <label>
                    Tell our safety team what happened
                    <textarea
                      required
                      minLength={8}
                      maxLength={2000}
                      value={reportDetails}
                      onChange={(event) => setReportDetails(event.target.value)}
                    />
                  </label>
                  {formError && (
                    <p className="form-error" role="alert">
                      {formError}
                    </p>
                  )}
                  <button className="button button-primary" disabled={saving}>
                    {saving ? "Submitting…" : "Submit report"}
                  </button>
                </form>
              )}
              {activity.hostUserId && (
                <button
                  className="text-link"
                  onClick={async () => {
                    if (
                      !window.confirm(
                        `Block ${activity.host}? You will no longer be able to request their activities.`,
                      )
                    )
                      return;
                    try {
                      await onBlock(activity.hostUserId!);
                      onClose();
                    } catch (error) {
                      setFormError(
                        error instanceof Error
                          ? error.message
                          : "Account could not be blocked.",
                      );
                    }
                  }}
                >
                  <ShieldAlert size={14} /> Block host
                </button>
              )}
              {formError && !reportOpen && (
                <p className="form-error" role="alert">
                  {formError}
                </p>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function CreateActivityModal({
  open,
  onClose,
  onCreate,
  accountAuthenticated,
  identityVerified,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (input: ActivityCreateInput) => Promise<void>;
  accountAuthenticated: boolean;
  identityVerified: boolean;
}) {
  const [step, setStep] = useState(1);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Outdoors");
  const [description, setDescription] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [locationResults, setLocationResults] = useState<ApiLocationResult[]>(
    [],
  );
  const [locationSearching, setLocationSearching] = useState(false);
  const [locationSearchComplete, setLocationSearchComplete] = useState(false);
  const [locationSearchError, setLocationSearchError] = useState("");
  const [selectedLocation, setSelectedLocation] =
    useState<ApiLocationResult | null>(null);
  const locationSearchSequence = useRef(0);
  const [date, setDate] = useState("");
  const [capacity, setCapacity] = useState("6");
  const [free, setFree] = useState(true);
  const [price, setPrice] = useState("");
  const [requirements, setRequirements] = useState("");
  const [safety, setSafety] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const activityStartTime = date ? new Date(date).getTime() : Number.NaN;
  const isActivityDetailsValid =
    title.trim().length >= 5 &&
    description.trim().length >= 20 &&
    Number.isFinite(activityStartTime) &&
    activityStartTime > Date.now();
  const steps = [
    "Activity",
    "Details",
    "Location",
    "Participants",
    "Requirements",
    "Payment",
    "Safety",
    "Preview",
  ];
  async function searchPlaces() {
    const query = neighborhood.trim();
    if (query.length < 2) {
      setLocationResults([]);
      setLocationSearching(false);
      setLocationSearchComplete(false);
      setLocationSearchError("Enter at least two characters to search.");
      return;
    }
    const sequence = ++locationSearchSequence.current;
    setLocationResults([]);
    setLocationSearching(true);
    setLocationSearchComplete(false);
    setLocationSearchError("");
    try {
      const { results } = await api.searchLocations(query);
      if (sequence === locationSearchSequence.current) {
        setLocationResults(results);
        setLocationSearchComplete(true);
      }
    } catch (error) {
      if (sequence === locationSearchSequence.current) {
        setLocationResults([]);
        setLocationSearchComplete(true);
        setLocationSearchError(
          error instanceof Error
            ? error.message
            : "Places could not be searched.",
        );
      }
    } finally {
      if (sequence === locationSearchSequence.current)
        setLocationSearching(false);
    }
  }

  function hasInvalidPaidPrice() {
    const amount = Number(price);
    return (
      price.trim() === "" ||
      !Number.isFinite(amount) ||
      amount < 0.01 ||
      amount > 1_000_000 ||
      Math.round(amount * 100) !== amount * 100
    );
  }
  function next() {
    setFormError("");
    setStep((s) => Math.min(8, s + 1));
  }

  function updatePaymentType(value: string) {
    const isFree = value === "free";
    setFree(isFree);
    if (isFree) setPrice("");
    setFormError("");
  }

  function selectLocation(result: ApiLocationResult) {
    locationSearchSequence.current += 1;
    setNeighborhood(result.label);
    setSelectedLocation(result);
    setLocationResults([]);
    setLocationSearchComplete(false);
    setLocationSearchError("");
  }

  async function publish() {
    if (!free) {
      setFormError(
        "Paid activities cannot be published until a real payment provider is configured. Choose Free to join to publish this activity.",
      );
      return;
    }
    setSaving(true);
    setFormError("");
    const categories: Record<string, string> = {
      Outdoors: "Hangout/Leisure Activity",
      Creative: "Photography/Creative Activity",
      Sports: "Sports/Recreation",
      Food: "Food/Dining",
      Learning: "Learning/Skill Sharing",
      Community: "Volunteer/Community Activity",
    };
    try {
      await onCreate({
        category: categories[category] ?? "Other Lawful Activity",
        title: title.trim(),
        description: description.trim(),
        startsAt: new Date(date).toISOString(),
        flexibleTiming: false,
        approximateLocation: neighborhood.trim(),
        ...(selectedLocation
          ? {
              approximateLatitude: selectedLocation.latitude,
              approximateLongitude: selectedLocation.longitude,
            }
          : {}),
        minimumParticipants: 1,
        maximumParticipants: Number(capacity),
        priceMinor: free ? 0 : Math.round(Number(price) * 100),
        currency: "INR",
        requirements: requirements.trim()
          ? { activityNotes: requirements.trim() }
          : {},
        safetyRequirements: {
          verifiedParticipantsOnly: safety,
          publicMeetingPlace: true,
        },
      });
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Activity could not be published.",
      );
    } finally {
      setSaving(false);
    }
  }
  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="create-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Create an activity"
      >
        <div className="create-head">
          <div>
            <div className="eyebrow">MAKE A PLAN</div>
            <h2>Create an activity</h2>
          </div>
          <button
            className="modal-close inline-close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={19} />
          </button>
        </div>
        <div className="wizard-progress">
          <div className="wizard-steps">
            {steps.map((label, index) => (
              <div
                className={`wizard-step ${step === index + 1 ? "current" : ""} ${step > index + 1 ? "complete" : ""}`}
                key={label}
              >
                <span>
                  {step > index + 1 ? <Check size={13} /> : index + 1}
                </span>
                <small>{label}</small>
              </div>
            ))}
          </div>
          <div className="progress-track">
            <i
              style={{ width: `${((step - 1) / (steps.length - 1)) * 100}%` }}
            />
          </div>
        </div>
        <div className="wizard-body">
          {step === 1 && (
            <div className="wizard-field">
              <h3>What kind of activity are you planning?</h3>
              <p>
                Choose a category that helps the right people find your plan.
              </p>
              <div className="category-options">
                {[
                  ["Outdoors", "Fresh air & nature"],
                  ["Creative", "Make something together"],
                  ["Sports", "Move at your own pace"],
                  ["Food", "Share a table"],
                  ["Learning", "Learn a new skill"],
                  ["Community", "Give back locally"],
                ].map(([name, sub]) => (
                  <button
                    key={name}
                    className={`category-option ${category === name ? "picked" : ""}`}
                    onClick={() => setCategory(name)}
                  >
                    <span className="category-option-icon">
                      <Sparkles size={17} />
                    </span>
                    <span>
                      <strong>{name}</strong>
                      <small>{sub}</small>
                    </span>
                    {category === name && <Check size={16} />}
                  </button>
                ))}
              </div>
            </div>
          )}
          {step === 2 && (
            <div className="wizard-field">
              <h3>Give your activity a little shape</h3>
              <p>
                Be clear and welcoming. A few specifics help people know if it’s
                for them.
              </p>
              <label>
                Activity title
                <input
                  required
                  maxLength={80}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Saturday morning sketch walk"
                />
              </label>
              <label>
                What will you do?
                <textarea
                  required
                  minLength={20}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share what to expect, who it's for, and what to bring."
                />
                {description.trim().length < 20 && (
                  <span className="field-hint">
                    Add {20 - description.trim().length} more character
                    {20 - description.trim().length === 1 ? "" : "s"} so
                    participants know what to expect (20 minimum).
                  </span>
                )}
              </label>
              <label>
                Date & time
                <input
                  type="datetime-local"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
                {date &&
                  (!Number.isFinite(activityStartTime) ||
                    activityStartTime <= Date.now()) && (
                    <span className="field-hint field-error">
                      Choose a date and time in the future.
                    </span>
                  )}
              </label>
            </div>
          )}
          {step === 3 && (
            <div className="wizard-field">
              <h3>Where should everyone meet?</h3>
              <p>
                We show only an approximate area publicly. Your exact meeting
                point stays private until participants are confirmed.
              </p>
              <div className="location-search-controls">
                <label>
                  Neighborhood or public venue
                  <input
                    value={neighborhood}
                    onChange={(e) => {
                      locationSearchSequence.current += 1;
                      setNeighborhood(e.target.value);
                      setSelectedLocation(null);
                      setLocationResults([]);
                      setLocationSearching(false);
                      setLocationSearchComplete(false);
                      setLocationSearchError("");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void searchPlaces();
                      }
                    }}
                    placeholder="e.g. Cubbon Park, Bengaluru"
                  />
                </label>
                <button
                  type="button"
                  className="button button-outline location-search-button"
                  onClick={() => void searchPlaces()}
                  disabled={locationSearching || neighborhood.trim().length < 2}
                >
                  <Search size={15} />
                  {locationSearching ? "Searching…" : "Search places"}
                </button>
              </div>
              <LocateMeControl
                onLocation={(result) =>
                  selectLocation({
                    name: result.city,
                    label: result.label,
                    city: result.city,
                    country: result.country,
                    latitude: result.latitude,
                    longitude: result.longitude,
                    type: "locality",
                  })
                }
              />
              <div className="location-search-meta" aria-live="polite">
                Search places via{" "}
                <a
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noreferrer"
                >
                  OpenStreetMap contributors
                </a>
                ; search text is sent to them.
                {locationSearching && " Searching places…"}
              </div>
              {locationSearchComplete &&
                !locationSearchError &&
                locationResults.length === 0 &&
                neighborhood.trim().length >= 2 &&
                selectedLocation?.label !== neighborhood.trim() && (
                  <p className="field-hint" role="status">
                    No matching places found. Try a broader neighborhood or
                    landmark.
                  </p>
                )}
              {locationSearchError && (
                <p className="field-hint field-error" role="alert">
                  {locationSearchError}
                </p>
              )}
              {locationResults.length > 0 && (
                <div
                  className="location-search-results"
                  role="region"
                  aria-label="Matching places"
                >
                  {locationResults.map((result) => (
                    <button
                      type="button"
                      key={`${result.latitude}-${result.longitude}-${result.name}`}
                      onClick={() => selectLocation(result)}
                    >
                      <MapPin size={16} />
                      <span>
                        <strong>{result.name}</strong>
                        <small>{result.label}</small>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {selectedLocation && (
                <div className="location-map-preview">
                  <iframe
                    title={`Map preview for ${selectedLocation.label}`}
                    src={`https://maps.google.com/maps?q=${selectedLocation.latitude},${selectedLocation.longitude}&z=12&output=embed`}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${selectedLocation.latitude}&mlon=${selectedLocation.longitude}#map=12/${selectedLocation.latitude}/${selectedLocation.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View selected area on OpenStreetMap
                  </a>
                </div>
              )}
              <div className="location-preview">
                <MapPin size={19} />
                <div>
                  <strong>Approximate area shown to the community</strong>
                  <span>
                    Precise meeting details are shared with accepted
                    participants only.
                  </span>
                </div>
                <ShieldCheck size={18} />
              </div>
            </div>
          )}
          {step === 4 && (
            <div className="wizard-field">
              <h3>Make room for your people</h3>
              <p>
                Set a comfortable group size. Review requests before confirming
                participants.
              </p>
              <label>
                Maximum participants
                <input
                  type="number"
                  min="2"
                  max="50"
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                />
              </label>
              <div className="toggle-row">
                <span>
                  <strong>Review join requests</strong>
                  <small>Choose who joins your activity</small>
                </span>
                <input
                  type="checkbox"
                  defaultChecked
                  aria-label="Review join requests"
                />
              </div>
            </div>
          )}
          {step === 5 && (
            <div className="wizard-field">
              <h3>Who will feel at home here?</h3>
              <p>
                Set relevant, lawful requirements. Don’t include requirements
                based on protected characteristics.
              </p>
              <label>
                Skills, languages, or experience
                <textarea
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  placeholder="e.g. Comfortable cycling on city roads; English or Kannada welcome"
                />
              </label>
              <div className="location-preview">
                <Users size={18} />
                <div>
                  <strong>Keep requirements activity-related</strong>
                  <span>
                    Accessibility needs and equipment details are welcome.
                    Protected-characteristic screening is not.
                  </span>
                </div>
              </div>
            </div>
          )}
          {step === 6 && (
            <div className="wizard-field">
              <h3>Set the contribution</h3>
              <p>
                Any required payment is handled securely through the platform,
                not person-to-person.
              </p>
              <label>
                Payment type
                <select
                  value={free ? "free" : "paid"}
                  onChange={(e) => updatePaymentType(e.target.value)}
                >
                  <option value="free">Free to join</option>
                  <option value="paid">Paid per participant</option>
                </select>
              </label>
              {!free && (
                <label>
                  Amount per participant (₹)
                  <input
                    type="number"
                    min="0.01"
                    max="1000000"
                    step="0.01"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="e.g. 250"
                  />
                  <small className="field-hint">
                    Enter an amount between ₹0.01 and ₹10,00,000 per
                    participant.
                  </small>
                  {hasInvalidPaidPrice() && (
                    <small className="field-hint field-error">
                      Enter a valid amount with up to two decimal places.
                    </small>
                  )}
                </label>
              )}
              <div className="policy-reminder">
                <CreditCard size={17} />
                <span>
                  {free
                    ? "No payment will be collected from participants."
                    : "Paid pricing can be entered, but publishing is disabled until a real payment provider is configured."}
                </span>
              </div>
            </div>
          )}
          {step === 7 && (
            <div className="wizard-field">
              <h3>Help everyone feel comfortable</h3>
              <p>
                Small safety choices make a meaningful difference for the whole
                group.
              </p>
              <div className="safety-option">
                <span className="safety-option-icon">
                  <ShieldCheck size={19} />
                </span>
                <span>
                  <strong>Verified participants only</strong>
                  <small>
                    Only participants with required identity checks may join.
                  </small>
                </span>
                <input
                  type="checkbox"
                  checked={safety}
                  onChange={(e) => setSafety(e.target.checked)}
                />
              </div>
              <div className="safety-option">
                <span className="safety-option-icon">
                  <Users size={19} />
                </span>
                <span>
                  <strong>Meet in a public place</strong>
                  <small>
                    Choose a welcoming and easy-to-find public location.
                  </small>
                </span>
                <input type="checkbox" defaultChecked />
              </div>
              <div className="policy-reminder">
                <ShieldAlert size={17} />
                <span>
                  Activities must be lawful, consensual, and safe. No sexual
                  services, illegal activity, harassment, or activities
                  involving minors.
                </span>
              </div>
            </div>
          )}
          {step === 8 && (
            <div className="wizard-field">
              <div className="preview-flag">
                <Check size={14} /> ACTIVITY POSTING PREVIEW
              </div>
              <h3>Your activity is ready to review</h3>
              <p>
                Review the details before submitting. Verified accounts publish
                immediately; other activities stay private until verification is
                approved.
              </p>
              <div className="preview-card">
                <span className="preview-category">{category}</span>
                <strong>{title || "Your activity title"}</strong>
                <span>
                  <CalendarDays size={14} />
                  {date
                    ? new Date(date).toLocaleString()
                    : "Date to be confirmed"}
                </span>
                <span>
                  <MapPin size={14} />
                  {neighborhood || "Approximate area not set"}
                </span>
                <span>
                  <Users size={14} />
                  Up to {capacity} people ·{" "}
                  {free
                    ? "Free"
                    : `₹${price || "0"} per person · paid publishing unavailable`}
                </span>
                <p>
                  {description ||
                    "Add a description to help participants know what to expect."}
                </p>
              </div>
              <div
                className={`policy-reminder ${identityVerified ? "verification-ready" : "verification-hold"}`}
                role="status"
              >
                <ShieldCheck size={17} />
                <span>
                  {identityVerified
                    ? "Your verified account can publish this activity for the community."
                    : accountAuthenticated
                      ? "Your account is not verified yet. Submitting this activity will place it on hold; it will not be visible publicly until an administrator approves your identity verification."
                      : "Sign in and complete identity verification to publish immediately. An activity submitted before approval will be held privately until verification is approved."}
                </span>
                {!identityVerified && (
                  <Link to="/profile" className="button button-outline">
                    Verify account
                  </Link>
                )}
              </div>
              {!free && (
                <div className="policy-reminder">
                  <CreditCard size={17} />
                  <span>
                    This activity is set to paid. Publishing is disabled until a
                    real payment provider is configured.
                  </span>
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() => updatePaymentType("free")}
                  >
                    Switch to Free
                  </button>
                </div>
              )}
              <div className="policy-reminder">
                <ShieldCheck size={17} />
                <span>
                  Only the approximate neighborhood is sent to the API. Exact
                  meeting details are not collected by this form.
                </span>
              </div>
            </div>
          )}
        </div>
        <div className="wizard-footer">
          <button
            className="button button-ghost"
            onClick={() => (step > 1 ? setStep((s) => s - 1) : onClose())}
          >
            {step > 1 ? (
              <>
                <ArrowLeft size={15} /> Back
              </>
            ) : (
              "Cancel"
            )}
          </button>
          <div>
            {step < 8 ? (
              <button
                className="button button-primary"
                disabled={
                  (step === 2 && !isActivityDetailsValid) ||
                  (step === 3 && neighborhood.trim().length < 2) ||
                  (step === 4 &&
                    (!Number.isInteger(Number(capacity)) ||
                      Number(capacity) < 2 ||
                      Number(capacity) > 50)) ||
                  (step === 6 && !free && hasInvalidPaidPrice()) ||
                  saving
                }
                onClick={next}
              >
                Continue <ArrowRight size={16} />
              </button>
            ) : (
              <button
                className="button button-primary"
                onClick={() => void publish()}
                disabled={saving || !free}
              >
                {saving
                  ? "Submitting…"
                  : free
                    ? identityVerified
                      ? "Publish activity"
                      : "Submit activity"
                    : "Paid publishing unavailable"}{" "}
                {!saving && free && <Check size={16} />}
              </button>
            )}
          </div>
          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

function MessagesPage({
  accessToken,
  user,
  onSignIn,
}: {
  accessToken: string | null;
  user: ApiUser | null;
  onSignIn: () => void;
}) {
  const [searchParams] = useSearchParams();
  const requestedConversationId = searchParams.get("conversationId") ?? "";
  const [conversations, setConversations] = useState<ApiConversation[]>([]);
  const [selectedId, setSelectedId] = useState(requestedConversationId);
  const [messages, setMessages] = useState<ApiMessage[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewingProfile, setViewingProfile] =
    useState<ProfilePreviewData | null>(null);
  useEffect(() => {
    if (!accessToken) {
      setConversations([]);
      setSelectedId("");
      setMessages([]);
      return;
    }
    const token = accessToken;
    let active = true;
    async function loadConversations() {
      try {
        const { conversations: current } = await api.conversations(token);
        if (!active) return;
        setConversations(current);
        setError("");
        setSelectedId((selected) =>
          current.some(
            (conversation) => conversation.id === requestedConversationId,
          )
            ? requestedConversationId
            : current.some((conversation) => conversation.id === selected)
              ? selected
              : (current[0]?.id ?? ""),
        );
      } catch (cause) {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Conversations could not be loaded.",
          );
      }
    }
    void loadConversations();
    const timer = window.setInterval(() => void loadConversations(), 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [accessToken, requestedConversationId]);
  useEffect(() => {
    if (!accessToken || !selectedId) {
      setMessages([]);
      return;
    }
    const token = accessToken;
    const conversationId = selectedId;
    let active = true;
    async function loadMessages() {
      try {
        const { messages: current } = await api.messages(token, conversationId);
        if (active) setMessages(current);
      } catch (cause) {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Messages could not be loaded.",
          );
      }
    }
    void loadMessages();
    const timer = window.setInterval(() => void loadMessages(), 8_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [accessToken, selectedId]);
  const selected = conversations.find(
    (conversation) => conversation.id === selectedId,
  );
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessToken || !selectedId || !text.trim()) return;
    setBusy(true);
    setError("");
    try {
      const { message } = await api.sendMessage(
        accessToken,
        selectedId,
        text.trim(),
      );
      setMessages((current) => [...current, message]);
      setConversations((current) =>
        current.map((conversation) =>
          conversation.id === selectedId
            ? {
                ...conversation,
                lastMessage: {
                  body: message.body,
                  createdAt: message.createdAt,
                },
              }
            : conversation,
        ),
      );
      setText("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The message could not be sent.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading
        eyebrow="ACTIVITY CONVERSATIONS"
        title="Messages"
        description="Private chat is available to accepted activity participants."
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!user ? (
        <div className="empty-state">
          <MessageCircle size={27} />
          <strong>Sign in to view your conversations</strong>
          <button className="button button-primary" onClick={onSignIn}>
            Sign in
          </button>
        </div>
      ) : conversations.length === 0 ? (
        <div className="empty-state">
          <MessageCircle size={27} />
          <strong>No conversations yet</strong>
          <span>
            A private activity conversation starts when a host accepts a
            request.
          </span>
        </div>
      ) : (
        <div className="messages-shell">
          <div className="conversation-list">
            {conversations.map((conversation) => (
              <button
                className={`conversation-item ${conversation.id === selectedId ? "active" : ""}`}
                key={conversation.id}
                onClick={() => setSelectedId(conversation.id)}
              >
                <span className="conversation-avatar">
                  {initials(conversation.activity.title)}
                </span>
                <span className="conversation-copy">
                  <strong>{conversation.activity.title}</strong>
                  <small>
                    {conversation.lastMessage?.body ?? "No messages yet"}
                  </small>
                </span>
              </button>
            ))}
            <div className="messages-privacy">
              <ShieldCheck size={15} />
              Only accepted participants can access an activity conversation.
            </div>
          </div>
          <div className="chat-panel">
            {selected && (
              <>
                <div className="chat-header">
                  <span className="conversation-avatar">
                    {initials(selected.activity.title)}
                  </span>
                  <div>
                    <strong>{selected.activity.title}</strong>
                    <span>
                      {selected.participants.length} matched participants ·
                      Activity chat
                    </span>
                  </div>
                </div>
                <div className="chat-event">
                  <CalendarDays size={16} />
                  <span>
                    <strong>{selected.activity.title}</strong>
                    <small>
                      {new Date(selected.activity.startsAt).toLocaleString()} ·{" "}
                      {selected.activity.approximateLocation}
                    </small>
                  </span>
                </div>
                <div
                  className="chat-member-list"
                  aria-label="Activity participants"
                >
                  {selected.participants.map((participant) => (
                    <button
                      className="chat-member chat-member-button"
                      key={participant.userId}
                      type="button"
                      onClick={() =>
                        setViewingProfile({
                          id: participant.userId,
                          fullName: participant.fullName,
                          username: participant.username,
                          city: participant.city,
                          country: participant.country,
                          profile: participant.profile,
                        })
                      }
                      aria-label={`View ${participant.fullName}'s profile`}
                    >
                      <ProfileAvatar
                        name={participant.fullName}
                        picture={participant.profile?.profilePicture}
                        className="avatar-small"
                      />
                      <div>
                        <strong>
                          {participant.fullName}
                          {participant.userId === user.id ? " (you)" : ""}
                        </strong>
                        <span>
                          @{participant.username}
                          {participant.city
                            ? ` · ${participant.city}${participant.country ? `, ${participant.country}` : ""}`
                            : ""}
                        </span>
                        {participant.profile?.bio && (
                          <small>{participant.profile.bio}</small>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
                <div className="chat-messages">
                  {messages.map((message) => {
                    const outgoing = message.senderId === user.id;
                    const sender = selected.participants.find(
                      (participant) =>
                        participant.userId === message.senderId,
                    );
                    return (
                      <div
                        className={`message-row ${outgoing ? "outgoing-row" : ""}`}
                        key={message.id}
                      >
                        <div
                          className={
                            outgoing ? "outgoing-message" : "incoming-message"
                          }
                        >
                          {!outgoing &&
                            (sender ? (
                              <button
                                className="message-author profile-message-link"
                                type="button"
                                onClick={() =>
                                  setViewingProfile({
                                    id: sender.userId,
                                    fullName: sender.fullName,
                                    username: sender.username,
                                    city: sender.city,
                                    country: sender.country,
                                    profile: sender.profile,
                                  })
                                }
                              >
                                {message.senderUsername}
                              </button>
                            ) : (
                              <span className="message-author">
                                {message.senderUsername}
                              </span>
                            ))}
                          <p>{message.body}</p>
                          <small>
                            {new Date(message.createdAt).toLocaleTimeString()}
                          </small>
                        </div>
                      </div>
                    );
                  })}
                  {messages.length === 0 && (
                    <p className="notification-empty">
                      Start the activity conversation.
                    </p>
                  )}
                </div>
                <form
                  className="chat-composer"
                  onSubmit={(event) => void send(event)}
                >
                  <input
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    placeholder="Message the group..."
                    maxLength={2000}
                    aria-label="Message"
                  />
                  <button
                    className="send-button"
                    aria-label="Send message"
                    disabled={busy || !text.trim()}
                  >
                    <ArrowUpRight size={17} />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
      {viewingProfile && (
        <ProfilePreviewDialog
          profile={viewingProfile}
          onClose={() => setViewingProfile(null)}
        />
      )}
    </>
  );
}

function SafetyPage({
  activities,
  isAuthenticated,
  accessToken,
  onSignIn,
  onReport,
}: {
  activities: Activity[];
  isAuthenticated: boolean;
  accessToken: string | null;
  onSignIn: () => void;
  onReport: (activityId: string, details: string) => Promise<void>;
}) {
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactBusy, setContactBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportActivityId, setReportActivityId] = useState("");
  const [reportDetails, setReportDetails] = useState("");
  const [safetyError, setSafetyError] = useState("");
  const [safetyNotice, setSafetyNotice] = useState("");
  useEffect(() => {
    if (!accessToken) {
      setContactName("");
      setContactPhone("");
      return;
    }
    let active = true;
    void api
      .emergencyContact(accessToken)
      .then(({ contact }) => {
        if (active && contact) {
          setContactName(contact.name);
          setContactPhone(contact.phone);
        }
      })
      .catch((cause: unknown) => {
        if (active)
          setSafetyError(
            cause instanceof Error
              ? cause.message
              : "Emergency contact could not be loaded.",
          );
      });
    return () => {
      active = false;
    };
  }, [accessToken]);
  async function saveContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessToken) {
      onSignIn();
      return;
    }
    setContactBusy(true);
    setSafetyError("");
    setSafetyNotice("");
    try {
      await api.saveEmergencyContact(accessToken, contactName, contactPhone);
      setSafetyNotice("Emergency contact saved in encrypted form.");
    } catch (cause) {
      setSafetyError(
        cause instanceof Error
          ? cause.message
          : "Emergency contact could not be saved.",
      );
    } finally {
      setContactBusy(false);
    }
  }
  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAuthenticated) {
      onSignIn();
      return;
    }
    try {
      await onReport(reportActivityId, reportDetails);
      setReportOpen(false);
      setReportDetails("");
      setSafetyNotice("Your report was recorded for review.");
    } catch (cause) {
      setSafetyError(
        cause instanceof Error
          ? cause.message
          : "Report could not be submitted.",
      );
    }
  }
  return (
    <>
      <PageHeading
        eyebrow="HERE WHEN YOU NEED US"
        title="Safety center"
        description="Your wellbeing comes first, before, during, and after every activity."
      />
      {safetyError && (
        <p className="form-error" role="alert">
          {safetyError}
        </p>
      )}
      {safetyNotice && (
        <p className="api-info-message" role="status">
          {safetyNotice}
        </p>
      )}
      <div className="safety-status-card">
        <div className="safety-status-icon">
          <ShieldCheck size={25} />
        </div>
        <div>
          <div className="eyebrow">DEVELOPMENT DEMO STATUS</div>
          <h2>Mock verification only</h2>
          <p>No real identity or liveness checks are performed in this demo.</p>
        </div>
      </div>
      <div className="safety-grid">
        <div className="safety-resource-card">
          <span className="resource-icon">
            <Shield size={19} />
          </span>
          <h3>Before you meet</h3>
          <p>
            Meet in a public place, tell someone you trust about your plan, and
            keep your own way home.
          </p>
          <Link className="text-link" to="/policies/community-safety">
            Read the safety guide <ArrowRight size={15} />
          </Link>
        </div>
        <div className="safety-resource-card">
          <span className="resource-icon">
            <Flag size={19} />
          </span>
          <h3>Report a concern</h3>
          <p>
            Flag an activity that does not feel right. Reports are stored for
            review; live moderation operations are not configured.
          </p>
          <button
            className="text-link"
            onClick={() => setReportOpen((open) => !open)}
          >
            Make a report <ArrowRight size={15} />
          </button>
          {reportOpen && (
            <form
              className="safety-inline-form"
              onSubmit={(event) => void submitReport(event)}
            >
              <label>
                Activity
                <select
                  required
                  value={reportActivityId}
                  onChange={(event) => setReportActivityId(event.target.value)}
                >
                  <option value="">Select an activity</option>
                  {activities.map((activity) => (
                    <option key={activity.id} value={activity.id}>
                      {activity.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Details (optional)
                <textarea
                  maxLength={2000}
                  value={reportDetails}
                  onChange={(event) => setReportDetails(event.target.value)}
                />
              </label>
              <button
                className="button button-primary"
                disabled={!isAuthenticated || !activities.length}
              >
                Submit report
              </button>
              {!isAuthenticated && (
                <button type="button" className="text-link" onClick={onSignIn}>
                  Sign in to report
                </button>
              )}
            </form>
          )}
        </div>
        <div className="safety-resource-card">
          <span className="resource-icon">
            <Users size={19} />
          </span>
          <h3>Trusted contact</h3>
          <p>
            Save an encrypted emergency contact for your own reference. Contact
            details are not sent or shared automatically.
          </p>
          <form
            className="safety-inline-form"
            onSubmit={(event) => void saveContact(event)}
          >
            <label>
              Contact name
              <input
                required
                minLength={2}
                maxLength={100}
                value={contactName}
                onChange={(event) => setContactName(event.target.value)}
                disabled={!isAuthenticated}
              />
            </label>
            <label>
              Phone
              <input
                required
                type="tel"
                minLength={7}
                maxLength={30}
                value={contactPhone}
                onChange={(event) => setContactPhone(event.target.value)}
                disabled={!isAuthenticated}
              />
            </label>
            <button
              className="button button-outline"
              disabled={contactBusy}
              type={isAuthenticated ? "submit" : "button"}
              onClick={!isAuthenticated ? onSignIn : undefined}
            >
              {contactBusy
                ? "Saving…"
                : isAuthenticated
                  ? "Save contact"
                  : "Sign in"}
            </button>
          </form>
        </div>
      </div>
      <div className="emergency-strip">
        <span className="emergency-icon">
          <ShieldAlert size={20} />
        </span>
        <div>
          <strong>In immediate danger?</strong>
          <span>
            Contact local emergency services directly. Anvesha is not an
            emergency service.
          </span>
        </div>
        <a className="button button-outline" href="tel:112">
          Call emergency services (112)
        </a>
      </div>
      <div className="policy-links">
        <Link to="/policies/activity">Activity Policy</Link>
        <Link to="/policies/community-safety">Community Safety Policy</Link>
        <span>Every report is confidential.</span>
      </div>
    </>
  );
}

function PolicyPage({ kind }: { kind: "activity" | "community" }) {
  const activityPolicy = kind === "activity";
  return (
    <>
      <PageHeading
        eyebrow="ANVESHA COMMUNITY STANDARD"
        title={activityPolicy ? "Activity policy" : "Community safety policy"}
        description="These demo policies explain the safety standards expected for every Anvesha activity."
      />
      <div className="policy-document">
        {activityPolicy ? (
          <>
            <section>
              <h2>Activities must be lawful, consensual, and safe.</h2>
              <p>
                Every listing must describe a genuine, lawful activity that
                participants can freely choose to join or leave. Hosts must
                accurately describe what will happen, the participant limit,
                costs, accessibility considerations, and any material safety
                requirements.
              </p>
            </section>
            <section>
              <h3>Prohibited listings</h3>
              <ul>
                <li>
                  Sexual services, escorting, prostitution, or sexual
                  solicitation.
                </li>
                <li>
                  Illegal activity, controlled substances, weapons, or dangerous
                  challenges.
                </li>
                <li>
                  Harassment, threats, exploitation, trafficking, or activities
                  involving minors.
                </li>
                <li>
                  Attempts to bypass identity checks, platform payments, or
                  required safety steps.
                </li>
              </ul>
            </section>
            <section>
              <h3>Location and payment</h3>
              <p>
                Public maps use approximate areas. Hosts must not publish a
                private home address or another person’s precise location. Where
                a listing requires payment, participants pay through the
                platform’s configured payment provider; asking participants to
                pay off-platform is not allowed.
              </p>
            </section>
          </>
        ) : (
          <>
            <section>
              <h2>Respect people’s boundaries and privacy.</h2>
              <p>
                Participation is voluntary. Ask before sharing someone’s
                information or image, keep communication activity-related,
                respect a “no,” and do not pressure anyone to meet or continue
                an activity.
              </p>
            </section>
            <section>
              <h3>Verification and in-person safety</h3>
              <ul>
                <li>
                  Complete the required account and activity verification before
                  taking part in a real-world activity.
                </li>
                <li>
                  Follow the activity’s public meeting, check-in, and
                  proximity-safety requirements.
                </li>
                <li>
                  Never share identity documents, private phone numbers, or
                  exact location details in public activity content.
                </li>
                <li>
                  Contact local emergency services directly if anyone is in
                  immediate danger; Anvesha is not an emergency service.
                </li>
              </ul>
            </section>
            <section>
              <h3>Reporting and enforcement</h3>
              <p>
                Report a user, activity, message, or review that appears unsafe.
                You can block an account to limit contact. Reports may be
                reviewed by moderators; serious or repeated violations can lead
                to content removal or account suspension. Do not use reports to
                retaliate against another member.
              </p>
            </section>
          </>
        )}
        <Link className="button button-outline" to="/safety">
          <ArrowLeft size={15} /> Back to Safety Center
        </Link>
      </div>
    </>
  );
}

function ProfilePage({
  user,
  accessToken,
  onSave,
  onSignIn,
  onSubmitVerification,
  isAdmin,
}: {
  user: ApiUser | null;
  accessToken: string | null;
  onSave: (input: {
    fullName: string;
    city: string;
    country: string;
    bio: string;
    interests: string[];
    profilePicture: string | null;
  }) => Promise<void>;
  onSignIn: () => void;
  onSubmitVerification: (
    governmentProof: File,
    selfie: File,
  ) => Promise<{ status: string; submitted: boolean; notice: string }>;
  isAdmin: boolean;
}) {
  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [city, setCity] = useState(user?.city ?? "");
  const [country, setCountry] = useState(user?.country ?? "");
  const [bio, setBio] = useState(user?.profile?.bio ?? "");
  const [interests, setInterests] = useState(
    user?.profile?.interests.join(", ") ?? "",
  );
  const [profilePicture, setProfilePicture] = useState(
    user?.profile?.profilePicture ?? null,
  );
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<VerificationStatus | null>(
    null,
  );
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [verificationError, setVerificationError] = useState("");
  const [governmentProof, setGovernmentProof] = useState<File | null>(null);
  const [selfie, setSelfie] = useState<File | null>(null);
  const [governmentPreview, setGovernmentPreview] = useState("");
  const [selfiePreview, setSelfiePreview] = useState("");
  useEffect(() => {
    if (!governmentProof) {
      setGovernmentPreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(governmentProof);
    setGovernmentPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [governmentProof]);
  useEffect(() => {
    if (!selfie) {
      setSelfiePreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(selfie);
    setSelfiePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [selfie]);
  useEffect(() => {
    setFullName(user?.fullName ?? "");
    setCity(user?.city ?? "");
    setCountry(user?.country ?? "");
    setBio(user?.profile?.bio ?? "");
    setInterests(user?.profile?.interests.join(", ") ?? "");
    setProfilePicture(user?.profile?.profilePicture ?? null);
  }, [user]);
  useEffect(() => {
    if (!accessToken || isAdmin) {
      setVerification(null);
      return;
    }
    let active = true;
    void api
      .verificationStatus(accessToken)
      .then(({ verification: current }) => {
        if (active) setVerification(current);
      })
      .catch((cause: unknown) => {
        if (active)
          setVerificationError(
            cause instanceof Error
              ? cause.message
              : "Verification status could not be loaded.",
          );
      });
    return () => {
      active = false;
    };
  }, [accessToken, isAdmin]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSave({
        fullName,
        city,
        country,
        bio,
        interests: interests
          .split(",")
          .map((interest) => interest.trim())
          .filter(Boolean),
        profilePicture,
      });
      setEditing(false);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Profile could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function submitDocuments() {
    if (!accessToken) {
      onSignIn();
      return;
    }
    if (!governmentProof || !selfie) {
      setVerificationError(
        "Choose both a government proof image and a selfie.",
      );
      return;
    }
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (
      [governmentProof, selfie].some(
        (file) =>
          !allowedTypes.includes(file.type) || file.size > 3 * 1024 * 1024,
      )
    ) {
      setVerificationError(
        "Both files must be JPEG, PNG, or WebP images no larger than 3 MB each.",
      );
      return;
    }
    setVerificationBusy(true);
    setVerificationError("");
    try {
      await onSubmitVerification(governmentProof, selfie);
      const { verification: current } =
        await api.verificationStatus(accessToken);
      setVerification(current);
      setGovernmentProof(null);
      setSelfie(null);
    } catch (cause) {
      setVerificationError(
        cause instanceof Error
          ? cause.message
          : "Documents could not be submitted.",
      );
    } finally {
      setVerificationBusy(false);
    }
  }
  const approved =
    verification?.status === "VERIFIED" ||
    user?.status === "IDENTITY_VERIFIED" ||
    user?.status === "ACTIVE";
  const pending =
    verification?.status === "PENDING" ||
    user?.status === "IDENTITY_VERIFICATION_PENDING";
  return (
    <>
      <PageHeading
        eyebrow="ACCOUNT"
        title="Your profile"
        description="Account details returned by the Anvesha API."
      />
      {user ? (
        <div className="profile-layout">
          <form
            className="profile-edit-form"
            onSubmit={(event) => void submit(event)}
          >
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <label>
              Full name
              <input
                required
                minLength={2}
                maxLength={100}
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                disabled={!editing}
              />
            </label>
            <label>
              City
              <input
                required
                minLength={2}
                maxLength={100}
                value={city ?? ""}
                onChange={(event) => setCity(event.target.value)}
                disabled={!editing}
              />
            </label>
            <label>
              Country
              <input
                required
                minLength={2}
                maxLength={80}
                value={country ?? ""}
                onChange={(event) => setCountry(event.target.value)}
                disabled={!editing}
              />
            </label>
            {editing && !isAdmin && (
              <LocateMeControl
                onLocation={(result) => {
                  setCity(result.city);
                  setCountry(result.country);
                }}
              />
            )}
            <label>
              About you
              <textarea
                maxLength={500}
                value={bio}
                onChange={(event) => setBio(event.target.value)}
                disabled={!editing}
              />
            </label>
            <label>
              Interests (comma separated)
              <input
                maxLength={800}
                value={interests}
                onChange={(event) => setInterests(event.target.value)}
                disabled={!editing}
              />
            </label>
            <div className="profile-picture-editor">
              <span>Profile picture</span>
              <div className="profile-picture-preview-wrap">
                <ProfileAvatar
                  name={fullName}
                  picture={profilePicture}
                  className="profile-picture-edit-preview"
                />
                {editing && profilePicture && (
                  <button
                    className="text-link"
                    type="button"
                    onClick={() => setProfilePicture(null)}
                  >
                    Remove picture
                  </button>
                )}
              </div>
              {editing && (
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  aria-label="Upload profile picture"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    if (
                      !["image/jpeg", "image/png", "image/webp"].includes(
                        file.type,
                      ) ||
                      file.size > 300 * 1024
                    ) {
                      setError(
                        "Choose a JPEG, PNG, or WebP profile picture no larger than 300 KB.",
                      );
                      event.target.value = "";
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === "string") {
                        setProfilePicture(reader.result);
                        setError("");
                      }
                    };
                    reader.onerror = () =>
                      setError("The profile picture could not be read.");
                    reader.readAsDataURL(file);
                  }}
                />
              )}
              <small>JPEG, PNG, or WebP, up to 300 KB.</small>
            </div>
            <div className="profile-edit-actions">
              {editing ? (
                <>
                  <button
                    className="button button-outline"
                    type="button"
                    onClick={() => {
                      setProfilePicture(
                        user.profile?.profilePicture ?? null,
                      );
                      setEditing(false);
                    }}
                  >
                    Cancel
                  </button>
                  <button className="button button-primary" disabled={busy}>
                    {busy ? "Saving…" : "Save profile"}
                  </button>
                </>
              ) : (
                <button
                  className="button button-primary"
                  type="button"
                  disabled={!accessToken}
                  onClick={() => {
                    if (!accessToken) onSignIn();
                    else setEditing(true);
                  }}
                >
                  Edit profile
                </button>
              )}
            </div>
          </form>
          {isAdmin ? null : approved ? (
            <aside
              className="profile-verified-card"
              aria-label="Verified account"
            >
              <BadgeCheck size={21} />
              <div>
                <strong>Identity verified</strong>
                <span>Your account is verified.</span>
              </div>
            </aside>
          ) : (
            <section
              className="profile-verification-panel"
              aria-labelledby="profile-verification-title"
            >
              <div className="verification-upload-heading">
                <div>
                  <h2 id="profile-verification-title">Identity verification</h2>
                  <p>
                    {pending
                      ? "Your documents are with an administrator for review. We’ll notify you when a decision is made."
                      : verification?.status === "FAILED"
                        ? "Your last submission was not approved. Review the feedback and submit both images again."
                        : "Submit one government proof image and a selfie. Both images are encrypted and visible only to administrators during review."}
                  </p>
                </div>
                <span
                  className={`verification-status ${pending ? "pending" : verification?.status === "FAILED" ? "rejected" : "not-submitted"}`}
                >
                  {pending
                    ? "Under review"
                    : verification?.status === "FAILED"
                      ? "Action required"
                      : verification?.status === "IN_PROGRESS"
                        ? "Incomplete"
                        : "Not submitted"}
                </span>
              </div>
              {verificationError && (
                <p className="form-error" role="alert">
                  {verificationError}
                </p>
              )}
              {verification?.status === "FAILED" &&
                verification.reviewReason && (
                  <p className="verification-review-reason">
                    Reviewer feedback: {verification.reviewReason}
                  </p>
                )}
              {!pending && (
                <>
                  <div className="verification-upload-grid">
                    <label>
                      Government proof image
                      {governmentPreview && (
                        <img
                          className="verification-image-preview"
                          src={governmentPreview}
                          alt="Preview of the selected government proof image"
                        />
                      )}
                      <input
                        key={`proof-${verification?.status ?? "none"}`}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) =>
                          setGovernmentProof(event.target.files?.[0] ?? null)
                        }
                      />
                      <small>
                        A clear image of a government-issued identity document.
                      </small>
                    </label>
                    <label>
                      Selfie photo
                      {selfiePreview && (
                        <img
                          className="verification-image-preview"
                          src={selfiePreview}
                          alt="Preview of the selected selfie"
                        />
                      )}
                      <input
                        key={`selfie-${verification?.status ?? "none"}`}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) =>
                          setSelfie(event.target.files?.[0] ?? null)
                        }
                      />
                      <small>
                        A recent, well-lit photo of your face, without filters.
                      </small>
                    </label>
                  </div>
                  <button
                    className="button button-primary"
                    type="button"
                    disabled={!accessToken || verificationBusy}
                    onClick={() => void submitDocuments()}
                  >
                    {verificationBusy
                      ? "Uploading securely…"
                      : "Submit for review"}
                  </button>
                </>
              )}
            </section>
          )}
        </div>
      ) : (
        <div className="empty-state">
          <Users size={27} />
          <strong>Sign in to view your account</strong>
          <span>Your profile details are only available to you.</span>
          <button className="button button-primary" onClick={onSignIn}>
            Sign in
          </button>
        </div>
      )}
    </>
  );
}

function NeighborhoodDialog({
  user,
  onClose,
  onSave,
}: {
  user: ApiUser;
  onClose: () => void;
  onSave: (city: string, country: string) => Promise<void>;
}) {
  const [locationQuery, setLocationQuery] = useState(user.city ?? "");
  const [locationResults, setLocationResults] = useState<ApiLocationResult[]>(
    [],
  );
  const [locationSearching, setLocationSearching] = useState(false);
  const [locationSearchComplete, setLocationSearchComplete] = useState(false);
  const [locationSearchError, setLocationSearchError] = useState("");
  const [selectedLocation, setSelectedLocation] =
    useState<ApiLocationResult | null>(null);
  const locationSearchSequence = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function searchPlaces() {
    const query = locationQuery.trim();
    if (query.length < 2) {
      setLocationResults([]);
      setLocationSearching(false);
      setLocationSearchComplete(false);
      setLocationSearchError("Enter at least two characters to search.");
      return;
    }
    const sequence = ++locationSearchSequence.current;
    setLocationResults([]);
    setLocationSearching(true);
    setLocationSearchComplete(false);
    setLocationSearchError("");
    try {
      const { results } = await api.searchLocations(query);
      if (sequence === locationSearchSequence.current) {
        setLocationResults(results);
        setLocationSearchComplete(true);
      }
    } catch (cause) {
      if (sequence === locationSearchSequence.current) {
        setLocationResults([]);
        setLocationSearchComplete(true);
        setLocationSearchError(
          cause instanceof Error
            ? cause.message
            : "Places could not be searched.",
        );
      }
    } finally {
      if (sequence === locationSearchSequence.current)
        setLocationSearching(false);
    }
  }

  function selectLocation(result: ApiLocationResult) {
    locationSearchSequence.current += 1;
    setLocationQuery(result.label);
    setSelectedLocation(result);
    setLocationResults([]);
    setLocationSearching(false);
    setLocationSearchComplete(false);
    setLocationSearchError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedLocation) {
      setError("Search for your location and choose a matching result.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSave(selectedLocation.city, selectedLocation.country);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Your neighborhood could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        className="neighborhood-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="neighborhood-title"
      >
        <div className="create-head">
          <div>
            <div className="eyebrow">YOUR NEIGHBORHOOD</div>
            <h2 id="neighborhood-title">Set your location</h2>
          </div>
          <button
            className="modal-close inline-close"
            onClick={onClose}
            aria-label="Close"
            disabled={busy}
          >
            <X size={19} />
          </button>
        </div>
        <form
          className="neighborhood-form"
          onSubmit={(event) => void submit(event)}
        >
          <p>
            Search for your city or neighborhood and choose a matching result.
            This location personalizes nearby activity suggestions; your exact
            location is not requested.
          </p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="location-search-controls">
            <label>
              City or neighborhood
              <input
                required
                minLength={2}
                maxLength={100}
                autoFocus
                value={locationQuery}
                onChange={(event) => {
                  locationSearchSequence.current += 1;
                  setLocationQuery(event.target.value);
                  setSelectedLocation(null);
                  setLocationResults([]);
                  setLocationSearching(false);
                  setLocationSearchComplete(false);
                  setLocationSearchError("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void searchPlaces();
                  }
                }}
                placeholder="e.g. Indiranagar, Bengaluru"
              />
            </label>
            <button
              type="button"
              className="button button-outline location-search-button"
              onClick={() => void searchPlaces()}
              disabled={locationSearching || locationQuery.trim().length < 2}
            >
              <Search size={15} />
              {locationSearching ? "Searching…" : "Search places"}
            </button>
          </div>
          <div className="location-search-meta" aria-live="polite">
            Search places via{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              OpenStreetMap contributors
            </a>
            ; search text is sent to them.
            {locationSearching && " Searching places…"}
          </div>
          {locationSearchComplete &&
            !locationSearchError &&
            locationResults.length === 0 && (
              <p className="field-hint" role="status">
                No matching places found. Try a broader neighborhood or
                landmark.
              </p>
            )}
          {locationSearchError && (
            <p className="field-hint field-error" role="alert">
              {locationSearchError}
            </p>
          )}
          {locationResults.length > 0 && (
            <div
              className="location-search-results"
              role="region"
              aria-label="Matching places"
            >
              {locationResults.map((result) => (
                <button
                  type="button"
                  key={`${result.latitude}-${result.longitude}-${result.name}`}
                  onClick={() => selectLocation(result)}
                  disabled={!result.country}
                  title={
                    result.country
                      ? undefined
                      : "This result does not include a country."
                  }
                >
                  <MapPin size={16} />
                  <span>
                    <strong>{result.name}</strong>
                    <small>{result.label}</small>
                  </span>
                </button>
              ))}
            </div>
          )}
          {selectedLocation && (
            <div className="location-preview" role="status">
              <MapPin size={19} />
              <div>
                <strong>Selected location</strong>
                <span>
                  {selectedLocation.city}, {selectedLocation.country}
                </span>
              </div>
              <Check size={18} />
            </div>
          )}
          <LocateMeControl
            onLocation={(result) => {
              selectLocation({
                name: result.city,
                label: result.label,
                city: result.city,
                country: result.country,
                latitude: result.latitude,
                longitude: result.longitude,
                type: "locality",
              });
            }}
          />
          <button
            className="button button-primary"
            disabled={busy || !selectedLocation}
          >
            {busy ? "Saving…" : "Save neighborhood"}
          </button>
        </form>
      </section>
    </div>
  );
}

function LocateMeControl({
  onLocation,
}: {
  onLocation: (location: {
    city: string;
    country: string;
    label: string;
    latitude: number;
    longitude: number;
  }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function locate() {
    if (!navigator.geolocation) {
      setError("Location is not available in this browser. Enter it manually.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const position = await new Promise<GeolocationPosition>(
        (resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false,
            timeout: 10_000,
            maximumAge: 60_000,
          }),
      );
      onLocation(
        await api.reverseLocation(
          position.coords.latitude,
          position.coords.longitude,
        ),
      );
    } catch (cause) {
      setError(
        typeof GeolocationPositionError !== "undefined" &&
          cause instanceof GeolocationPositionError
          ? cause.code === GeolocationPositionError.PERMISSION_DENIED
            ? "Allow location access in your browser or enter the area manually."
            : "Your location could not be determined. Try again or enter it manually."
          : cause instanceof Error
            ? cause.message
            : "Your approximate area could not be determined.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="locate-me-control">
      <button
        className="button button-outline locate-me-button"
        type="button"
        disabled={busy}
        onClick={() => void locate()}
      >
        <LocateFixed size={15} />
        {busy ? "Locating…" : "Locate me"}
      </button>
      <span className="locate-me-note">
        Uses your permission to find your approximate city and country.
      </span>
      {error && (
        <span className="field-hint field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

function WalletPage({
  isAuthenticated,
  onSignIn,
}: {
  isAuthenticated: boolean;
  onSignIn: () => void;
}) {
  const [form, setForm] = useState({
    upiId: "",
    accountHolderName: "",
    bankName: "",
    accountNumber: "",
    ifscCode: "",
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    const raw = window.localStorage.getItem("anvesha-payout-account");
    if (!raw) return;
    try {
      setForm(JSON.parse(raw) as typeof form);
    } catch {
      // Ignore malformed local storage values and keep the form blank.
    }
  }, [isAuthenticated]);

  function updateField(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setSaved(false);
  }

  function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    window.localStorage.setItem("anvesha-payout-account", JSON.stringify(form));
    setSaved(true);
  }

  const hasAnyDetails = Object.values(form).some(
    (value) => value.trim().length > 0,
  );

  if (!isAuthenticated) {
    return (
      <>
        <PageHeading
          eyebrow="RECEIVE PAYMENTS"
          title="Wallet & payouts"
          description="Sign in to securely view and manage payout preferences."
        />
        <div className="empty-state payment-signin">
          <CreditCard size={27} />
          <strong>Sign in to access Payments</strong>
          <span>Your payout details are only available to your account.</span>
          <button className="button button-primary" onClick={onSignIn}>
            Sign in
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeading
        eyebrow="RECEIVE PAYMENTS"
        title="Wallet & payouts"
        description="Add your payout account so funds can be sent to you once a payment provider is enabled."
      />
      <div className="provider-notice" role="note">
        This demo stores payout preferences locally in the browser until a real
        payment provider is configured. No live transaction is processed here.
      </div>

      <form className="wallet-payout-form" onSubmit={saveDetails}>
        <div className="wallet-payout-grid">
          <label>
            UPI ID
            <input
              type="text"
              value={form.upiId}
              onChange={(event) => updateField("upiId", event.target.value)}
              placeholder="name@upi"
            />
          </label>
          <label>
            Account holder name
            <input
              type="text"
              value={form.accountHolderName}
              onChange={(event) =>
                updateField("accountHolderName", event.target.value)
              }
              placeholder="Full name as per bank record"
            />
          </label>
          <label>
            Bank name
            <input
              type="text"
              value={form.bankName}
              onChange={(event) => updateField("bankName", event.target.value)}
              placeholder="Example: HDFC Bank"
            />
          </label>
          <label>
            Account number
            <input
              type="text"
              inputMode="numeric"
              value={form.accountNumber}
              onChange={(event) =>
                updateField("accountNumber", event.target.value)
              }
              placeholder="Enter bank account number"
            />
          </label>
          <label>
            IFSC code
            <input
              type="text"
              value={form.ifscCode}
              onChange={(event) => updateField("ifscCode", event.target.value)}
              placeholder="HDFC0001234"
            />
          </label>
        </div>

        <div className="wallet-payout-actions">
          <button className="button button-primary" type="submit">
            Save payout details
          </button>
          {saved && <span className="wallet-payout-saved">Saved</span>}
        </div>
      </form>

      {hasAnyDetails && (
        <div className="wallet-payout-summary" role="status">
          <strong>Payout details configured</strong>
          <ul>
            {form.upiId && <li>UPI ID: {form.upiId}</li>}
            {form.accountHolderName && (
              <li>Account holder: {form.accountHolderName}</li>
            )}
            {form.bankName && <li>Bank: {form.bankName}</li>}
            {form.accountNumber && (
              <li>Account number: {form.accountNumber}</li>
            )}
            {form.ifscCode && <li>IFSC: {form.ifscCode}</li>}
          </ul>
        </div>
      )}
    </>
  );
}

function TermsPage() {
  return (
    <>
      <PageHeading
        eyebrow="ANVESHA COMMUNITY"
        title="Terms & conditions"
        description="The ground rules for using Anvesha to discover and host local activities."
      />
      <article className="policy-document terms-document">
        <p>
          <strong>Last updated: 6 October 2026.</strong> By creating an account
          or using Anvesha, you agree to these terms and our community safety
          guidance. If you do not agree, do not use the service.
        </p>
        <h2>1. The service</h2>
        <p>
          Anvesha helps adults discover, publish, and coordinate lawful,
          in-person community activities. Hosts are responsible for their
          listings and arrangements; Anvesha does not organize, supervise, or
          guarantee any activity or participant.
        </p>
        <h2>2. Accounts and identity verification</h2>
        <p>
          Keep your sign-in details secure, provide accurate profile
          information, and use only an account you are authorized to control.
          Identity verification is optional unless a specific feature says
          otherwise. Verification is not a background check, a guarantee of
          safety, or an endorsement of a person.
        </p>
        <h2>3. Hosting and participating</h2>
        <ul>
          <li>
            Publish accurate details, capacity, timing, location, and price.
          </li>
          <li>
            Attend only activities you can lawfully and safely participate in.
          </li>
          <li>
            Respect consent, privacy, boundaries, and the host's stated rules.
          </li>
          <li>
            Arrange your own travel and take reasonable personal-safety steps.
          </li>
        </ul>
        <h2>4. Prohibited conduct</h2>
        <p>
          Do not use Anvesha for illegal, deceptive, threatening,
          discriminatory, harassing, exploitative, or unsafe conduct. Do not
          post content that infringes another person's rights, expose another
          person's private information, evade moderation, or misuse identity
          documents.
        </p>
        <h2>5. Reports and moderation</h2>
        <p>
          Use the Safety Center to report suspected violations. Anvesha may
          review reports, remove or archive listings, restrict accounts, or
          refer credible emergencies to appropriate authorities. We may take
          action where reasonably necessary to protect users or comply with law.
        </p>
        <h2>6. Payments and cancellations</h2>
        <p>
          Payment and payout features are not enabled in this demo. A price or
          payout preference shown in the interface is not proof that a payment
          was collected or will be sent. If payment services are enabled later,
          additional provider terms may apply.
        </p>
        <h2>7. Privacy and service availability</h2>
        <p>
          Use of personal information is described in the privacy information
          provided with the service. We use reasonable safeguards but cannot
          promise uninterrupted access or that every user-submitted statement is
          accurate.
        </p>
        <h2>8. Changes and contact</h2>
        <p>
          We may update these terms as the service changes. Continued use after
          an update takes effect means you accept the revised terms. For help,
          use the <Link to="/contact">Contact us</Link> page.
        </p>
      </article>
    </>
  );
}

function ContactPage() {
  return (
    <>
      <PageHeading
        eyebrow="WE'RE HERE TO HELP"
        title="Contact us"
        description="Questions about your account, an activity, or community safety? Get in touch."
      />
      <section className="contact-card">
        <div>
          <span className="contact-label">Email</span>
          <a href="mailto:support@anvesha.example">support@anvesha.example</a>
          <p>For account, activity, and general support questions.</p>
        </div>
        <div>
          <span className="contact-label">Phone</span>
          <a href="tel:+18005550148">+1 (800) 555-0148</a>
          <p>Illustrative demo contact number; not a staffed emergency line.</p>
        </div>
        <div>
          <span className="contact-label">Registered office</span>
          <address>
            Anvesha Community Technologies Pvt. Ltd.
            <br />
            12 Green Park Road, Bengaluru, Karnataka 560001, India
          </address>
          <p>Illustrative demo office address.</p>
        </div>
        <div className="contact-messages">
          <span className="contact-label">Messages</span>
          <p>
            Your activity message threads are listed together in Messages. Only
            accepted activity participants can view their conversation.
          </p>
          <Link className="button button-outline" to="/messages">
            View message threads
          </Link>
        </div>
      </section>
    </>
  );
}

export default App;
