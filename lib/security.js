import { redis } from "./redis";

export async function rateLimit(email) {
  const key = `rl:${email}`;
  const count = await redis.incr(key);

  if (count === 1) {
    await redis.expire(key, 60);
  }

  return count <= 5;
}
