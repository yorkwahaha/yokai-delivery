"""Read-only alpha/atlas inspection. Outputs metadata; never edits image pixels."""
import json
from pathlib import Path
from PIL import Image

root = Path('assets/img')
player = ['player_idle_v2', 'player_walk_left_v2', 'player_walk_right_v2',
          'player_dash_v2', 'player_attack_v2', 'player_hurt_v2',
          'player_win_v1', 'player_kneel_v1', 'player_rest_v1']
mobs = ['ghost', 'runner', 'mis', 'tank', 'shooter']
paths = {name: root / (name + '.webp') for name in player +
         ['boss', 'boss_motion_v1', 'map_night_town_v1', 'map_rain_port_v1']}
for mob in mobs:
    paths[mob] = root / 'enemies' / mob / (mob + '__sprite__idle.webp')
    paths[mob + '_motion_v1'] = root / 'enemies' / mob / (mob + '__motion-sheet.webp')
atlases = [name + '_motion_v1' for name in mobs + ['boss']] + ['map_night_town_v1', 'map_rain_port_v1']
result = {}
for name, path in paths.items():
    image = Image.open(path).convert('RGBA')
    columns = 2 if name in atlases else 1
    cell = image.width // columns
    frames = []
    for i in range(columns):
        alpha = image.getchannel('A').crop((i * cell, 0, (i + 1) * cell, image.height))
        bounds = alpha.point(lambda a: 255 if a > 8 else 0).getbbox()
        if not bounds:
            raise ValueError(f'{name} frame {i} is empty')
        left, top, right, bottom = bounds
        frames.append([left + i * cell, top, right - left, bottom - top, i * cell + cell / 2])
    result[name] = {'size': [image.width, image.height], 'bytes': path.stat().st_size,
                    'alpha': list(image.getchannel('A').getextrema()), 'frames': frames}
print(json.dumps(result, ensure_ascii=False, indent=2))
