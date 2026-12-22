export type AuthUser = {
  id: string;
  email: string;
  createdAt: string;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: "Bearer";
};

export type AuthResponse = { user: AuthUser; tokens: AuthTokens };

export type PrismaAuthClientOptions = {
  url: string;
  projectKey: string;
  fetch?: typeof fetch;
};

export class PrismaAuthError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = "PrismaAuthError";
  }
}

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
        "x-prisma-identity-key": this.options.projectKey,
        ...init.headers,
      },
    });
    const payload = await response.json().catch(() => undefined) as
      | { error?: { message?: string; code?: string } }
      | T
      | undefined;
    if (!response.ok) {
      throw new PrismaAuthError( `Auth request failed (${response.status})`, response.status);
    }
    return payload as T;
  }
}
