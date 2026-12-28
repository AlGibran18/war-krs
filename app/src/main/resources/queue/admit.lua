-- KEYS: 1 waiting, 2 active
-- ARGV: 1 maximum active students, 2 permit lifetime in ms
-- Returns the admitted students as a flat list: id, arrival number, id, arrival number, ...
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', now)
local free = tonumber(ARGV[1]) - redis.call('ZCARD', KEYS[2])
if free <= 0 then return {} end
local admitted = redis.call('ZPOPMIN', KEYS[1], free)
for i = 1, #admitted, 2 do
  redis.call('ZADD', KEYS[2], now + tonumber(ARGV[2]), admitted[i])
end
return admitted
