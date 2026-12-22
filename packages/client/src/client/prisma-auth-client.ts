import type { AuthResponse } from "../models/auth-response.js";
import { PrismaAuthError } from "../errors/prisma-auth-error.js";

export type PrismaAuthClientOptions = {
  url: string;
  projectKey: string;
  fetch?: typeof fetch;
};

export class PrismaAuthClient {
  private readonly requestFetch: typeof fetch;
  private readonly baseUrl: string;

  constructor(private readonly options: PrismaAuthClientOptions) {
    this.baseUrl = options.url.replace(/\/$/, "");
    this.requestFetch = options.fetch ?? fetch;
  }

  signUp(input: { email: string; password: string }): Promise<AuthResponse> {
    return this.request("/v1/signup", { method: "POST", body: JSON.stringify(input) });
  }

  signIn(input: { email: string; password: string }): Promise<AuthResponse> {
    return this.request("/v1/login", { method: "POST", body: JSON.stringify(input) });
  }

  refresh(refreshToken: string): Promise<AuthResponse> {
    return this.request("/v1/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
  }

  async signOut(refreshToken: string): Promise<void> {
    await this.request("/v1/logout", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const response = await this.requestFetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        "x-prisma-auth-project": this.options.projectKey,
        ...init.headers,
      },
    });
    const payload = await response.json().catch(() => undefined) as
      | { error?: { message?: string; code?: string } }
      | T
      | undefined;
    if (!response.ok) {
      throw new PrismaAuthError(
        `Auth request failed (${response.status})`,
        response.status,
      );
    }
    return payload as T;
  }
}
