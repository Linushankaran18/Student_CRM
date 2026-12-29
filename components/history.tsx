import type { Activity } from "@/lib/constants";
import { formatDateTime } from "@/lib/logic";

export function History({ activities, countryOf }: { activities: Activity[]; countryOf?: Map<string, string> }) {
  if (activities.length === 0) return <p className="mt-4 text-sm text-muted">Nothing recorded yet.</p>;
  return (
    <ol className="mt-6 space-y-4 border-l border-line pl-4">
      {activities.map((activity) => (
        <li key={activity.id} className="text-sm">
          <p className="whitespace-pre-wrap break-words">{activity.note}</p>
          <p className="mt-0.5 text-xs text-muted">
            {formatDateTime(activity.at)} · {activity.byEmail}
            {countryOf?.has(activity.applicationId) && ` · ${countryOf.get(activity.applicationId)}`}
          </p>
        </li>
      ))}
    </ol>
  );
}
