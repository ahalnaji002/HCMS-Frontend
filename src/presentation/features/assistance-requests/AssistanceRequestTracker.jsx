import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, DescriptionList, EmptyState, ErrorState, LoadingState, StatusBadge } from "@/presentation/components/ui";
import { useFormatDate } from "@/presentation/hooks/useFormatDate";
import { useHighlightFromUrl } from "@/presentation/hooks/useHighlightFromUrl";

function getErrorKind(error) {
  if (!error.response) return "network";
  if (error.response.status === 401) return "unauthorized";
  if (error.response.status === 403) return "forbidden";
  return "loadFailed";
}

function AllocatedResources({ resources, failed, onRetry }) {
  const { t } = useTranslation();
  const { date } = useFormatDate();

  if (failed) return <ErrorState message={t("assistanceRequestList.errors.resourceLoadFailed")} onRetry={onRetry} retryLabel={t("assistanceRequestList.retry")} />;
  if (resources.length === 0) return <p className="text-sm text-text-secondary">{t("assistanceRequestList.noResources")}</p>;

  return (
    <ul className="space-y-3">
      {resources.map((resource) => (
        <li key={resource.id} className="rounded-xl border border-border bg-background p-4">
          <p className="font-semibold">{resource.resource_name}</p>
          <p className="mt-1 text-sm text-text-secondary">{t("assistanceRequestList.quantity", { count: resource.quantity })}</p>
          {resource.delivery_date && <p className="mt-1 text-sm text-text-secondary">{t("assistanceRequestList.deliveryDate", { date: date(resource.delivery_date) })}</p>}
          {resource.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-text-secondary">{resource.notes}</p>}
        </li>
      ))}
    </ul>
  );
}

/**
 * Assistance requests with their status and allocated resources, as the signed-in
 * Patient or submitting Doctor follows them. `listRequests` and `listResources`
 * are application services, or other functions that keep the same identity between
 * renders (a new one reloads the list). `requestDetails(request)` adds fields to each card.
 * A "?highlight=<requestId>" in the URL outlines that request.
 */
function AssistanceRequestTracker({ listRequests, listResources, emptyLabel, requestDetails }) {
  const { t } = useTranslation();
  const { date } = useFormatDate();
  const [result, setResult] = useState({ key: null, entries: [], errorKind: "" });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await listRequests();
        const requests = response?.data?.assistance_requests ?? [];
        const entries = await Promise.all(requests.map(async (request) => {
          try {
            const resourceResponse = await listResources(request.id);
            return { request, resources: resourceResponse?.data?.resource_allocations ?? [], resourcesFailed: false };
          } catch {
            return { request, resources: [], resourcesFailed: true };
          }
        }));

        if (active) setResult({ key: reloadKey, entries, errorKind: "" });
      } catch (error) {
        if (active) setResult({ key: reloadKey, entries: [], errorKind: getErrorKind(error) });
      }
    }

    load();
    return () => { active = false; };
  }, [listRequests, listResources, reloadKey]);

  const retry = useCallback(() => setReloadKey((key) => key + 1), []);
  const loading = result.key !== reloadKey;
  useHighlightFromUrl(!loading && result.entries.length > 0);

  if (loading) return <LoadingState label={t("assistanceRequestList.loading")} />;
  if (result.errorKind) return <ErrorState message={t(`assistanceRequestList.errors.${result.errorKind}`)} onRetry={retry} retryLabel={t("assistanceRequestList.retry")} />;
  if (result.entries.length === 0) return <EmptyState title={emptyLabel} />;

  return (
    <ul className="grid items-start gap-4 lg:grid-cols-2">
      {result.entries.map(({ request, resources, resourcesFailed }) => (
        <li key={request.id} data-highlight-id={request.id}>
          <Card
            as="article"
            padding="sm"
            title={t("assistanceRequestList.requestNumber", { id: request.id })}
            actions={<StatusBadge status={request.status} labelPrefix="assistanceRequestList.statuses" />}
          >
            <DescriptionList
              columns={2}
              items={[
                { label: t("assistanceRequestList.requestType"), value: request.request_type },
                { label: t("assistanceRequestList.submittedAt"), value: date(request.submitted_at) },
                ...(requestDetails?.(request) ?? []),
              ]}
            />
            <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-text-secondary">{request.description}</p>

            <div className="mt-6 border-t border-border pt-5">
              <h3 className="font-bold">{t("assistanceRequestList.resourcesTitle")}</h3>
              <div className="mt-3">
                <AllocatedResources resources={resources} failed={resourcesFailed} onRetry={retry} />
              </div>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}

export default AssistanceRequestTracker;
