import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useApplicationServices } from "@/app/useApplicationServices";
import {
  Button, Card, EmptyState, ErrorState, LoadingState, PageHeader, SelectField, StatusBadge, TextField,
} from "@/presentation/components/ui";
import { useFormatDate } from "@/presentation/hooks/useFormatDate";

// Same order as the backend's approved actions, grouped for the filter.
const ACTIVITY_ACTIONS = [
  "LOGIN_SUCCESS", "LOGIN_FAILED", "LOGOUT", "CHANGE_PASSWORD", "ACTIVATE_USER", "DEACTIVATE_USER",
  "APPROVE_JOIN_REQUEST", "REJECT_JOIN_REQUEST",
  "START_INTAKE_REVIEW", "CREATE_DOCTOR_PATIENT_ASSIGNMENT", "UPDATE_DOCTOR_PATIENT_ASSIGNMENT_STATUS", "UPDATE_DOCTOR_WORKLOAD",
  "ASSIGN_EMERGENCY_ALERT", "UPDATE_EMERGENCY_STATUS",
  "CREATE_MEDICAL_RECORD", "UPDATE_MEDICAL_RECORD", "CREATE_DIAGNOSIS", "CREATE_TREATMENT_PLAN", "UPDATE_TREATMENT_PLAN",
  "CREATE_ASSISTANCE_REQUEST", "UPDATE_ASSISTANCE_STATUS",
  "CREATE_RESOURCE_ALLOCATION", "UPDATE_RESOURCE_ALLOCATION", "DELETE_RESOURCE_ALLOCATION",
  "UPDATE_SYSTEM_SETTING",
];

const PAGE_SIZE = 20;
const EMPTY_FILTERS = { action: "", date_from: "", date_to: "", user_id: "", user_name: "" };

// <input type="date"> gives YYYY-MM-DD; the API wants a full local datetime.
function toQuery(filters, page) {
  const params = { page, limit: PAGE_SIZE };
  if (filters.action) params.action = filters.action;
  if (filters.user_id) params.user_id = filters.user_id;
  if (filters.date_from) params.date_from = `${filters.date_from}T00:00:00`;
  if (filters.date_to) params.date_to = `${filters.date_to}T23:59:59`;
  return params;
}

/**
 * Admin activity log (pre-release INT-05): who did what and when — sign-ins,
 * account changes, care coordination and clinical changes. Never the content
 * of a record, only the event. Filter by action, date range, or one person.
 */
