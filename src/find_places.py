"""Makes site/data/places.json: 97 MTR stations and about 120 other places in Hong Kong with their positions.

    python -X utf8 src/find_places.py        asks for what is not yet in raw/places (one question a second)

The names of the stations come from the open data of MTR (mtr_lines_and_stations.csv). The other names were chosen by hand.
The positions come from the Location Search API of the Lands Department (www.map.gov.hk/gs/api, listed on DATA.GOV.HK).
The API gives metres in the Hong Kong 1980 Grid. latlon() turns them into degrees; the tests compare it with two addresses
for which the government's address lookup gives both."""
import collections
import csv
import io
import json
import math
import pathlib
import sys
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / 'raw' / 'places'
ASK = 'https://www.map.gov.hk/gs/api/v1.0.0/locationSearch?q={}'
STATIONS = 'https://opendata.mtr.com.hk/data/mtr_lines_and_stations.csv'

# name shown, English name, other names people use, and what to ask the API for when it writes the name differently
BY_HAND = """
又一城|Festival Walk|
新城市廣場|New Town Plaza|沙田新城市廣場 沙田新城市
時代廣場|Times Square|
海港城|Harbour City|
朗豪坊|Langham Place|
圓方|Elements|
奧海城|Olympian City|
MegaBox|MegaBox|
德福廣場|Telford Plaza|
荷里活廣場|Plaza Hollywood|
太古城中心|Cityplaza|
太古廣場|Pacific Place|
東港城|East Point City|
屯門市廣場|Tuen Mun Town Plaza|屯市|屯門市廣場第一座
青衣城|Maritime Square|
新都會廣場|Metroplaza|
荃灣廣場|Tsuen Wan Plaza|
黃埔花園|Whampoa Garden|
東薈城|Citygate|東薈城名店倉
圍方|The Wai|
希慎廣場|Hysan Place|
伊利沙伯醫院|Queen Elizabeth Hospital|QEH 伊院
瑪麗醫院|Queen Mary Hospital|QMH
威爾斯親王醫院|Prince of Wales Hospital|威院 PWH
廣華醫院|Kwong Wah Hospital|
基督教聯合醫院|United Christian Hospital|聯合醫院
將軍澳醫院|Tseung Kwan O Hospital|
屯門醫院|Tuen Mun Hospital|
瑪嘉烈醫院|Princess Margaret Hospital|
北區醫院|North District Hospital|
仁濟醫院|Yan Chai Hospital|
律敦治醫院|Ruttonjee Hospital|
明愛醫院|Caritas Medical Centre|
博愛醫院|Pok Oi Hospital|
天水圍醫院|Tin Shui Wai Hospital|
九龍醫院|Kowloon Hospital|
東區尤德夫人那打素醫院|Pamela Youde Nethersole Eastern Hospital|東區醫院
雅麗氏何妙齡那打素醫院|Alice Ho Miu Ling Nethersole Hospital|大埔那打素醫院 那打素醫院
香港兒童醫院|Hong Kong Children's Hospital|兒童醫院
香港會議展覽中心|Hong Kong Convention and Exhibition Centre|會展中心 灣仔會展 HKCEC
香港文化中心|Hong Kong Cultural Centre|文化中心
香港歷史博物館|Hong Kong Museum of History|歷史博物館
香港科學館|Hong Kong Science Museum|科學館
香港大球場|Hong Kong Stadium|大球場
啟德體育園|Kai Tak Sports Park|
香港中央圖書館|Hong Kong Central Library|中央圖書館
維多利亞公園|Victoria Park|維園
黃大仙祠|Wong Tai Sin Temple|嗇色園黃大仙祠 黃大仙廟
沙田馬場|Sha Tin Racecourse|
跑馬地馬場|Happy Valley Racecourse|
香港科學園|Hong Kong Science Park|科學園
數碼港|Cyberport|
香港中文大學|The Chinese University of Hong Kong|中文大學 中大 CUHK
香港理工大學|The Hong Kong Polytechnic University|理工大學 理大 PolyU
香港城市大學|City University of Hong Kong|城市大學 城大 CityU
香港浸會大學|Hong Kong Baptist University|浸會大學 浸大 HKBU
香港科技大學|The Hong Kong University of Science and Technology|科技大學 科大 HKUST
嶺南大學|Lingnan University|嶺大
香港教育大學|The Education University of Hong Kong|教育大學 教大
入境事務大樓|Immigration Tower|
西貢公眾碼頭|Sai Kung Public Pier|西貢 西貢碼頭 西貢市 西貢市中心
赤柱廣場|Stanley Plaza|赤柱 赤柱市集
香港仔中心|Aberdeen Centre|香港仔
跑馬地|Happy Valley|
山頂廣場|Peak Galleria|山頂 太平山頂
淺水灣泳灘|Repulse Bay Beach|淺水灣
赤鱲角香港國際機場|Hong Kong International Airport|香港國際機場 赤鱲角機場
愛民邨|Oi Man Estate|
秀茂坪邨|Sau Mau Ping Estate|秀茂坪
慈雲山中心|Tsz Wan Shan Shopping Centre|慈雲山
馬頭圍邨|Ma Tau Wai Estate|馬頭圍
青衣邨|Tsing Yi Estate|
石圍角邨|Shek Wai Kok Estate|
小西灣邨|Siu Sai Wan Estate|小西灣
國際金融中心|International Finance Centre|ifc IFCMall 國金 國金中心
環球貿易廣場|International Commerce Centre|ICC
香港西九龍站|Hong Kong West Kowloon Station|西九龍站 高鐵站 西九高鐵站 西九龍高鐵站 西九站 WestKowloonStation
啟德郵輪碼頭|Kai Tak Cruise Terminal|郵輪碼頭 CruiseTerminal
K11 MUSEA|K11 MUSEA|
K11|K11 Art Mall|K11購物藝術館
葵涌廣場|Kwai Chung Plaza|
葵青貨櫃碼頭|Kwai Tsing Container Terminals|貨櫃碼頭 葵涌貨櫃碼頭 葵涌碼頭|一號貨櫃碼頭
港怡醫院|Gleneagles Hospital Hong Kong|港怡
養和醫院|Hong Kong Sanatorium and Hospital|養和
香港浸信會醫院|Hong Kong Baptist Hospital|浸信會醫院 浸會醫院
聖德肋撒醫院|St. Teresa's Hospital|法國醫院
太子大廈|Prince's Building|
中環廣場|Central Plaza|
太古城|Taikoo Shing|
太古坊|Taikoo Place|
九龍城|Kowloon City|九龍城廣場|九龍城廣場
新蒲崗|San Po Kong|新蒲崗廣場|新蒲崗廣場
信德中心|Shun Tak Centre|港澳碼頭
中環碼頭|Central Pier|中環渡輪碼頭
屯門碼頭|Tuen Mun Ferry Pier|屯門渡輪碼頭
大埔工業邨|Tai Po Industrial Estate|大埔工業村|大埔工業邨 (別稱)
元朗工業邨|Yuen Long Industrial Estate|元朗工業村|元朗工業邨 (別稱)
鴨脷洲|Ap Lei Chau|
薄扶林|Pok Fu Lam|薄扶林村
石澳|Shek O|石澳泳灘|石澳泳灘
清水灣|Clear Water Bay|清水灣第二灣泳灘|清水灣第二灣泳灘
深水灣|Deep Water Bay|深水灣泳灘|深水灣泳灘
沙頭角|Sha Tau Kok|沙頭角墟
流浮山|Lau Fau Shan|
打鼓嶺|Ta Kwu Ling||打鼓嶺警署
錦田|Kam Tin|錦田市
洪水橋|Hung Shui Kiu||洪水橋站
深井|Sham Tseng|
長洲|Cheung Chau|長洲碼頭|長洲渡輪碼頭
坪洲|Peng Chau|坪洲碼頭|坪洲渡輪碼頭
南丫島|Lamma Island|榕樹灣 榕樹灣碼頭|榕樹灣渡輪碼頭
梅窩|Mui Wo|梅窩碼頭|梅窩渡輪碼頭 (前稱)
大澳|Tai O|
愉景灣|Discovery Bay|
昂坪|Ngong Ping|昂坪市集
深圳灣口岸|Shenzhen Bay Port|深圳灣
香園圍口岸|Heung Yuen Wai Boundary Control Point|香園圍 蓮塘口岸 蓮塘|香園圍口岸公廁(I)
文錦渡口岸|Man Kam To Control Point|文錦渡|文錦渡管制站
港珠澳大橋香港口岸|Hong Kong-Zhuhai-Macao Bridge Hong Kong Port|港珠澳大橋 大橋口岸 HZMB
""".strip().splitlines()

