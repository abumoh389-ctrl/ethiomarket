/**
 * Pure job-alert matching logic.
 *
 * Dependency-free ES module. All logic here is targeted by Property 11 of the
 * design document:
 *   - The matcher fires only when every enabled filter dimension matches
 *     (Requirement 12.2).
 *   - Alert firing is invariant under changes to follow relationships; the
 *     `follows` argument is deliberately accepted and ignored (Requirement 12.3).
 *   - Jobs whose status is expired, withdrawn, closed, filled, rejected,
 *     pending, or awaiting_approval never trigger alerts (Requirement 12.4).
 *
 * Property 11: Job Alert Matching and Expiry Suppression
 * Validates: Requirements 12.2, 12.3, 12.4
 */

/**
 * Canonical set of suppressed statuses (Requirement 12.4).
 * Any job whose status, job_status, or moderation_status normalises to one of
 * these values must not trigger an alert notification.
 *
 * The alertable set is provided for reference and documentation; a status not
 * in SUPPRESSED_STATUSES is considered alertable.
 */
export const SUPPRESSED_STATUSES = new Set([
  "expired",
  "withdrawn",
  "closed",
  "filled",
  "rejected",
  "pending",
  "awaiting_approval",
  "draft",
  "removed",
  "cancelled",
  "canceled",
  "suspended",
  "inactive",
  "hidden",
  "deleted",
]);

export const ALERTABLE_STATUSES = new Set([
  "approved",
  "open",
  "published",
  "active",
  "available",
  "live",
]);

function normalizeText(value) {
  return String(value ?? "").trim().toLowerCase();
}

function toArray(value) {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) {
    return value.filter(
      (entry) => entry !== null && entry !== undefined && String(entry).trim() !== ""
    );
  }
  const trimmed = String(value).trim();
  return trimmed === "" ? [] : [trimmed];
}

function firstDefined(...values) {
  for (const value of values) {
    if (value !== null && value !== undefined && String(value).trim() !== "") {
      return value;
    }
  }
  return undefined;
}

function collectJobFieldValues(job, fields) {
  const values = [];
  for (const field of fields) {
    const raw = job ? job[field] : undefined;
    for (const entry of toArray(raw)) {
      values.push(normalizeText(entry));
    }
  }
  return values;
}

/**
 * Returns whether a job row is eligible to trigger alert notifications.
 *
 * A job is NOT alertable when any of its status, job_status, or
 * moderation_status fields normalises to a suppressed value (expired,
 * withdrawn, closed, filled, rejected, pending, awaiting_approval, etc.).
 * Missing status fields are treated as alertable. Approved, open, published,
 * and active statuses are alertable.
 *
 * Implements the expiry/withdrawal suppression mandated by Requirement 12.4
 * and the invariant tested by Property 11.
 *
 * @param {object} job - Job row (daily job or organisation job) as stored.
 * @returns {boolean} True when the job may trigger alert notifications.
 */
export function isAlertableJob(job) {
  if (!job) return false;

  const statusFields = [job.status, job.job_status, job.moderation_status].filter(
    (value) => value !== null && value !== undefined && String(value).trim() !== ""
  );

  if (statusFields.length === 0) return true;

  return statusFields.every((raw) => {
    const status = normalizeText(raw);
    return !SUPPRESSED_STATUSES.has(status);
  });
}

/**
 * Tests whether one normalised alert criterion matches one normalised job
 * field value. Exact equality and bidirectional substring containment both
 * count as a match.
 */
function criterionMatchesJobValue(criterion, jobValue) {
  if (criterion === "" || jobValue === "") return false;
  return (
    criterion === jobValue ||
    criterion.includes(jobValue) ||
    jobValue.includes(criterion)
  );
}

/**
 * Returns true when at least one criterion from `alertValues` matches at
 * least one value from `jobValues` using `matcher`. An empty `alertValues`
 * array means the dimension is unconstrained and always matches.
 */
function dimensionMatches(alertValues, jobValues, matcher) {
  if (alertValues.length === 0) return true;
  return alertValues.some((criterion) =>
    jobValues.some((jobValue) => matcher(criterion, jobValue))
  );
}

/**
 * Tests whether an alert matches a specific job row (Requirement 12.2).
 *
 * Matching is conjunctive: every dimension the alert defines must hold. An
 * undefined or empty dimension matches every job. Dimensions evaluated:
 *
 *   - **profession/professions** — matched against job.profession, job.category,
 *     and job.required_skills (case-insensitive, bidirectional substring).
 *   - **category/categories** — matched against job.category and job.job_type
 *     (case-insensitive, bidirectional substring).
 *   - **location** — matched as a case-insensitive substring of job.region,
 *     job.city, or job.location.
 *   - **organizationId/organization_id** — exact (normalised) match against
 *     job.publisher_id or job.organization_id.
 *   - **jobType/job_type/jobTypes** — matched against job.job_type or
 *     job.employment_type (case-insensitive, bidirectional substring).
 *
 * Follow state is not an input: matching is computed from the alert and the
 * job alone, satisfying the follow-independence invariant of Requirement 12.3
 * and Property 11.
 *
 * Returns false immediately when the job is not alertable per `isAlertableJob`
 * (Requirement 12.4).
 *
 * @param {object} alert - Alert row with optional filter dimensions.
 * @param {object} job   - Job row to test.
 * @returns {boolean} True when the alert matches the alertable job.
 */
