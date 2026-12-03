"""进程内滑动窗口限流。

仅用于单进程部署的登录 / 注册 / 刷新令牌保护；多实例部署时需替换为
Redis 等共享存储，否则每个实例各算一份配额。这一限制已在文档中说明。
"""

import threading
import time
from collections import defaultdict, deque

from app.core.errors import AppError


class SlidingWindowRateLimiter:
    def __init__(self, max_attempts: int, window_seconds: int) -> None:
        self.max_attempts = max(1, max_attempts)
        self.window_seconds = max(1, window_seconds)
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> deque[float]:
        bucket = self._hits[key]
        boundary = now - self.window_seconds
        while bucket and bucket[0] <= boundary:
            bucket.popleft()
        return bucket

    def hit(self, key: str) -> None:
        """记录一次尝试；超限时抛出 429。"""
        now = time.monotonic()
        with self._lock:
            bucket = self._prune(key, now)
            if len(bucket) >= self.max_attempts:
                retry_after = int(self.window_seconds - (now - bucket[0])) + 1
                raise AppError(
                    429,
                    "rate_limited",
                    f"请求过于频繁，请在 {retry_after} 秒后重试",
                )
            bucket.append(now)

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)

    def clear(self) -> None:
        with self._lock:
            self._hits.clear()
