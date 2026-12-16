"""Decode SvelteKit `__data.json` payloads.

The format is a flat pool: the first slot of a node's `data` array is the root
value, every integer is an index into that same array, and containers hold
indices. A dereferenced integer is a literal; only containers need walking.
"""
import json


def _walk(pool, value, depth=0):
    if depth > 32:
        return None
    if isinstance(value, int) and not isinstance(value, bool):
        if value <= 0 or value >= len(pool):
            return None
        got = pool[value]
        if isinstance(got, (dict, list)):
            return _walk(pool, got, depth + 1)
        return got
    if isinstance(value, dict):
        return {k: _walk(pool, v, depth + 1) for k, v in value.items()}
    if isinstance(value, list):
        return [_walk(pool, v, depth + 1) for v in value]
    return value


def decode_node(path, index=1):
    nodes = json.load(open(path))['nodes']
    pool = nodes[index]['data']
    return _walk(pool, pool[0] if index == 0 else pool[1])


def decode_all(path):
    nodes = json.load(open(path))['nodes']
    return [_walk(n['data'], n['data'][0]) for n in nodes]


if __name__ == '__main__':
    import sys
    print(json.dumps(decode_node(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1), indent=1)[:1500])
