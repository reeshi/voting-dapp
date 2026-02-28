"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { getElection, Election } from "@/lib/api";
import { getContract, getProvider } from "@/lib/web3";

interface CandidateResult {
  name: string;
  index: number;
  votes: number;
}

export default function ResultsPage() {
  const { id } = useParams<{ id: string }>();
  const [election, setElection] = useState<Election | null>(null);
  const [results, setResults] = useState<CandidateResult[]>([]);
  const [totalVotes, setTotalVotes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchResults() {
      try {
        const elec = await getElection(id);
        setElection(elec);

        if (!elec.chainElectionId) {
          setError("Election has not been published to the blockchain yet.");
          return;
        }

        // Read votes from contract (read-only, no signer needed)
        const provider = getProvider();
        const contract = await getContract(await provider.getSigner());
        const votes: bigint[] = await contract.getAllVotes(
          BigInt(elec.chainElectionId)
        );

        const candidateResults: CandidateResult[] = elec.candidates.map(
          (c) => ({
            name: c.name,
            index: c.candidateIndex,
            votes: Number(votes[c.candidateIndex] || BigInt(0)),
          })
        );

        candidateResults.sort((a, b) => b.votes - a.votes);
        setResults(candidateResults);
        setTotalVotes(candidateResults.reduce((s, r) => s + r.votes, 0));
      } catch (err) {
        setError(
          (err as Error).message || "Failed to load results. Make sure MetaMask is connected."
        );
      } finally {
        setLoading(false);
      }
    }

    fetchResults();
  }, [id]);

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading results...</div>;
  }

  return (
    <div>
      <Link href={`/elections/${id}`} className="text-blue-600 hover:text-blue-800 text-sm mb-4 inline-block">
        &larr; Back to Election
      </Link>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">
          {election?.title || "Election"} — Results
        </h1>
        <p className="text-gray-500 text-sm">
          Total votes: {totalVotes} | Data read directly from the blockchain
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700 mb-6">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {results.map((r, i) => {
          const pct = totalVotes > 0 ? (r.votes / totalVotes) * 100 : 0;
          return (
            <div
              key={r.index}
              className="bg-white rounded-xl shadow-sm border border-gray-200 p-5"
            >
              <div className="flex justify-between items-center mb-2">
                <div className="flex items-center gap-3">
                  {i === 0 && totalVotes > 0 && (
                    <span className="text-yellow-500 text-xl">&#9733;</span>
                  )}
                  <span className="font-semibold text-gray-900">{r.name}</span>
                </div>
                <span className="font-mono text-gray-700">
                  {r.votes} vote{r.votes !== 1 ? "s" : ""} ({pct.toFixed(1)}%)
                </span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-3">
                <div
                  className="bg-blue-500 h-3 rounded-full transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}

        {results.length === 0 && !error && (
          <div className="text-center py-8 text-gray-500">
            No results available yet.
          </div>
        )}
      </div>
    </div>
  );
}
