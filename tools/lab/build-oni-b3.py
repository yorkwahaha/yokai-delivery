"""Build the Night Town C3-B3 raster atlases from runtime references and ImageGen drawings."""

import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'art/stage1-night-town/boss-motion/c3b3'
RUNTIME = ROOT / 'art/dev-runtime/img/enemies/night-town-boss'
REFERENCES = ROOT / 'assets/img/enemies/night-town-boss'
CELL = 256
PIVOT = (128, 232)
REFERENCE = {
    'guard': ('gait', 7, 4), 'run': ('gait', 2, 2), 'air': ('pursuit', 2, 2),
    'land': ('motion', 2, 2), 'spin': ('pursuit', 0, 0), 'rush': ('motion', 2, 5),
    'settle': ('motion', 2, 3),
}
# Hand-registered ground X in the source sheets. Weapons never determine horizontal registration.
SOURCES = {
    'exhaust': (.535, [144, 530, 909, 1284, 140, 525, 918, 1305], 'exec-b58756ce-d60e-41df-b65c-4ae45c71a1c7.png'),
    'down': (.535, [194, 505, 947, 1323, 181, 547, 958, 1318], 'exec-09563a37-4ee6-4e05-9217-69c4c84f0e4a.png'),
    'sweep': (.476, [210, 645, 1105, 1547, 229, 676, 1095, 1539], 'exec-33107470-0180-48d1-ba3a-7fbdde836a9c.png'),
    'cleave': (.484, [197, 579, 942, 1303, 199, 568, 927, 1300], 'exec-2a2c43a8-3fd7-48b5-aee5-a538439b0ec3.png'),
}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def references():
    frames = {}
    ref = Image.new('RGB', (768, 512), '#f7f6f0')
    for index, (name, (sheet, col, row)) in enumerate(REFERENCE.items()):
        path = REFERENCES / f'night-town-boss__{sheet}.webp'
        with Image.open(path) as atlas:
            frame = atlas.crop((col*CELL, row*CELL, (col+1)*CELL, (row+1)*CELL)).convert('RGBA')
        frames[name] = frame
        frame.save(ART / f'live-{name}.png')
        if index < 6:
            ref.paste(frame, (index % 3 * CELL, index // 3 * CELL), frame)
    ref.save(ART / 'live-runtime-reference.png')
    return frames


def source_poses(name, scale, anchors):
    rgb = np.array(Image.open(ART / f'{name}-keyposes.png').convert('RGB'))
    dark = rgb.min(2)
    chroma = rgb.max(2) - dark
    mask = np.uint8((dark < 215) | ((chroma > 18) & (dark < 239)))
    _, labels, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    bodies = [(i, list(map(int, v))) for i, v in enumerate(stats) if i and v[4] > 4000]
    bodies.sort(key=lambda p: (p[1][1] + p[1][3] > rgb.shape[0]/2, p[1][0]))
    assert len(bodies) == len(anchors) == 8, (name, bodies)
    out = []
    for (i, (x, y, w, h, _)), anchor in zip(bodies, anchors):
        x0, y0 = max(0, x-3), max(0, y-3)
        cut = rgb[y0:y+h+3, x0:x+w+3]
        core = np.uint8(labels[y0:y+h+3, x0:x+w+3] == i)
        contours, _ = cv2.findContours(core, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        cv2.drawContours(core, contours, -1, 1, -1)
        band = cv2.dilate(core, np.ones((3, 3), np.uint8)) - core
        matte = np.maximum(0, (250-cut.min(2).astype(np.float32))/170)
        alpha = core + band*np.clip(matte, 0, 1)
        # Undo the pale matte in the one-pixel antialias band before downsampling.
        unmatted = np.clip((cut-255*(1-alpha[..., None]))/np.maximum(.01, alpha[..., None]), 0, 255)
        source = Image.fromarray(np.uint8(np.dstack((unmatted, alpha*255))))
        source = source.resize(tuple(round(n*scale) for n in source.size), Image.Resampling.LANCZOS)
        pos = (round(PIVOT[0]-(anchor-x0)*scale), round(PIVOT[1]-(y+h-y0)*scale))
        frame = Image.new('RGBA', (CELL, CELL))
        assert pos[0]>=2 and pos[1]>=2 and pos[0]+source.width<=CELL-2, (name, pos, source.size)
        frame.alpha_composite(source, pos)
        out.append(frame)
    return out


Y, X = np.mgrid[:CELL, :CELL].astype(np.float32)
FLOW = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
FLOW.setUseSpatialPropagation(True)
FLOWS = {}
EDGE = np.clip(np.minimum.reduce([X,Y,CELL-1-X,CELL-1-Y])/9, 0, 1)


def premultiply(frame):
    rgba = np.array(frame, dtype=np.float32) / 255
    rgba[..., :3] *= rgba[..., 3:4]
    return rgba


def image_of(premult):
    a = premult[..., 3:4]
    rgb = premult[..., :3] / np.maximum(1/255, a)
    return Image.fromarray(np.uint8(np.clip(np.concatenate((rgb, a), 2)*255+.5, 0, 255)))


def warp(arr, x, y):
    return cv2.remap(arr, x.astype(np.float32, copy=False), y.astype(np.float32, copy=False),
                     cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)


def interpolate(first, last, t):
    if t <= 0:
        return first.copy()
    if t >= 1:
        return last.copy()
    key = (id(first), id(last))
    if key not in FLOWS:
        a, b = premultiply(first), premultiply(last)
        levels = [cv2.cvtColor(np.uint8((v[..., :3]+1-v[..., 3:4])*255), cv2.COLOR_RGB2GRAY) for v in (a, b)]
        direct = np.clip(FLOW.calc(*levels, None), -75, 75)
        backward = np.clip(FLOW.calc(*levels[::-1], None), -75, 75)
        FLOWS[key] = a, b, direct, backward
    a, b, direct, backward = FLOWS[key]
    left = warp(a, X-t*direct[..., 0]*EDGE, Y-t*direct[..., 1]*EDGE)
    right = warp(b, X-(1-t)*backward[..., 0]*EDGE, Y-(1-t)*backward[..., 1]*EDGE)
    weight = t*t*(3-2*t)
    # Keep mismatched contours from leaving translucent twin clubs halfway through a swing.
    same_color = np.max(np.abs(left-right),axis=2) < .24
    shared = (left[..., 3] > .35) & (right[..., 3] > .35) & same_color
    mixed = left*(1-weight) + right*weight
    outer = left if weight < .5 else right
    return image_of(np.where(shared[..., None], mixed, outer))


def timeline(keys, count):
    frames = []
    for t in np.linspace(0, 1, count):
        for (a, start), (b, end) in zip(keys, keys[1:]):
            if t <= b:
                u = (t-a)/(b-a)
                frames.append(interpolate(start, end, u))
                break
    assert len(frames) == count
    return frames


def breathing(pose, count, down):
    source = premultiply(pose)
    horizontal = np.exp(-((X-136)/(46 if down else 35))**2)
    top = 173 if down else 138
    vertical = np.exp(-((Y-top)/(24 if down else 39))**2)
    planted = np.clip((217-Y)/24, 0, 1)
    envelope = horizontal*vertical*planted
    frames = []
    for i in range(count):
        strength = (1-np.cos(i/count*2*np.pi))/2
        frames.append(image_of(warp(source, X-envelope*strength*.7, Y+envelope*strength*(2.4 if down else 3.8))))
    return frames


def compose(name, keys, old):
    a,b,c,d,e,f,g,h = keys
    guard = old['guard']
    if name == 'exhaust':
        return [timeline([(0, old['settle']), (.19, a), (.58, b), (1, d)], 12), breathing(d, 18, False),
                timeline([(0, d), (.35, f), (.69, g), (1, guard)], 12)]
    if name == 'down':
        return [timeline([(0, guard), (.16, a), (.47, b), (.78, c), (1, d)], 20), breathing(d, 18, True),
                timeline([(0, d), (.29, f), (.61, g), (.85, h), (1, guard)], 30)]
    return [timeline([(0, guard), (.29, a), (.55, b), (.83, c), (1, d)], 11 if name=='sweep' else 14),
            timeline([(0, e), (1, f)], 4 if name=='sweep' else 3),
            timeline([(0, f), (.58, g), (1, guard)], 10 if name=='sweep' else 9)]


def comparison(old, clips):
    columns = [('LIVE GUARD', [old['guard']]*3), ('LIVE RUN', [old['run']]*3),
               ('LIVE LEAP', [old['air'], old['land'], old['settle']])]
    for name, segments in clips.items():
        lead, hold, rise = segments
        columns.append((name.upper(), [lead[len(lead)*2//3], hold[len(hold)//2], rise[len(rise)//2]]))
    poster = Image.new('RGB', (len(columns)*192, 3*192+28), '#eee8dc')
    ink = ImageDraw.Draw(poster)
    for i, (title, poses) in enumerate(columns):
        x = i*192
        ink.text((x+14, 9), title, fill='#372c25')
        for j, pose in enumerate(poses):
            top = 28+j*192
            ink.rectangle((x+2, top+2, x+189, top+189), fill='#faf6ec')
            ink.line((x+4, top+174, x+187, top+174), fill='#d6c9b4')
            small = pose.resize((192,192), Image.Resampling.LANCZOS)
            poster.paste(small, (x, top), small)
    poster.save(ART / 'live-and-c3b3-comparison.png')


def main():
    old = references()
    clips = {}
    receipts = {}
    for name, (scale, feet, generation) in SOURCES.items():
        FLOWS.clear()
        segments = compose(name, source_poses(name, scale, feet), old)
        clips[name] = segments
        frames = [frame for part in segments for frame in part]
        rows = (len(frames)+7)//8
        atlas = Image.new('RGBA',(2048, rows*CELL))
        for i, frame in enumerate(frames):
            bounds = frame.getbbox()
            assert bounds and bounds[0]>0 and bounds[1]>0 and bounds[2]<CELL and bounds[3]<CELL, (name, i, bounds)
            atlas.paste(frame,(i%8*CELL,i//8*CELL))
        file = RUNTIME / f'night-town-boss__c3b3-{name}.webp'
        file.parent.mkdir(parents=True,exist_ok=True)
        atlas.save(file, lossless=True, method=5)
        # Animated WebP masters are 24 fps, with the same state durations as runtime sampling.
        durations = {'exhaust':[.5,1.5,.5], 'down':[1,4.5,1.5], 'sweep':[.44,.12,.38], 'cleave':[.58,.11,.34]}[name]
        playback = []
        for seconds, part, repeats in zip(durations, segments, [1, {'exhaust':2,'down':5}.get(name,1),1]):
            count = max(1,round(seconds*24))
            playback.extend(part[min(len(part)-1,int(i/count*len(part)*repeats)%len(part))] for i in range(count))
        matte = []
        for frame in playback:
            preview = Image.new('RGB',(CELL,CELL),'#f4eddf')
            preview.paste(frame, (0,0), frame)
            matte.append(preview)
        matte[0].save(ART / f'{name}-master.webp', save_all=True, append_images=matte[1:],
                      duration=[round((i+1)*1000/24)-round(i*1000/24) for i in range(len(matte))], loop=0, quality=92)
        receipts[name] = {'imageGenSource':generation, 'sourceSha256':sha(ART/f'{name}-keyposes.png'),
                          'scale':scale, 'sourceFootX':feet, 'frames':[len(p) for p in segments], 'seconds':durations,
                          'uniqueCells':len({frame.tobytes() for frame in frames}), 'runtime':file.relative_to(ROOT).as_posix(), 'sha256':sha(file)}
        print(name, atlas.size, receipts[name]['frames'], receipts[name]['uniqueCells'])
    comparison(old,clips)
    receipt = {'status':'DEV candidate; player art review pending', 'tool':'OpenAI ImageGen',
               'method':'Live-raster reference, ImageGen key drawings, connected components, white matte removal, hand-registered feet, two-way dense-flow inbetweens, localized breathing displacement, lossless WebP',
               'pivot':PIVOT, 'cell':CELL, 'reference':{name:{'atlas':sheet,'cell':[col,row], 'sha256':sha(REFERENCES/f'night-town-boss__{sheet}.webp')} for name,(sheet,col,row) in REFERENCE.items()},
               'clips':receipts}
    (ART/'manifest.json').write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf-8')


if __name__ == '__main__':
    main()
