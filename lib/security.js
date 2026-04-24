import { redis } from "./redis";

export async function rateLimit(email) {
  const key = `ratelimit:${email}`;
  const count = await redis.incr(key);

  if (count === 1) {
    await redis.expire(key, 60); // 1 phút
  }

  return count <= 3;
}
