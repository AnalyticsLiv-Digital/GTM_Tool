import { cookies } from "next/headers";
import { verifyToken, type TokenPayload } from "@/lib/auth";

/** The signed-in app user, taken only from the verified `auth_token` cookie. */
export async function getSessionUser(): Promise<TokenPayload | null> {
  const token = (await cookies()).get("auth_token")?.value;
  return token ? verifyToken(token) : null;
}
