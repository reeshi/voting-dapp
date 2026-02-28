import Link from "next/link";

interface Props {
  id: string;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  status: string;
  candidateCount: number;
}

function statusBadge(status: string, startTime: string, endTime: string) {
  const now = Date.now();
  const start = new Date(startTime).getTime();
  const end = new Date(endTime).getTime();

  if (status === "DRAFT") {
    return <span className="px-2 py-1 text-xs font-medium bg-gray-100 text-gray-600 rounded-full">Draft</span>;
  }
  if (now < start) {
    return <span className="px-2 py-1 text-xs font-medium bg-yellow-100 text-yellow-700 rounded-full">Upcoming</span>;
  }
  if (now >= start && now <= end) {
    return <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-700 rounded-full">Active</span>;
  }
  return <span className="px-2 py-1 text-xs font-medium bg-red-100 text-red-700 rounded-full">Ended</span>;
}

export default function ElectionCard({ id, title, description, startTime, endTime, status, candidateCount }: Props) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow">
      <div className="flex justify-between items-start mb-3">
        <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
        {statusBadge(status, startTime, endTime)}
      </div>
      <p className="text-gray-600 text-sm mb-4 line-clamp-2">{description}</p>
      <div className="flex justify-between items-center text-sm text-gray-500">
        <span>{candidateCount} candidates</span>
        <div className="flex gap-2">
          <Link
            href={`/elections/${id}`}
            className="text-blue-600 hover:text-blue-800 font-medium"
          >
            View
          </Link>
          <Link
            href={`/elections/${id}/results`}
            className="text-gray-500 hover:text-gray-700 font-medium"
          >
            Results
          </Link>
        </div>
      </div>
    </div>
  );
}
