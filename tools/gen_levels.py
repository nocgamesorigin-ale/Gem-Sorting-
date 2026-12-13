# Sinh levels.js từ config gốc đã giải mã (_orig_config/*.json).
# Dùng: python3 tools/gen_levels.py [số màn, mặc định 200]
import json, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def L(n):
    return json.loads(open(os.path.join(ROOT, '_orig_config', n + '.json'), encoding='utf-8-sig').read())['Datas']

N = int(sys.argv[1]) if len(sys.argv) > 1 else 200
levels = L('LevelConfig')[:N]
maps = {int(m['Id']): m for m in L('MapConfig')}
tinfo = {t['ID']: t for t in L('TableInfoConfig')}

out = []
for l in levels:
    m = maps[l['MapId']]
    t = tinfo.get(l['TableType'], tinfo[888])
    show = max(1, min(4, t['pathShowNum'] or 4))            # số bàn hiện (PdpxRoundTableMgr.UpvQ)
    cap = t['pathItemNum'][0]                                # lỗ mỗi bàn
    unlocked = min(show, t['pathItemNum'][1] if len(t['pathItemNum']) > 1 else 2)  # bàn mở sẵn
    o = {
        'id': l['ID'], 'mapId': l['MapId'], 'time': l['LimitTime'], 'hard': l['Hard'],
        'sel': l['TableSelectNum'], 'tbl': [show, unlocked, cap], 'map': m['NEWMAP'],
    }
    # blocker gốc (ElementMgr): toạ độ "x_y" -> hàng = y - size[0], cột = x - size[1] (hàng 0 = dưới cùng)
    size = m['size'] if isinstance(m['size'], list) else json.loads(m['size'])
    el = {}
    for k_src, k_dst in [('Mark', 'mark'), ('Ice', 'ice'), ('IceGroup', 'iceGroup'), ('Wood', 'wood'),
                         ('JigsawAll', 'jigAll'), ('JigsawRange', 'jigRange'), ('JigsawSize', 'jigSize')]:
        v = m.get(k_src)
        if v not in (None, '', '[]'): el[k_dst] = v
    if el:
        el['off'] = [size[0], size[1]]
        o['el'] = el
    out.append(o)

with open(os.path.join(ROOT, 'levels.js'), 'w', encoding='utf-8') as f:
    f.write('// Sinh tự động bởi tools/gen_levels.py từ LevelConfig/MapConfig/TableInfoConfig gốc.\n')
    f.write('// map: hàng cách nhau ";", ô cách nhau ",", "A_B" = màu nền đích A + màu hạt B (ColorID = piece_N),\n')
    f.write('// "0" = không có ô, "×n" = lặp n lần. Hàng đầu tiên nằm DƯỚI CÙNG màn hình.\n')
    f.write('window.LEVELS = [\n')
    for o in out:
        f.write(json.dumps(o, ensure_ascii=False, separators=(',', ':')) + ',\n')
    f.write('];\n')
print('wrote', len(out), 'levels')
