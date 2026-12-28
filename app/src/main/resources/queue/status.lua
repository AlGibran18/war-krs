-- KEYS: 1 waiting, 2 active
-- ARGV: 1 student id
-- Returns { position, permit expiry in ms } like join.lua, or { 0, 0 } for a student who is in neither set.
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
local expiry = tonumber(redis.call('ZSCORE', KEYS[2], ARGV[1]) or 0)
if expiry > now then return { 0, expiry } end
local rank = redis.call('ZRANK', KEYS[1], ARGV[1])
if rank then return { rank + 1, 0 } end
return { 0, 0 }