function ActivityLogFeature() {
  const { t } = useTranslation();
  const { dateTime } = useFormatDate();
  const { admin } = useApplicationServices();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState({ key: null, data: null, error: false });

  const params = toQuery(filters, page);
  const queryKey = `${JSON.stringify(params)}#${reloadKey}`;

  useEffect(() => {
    let active = true;
    admin.listActivityLogs(params)
      .then((response) => { if (active) setResult({ key: queryKey, data: response?.data ?? null, error: false }); })
      .catch(() => { if (active) setResult({ key: queryKey, data: null, error: true }); });
    return () => { active = false; };
    // `params` is represented by `queryKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin, queryKey]);

  const loading = result.key !== queryKey;
  const data = result.data;
  const items = data?.items ?? [];
  const totalPages = Math.max(1, data?.total_pages ?? 1);
  const dateError = filters.date_from && filters.date_to && filters.date_from > filters.date_to;

  const setFilter = (field, value) => {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  };
  const showPerson = (entry) => {
    setFilters((current) => ({ ...current, user_id: String(entry.user_id), user_name: entry.user_name || "" }));
    setPage(1);
  };
  const reload = () => setReloadKey((key) => key + 1);
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <section aria-labelledby="admin-activity-title">
      <PageHeader
        id="admin-activity-title"
        title={t("roleNavigation.admin.activityLogs")}
        description={t("activityLog.description")}
        actions={<Button variant="secondary" onClick={reload} disabled={loading}>{t("ui.refresh")}</Button>}
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <SelectField
          label={t("activityLog.action")}
          value={filters.action}
          onChange={(event) => setFilter("action", event.target.value)}
          placeholder={t("activityLog.allActions")}
          options={ACTIVITY_ACTIONS.map((action) => ({ value: action, label: t(`activityLog.actions.${action}`) }))}
        />
        <TextField type="date" label={t("activityLog.dateFrom")} value={filters.date_from} max={filters.date_to || undefined} onChange={(event) => setFilter("date_from", event.target.value)} />
        <TextField
          type="date"
          label={t("activityLog.dateTo")}
          value={filters.date_to}
          min={filters.date_from || undefined}
          error={dateError ? t("activityLog.dateOrder") : undefined}
          onChange={(event) => setFilter("date_to", event.target.value)}
        />
      </div>

      {hasFilters && (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          {filters.user_id && (
            <p className="text-sm">
              {t("activityLog.showingPerson", { name: filters.user_name || t("activityLog.userNumber", { id: filters.user_id }) })}
            </p>
          )}
          <Button variant="ghost" size="sm" onClick={() => { setFilters(EMPTY_FILTERS); setPage(1); }}>{t("activityLog.clearFilters")}</Button>
        </div>
      )}

      {dateError ? null
        : loading && !data ? <LoadingState label={t("activityLog.loading")} />
          : result.error && result.key === queryKey ? <ErrorState message={t("activityLog.loadError")} onRetry={reload} retryLabel={t("adminIntakes.retry")} />
            : items.length === 0 ? <EmptyState title={t(hasFilters ? "activityLog.noMatches" : "activityLog.empty")} />
              : (
                <>
                  <p className="mb-3 text-sm text-text-secondary" aria-live="polite">{t("activityLog.total", { count: data.total })}</p>
                  <ul className="space-y-3" aria-busy={loading}>
                    {items.map((entry) => (
                      <Card key={entry.id} as="li" padding="sm">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-bold">{t(`activityLog.actions.${entry.action}`, { defaultValue: entry.action })}</p>
                            {entry.entity_type && (
                              <p className="mt-1 text-sm text-text-secondary">
                                {t(`activityLog.entities.${entry.entity_type}`, { defaultValue: entry.entity_type })} #{entry.entity_id}
                              </p>
                            )}
                          </div>
                          <time dateTime={entry.created_at} className="text-xs text-text-secondary">{dateTime(entry.created_at)}</time>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                          {entry.user_id ? (
                            <>
                              <span className="font-semibold">{entry.user_name || t("activityLog.userNumber", { id: entry.user_id })}</span>
                              {entry.user_role && <StatusBadge status={entry.user_role} tone="neutral" labelPrefix="userManagement.roles" />}
                              {String(filters.user_id) !== String(entry.user_id) && (
                                <Button variant="ghost" size="sm" onClick={() => showPerson(entry)}>{t("activityLog.onlyThisPerson")}</Button>
                              )}
                            </>
                          ) : (
                            <span className="text-text-secondary">{t("activityLog.unknownActor")}</span>
                          )}
                          {entry.ip_address && <span dir="ltr" className="text-xs text-text-secondary">IP {entry.ip_address}</span>}
                        </div>
                      </Card>
                    ))}
                  </ul>
                  {totalPages > 1 && (
                    <nav aria-label={t("userManagement.pagination")} className="mt-6 flex items-center justify-center gap-4">
                      <Button variant="secondary" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>{t("userManagement.previous")}</Button>
                      <span className="text-sm">{t("userManagement.pageOf", { page, total: totalPages })}</span>
                      <Button variant="secondary" size="sm" disabled={page >= totalPages || loading} onClick={() => setPage((current) => current + 1)}>{t("userManagement.next")}</Button>
                    </nav>
                  )}
                </>
              )}
    </section>
  );
}

export default ActivityLogFeature;