# signs of place names that no text of the official list has in both forms; the last ones are two ways to write one traditional sign
BY_HAND_LONG, BY_HAND_SHORT = '鰂鑽銅鑼瀝騏驥龍學園醫聖書禮賢愛溫寧潔倉淺齡歷議臺裏裡茘', '鲗钻铜锣沥骐骥龙学园医圣书礼贤爱温宁洁仓浅龄历议台里里荔'
# Of stations: other names, short names, old spellings, and slips that people type every day. English ones are written without a space.
OTHER_NAMES = {'尖沙咀': '尖沙嘴 尖咀 TST', '尖東': 'TSTEast 尖沙咀東', '大埔墟': '大埔 TaiPo', '將軍澳': '將軍澳市中心 將軍奧 TKO', '觀塘': '官塘', '深水埗': '深水埔 深水步 SSP', '銅鑼灣': '銅羅灣 銅鑼環 CWB',
               '鰂魚涌': '則魚涌 側魚涌 鯽魚涌', '油麻地': '油蔴地 YMT', '杏花邨': '杏花村', '炮台山': '炮臺山', '石硤尾': '石峽尾', '宋皇臺': '宋皇台 宋王臺', '九龍灣': '九龍環', '香港大學': '港大 HongKongUniversity TheUniversityofHongKong'}
