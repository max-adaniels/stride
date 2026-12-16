import "server-only";
import { rateLimit, TOO_MANY, type Bucket } from "@/lib/rate-limit";

/** For server actions, after their session check: the message to show when over the limit, else null. */
export async function limitAction(bucket: Bucket, userId: string): Promise<string | null> {
  const result = await rateLimit(bucket, userId);
  return result.ok ? null : TOO_MANY;
}
