export async function withRetry(task, { maxAttempts, waitMs }) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await task();
    } catch (error) {
      if (attempt >= maxAttempts) throw error;
      await new Promise((done) => setTimeout(done, waitMs));
    }
  }
}
