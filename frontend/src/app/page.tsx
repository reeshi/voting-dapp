"use client";

import { useEffect, useState } from "react";
import { getElections, Election } from "@/lib/api";
import ElectionCard from "@/components/ElectionCard";

export default function HomePage() {
  const [elections, setElections] = useState<Election[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    getElections()
      .then(setElections)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Elections</h1>
        <p className="text-gray-600 mt-1">
          Browse active and upcoming elections. Connect your wallet to vote.
        </p>
      </div>

      {loading && (
        <div className="text-center py-12 text-gray-500">
          Loading elections...
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
          {error}
        </div>
      )}

      {!loading && !error && elections.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          No elections available yet.
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {elections.map((e) => (
          <ElectionCard
            key={e.id}
            id={e.id}
            title={e.title}
            description={e.description}
            startTime={e.startTime}
            endTime={e.endTime}
            status={e.status}
            candidateCount={e.candidates.length}
          />
        ))}
      </div>
    </div>
  );
}
