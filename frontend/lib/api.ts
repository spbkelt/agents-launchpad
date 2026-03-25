/**
 * Agents Launchpad — API Client (Agent Fleet)
 * ──────────────────────────────────────────────
 * Single-owner multi-agent orchestration platform.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

// ── Types ─────────────────────────────────────────────────

export type AgentRole = "orchestrator" | "specialist" | "executor";
export type AgentStatus = "provisioning" | "running" | "stopped" | "error" | "destroying";
export type LLMProvider = "openai" | "anthropic" | "google";

export interface Agent {
  id: string;
  name: string;
  slug: string;
  description: string;
  role: AgentRole;
  tags: string[];
  llm_provider: LLMProvider;
  llm_model: string;
  soul_md: string;
  agent_md: string;
}

export type GatewayStatus = "provisioning" | "running" | "stopped" | "error";

export interface Gateway {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  description: string;
  preset: string | null;
  status: GatewayStatus;
  endpoint_url: string | null;
  host_port: number | null;
  cpu_limit: string;
  mem_limit: string;
  agents: Agent[];
  created_at: string;
  updated_at: string;
}

export interface AgentTreeNode {
  id: string;
  name: string;
  slug: string;
  role: AgentRole;
  status: AgentStatus;
  children: AgentTreeNode[];
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  is_admin: boolean;
  created_at: string;
}

export interface Feedback {
  id: number;
  agent_id: string;
  rating: number;
  comment: string;
  task_description: string;
  created_at: string;
}

export interface HealthStatus {
  status: string;
  version: string;
  db_connected: boolean;
  gateways_running: number;
}

// ── Token management ────────────────────────────────────

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("openclaw_token");
}

export function setToken(token: string) {
  localStorage.setItem("openclaw_token", token);
}

export function clearToken() {
  localStorage.removeItem("openclaw_token");
}

export function isAuthenticated(): boolean {
  return !!getToken();
}

// ── Fetch wrapper ───────────────────────────────────────

class APIError extends Error {
  constructor(public status: number, public detail: string) {
    super(detail);
    this.name = "APIError";
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, {
    method, headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    // Handle token expired — redirect to login
    if (res.status === 401) {
      clearToken();
      if (typeof window !== "undefined") window.location.href = "/login";
      throw new APIError(401, "Session expired");
    }

    const err = await res.json().catch(() => ({ detail: "Unknown error" }));
    // FastAPI 422 returns detail as array of objects
    const detail = typeof err.detail === 'string'
      ? err.detail
      : Array.isArray(err.detail)
        ? err.detail.map((e: any) => e.msg || e).join(', ')
        : `HTTP ${res.status}`;
    throw new APIError(res.status, detail);
  }

  if (res.status === 204) return {} as T;
  return res.json();
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body),
  delete: <T>(path: string) => request<T>("DELETE", path),
};
