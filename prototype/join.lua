-- KEYS: 1 waiting, 2 arrival counter, 3 active
-- ARGV: 1 student id
-- Returns -1 when the student is already admitted, else the 1-based position.
if redis.call('ZSCORE', KEYS[3], ARGV[1]) then return -1 end
if not redis.call('ZSCORE', KEYS[1], ARGV[1]) then
  redis.call('ZADD', KEYS[1], redis.call('INCR', KEYS[2]), ARGV[1])
end
return redis.call('ZRANK', KEYS[1], ARGV[1]) + 1
