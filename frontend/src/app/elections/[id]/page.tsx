"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { getElection, checkEligibility, Election } from "@/lib/api";
import { getContract, friendlyError } from "@/lib/web3";
import WalletButton from "@/components/WalletButton";

export default function ElectionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [election, setElection] = useState<Election | null>(null);
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<string | null>(null);
  const [eligible, setEligible] = useState<boolean | null>(null);
  const [hasVoted, setHasVoted] = useState(false);
  const [votingFor, setVotingFor] = useState<number | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [voteError, setVoteError] = useState("");

  useEffect(() => {
    getElection(id)
      .then(setElection)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  // Check eligibility and vote status when wallet connects
  const handleWalletConnect = useCallback(
    async (addr: string) => {
      setAccount(addr);
      if (!election) return;

      try {
        const { eligible: elig } = await checkEligibility(id, addr);
        setEligible(elig);
      } catch {
        setEligible(false);
      }

      // Check on-chain hasVoted
      if (election.chainElectionId) {
        try {
          const contract = await getContract();
          const voted = await contract.hasVoted(
            BigInt(election.chainElectionId),
            addr
          );
          setHasVoted(voted);
        } catch {
          // Contract might not be accessible
        }
      }
    },
    [election, id]
  );

  async function handleVote(candidateIndex: number) {
    if (!election?.chainElectionId || !account) return;

    setVoteError("");
    setVotingFor(candidateIndex);
    try {
      const contract = await getContract();
      const tx = await contract.vote(
        BigInt(election.chainElectionId),
        candidateIndex
      );
      setTxHash(tx.hash);
      await tx.wait();
      setHasVoted(true);
      setVotingFor(null);
    } catch (err) {
      setVoteError(friendlyError(err));
      setVotingFor(null);
    }
  }

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading...</div>;
  }

  if (error || !election) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
        {error || "Election not found"}
      </div>
    );
  }

  const now = Date.now();
  const started = now >= new Date(election.startTime).getTime();
  const ended = now > new Date(election.endTime).getTime();
  const isActive = started && !ended;

  return (
    <div>
      <Link href="/" className="text-blue-600 hover:text-blue-800 text-sm mb-4 inline-block">
        &larr; Back to Elections
      </Link>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          {election.title}
        </h1>
        <p className="text-gray-600 mb-4">{election.description}</p>

        <div className="flex flex-wrap gap-4 text-sm text-gray-500 mb-4">
          <span>
            Start:{" "}
            {new Date(election.startTime).toLocaleString()}
          </span>
          <span>
            End:{" "}
            {new Date(election.endTime).toLocaleString()}
          </span>
          <span>
            Status:{" "}
            {!started ? "Upcoming" : ended ? "Ended" : "Active"}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <WalletButton onConnect={handleWalletConnect} />
          {account && eligible !== null && (
            <span
              className={`text-sm font-medium ${
                eligible ? "text-green-600" : "text-red-600"
              }`}
            >
              {eligible ? "You are eligible to vote" : "You are not eligible"}
            </span>
          )}
        </div>
      </div>

      {hasVoted && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
          <p className="text-green-800 font-medium">
            You have already cast your vote in this election.
          </p>
          {txHash && (
            <p className="text-green-600 text-sm mt-1 font-mono">
              Tx: {txHash}
            </p>
          )}
          <Link
            href={`/elections/${id}/results`}
            className="text-green-700 hover:text-green-900 text-sm font-medium mt-2 inline-block"
          >
            View Results &rarr;
          </Link>
        </div>
      )}

      {voteError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 text-red-700">
          {voteError}
        </div>
      )}

      <h2 className="text-lg font-semibold text-gray-900 mb-4">Candidates</h2>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {election.candidates.map((c) => {
          const canVote =
            isActive &&
            account &&
            eligible &&
            !hasVoted &&
            election.chainElectionId;
          const isVoting = votingFor === c.candidateIndex;

          return (
            <div
              key={c.id}
              className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 flex flex-col items-center"
            >
              <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center text-2xl font-bold text-blue-600 mb-3">
                {c.name.charAt(0)}
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-1">
                {c.name}
              </h3>
              <span className="text-xs text-gray-400 mb-4">
                Candidate #{c.candidateIndex}
              </span>
              <button
                onClick={() => handleVote(c.candidateIndex)}
                disabled={!canVote || isVoting}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-medium py-2 px-4 rounded-lg transition-colors"
              >
                {isVoting ? "Submitting..." : "Vote"}
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-6 text-center">
        <Link
          href={`/elections/${id}/results`}
          className="text-blue-600 hover:text-blue-800 font-medium"
        >
          View Results &rarr;
        </Link>
      </div>
    </div>
  );
}
