"""The Hong Kong rules at one place: which car park within 400 m passes, and why the others do not. It uses the rules of src/count.py.

    python -X utf8 src/near.py 22.3124 114.2275 [height of the car in metres]

The numbers are those of the last reading in data/readings.json, so this is no live service. No package needed. The page in site/ has the same rules in site/js/rules.js."""
import sys

import count as c

ENOUGH = 5  # as in Still Counting


def verdict(code, i=c.LIVE, car=c.VAN_M):
    """('yes' | 'ask' | 'no', reason in Chinese) for one car park."""
    now, limit = c.number(code, i), c.CARS[code]['height']
    if now is None:
        return 'no', '沒有數字'
    if c.GROUPS[code, i] == 'still':
        return 'no', '停住不動'
    if not c.fresh(code, i):
        return 'no', '更新時間超過一小時'
    if now < ENOUGH:
        return 'no', f'少於{ENOUGH}個'
    if limit is not None and limit < car + c.SPARE_M - 1e-9:
        return 'no', '限高沒有餘量' if limit >= car else '不夠高'
    if c.GROUPS[code, i] == 'not_compared':
        return 'no', '讀數太少'
    return ('ask', '限高未列明') if limit is None else ('yes', '通過檢查')


def near(lat, lon, i=c.LIVE, car=c.VAN_M):
    """Every car park of the feed within 400 m, the nearest one first."""
    return [{'code': code, 'name': c.CARS[code]['name_tc'], 'metres': round(d), 'number': c.number(code, i), 'or_more': c.number(code, i) is not None and c.is_cap(code, i),
             'limit': c.CARS[code]['height'], 'verdict': verdict(code, i, car)} for d, code in c.neighbours([(lat, lon)], c.NEAR_M)[0]]


def main():
    lat, lon = map(float, sys.argv[1:3])
    found = near(lat, lon, car=float(sys.argv[3]) if len(sys.argv) > 3 else c.VAN_M)
    print(f"讀數:{c.DATA['times'][c.LIVE].replace('T', ' ')},私家車時租車位,{c.NEAR_M}米(直線)內{len(found)}個停車場")
    for one in found:
        number = '沒有數字' if one['number'] is None else f"{one['number']}{'或以上(推斷)' if one['or_more'] else ''}"
        print(f"{one['metres']:>4}米  {one['name']}  {number}  限高{one['limit'] or '未列明'}  {one['verdict'][1]}")
    good = [one['name'] for one in found if one['verdict'][0] == 'yes']
    print('去這裏:' + good[0] + (f',後備:{good[1]}' if len(good) > 1 else ',沒有後備') if good else '附近沒有通過檢查的停車場')


if __name__ == '__main__':
    main()
