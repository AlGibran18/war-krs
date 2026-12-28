-- KEYS: 1 waiting, 2 arrival counter, 3 active
-- ARGV: 1 student id
-- Returns { position, permit expiry in ms }. An admitted student has position 0, a waiting one expiry 0.
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
local expiry = tonumber(redis.call('ZSCORE', KEYS[3], ARGV[1]) or 0)
if expiry > now then return { 0, expiry } end
-- The permit has just expired and was not removed yet, so the student starts again at the end.
redis.call('ZREM', KEYS[3], ARGV[1])
if not redis.call('ZSCORE', KEYS[1], ARGV[1]) then
  redis.call('ZADD', KEYS[1], redis.call('INCR', KEYS[2]), ARGV[1])
end
return { redis.call('ZRANK', KEYS[1], ARGV[1]) + 1, 0 }
