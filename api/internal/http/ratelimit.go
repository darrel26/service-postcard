package httpapi

import (
	"sync"
	"time"
)

type ipWindow struct {
	count   int
	resetAt time.Time
}

// IPRateLimiter enforces a fixed-window request cap per client IP.
type IPRateLimiter struct {
	mu      sync.Mutex
	limit   int
	window  time.Duration
	entries map[string]*ipWindow
	nowFunc func() time.Time
}

func NewIPRateLimiter(limit int, window time.Duration) *IPRateLimiter {
	if limit <= 0 {
		limit = 10
	}
	if window <= 0 {
		window = time.Minute
	}
	return &IPRateLimiter{
		limit:   limit,
		window:  window,
		entries: make(map[string]*ipWindow),
		nowFunc: time.Now,
	}
}

func (l *IPRateLimiter) Allow(ip string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.nowFunc()
	entry, ok := l.entries[ip]
	if !ok || now.After(entry.resetAt) {
		l.entries[ip] = &ipWindow{
			count:   1,
			resetAt: now.Add(l.window),
		}
		if len(l.entries) > 4096 {
			for k, v := range l.entries {
				if now.After(v.resetAt) {
					delete(l.entries, k)
				}
			}
		}
		return true
	}

	if entry.count >= l.limit {
		return false
	}
	entry.count++
	return true
}
