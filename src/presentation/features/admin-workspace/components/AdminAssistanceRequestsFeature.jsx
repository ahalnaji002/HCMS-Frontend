import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useApplicationServices } from "@/app/useApplicationServices";
import {
  Button, Card, DescriptionList, EmptyState, ErrorState, LoadingState, PageHeader, SelectField, StatusBadge, useToast,
} from "@/presentation/components/ui";
import { useFormatDate } from "@/presentation/hooks/useFormatDate";
import { useHighlightFromUrl, useHighlightId } from "@/presentation/hooks/useHighlightFromUrl";

const STATUS_FILTERS = ["ALL", "AWAITING_NGO", "PENDING", "UNDER_REVIEW", "APPROVED", "REJECTED", "COMPLETED"];

const awaitingNgo = (request) => request.status === "PENDING" && !request.ngo_id;

/**
 * Admin queue for assistance requests created by doctors: read each request
 * and hand pending ones to an active NGO (pre-release INT-01). Until this
 * page existed, a new request stayed PENDING and no NGO ever saw it.
 */
function AdminAssistanceRequestsFeature() {
  const { t } = useTranslation();
  const { dateTime } = useFormatDate();
  const toast = useToast();
  const { admin } = useApplicationServices();
  const [state, setState] = useState({ loading: true, error: false, requests: [], ngos: [] });
  const [reloadKey, setReloadKey] = useState(0);
  const highlightId = useHighlightId();
  // A linked request may already have an organization: show everything then.
  const [filter, setFilter] = useState(highlightId ? "ALL" : "AWAITING_NGO");
  const [selectedNgos, setSelectedNgos] = useState({});
  const [busyId, setBusyId] = useState(null);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  // A link opened while this page is already on screen: the list may be old and
  // filtered. Show everything and load it again before highlighting. Done while
  // rendering so the highlight never runs against the old list.
  const [handledHighlightId, setHandledHighlightId] = useState(highlightId);
  if (highlightId !== handledHighlightId) {
    setHandledHighlightId(highlightId);
    if (highlightId) {
      setFilter("ALL");
      setState((current) => ({ ...current, loading: true }));
      reload();
    }
  }

  useHighlightFromUrl(!state.loading && !state.error && state.requests.length > 0);

  useEffect(() => {
    let active = true;
    Promise.all([
      admin.listAdminAssistanceRequests(),
      admin.listNgos({ account_status: "ACTIVE" }),
    ])
      .then(([requestsResponse, ngosResponse]) => {
        if (!active) return;
        setState({
          loading: false,
          error: false,
          requests: requestsResponse?.data?.assistance_requests ?? [],
          ngos: ngosResponse?.data?.ngos ?? [],
        });
      })
      .catch(() => {
        if (active) setState((current) => ({ ...current, loading: false, error: true }));
      });
    return () => { active = false; };
  }, [admin, reloadKey]);

  const counts = useMemo(() => ({
    AWAITING_NGO: state.requests.filter(awaitingNgo).length,
  }), [state.requests]);

  const visible = useMemo(() => state.requests.filter((request) => {
    if (filter === "ALL") return true;
    if (filter === "AWAITING_NGO") return awaitingNgo(request);
    return request.status === filter;
  }), [state.requests, filter]);

  const ngoOptions = state.ngos.map((ngo) => ({
    value: String(ngo.id),
    label: t("adminAssistance.ngoOption", { name: ngo.organization_name, count: Number(ngo.open_requests ?? 0) }),
  }));

  async function handleAssign(request) {
    const ngoId = selectedNgos[request.id];
    if (!ngoId) {
      toast.error({ key: "adminAssistance.ngoRequired" });
      return;
    }
    setBusyId(request.id);
    try {
      await admin.assignNgoToAssistanceRequest(request.id, Number(ngoId));
      toast.success({ key: "adminAssistance.assigned" });
      setSelectedNgos((current) => {
        const next = { ...current };
        delete next[request.id];
        return next;
      });
      reload();
    } catch (requestError) {
      toast.error({ server: requestError.response?.data?.message, key: "adminAssistance.assignError" });
      if (requestError.response?.status === 409) reload();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-labelledby="admin-assistance-title">
      <PageHeader
        id="admin-assistance-title"
        eyebrow={t("adminAssistance.eyebrow")}
        title={t("roleNavigation.admin.assistanceRequests")}
        description={t("adminAssistance.description")}
        actions={<Button variant="secondary" onClick={reload} disabled={state.loading}>{t("ui.refresh")}</Button>}
      />

      <SelectField
        label={t("adminAssistance.filter")}
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
        options={STATUS_FILTERS.map((value) => ({
          value,
          label: value === "AWAITING_NGO"
            ? t("adminAssistance.filters.AWAITING_NGO", { count: counts.AWAITING_NGO })
            : t(`adminAssistance.filters.${value}`),
        }))}
        className="mb-6 max-w-sm"
      />

      {state.loading ? <LoadingState label={t("adminAssistance.loading")} />
        : state.error ? <ErrorState message={t("adminAssistance.loadError")} onRetry={reload} retryLabel={t("adminIntakes.retry")} />
          : visible.length === 0 ? <EmptyState title={t(filter === "AWAITING_NGO" ? "adminAssistance.noneAwaiting" : "adminAssistance.empty")} />
            : (
              <div className="space-y-4">
                {visible.map((request) => {
                  const assignable = awaitingNgo(request);
                  return (
                    <Card key={request.id} data-highlight-id={request.id} as="article" padding="sm" tone={assignable ? "info" : "default"}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="font-bold">{t("adminAssistance.requestNumber", { id: request.id })} · {request.request_type}</h2>
                          <p className="mt-1 text-xs text-text-secondary">{dateTime(request.submitted_at)}</p>
                        </div>
                        <StatusBadge status={request.status} labelPrefix="ngoAssistance.statuses" />
                      </div>
                      <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{request.description}</p>
                      <DescriptionList
                        className="mt-4"
                        items={[
                          { key: "patient", label: t("adminAssistance.patient"), value: request.patient_name || "—" },
                          { key: "doctor", label: t("adminAssistance.doctor"), value: request.doctor_name || "—" },
                          { key: "ngo", label: t("adminAssistance.ngo"), value: request.ngo_name || t("adminAssistance.noNgo") },
                        ]}
                      />
                      {assignable && (
                        <div className="mt-4 flex flex-wrap items-end gap-3">
                          <SelectField
                            label={t("adminAssistance.chooseNgo")}
                            placeholder={t("adminAssistance.selectNgo")}
                            options={ngoOptions}
                            value={selectedNgos[request.id] || ""}
                            onChange={(event) => setSelectedNgos((current) => ({ ...current, [request.id]: event.target.value }))}
                            className="min-w-64 flex-1"
                          />
                          <Button
                            loading={busyId === request.id}
                            loadingText={t("adminIntakes.working")}
                            disabled={busyId !== null || ngoOptions.length === 0}
                            onClick={() => handleAssign(request)}
                          >
                            {t("adminAssistance.assign")}
                          </Button>
                          {ngoOptions.length === 0 && <p className="w-full text-sm text-text-secondary">{t("adminAssistance.noActiveNgos")}</p>}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
    </section>
  );
}

export default AdminAssistanceRequestsFeature;
