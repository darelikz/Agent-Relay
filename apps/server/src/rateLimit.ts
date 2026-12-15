export class AttemptLimiter {
  private readonly attempts = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit = 10,
    private readonly windowMs = 15 * 60 * 1000,
    private readonly now = () => Date.now(),
  ) {}

  limited(key: string): boolean {
    const attempt = this.attempts.get(key);
    return Boolean(attempt && attempt.resetAt > this.now() && attempt.count >= this.limit);
  }

  record(key: string): void {
    const now = this.now();
    if (this.attempts.size >= 10000) {
      for (const [address, value] of this.attempts) if (value.resetAt <= now) this.attempts.delete(address);
      if (this.attempts.size >= 10000) this.attempts.delete(this.attempts.keys().next().value ?? '');
    }
    const attempt = this.attempts.get(key);
    if (!attempt || attempt.resetAt <= now) this.attempts.set(key, { count: 1, resetAt: now + this.windowMs });
    else attempt.count += 1;
  }

  clear(key: string): void {
    this.attempts.delete(key);
  }
}
