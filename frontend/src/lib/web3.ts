import { BrowserProvider, Contract, JsonRpcSigner } from "ethers";
import { VOTING_ABI } from "./contract-abi";

const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || "";
const CHAIN_ID = parseInt(process.env.NEXT_PUBLIC_CHAIN_ID || "31337", 10);

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on: (event: string, cb: (...args: unknown[]) => void) => void;
      removeListener: (event: string, cb: (...args: unknown[]) => void) => void;
    };
  }
}

export async function connectWallet(): Promise<string> {
  if (!window.ethereum) {
    throw new Error("MetaMask is not installed. Please install MetaMask to continue.");
  }

  const accounts = (await window.ethereum.request({
    method: "eth_requestAccounts",
  })) as string[];

  // Check network
  const chainId = (await window.ethereum.request({
    method: "eth_chainId",
  })) as string;

  if (parseInt(chainId, 16) !== CHAIN_ID) {
    throw new Error(
      `Wrong network. Please switch to chain ID ${CHAIN_ID} (${CHAIN_ID === 31337 ? "Hardhat localhost" : "configured network"}).`
    );
  }

  return accounts[0];
}

export function getProvider(): BrowserProvider {
  if (!window.ethereum) throw new Error("MetaMask not found");
  return new BrowserProvider(window.ethereum);
}

export async function getSigner(): Promise<JsonRpcSigner> {
  const provider = getProvider();
  return provider.getSigner();
}

export async function getContract(signerOrProvider?: JsonRpcSigner): Promise<Contract> {
  const sop = signerOrProvider || (await getSigner());
  return new Contract(CONTRACT_ADDRESS, VOTING_ABI, sop);
}

// Friendly error messages for common MetaMask/contract errors
export function friendlyError(err: unknown): string {
  const msg = (err as { reason?: string; message?: string })?.reason
    || (err as { message?: string })?.message
    || "Unknown error";

  if (msg.includes("user rejected")) return "Transaction was rejected by user.";
  if (msg.includes("insufficient funds")) return "Insufficient funds for gas.";
  if (msg.includes("Already voted")) return "You have already voted in this election.";
  if (msg.includes("Not eligible")) return "You are not eligible to vote in this election.";
  if (msg.includes("not started")) return "This election has not started yet.";
  if (msg.includes("has ended")) return "This election has already ended.";
  if (msg.includes("Invalid candidate")) return "Invalid candidate selection.";
  if (msg.includes("Wrong network")) return msg;
  if (msg.includes("MetaMask")) return msg;

  return msg;
}
