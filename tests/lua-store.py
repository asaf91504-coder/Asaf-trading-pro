"""Local command adapter for exercising the actual Redis Lua scripts in Lua 5.1."""
import json
import os
import sys
import time
from lupa.lua51 import LuaRuntime, lua_type

path = sys.argv[1]
state = json.load(open(path)) if os.path.exists(path) else {}
lua = LuaRuntime(unpack_returned_tuples=True)

def to_lua(value):
    if isinstance(value, dict):
        return lua.table_from({key: to_lua(item) for key, item in value.items()})
    if isinstance(value, list):
        return lua.table_from([to_lua(item) for item in value])
    return value

def to_python(value):
    if lua_type(value) != 'table':
        return value
    keys = list(value.keys())
    if keys and all(isinstance(k, (int, float)) for k in keys) and sorted(keys) == list(range(1, len(keys) + 1)):
        return [to_python(value[k]) for k in range(1, len(keys) + 1)]
    return {str(k): to_python(value[k]) for k in keys}

def command(op, *args):
    global state
    op = op.upper()
    if op == 'FLUSHDB':
        state = {}
        return 'OK'
    if op == 'GET':
        return state.get(args[0], False)
    if op == 'EXISTS':
        return int(args[0] in state)
    if op == 'SET':
        if 'NX' in args[2:] and args[0] in state:
            return False
        state[args[0]] = args[1]
        return 'OK'
    if op == 'DEL':
        count = sum(key in state for key in args)
        for key in args:
            state.pop(key, None)
        return count
    if op in ('INCR', 'DECR'):
        value = int(state.get(args[0], '0')) + (1 if op == 'INCR' else -1)
        state[args[0]] = str(value)
        return value
    if op == 'EXPIRE':
        return int(args[0] in state)
    if op == 'SREM':
        return 0
    if op == 'TIME':
        return to_lua([str(int(time.time())), '0'])
    if op == 'EVAL':
        script, count, *values = args
        count = int(count)
        lua.globals().KEYS = to_lua(values[:count])
        lua.globals().ARGV = to_lua(values[count:])
        return lua.execute(script)
    raise ValueError('Unsupported test command ' + op)

lua.globals().redis = lua.table_from({'call': command})
lua.globals().cjson = lua.table_from({'decode': lambda value: to_lua(json.loads(value)), 'encode': lambda value: json.dumps(to_python(value), ensure_ascii=False, separators=(',', ':'))})
try:
    result = to_python(command(*json.load(sys.stdin)))
    with open(path, 'w') as output:
        json.dump(state, output)
    print(json.dumps(result))
except Exception as error:
    print(json.dumps({'error': str(error)}))
