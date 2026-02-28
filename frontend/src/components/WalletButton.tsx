"use client";

import { useState, useEffect } from "react";
import { connectWallet, friendlyError } from "@/lib/web3";

export default function WalletButton({
  onConnect,
}: {
  onConnect?: (address: string) => void;
}) {
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Listen for account changes
  useEffect(() => {
    if (!window.ethereum) return;

    const handleChange = (...args: unknown[]) => {
      const accounts = args[0] as string[];
      if (accounts.length === 0) {
        setAddress(null);
      } else {
        setAddress(accounts[0]);
        onConnect?.(accounts[0]);
      }
    };

    window.ethereum.on("accountsChanged", handleChange);
    return () => window.ethereum?.removeListener("accountsChanged", handleChange);
  }, [onConnect]);

  async function handleConnect() {
    setError("");
    setLoading(true);
    try {
      const addr = await connectWallet();
      setAddress(addr);
      onConnect?.(addr);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  }

  if (address) {
    return (
      <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg px-4 py-2">
        <div className="w-2 h-2 bg-green-500 rounded-full" />
        <span className="text-sm font-mono text-green-800">
          {address.slice(0, 6)}...{address.slice(-4)}
        </span>
      </div>
    );
  }

  return (
    <div>
      <button
        onClick={handleConnect}
        disabled={loading}
        className="bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium px-4 py-2 rounded-lg transition-colors"
      >
        {loading ? "Connecting..." : "Connect Wallet"}
      </button>
      {error && <p className="text-red-600 text-sm mt-1">{error}</p>}
    </div>
  );
}
