# -*- coding: utf-8 -*-
"""원본 후원자 얼굴(MALE.CDS · FEMALE.CDS, 80x96)을 public/img/face/{male|female}-{번호}.png 로 뽑는다.

cds-helper 의 tools/ls12.py 로 풀고, 색은 tools/portrait_palette.txt(GamePalette 10~73)다 — 앱의 Portraits.TryGetBgra 와 같은 셈.
더한 후원자(얼굴 9000~)는 cds-helper asset/face 의 PNG 를 sync-data.mjs 가 그대로 베낀다.

쓰는 법:  python scripts/export_faces.py [cds-helper 경로]   (기본 ../cds/cds-helper)
"""
import json
import os
import sys

from PIL import Image

SRC = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join('..', 'cds', 'cds-helper'))
sys.path.insert(0, os.path.join(SRC, 'tools'))
from ls12 import Ls12  # noqa: E402

W, H = 80, 96
OUT = os.path.join('public', 'img', 'face')


def palette():
    low = [tuple(map(int, l.split(','))) for l in open(os.path.join(SRC, 'tools', 'portrait_palette.txt')) if l.strip()]
    return [(186, 186, 186)] * 10 + low + [(12, 7, 6)] * (256 - 10 - len(low))


def main():
    os.makedirs(OUT, exist_ok=True)
    pal = palette()
    sponsors = []
    for name in ('sponsors', 'sponsors-added'):
        with open(os.path.join('data', name + '.json'), encoding='utf-8') as f:
            sponsors += json.load(f)['Data']['Sponsors']
    want = {(s['IsFemale'], s['Face']) for s in sponsors if 0 <= s['Face'] < 9000}
    # 항해사 얼굴 — 인물 밑표(person-templates)의 얼굴 · 여자 칸
    with open(os.path.join('data', 'person-templates.json'), encoding='utf-8-sig') as f:
        for t in json.load(f)['Data']['Rows']:
            if 0 <= t['Face'] < 9000: want.add((t.get('Female', False), t['Face']))

    archives = {}
    done = 0
    for female, face in sorted(want):
        file = 'FEMALE.CDS' if female else 'MALE.CDS'
        archive = archives.get(file) or archives.setdefault(file, Ls12.open(os.path.join(SRC, 'CdsHelper.Support', 'Local', 'Assets', file)))
        if face >= len(archive):
            continue
        idx = archive.decode(face)
        if idx is None or len(idx) < W * H:
            continue
        img = Image.new('RGB', (W, H))
        img.putdata([pal[c] for c in idx[:W * H]])
        img.save(os.path.join(OUT, '%s-%d.png' % ('female' if female else 'male', face)), optimize=True)
        done += 1
    print('얼굴 %d장' % done)


if __name__ == '__main__':
    main()