VARIANT = str.maketrans({'茘': '荔'})


def latlon(east, north):
    """Hong Kong 1980 Grid -> WGS 84, by the formulas and constants of the Lands Department. Good to about a metre."""
    a, e2, m0 = 6378388.0, 6.722670022e-3, 2468395.723
    lat0, lon0 = math.radians(22 + 18 / 60 + 43.68 / 3600), math.radians(114 + 10 / 60 + 42.80 / 3600)
    a0 = 1 - e2 / 4 - 3 * e2 ** 2 / 64
    a2, a4 = 3 / 8 * (e2 + e2 ** 2 / 4), 15 / 256 * e2 ** 2
    want = north - 819069.80 + m0
    lat = lat0
    for _ in range(12):
        lat += (want - a * (a0 * lat - a2 * math.sin(2 * lat) + a4 * math.sin(4 * lat))) / (a * a0)
    s, t = math.sin(lat), math.tan(lat)
    nu, rho = a / math.sqrt(1 - e2 * s * s), a * (1 - e2) / (1 - e2 * s * s) ** 1.5
    d = (east - 836694.05) / nu
    lon80 = lon0 + (d - d ** 3 / 6 * (nu / rho + 2 * t * t)) / math.cos(lat)
    lat80 = lat - t * nu / rho * d * d / 2
    return math.degrees(lat80) - 5.5 / 3600, math.degrees(lon80) + 8.8 / 3600


def ask(name):
    file = RAW / f'{name}.json'
    if not file.exists():
        RAW.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(ASK.format(urllib.parse.quote(name)), headers={'User-Agent': 'open-data-reader'}), timeout=30) as answer:
            file.write_bytes(answer.read())
        time.sleep(1)
    text = file.read_text('utf-8').strip()
    return json.loads(text) if text else []


