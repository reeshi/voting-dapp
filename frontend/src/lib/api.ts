const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_URL}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }

  return res.json();
}

function authHeaders(): HeadersInit {
  const token =
    typeof window !== "undefined" ? localStorage.getItem("admin_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// ── Public API ──────────────────────────────────────────────────────

export interface Candidate {
  id: string;
  candidateIndex: number;
  name: string;
  imageUrl: string | null;
}

export interface Election {
  id: string;
  chainElectionId: string | null;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  status: string;
  candidates: Candidate[];
}

export async function getElections(): Promise<Election[]> {
  return apiFetch("/elections");
}

export async function getElection(id: string): Promise<Election> {
  return apiFetch(`/elections/${id}`);
}

export async function checkEligibility(
  electionId: string,
  address: string
): Promise<{ eligible: boolean }> {
  return apiFetch(`/elections/${electionId}/eligibility/${address}`);
}

// ── Admin API ───────────────────────────────────────────────────────

export async function adminLogin(
  email: string,
  password: string
): Promise<{ token: string; email: string }> {
  return apiFetch("/admin/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function adminGetElections(): Promise<Election[]> {
  return apiFetch("/admin/elections", { headers: authHeaders() });
}

export async function adminCreateElection(data: {
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  candidates: { name: string; imageUrl?: string }[];
}): Promise<Election> {
  return apiFetch("/admin/elections", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
}

export async function adminUpdateElection(
  id: string,
  data: Record<string, string>
): Promise<Election> {
  return apiFetch(`/admin/elections/${id}`, {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
}

export async function adminSetEligible(
  electionId: string,
  addresses: string[],
  isEligible: boolean
): Promise<{ updated: number }> {
  return apiFetch(`/admin/elections/${electionId}/eligible`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ addresses, isEligible }),
  });
}

export async function adminPublishElection(
  electionId: string,
  chainElectionId: string
): Promise<Election> {
  return apiFetch(`/admin/elections/${electionId}/publish`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ chainElectionId }),
  });
}

export async function adminExportEligible(
  electionId: string
): Promise<{ addresses: string[]; count: number }> {
  return apiFetch(`/admin/elections/${electionId}/export-eligible`, {
    headers: authHeaders(),
  });
}
