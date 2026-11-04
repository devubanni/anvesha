import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, Eye, ShieldCheck, ShieldX, X } from "lucide-react";
import {
  api,
  type AdminActivity,
  type AdminMetrics,
  type AdminPayment,
  type AdminReport,
  type AdminUser,
  type AdminVerification,
  type ApiUser,
} from "./api";

type AdminTab =
  | "Overview"
  | "Users"
  | "Activities"
  | "Reports"
  | "Payments"
  | "Verifications";
const tabs: AdminTab[] = [
  "Overview",
  "Users",
  "Activities",
  "Reports",
  "Payments",
  "Verifications",
];
const reportStatuses: AdminReport["status"][] = [
  "OPEN",
  "UNDER_REVIEW",
  "RESOLVED",
  "DISMISSED",
];

export function AdminPage({
  user,
  token,
  onSignIn,
}: {
  user: ApiUser | null;
  token: string | null;
  onSignIn: () => void;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [viewingUser, setViewingUser] = useState<AdminUser | null>(null);
  const [activities, setActivities] = useState<AdminActivity[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [verifications, setVerifications] = useState<AdminVerification[]>([]);
  const [reviewingVerification, setReviewingVerification] =
    useState<AdminVerification | null>(null);
  const [reviewDocuments, setReviewDocuments] = useState<{
    governmentProof: string;
    selfie: string;
  } | null>(null);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [tab, setTab] = useState<AdminTab>(() =>
    tabs.find((item) => item === searchParams.get("tab")) ?? "Overview",
  );
  const [page, setPage] = useState(1);
  const [totals, setTotals] = useState({
    Overview: 0,
    Users: 0,
    Activities: 0,
    Reports: 0,
    Payments: 0,
    Verifications: 0,
  });
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState("");

  async function reload() {
    if (!token || user?.role !== "ADMIN") return;
    setLoading(true);
    try {
      const [
        metricData,
        userData,
        activityData,
        reportData,
        paymentData,
        verificationData,
      ] = await Promise.all([
          api.adminMetrics(token),
          api.adminUsers(token, page),
          api.adminActivities(token, page),
          api.adminReports(token, page),
          api.adminPayments(token, page),
          api.adminVerifications(token),
        ]);
      setMetrics(metricData.metrics);
      setUsers(userData.items);
      setActivities(activityData.items);
      setReports(reportData.items);
      setPayments(paymentData.items);
      setVerifications(verificationData.items);
      setTotals({
        Overview: 0,
        Users: userData.total,
        Activities: activityData.total,
        Reports: reportData.total,
        Payments: paymentData.total,
        Verifications: verificationData.total,
      });
      setError("");
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Administrator data could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
  }, [token, user?.role, page]);

  useEffect(() => {
    setTab(tabs.find((item) => item === searchParams.get("tab")) ?? "Overview");
    setPage(1);
  }, [searchParams]);

  async function runAction(id: string, action: () => Promise<unknown>) {
    if (!token || reason.trim().length < 5) {
      setError("Enter an administrative reason of at least 5 characters.");
      return;
    }
    setBusyId(id);
    setError("");
    try {
      await action();
      await reload();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "The administrative action failed.",
      );
    } finally {
      setBusyId("");
    }
  }

  async function exportReport(
    dataset: "users" | "activities" | "reports" | "payments",
  ) {
    if (!token) return;
    setError("");
    try {
      const blob = await api.downloadAdminReport(token, dataset);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `anvesha-${dataset}-report.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "The report could not be downloaded.",
      );
    }
  }

  async function openVerificationReview(item: AdminVerification) {
    if (!token) return;
    setViewingUser(null);
    setReviewingVerification(item);
    setReviewDocuments(null);
    setDocumentsLoading(true);
    setError("");
    try {
      const [proofBlob, selfieBlob] = await Promise.all([
        api.adminVerificationDocument(token, item.userId, "government-proof"),
        api.adminVerificationDocument(token, item.userId, "selfie"),
      ]);
      setReviewDocuments({
        governmentProof: URL.createObjectURL(proofBlob),
        selfie: URL.createObjectURL(selfieBlob),
      });
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Verification images could not be loaded.",
      );
    } finally {
      setDocumentsLoading(false);
    }
  }

  function closeVerificationReview() {
    if (reviewDocuments) {
      URL.revokeObjectURL(reviewDocuments.governmentProof);
      URL.revokeObjectURL(reviewDocuments.selfie);
    }
    setReviewDocuments(null);
    setReviewingVerification(null);
  }

  async function decideVerification(decision: "APPROVE" | "REJECT") {
    if (!token || !reviewingVerification) return;
    if (reason.trim().length < 5) {
      setReviewError("Enter a review reason of at least 5 characters.");
      return;
    }
    setReviewBusy(true);
    setReviewError("");
    try {
      await api.adminReviewVerification(
        token,
        reviewingVerification.userId,
        decision,
        reason.trim(),
      );
      closeVerificationReview();
      setReason("");
      await reload();
    } catch (reviewError) {
      setReviewError(
        reviewError instanceof Error
          ? reviewError.message
          : "The verification decision could not be saved.",
      );
    } finally {
      setReviewBusy(false);
    }
  }

  const currentTotal = totals[tab];
  const lastPage = Math.max(1, Math.ceil(currentTotal / 100));

  if (!user || !token) {
    return (
      <section className="admin-page">
        <div className="admin-access-card">
          <h1>Administrator console</h1>
          <p>Sign in with an administrator account to manage platform data.</p>
          <button className="admin-primary-button" onClick={onSignIn}>
            Sign in
          </button>
        </div>
      </section>
    );
  }

  if (user.role !== "ADMIN") {
    return (
      <section className="admin-page">
        <div className="admin-access-card">
          <h1>Administrator console</h1>
          <p>This account does not have administrator access.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="admin-page">
      <header className="admin-header">
        <div>
          <span className="admin-eyebrow">PLATFORM MANAGEMENT</span>
          <h1>Administrator console</h1>
          <p>Full platform access enabled for this admin account. Review records, manage activity, and export all platform data.</p>
        </div>
        <button
          className="admin-secondary-button"
          onClick={() => void reload()}
          disabled={loading}
        >
          {loading ? "Refreshing…" : "Refresh data"}
        </button>
      </header>
      {error && (
        <div className="admin-error" role="alert">
          {error}
        </div>
      )}
      <div className="admin-metrics">
        {(
          [
            ["Users", metrics?.totalUsers, "Users"],
            ["Activities", metrics?.totalActivities, "Activities"],
            ["Published / active", metrics?.activeActivities, "Activities"],
            ["Pending requests", metrics?.pendingRequests, "Activities"],
            ["Open reports", metrics?.reports, "Reports"],
            [
              "Pending verification",
              metrics?.pendingVerification,
              "Verifications",
            ],
            ["Payment records", metrics?.paymentRecords, "Payments"],
            ["Open disputes", metrics?.disputes, "Payments"],
          ] as const
        ).map(([label, value, targetTab]) => (
          <button
            className="admin-metric"
            key={label}
            onClick={() => {
              setTab(targetTab);
              setPage(1);
              setSearchParams({ tab: targetTab });
            }}
            aria-label={`Open ${targetTab}: ${label}`}
          >
            <span>{label}</span>
            <strong>{value ?? "—"}</strong>
          </button>
        ))}
      </div>
      <div className="admin-toolbar">
        <div className="admin-tabs" role="tablist" aria-label="Admin data">
          {tabs.map((item) => (
            <button
              key={item}
              className={tab === item ? "selected" : ""}
              role="tab"
              aria-selected={tab === item}
              onClick={() => {
                setTab(item);
                setPage(1);
                setSearchParams(item === "Overview" ? {} : { tab: item });
              }}
            >
              {item}
            </button>
          ))}
        </div>
        {tab !== "Overview" && (
          <label className="admin-reason">
            Action reason
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              minLength={5}
              maxLength={500}
              placeholder="Required before moderation actions"
            />
          </label>
        )}
        {tab !== "Verifications" && tab !== "Overview" && (
          <button
            className="admin-secondary-button"
            onClick={() =>
              void exportReport(
                tab.toLowerCase() as
                  "users" | "activities" | "reports" | "payments",
              )
            }
          >
            Export {tab.toLowerCase()} CSV
          </button>
        )}
      </div>
      {tab === "Overview" && (
        <div className="admin-overview-actions">
          {(
            [
              ["Users", "Review account profiles and take account action."],
              ["Activities", "Review listings and archive unsafe activity."],
              ["Reports", "Assess reports and record moderation outcomes."],
              ["Verifications", "Approve or reject submitted identity documents."],
              ["Payments", "Review payment records and disputes."],
            ] as const
          ).map(([item, description]) => (
            <button
              className="admin-overview-action"
              key={item}
              onClick={() => {
                setTab(item);
                setPage(1);
                setSearchParams({ tab: item });
              }}
            >
              <strong>{item}</strong>
              <span>{description}</span>
            </button>
          ))}
        </div>
      )}
      <div className="admin-table-wrap" hidden={tab === "Overview"}>
        {tab === "Users" && (
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Role / status</th>
                <th>Location</th>
                <th>Profile</th>
                <th>Activity</th>
                <th>Joined</th>
                  <th>Review / action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.fullName}</strong>
                    <small>
                      @{item.username} · {item.email}
                    </small>
                    <small>ID: {item.id}</small>
                  </td>
                  <td>
                    {item.role}
                    <small>{item.status}</small>
                    {item.suspensionReason && (
                      <small>Reason: {item.suspensionReason}</small>
                    )}
                  </td>
                  <td>
                    {[item.city, item.country].filter(Boolean).join(", ") ||
                      "—"}
                  </td>
                  <td>
                    <small>Profile: {item.profile ? "Available" : "Not set"}</small>
                    <small>
                      Reliability: {item.profile?.reliabilityScore ?? "—"}
                    </small>
                  </td>
                  <td>
                    {item._count.activities} hosted · {item._count.requests}{" "}
                    requests
                  </td>
                  <td>{formatDate(item.createdAt)}</td>
                  <td>
                    <div className="admin-user-actions">
                      <button
                        className="admin-row-button"
                        onClick={() => setViewingUser(item)}
                      >
                        <Eye size={14} /> View profile
                      </button>
                      {item.role !== "ADMIN" && (
                        <>
                          <button
                            className="admin-row-button"
                            disabled={busyId === item.id}
                            onClick={() =>
                              void runAction(item.id, () =>
                                api.adminUserAction(
                                  token,
                                  item.id,
                                  item.status === "SUSPENDED"
                                    ? "restore"
                                    : "suspend",
                                  reason.trim(),
                                ),
                              )
                            }
                          >
                            {item.status === "SUSPENDED"
                              ? "Restore"
                              : "Suspend"}
                          </button>
                          <button
                            className="admin-row-button admin-delete-button"
                            disabled={busyId === item.id}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Delete ${item.fullName}'s account? The account and its activities will be disabled; records will be retained.`,
                                )
                              ) {
                                void runAction(item.id, () =>
                                  api.adminDeleteUser(
                                    token,
                                    item.id,
                                    reason.trim(),
                                  ),
                                );
                              }
                            }}
                          >
                            Delete account
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {users.length === 0 && <EmptyRow columns={7} />}
            </tbody>
          </table>
        )}
        {tab === "Activities" && (
          <table>
            <thead>
              <tr>
                <th>Activity</th>
                <th>Host</th>
                <th>Status</th>
                <th>Price</th>
                <th>Participants</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {activities.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.title}</strong>
                    <small>
                      {item.category?.name ?? "Uncategorized"} ·{" "}
                      {item.approximateLocation}
                    </small>
                  </td>
                  <td>@{item.creator.username}</td>
                  <td>
                    {item.status}
                    <small>{formatDate(item.startsAt)}</small>
                  </td>
                  <td>{formatPrice(item.priceMinor, item.currency)}</td>
                  <td>
                    {item.currentParticipants}/{item.maximumParticipants}
                    <small>
                      {item._count.requests} requests · {item._count.reports}{" "}
                      reports
                    </small>
                  </td>
                  <td>
                    {!["ARCHIVED", "CANCELLED", "COMPLETED"].includes(
                      item.status,
                    ) && (
                      <button
                        className="admin-row-button"
                        disabled={busyId === item.id}
                        onClick={() =>
                          void runAction(item.id, () =>
                            api.adminActivityStatus(
                              token,
                              item.id,
                              "ARCHIVED",
                              reason.trim(),
                            ),
                          )
                        }
                      >
                        Archive
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {activities.length === 0 && <EmptyRow columns={6} />}
            </tbody>
          </table>
        )}
        {tab === "Reports" && (
          <table>
            <thead>
              <tr>
                <th>Report</th>
                <th>Reporter / subject</th>
                <th>Activity</th>
                <th>Status</th>
                <th>Filed</th>
                <th>Update</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.reason}</strong>
                    <small>{item.details || "No additional details"}</small>
                  </td>
                  <td>
                    @{item.reporter.username}
                    <small>
                      {item.subject
                        ? `Subject: @${item.subject.username}`
                        : "No subject user"}
                    </small>
                  </td>
                  <td>{item.activity?.title ?? "—"}</td>
                  <td>
                    <select
                      aria-label={`Status for ${item.reason} report`}
                      value={item.status}
                      onChange={(event) => {
                        const status = event.target
                          .value as AdminReport["status"];
                        void runAction(item.id, () =>
                          api.adminReportStatus(
                            token,
                            item.id,
                            status,
                            reason.trim(),
                          ),
                        );
                      }}
                    >
                      {reportStatuses.map((status) => (
                        <option key={status}>{status}</option>
                      ))}
                    </select>
                  </td>
                  <td>{formatDate(item.createdAt)}</td>
                  <td>
                    <span className="admin-protected">Audited</span>
                  </td>
                </tr>
              ))}
              {reports.length === 0 && <EmptyRow columns={6} />}
            </tbody>
          </table>
        )}
        {tab === "Payments" && (
          <table>
            <thead>
              <tr>
                <th>Record</th>
                <th>User</th>
                <th>Status</th>
                <th>Amount</th>
                <th>Refunds / disputes</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.provider}</strong>
                    <small>{item.id}</small>
                  </td>
                  <td>{item.userId}</td>
                  <td>{item.status}</td>
                  <td>{formatPrice(item.amountMinor, item.currency)}</td>
                  <td>
                    {item._count.refunds} refunds · {item._count.disputes}{" "}
                    disputes
                  </td>
                  <td>{formatDate(item.createdAt)}</td>
                </tr>
              ))}
              {payments.length === 0 && <EmptyRow columns={6} />}
            </tbody>
          </table>
        )}
        {tab === "Verifications" && (
          <table>
            <thead>
              <tr>
                <th>Account</th>
                <th>Location</th>
                <th>Submitted</th>
                <th>Status</th>
                <th>Review</th>
              </tr>
            </thead>
            <tbody>
              {verifications.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.user.fullName}</strong>
                    <small>
                      @{item.user.username} · {item.user.email}
                    </small>
                  </td>
                  <td>
                    {[item.user.city, item.user.country]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </td>
                  <td>{formatDate(item.submittedAt)}</td>
                  <td>{item.status}</td>
                  <td>
                    <button
                      className="admin-row-button"
                      onClick={() => void openVerificationReview(item)}
                    >
                      <Eye size={14} /> Review
                    </button>
                  </td>
                </tr>
              ))}
              {verifications.length === 0 && <EmptyRow columns={5} />}
            </tbody>
          </table>
        )}
      </div>
      {viewingUser && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget)
              setViewingUser(null);
          }}
        >
          <section
            className="admin-verification-dialog admin-profile-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-profile-title"
          >
            <header>
              <div>
                <span className="admin-eyebrow">USER PROFILE</span>
                <h2 id="admin-profile-title">{viewingUser.fullName}</h2>
                <p>
                  @{viewingUser.username} · {viewingUser.email}
                </p>
              </div>
              <button
                className="admin-icon-button"
                aria-label="Close profile details"
                onClick={() => setViewingUser(null)}
              >
                <X size={17} />
              </button>
            </header>
            <dl className="admin-profile-details">
              <div>
                <dt>Account ID</dt>
                <dd>{viewingUser.id}</dd>
              </div>
              <div>
                <dt>Role and account status</dt>
                <dd>
                  {viewingUser.role} · {viewingUser.status}
                </dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>
                  {[viewingUser.city, viewingUser.country]
                    .filter(Boolean)
                    .join(", ") || "Not provided"}
                </dd>
              </div>
              <div>
                <dt>Joined</dt>
                <dd>{formatDate(viewingUser.createdAt)}</dd>
              </div>
              <div>
                <dt>Email verification</dt>
                <dd>
                  {viewingUser.emailVerifiedAt
                    ? formatDate(viewingUser.emailVerifiedAt)
                    : "Not verified"}
                </dd>
              </div>
              <div>
                <dt>Profile bio</dt>
                <dd>{viewingUser.profile?.bio || "Not provided"}</dd>
              </div>
              <div>
                <dt>Interests</dt>
                <dd>
                  {viewingUser.profile?.interests.join(", ") || "Not provided"}
                </dd>
              </div>
              <div>
                <dt>Skills</dt>
                <dd>
                  {viewingUser.profile?.skills.join(", ") || "Not provided"}
                </dd>
              </div>
              <div>
                <dt>Languages</dt>
                <dd>
                  {viewingUser.profile?.languages.join(", ") || "Not provided"}
                </dd>
              </div>
              <div>
                <dt>Reliability / completed activities</dt>
                <dd>
                  {viewingUser.profile?.reliabilityScore ?? "—"} · {viewingUser.profile?.completedActivityCount ?? 0}
                </dd>
              </div>
              <div>
                <dt>Hosted activities / requests / reports</dt>
                <dd>
                  {viewingUser._count.activities} / {viewingUser._count.requests} / {viewingUser._count.reportsFiled}
                </dd>
              </div>
              <div>
                <dt>Identity verification</dt>
                <dd>
                  {viewingUser.identityVerification?.status ?? "NOT SUBMITTED"}
                  {viewingUser.identityVerification?.verifiedAt &&
                    ` · verified ${formatDate(viewingUser.identityVerification.verifiedAt)}`}
                  {viewingUser.identityVerification?.expiresAt &&
                    ` · expires ${formatDate(viewingUser.identityVerification.expiresAt)}`}
                </dd>
              </div>
              {viewingUser.identityVerification?.reviewReason && (
                <div>
                  <dt>Reviewer feedback</dt>
                  <dd>{viewingUser.identityVerification.reviewReason}</dd>
                </div>
              )}
            </dl>
            {viewingUser.identityVerification?.status === "PENDING" && (
              <button
                className="admin-primary-button"
                onClick={() => {
                  const reviewedUser = viewingUser;
                  void openVerificationReview({
                    id: reviewedUser.identityVerification!.id,
                    userId: reviewedUser.id,
                    status: "PENDING",
                    submittedAt: reviewedUser.identityVerification!.updatedAt,
                    user: {
                      id: reviewedUser.id,
                      fullName: reviewedUser.fullName,
                      username: reviewedUser.username,
                      email: reviewedUser.email,
                      city: reviewedUser.city,
                      country: reviewedUser.country,
                    },
                  });
                }}
              >
                <Eye size={15} /> Review ID and selfie
              </button>
            )}
            <p className="admin-verification-privacy">
              Private government-proof and selfie images are shown only for pending verification review. They are removed after a decision.
            </p>
          </section>
        </div>
      )}
      {reviewingVerification && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !reviewBusy)
              closeVerificationReview();
          }}
        >
          <section
            className="admin-verification-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="verification-review-title"
          >
            <header>
              <div>
                <span className="admin-eyebrow">IDENTITY REVIEW</span>
                <h2 id="verification-review-title">
                  {reviewingVerification.user.fullName}
                </h2>
                <p>
                  @{reviewingVerification.user.username} ·{" "}
                  {reviewingVerification.user.email}
                </p>
              </div>
              <button
                className="admin-icon-button"
                aria-label="Close review"
                disabled={reviewBusy}
                onClick={closeVerificationReview}
              >
                <X size={17} />
              </button>
            </header>
            {documentsLoading ? (
              <p className="api-loading" role="status">
                Loading encrypted review images…
              </p>
            ) : reviewDocuments ? (
              <div className="admin-verification-images">
                <figure>
                  <img
                    src={reviewDocuments.governmentProof}
                    alt="Government identity proof submitted by the user"
                  />
                  <figcaption>Government proof</figcaption>
                </figure>
                <figure>
                  <img
                    src={reviewDocuments.selfie}
                    alt="Selfie submitted for identity review"
                  />
                  <figcaption>Selfie</figcaption>
                </figure>
              </div>
            ) : (
              <p className="admin-error" role="alert">
                The review images could not be displayed.
              </p>
            )}
            <label className="admin-review-reason">
              Decision reason
              <input
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setReviewError("");
                }}
                minLength={5}
                maxLength={500}
                placeholder="Required, at least 5 characters"
              />
            </label>
            {reviewError && (
              <p className="admin-error" role="alert">
                {reviewError}
              </p>
            )}
            <p className="admin-verification-privacy">
              Images are private, encrypted at rest, and removed after this
              decision. Review only for identity verification.
            </p>
            <div className="admin-verification-actions">
              <button
                className="admin-row-button"
                disabled={reviewBusy || documentsLoading || !reviewDocuments}
                onClick={() => void decideVerification("REJECT")}
              >
                <ShieldX size={15} /> Reject
              </button>
              <button
                className="admin-primary-button"
                disabled={reviewBusy || documentsLoading || !reviewDocuments}
                onClick={() => void decideVerification("APPROVE")}
              >
                <ShieldCheck size={15} />
                {reviewBusy ? "Saving…" : "Approve"}
                {!reviewBusy && <Check size={14} />}
              </button>
            </div>
          </section>
        </div>
      )}
      {currentTotal > 100 && (
        <div className="admin-pagination">
          <span>
            Showing {(page - 1) * 100 + 1}–{Math.min(page * 100, currentTotal)}{" "}
            of {currentTotal}
          </span>
          <div>
            <button
              className="admin-secondary-button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </button>
            <span>
              Page {page} of {lastPage}
            </span>
            <button
              className="admin-secondary-button"
              disabled={page >= lastPage || loading}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
      <p className="admin-footnote">
        Administrator actions are recorded in the audit log. Passwords, session
        tokens, encrypted phone/contact details, and payment-provider references
        are never shown. Paid demo activities remain unpublished while payment
        processing is unavailable.
      </p>
    </section>
  );
}

function EmptyRow({ columns }: { columns: number }) {
  return (
    <tr>
      <td className="admin-empty" colSpan={columns}>
        No records to display.
      </td>
    </tr>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
    new Date(value),
  );
}

function formatPrice(amountMinor: number, currency: string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}