def pick(found, names):
    """The answer whose name is one of `names`, the first name first. When two districts have a place of that name, the one whose English name fits too."""
    same = [one for one in found if one['nameZH'].replace(' ', '') == names[0].replace(' ', '')]
    if len({one['districtZH'] for one in same}) > 1:
        for one in same:
            if one['nameEN'].lower() == names[1].lower():
                return one
    for name in names:
        for one in found:
            if one['nameZH'].replace(' ', '').lower() == name.replace(' ', '').lower() or one['nameEN'].lower() == name.lower():
                return one
    return None


def signs(names):
    """Pairs of a traditional and a simplified sign, for searches in either. The official list gives each text in both, sign by sign."""
    pairs = {}
    for one in json.loads((ROOT / 'raw' / 'info.json').read_bytes().decode('utf-8-sig'))['car_park']:
        for field in ('name', 'district', 'displayAddress', 'remark'):
            long, short = one.get(f'{field}_tc') or '', one.get(f'{field}_sc') or ''
            if len(long) == len(short):
                for a, b in zip(long, short):
                    if a != b and '\u3400' <= a <= '\u9fff':
                        pairs.setdefault(a, collections.Counter())[b] += 1
    pairs = {a: found.most_common(1)[0][0] for a, found in pairs.items()}
    pairs.update(zip(BY_HAND_LONG, BY_HAND_SHORT))
    used = {sign for name in names for sign in name}
    return ''.join(a + b for a, b in sorted(pairs.items()) if a in used or a in BY_HAND_LONG)


def main():
    file = RAW / 'stations.csv'
    if not file.exists():
        RAW.mkdir(parents=True, exist_ok=True)
        file.write_bytes(urllib.request.urlopen(STATIONS, timeout=30).read())
    rows = csv.reader(io.StringIO(file.read_text('utf-8-sig')))
    stations = {row[4]: row[5] for row in rows if len(row) > 5 and row[4] and row[4] != 'Chinese Name'}
    out, missing = [], []
    for written, english in stations.items():
        name = written.translate(VARIANT)
        one = pick(ask(f'港鐵{name}站'), [f'港鐵{name}站', f'{name}站', f'MTR {english} Station']) or pick(ask(f'{name}站'), [f'{name}站', f'港鐵{name}站'])
        if not one:
            missing.append(name)
            continue
        lat, lon = latlon(one['x'], one['y'])
        out.append(['station', name, english, OTHER_NAMES.get(name, ''), one['districtZH'] or '', round(lat, 5), round(lon, 5)])
    for text in BY_HAND:
        name, english, others, written = (text + '|').split('|')[:4]
        found = ask(written or name)
        one = pick(found, [written or name, english, *others.split()])
        if not one:
            missing.append((name, [x['nameZH'] for x in found[:6]]))
            continue
        lat, lon = latlon(one['x'], one['y'])
        out.append(['place', name, english, others, one['districtZH'] or '', round(lat, 5), round(lon, 5)])
    print(len(out), 'places; without a position:', missing)
    schools = json.loads((ROOT / 'site' / 'data' / 'schools.json').read_text('utf-8'))['places']
    parks = json.loads((ROOT / 'site' / 'data' / 'carparks.json').read_text('utf-8'))['cp'].values()
    names = [one[1] + one[3] for one in out] + [one[0] for one in schools] + [one[0] for one in parks]
    target = ROOT / 'site' / 'data' / 'places.json'
    target.write_text(json.dumps({
        'source': 'Names of the stations: MTR Corporation, open data (mtr_lines_and_stations.csv). The other names were chosen by hand. Positions: Lands Department, Location Search API, DATA.GOV.HK. Asked on 25 December 2026',
        'columns': ['kind', 'name_tc', 'name_en', 'other names', 'district_tc', 'latitude', 'longitude'], 'signs': signs(names), 'places': out}, ensure_ascii=False, separators=(',', ':')) + '\n', 'utf-8', newline='\n')


if __name__ == '__main__':
    if len(sys.argv) > 1:
        print(latlon(*map(float, sys.argv[1:3])))
    else:
        main()
