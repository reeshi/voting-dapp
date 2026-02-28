"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  adminGetElections,
  adminCreateElection,
  adminSetEligible,
  adminPublishElection,
  adminExportEligible,
  Election,
} from "@/lib/api";
import { connectWallet, getContract, friendlyError } from "@/lib/web3";

const BATCH_SIZE = 50;

export default function AdminDashboard() {
  const router = useRouter();
  const [elections, setElections] = useState<Election[]>([]);
  const [loading, setLoading] = useState(true);
  const [walletAddr, setWalletAddr] = useState<string | null>(null);

  // Create election form
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [candidates, setCandidates] = useState(["", ""]);

  // Eligible voters form
  const [eligibleElectionId, setEligibleElectionId] = useState<string | null>(null);
  const [voterAddresses, setVoterAddresses] = useState("");

  // Status messages
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const loadElections = useCallback(async () => {
    try {
      const data = await adminGetElections();
      setElections(data);
    } catch (err) {
      if ((err as Error).message.includes("401")) {
        router.push("/admin/login");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const token = localStorage.getItem("admin_token");
    if (!token) {
      router.push("/admin/login");
      return;
    }
    loadElections();
  }, [loadElections, router]);

  function clearMessages() {
    setStatusMsg("");
    setErrorMsg("");
  }

  async function handleConnectWallet() {
    try {
      const addr = await connectWallet();
      setWalletAddr(addr);
    } catch (err) {
      setErrorMsg(friendlyError(err));
    }
  }

  async function handleCreateElection(e: React.FormEvent) {
    e.preventDefault();
    clearMessages();

    const validCandidates = candidates.filter((c) => c.trim());
    if (validCandidates.length < 2) {
      setErrorMsg("At least 2 candidates required");
      return;
    }

    try {
      await adminCreateElection({
        title,
        description,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        candidates: validCandidates.map((name) => ({ name: name.trim() })),
      });

      setStatusMsg("Election created successfully!");
      setShowCreate(false);
      setTitle("");
      setDescription("");
      setStartTime("");
      setEndTime("");
      setCandidates(["", ""]);
      loadElections();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  async function handleSetEligible(e: React.FormEvent) {
    e.preventDefault();
    clearMessages();

    if (!eligibleElectionId) return;

    const addresses = voterAddresses
      .split(/[\n,]+/)
      .map((a) => a.trim())
      .filter(Boolean);

    if (addresses.length === 0) {
      setErrorMsg("No valid addresses provided");
      return;
    }

    try {
      const { updated } = await adminSetEligible(
        eligibleElectionId,
        addresses,
        true
      );
      setStatusMsg(`${updated} voter(s) marked eligible`);
      setVoterAddresses("");
      setEligibleElectionId(null);
      loadElections();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  async function handlePublish(election: Election) {
    clearMessages();

    if (!walletAddr) {
      setErrorMsg("Connect your admin wallet first");
      return;
    }

    try {
      setStatusMsg("Step 1/3: Creating election on-chain...");
      const contract = await getContract();

      // Generate chain election ID from timestamp
      const chainElectionId = BigInt(Date.now());

      const startUnix = Math.floor(
        new Date(election.startTime).getTime() / 1000
      );
      const endUnix = Math.floor(
        new Date(election.endTime).getTime() / 1000
      );

      const tx1 = await contract.createElection(
        chainElectionId,
        startUnix,
        endUnix,
        election.candidates.length
      );
      await tx1.wait();

      setStatusMsg("Step 2/3: Setting eligible voters on-chain...");

      // Fetch eligible voters from backend
      const { addresses } = await adminExportEligible(election.id);

      // Set in batches to avoid gas limit
      for (let i = 0; i < addresses.length; i += BATCH_SIZE) {
        const batch = addresses.slice(i, i + BATCH_SIZE);
        const tx = await contract.setEligibleVoters(
          chainElectionId,
          batch,
          true
        );
        await tx.wait();
        setStatusMsg(
          `Step 2/3: Set eligible voters ${Math.min(i + BATCH_SIZE, addresses.length)}/${addresses.length}...`
        );
      }

      setStatusMsg("Step 3/3: Publishing to backend...");

      await adminPublishElection(
        election.id,
        chainElectionId.toString()
      );

      setStatusMsg(
        `Election published! Chain ID: ${chainElectionId.toString()}`
      );
      loadElections();
    } catch (err) {
      setErrorMsg(friendlyError(err));
    }
  }

  function handleLogout() {
    localStorage.removeItem("admin_token");
    router.push("/admin/login");
  }

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading...</div>;
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
        <div className="flex gap-3">
          {walletAddr ? (
            <span className="text-sm font-mono text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
              {walletAddr.slice(0, 6)}...{walletAddr.slice(-4)}
            </span>
          ) : (
            <button
              onClick={handleConnectWallet}
              className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg"
            >
              Connect Admin Wallet
            </button>
          )}
          <button
            onClick={handleLogout}
            className="text-gray-500 hover:text-gray-700 text-sm font-medium px-3 py-2"
          >
            Logout
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-blue-700 text-sm mb-4">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-red-700 text-sm mb-4">
          {errorMsg}
        </div>
      )}

      {/* Create Election */}
      <div className="mb-6">
        <button
          onClick={() => setShowCreate(!showCreate)}
          className="bg-green-600 hover:bg-green-700 text-white font-medium px-4 py-2 rounded-lg text-sm"
        >
          {showCreate ? "Cancel" : "+ Create Election"}
        </button>

        {showCreate && (
          <form
            onSubmit={handleCreateElection}
            className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mt-4 space-y-4"
          >
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Start Time
                </label>
                <input
                  type="datetime-local"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  End Time
                </label>
                <input
                  type="datetime-local"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Candidates
              </label>
              {candidates.map((c, i) => (
                <div key={i} className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={c}
                    onChange={(e) => {
                      const updated = [...candidates];
                      updated[i] = e.target.value;
                      setCandidates(updated);
                    }}
                    placeholder={`Candidate ${i + 1}`}
                    className="flex-1 border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {candidates.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCandidates(candidates.filter((_, j) => j !== i))
                      }
                      className="text-red-500 hover:text-red-700 px-2"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => setCandidates([...candidates, ""])}
                className="text-blue-600 hover:text-blue-800 text-sm font-medium"
              >
                + Add Candidate
              </button>
            </div>
            <button
              type="submit"
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2 rounded-lg"
            >
              Create Election
            </button>
          </form>
        )}
      </div>

      {/* Elections list */}
      <h2 className="text-lg font-semibold text-gray-900 mb-3">Elections</h2>
      <div className="space-y-4">
        {elections.map((el) => (
          <div
            key={el.id}
            className="bg-white rounded-xl shadow-sm border border-gray-200 p-5"
          >
            <div className="flex justify-between items-start mb-2">
              <div>
                <h3 className="font-semibold text-gray-900">{el.title}</h3>
                <p className="text-sm text-gray-500">
                  Status: {el.status} | Candidates: {el.candidates.length}
                  {el.chainElectionId &&
                    ` | Chain ID: ${el.chainElectionId}`}
                </p>
              </div>
              <div className="flex gap-2">
                {el.status === "DRAFT" && (
                  <>
                    <button
                      onClick={() =>
                        setEligibleElectionId(
                          eligibleElectionId === el.id ? null : el.id
                        )
                      }
                      className="text-sm bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1 rounded-lg"
                    >
                      Manage Voters
                    </button>
                    <button
                      onClick={() => handlePublish(el)}
                      className="text-sm bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded-lg"
                    >
                      Publish to Chain
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Inline eligible voters form */}
            {eligibleElectionId === el.id && (
              <form
                onSubmit={handleSetEligible}
                className="mt-4 p-4 bg-gray-50 rounded-lg border border-gray-200"
              >
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Eligible Voter Addresses (one per line or comma-separated)
                </label>
                <textarea
                  value={voterAddresses}
                  onChange={(e) => setVoterAddresses(e.target.value)}
                  rows={4}
                  placeholder="0x1234...\n0x5678..."
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 font-mono text-sm outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  className="mt-2 bg-green-600 hover:bg-green-700 text-white font-medium px-4 py-2 rounded-lg text-sm"
                >
                  Add Eligible Voters
                </button>
              </form>
            )}
          </div>
        ))}

        {elections.length === 0 && (
          <p className="text-gray-500 text-center py-8">
            No elections yet. Create one above.
          </p>
        )}
      </div>
    </div>
  );
}