export function matchesAlert(alert, job) {
  if (!alert || !job) return false;
  if (!isAlertableJob(job)) return false;

  // --- Profession dimension ---
  const professionCriteria = toArray(
    firstDefined(alert.professions, alert.profession)
  ).map(normalizeText);
  const professionTargets = collectJobFieldValues(job, [
    "profession",
    "category",
    "required_skills",
  ]);
  if (!dimensionMatches(professionCriteria, professionTargets, criterionMatchesJobValue)) {
    return false;
  }

  // --- Category dimension ---
  const categoryCriteria = toArray(
    firstDefined(alert.categories, alert.category)
  ).map(normalizeText);
  const categoryTargets = collectJobFieldValues(job, ["category", "job_type"]);
  if (!dimensionMatches(categoryCriteria, categoryTargets, criterionMatchesJobValue)) {
    return false;
  }

  // --- Location dimension (substring only: job contains alert, not vice versa) ---
  const locationCriteria = toArray(
    firstDefined(alert.location, alert.locations)
  ).map(normalizeText);
  const locationTargets = collectJobFieldValues(job, ["region", "city", "location"]);
  const locationMatches = (criterion, jobValue) => jobValue.includes(criterion);
  if (!dimensionMatches(locationCriteria, locationTargets, locationMatches)) {
    return false;
  }

  // --- Organisation dimension (exact match after normalisation) ---
  const organizationCriteria = toArray(
    firstDefined(alert.organizationId, alert.organization_id, alert.organization)
  ).map(normalizeText);
  const organizationTargets = collectJobFieldValues(job, [
    "publisher_id",
    "organization_id",
  ]);
  const organizationMatches = (criterion, jobValue) => criterion === jobValue;
  if (!dimensionMatches(organizationCriteria, organizationTargets, organizationMatches)) {
    return false;
  }

  // --- Job type dimension ---
  const jobTypeCriteria = toArray(
    firstDefined(alert.jobTypes, alert.jobType, alert.job_type)
  ).map(normalizeText);
  const jobTypeTargets = collectJobFieldValues(job, ["job_type", "employment_type"]);
  if (!dimensionMatches(jobTypeCriteria, jobTypeTargets, criterionMatchesJobValue)) {
    return false;
  }

  return true;
}

function alertUserId(alert) {
  return firstDefined(alert?.user_id, alert?.userId, alert?.owner_id);
}

/**
 * Returns the deduplicated list of user ids to notify for one job.
 *
 * Iterates `alerts`, keeping those whose `enabled` flag is true (or
 * undefined, which defaults to enabled per Requirement 12.1) and whose filter
 * dimensions match the job. User ids are taken from `alert.user_id` and
 * deduplicated in input order.
 *
 * Implements Requirement 12.2 (notify when matching) and 12.4 (suppressed
 * jobs produce an empty list via `matchesAlert`).
 *
 * @param {{alerts: Array<object>, job: object}} input
 * @returns {Array<string>} Unique user ids to notify.
 */
export function alertRecipients({ alerts, job }) {
  const recipients = [];
  const seen = new Set();
  for (const alert of alerts || []) {
    if (!alert) continue;
    // `enabled` defaults to true when undefined (Requirement 12.1).
    if (alert.enabled === false) continue;
    if (!matchesAlert(alert, job)) continue;
    const userId = alertUserId(alert);
    if (userId === undefined) continue;
    const key = String(userId);
    if (seen.has(key)) continue;
    seen.add(key);
    recipients.push(userId);
  }
  return recipients;
}

/**
 * Follow-independent per-user alert matching (Requirement 12.3, Property 11).
 *
 * Accepts a map of user ids to their alert(s), the job row to test, and an
 * optional `follows` argument. The `follows` argument is **deliberately
 * accepted and ignored**: job alerts operate independently of Follow
 * Relationships, including for organisations the user does not follow
 * (Requirement 12.3). The result depends only on `alertsByUser` and `job`.
 *
 * Returns a map of user id → array of matched alert ids. Users whose alerts
 * do not match are omitted from the result.
 *
 * @param {{
 *   alertsByUser: Record<string, object | Array<object>>,
 *   job: object,
 *   follows?: any
 * }} input
 * @returns {Record<string, Array<string>>} Matched alert ids per user.
 */
export function matchJobAlerts({ alertsByUser, job, follows }) {
  // `follows` is intentionally unused — follow-independence invariant.
  void follows;

  const result = {};
  for (const [userId, userAlerts] of Object.entries(alertsByUser || {})) {
    const alertList = Array.isArray(userAlerts) ? userAlerts : [userAlerts];
    const matchedIds = [];
    for (const alert of alertList) {
      if (!alert) continue;
      if (alert.enabled === false) continue;
      if (!matchesAlert(alert, job)) continue;
      matchedIds.push(alert.id !== undefined ? alert.id : alert);
    }
    if (matchedIds.length > 0) {
      result[userId] = matchedIds;
    }
  }
  return result;
}
