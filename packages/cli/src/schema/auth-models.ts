export const generatedNames = ["User", "UserRole"] as const;

export const authRelatedNames = [
  "Admin", "Account", "RefreshToken", "VerificationToken", "PasswordResetToken",
  "MfaMethod", "RecoveryCode", "Role", "Permission", "UserRoleAssignment"
] as const;

export const authSchema = `model User {
  id           String    @id @default(uuid())
  email        String    @unique
  passwordHash String
  role         UserRole  @default(USER)
  verifiedAt   DateTime?
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt
}

enum UserRole {
  USER
  ADMIN
}
`;
