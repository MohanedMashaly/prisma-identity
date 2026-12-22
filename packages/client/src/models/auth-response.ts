import type { Token } from "./token.js";
import type { User } from "./user.js";

export type AuthResponse = {
  user: User;
  tokens: Token;
};
