#!/usr/bin/env python3
"""Guarded asset promotion and inventory. --build copies, never deletes/overwrites."""
import argparse,hashlib,json,re,shutil
from pathlib import Path
from collections import Counter
ROOT=Path(__file__).resolve().parent.parent
REG=ROOT/'docs/ASSET_REGISTRY.json'; INV=ROOT/'docs/ASSET_INVENTORY.json'
SKILL_REFINEMENTS='assets/img/cards/skill-refinements-manifest.json'
JS=ROOT/'js/asset-paths.js'
MEDIA={'.webp','.png','.jpg','.jpeg','.svg','.mp3','.ogg','.wav','.woff2'}
PUBLIC_FONTS={name+'.woff2' for name in (
 'YokaiCargoTC','YokaiNotoSansJP','YokaiYujiSyukuJP',
 'YokaiTrialMoonStarsKaiT-Regular','YokaiTrialMoonStarsKaiT-Bold','YokaiNightTownKai-Bold',
)}
RETIRED_BARRIER='assets/img/vfx/raster/barrier_ground_45.webp'
RETIRED_ALIAS_SOURCES={
 RETIRED_BARRIER,
 'assets/audio/BGM.mp3','assets/audio/BOSS.mp3','assets/audio/MAP.mp3',
 # 2026-12-05: verified identical, routed legacy copies; retain provenance only.
 'assets/audio/sfx/barrier-lv5.mp3',
 'assets/audio/sfx/boom-lv1-4.mp3',
 'assets/audio/sfx/boom-lv5.mp3',
 'assets/audio/sfx/boomerang.mp3',
 'assets/audio/sfx/boss-death.mp3',
 'assets/audio/sfx/break-shield.mp3',
 'assets/audio/sfx/dash.mp3',
 'assets/audio/sfx/delivery-success.mp3',
 'assets/audio/sfx/delivery-wrong.mp3',
 'assets/audio/sfx/fanfare.mp3',
 'assets/audio/sfx/fire-lv1-4.mp3',
 'assets/audio/sfx/fire-lv5-ball.mp3',
 'assets/audio/sfx/fire-lv5-dragon.mp3',
 'assets/audio/sfx/fire-lv5.mp3',
 'assets/audio/sfx/katana-lv5.mp3',
 'assets/audio/sfx/level-up.mp3',
 'assets/audio/sfx/lose.mp3',
 'assets/audio/sfx/needle.mp3',
 'assets/audio/sfx/ofuda.mp3',
 'assets/audio/sfx/sanctuary.mp3',
 'assets/audio/sfx/slash.mp3',
 'assets/audio/sfx/sword-slash5.mp3',
 'assets/audio/sfx/thunder-lv1-4.mp3',
 'assets/audio/sfx/thunder-lv5.mp3',
 'assets/audio/sfx/warning-pulse.mp3',
 'assets/img/scenery/ground.webp',
 'assets/img/scenery/ground_dirt.webp',
 'assets/img/scenery/house_shop.webp',
 'assets/img/scenery/house_shrine.webp',
 'assets/img/scenery/house_tavern.webp',
 'assets/img/scenery/prop_lantern.webp',
 'assets/img/scenery/prop_sakura.webp',
 'assets/img/scenery/prop_torii.webp',
}
# Stage 1 retired duplicate ink sprites remain compatible aliases (same bytes).
RETIRED_ALIAS_SOURCES.update(
 f'assets/img/yokai/{name}{suffix}.webp'
 for name in ('ghost','runner','tank','shooter','mis','boss') for suffix in ('','_motion_v1')
)
# 2026-12-22 M6-CLEAN-3G-R2: root media converged into canonical dirs (bytes unchanged).
RETIRED_ALIAS_SOURCES.update([
 'assets/img/player_attack_v2.webp','assets/img/player_dash_v2.webp',
 'assets/img/player_hurt_v2.webp','assets/img/player_idle_v2.webp',
 'assets/img/player_kneel_v1.webp','assets/img/player_rest_v1.webp',
 'assets/img/player_walk_left_v2.webp','assets/img/player_walk_right_v2.webp',
 'assets/img/player_win_v1.webp','assets/img/cover.jpg','assets/img/cover.webp',
 'assets/img/overworld_approved_v2.webp','assets/img/map_night_town_v1.webp',
 'assets/img/map_rain_port_v1.webp','assets/img/boss.png','assets/img/boss.webp',
 'assets/img/boss_motion_v1.png','assets/img/boss_motion_v1.webp',
])
# Retired rain-port duplicates have one canonical live copy and a hash receipt.
RETIRED_ALIAS_SOURCES.update(
 'assets/img/rain-port/s2-production/'+name+'.webp'
 for name in ('environment/cliff_north_rock','environment/surface_sea_canonical','g_stone_01','g_stone_02','g_stone_03','g_stone_04','g_wood_01','g_wood_02','g_wood_03','props/prop_anchor_gear','props/prop_cargo_crates','props/prop_mooring_post','props/prop_port_boat','props/prop_port_lighthouse','t_stone_wood_v01')
)
RETIRED_ALIAS_SOURCES.update(
 'assets/img/rain-port/enemies/'+name+'_'+state+'.webp'
 for name in ('boss_ikari_umibozu','minion_shiome') for state in ('idle','attack')
)
# These byte-identical copies remain provenance records only. No old URL is routed.
RETIRED_COPY_SOURCES={
 'assets/img/ui/upgrade/illustrations/mut_fan.webp',
 'assets/img/vfx/boss-night-town/charge.webp',
 'assets/img/vfx/boss-night-town/charge_aligned.webp',
 'assets/img/vfx/boss-night-town/slam.webp',
 # 2026-12-22 M6-CLEAN-3G: byte-identical canonical copies retained under
 # vfx/enemies/<boss>/; runtime now loads the canonical paths directly.
 'assets/img/vfx/boss-night-town/charge_aura.webp',
 'assets/img/vfx/boss-night-town/charge_single_b13.webp',
 'assets/img/vfx/boss-night-town/ring.webp',
 'assets/img/vfx/boss-night-town/seal_break_painted.webp',
 'assets/img/vfx/boss-night-town/slam_earth_impact.webp',
 'assets/img/vfx/boss-night-town/slam_earth_warning.webp',
 'assets/img/vfx/boss-water-r8/rainVortex_v01.webp',
 'assets/img/vfx/boss-water-r8/tidalFan_v01.webp',
 'assets/img/vfx/boss-water-r8/tide_v03.webp',
}
BAD=re.compile(r'(?:^|[_/.\\-])(candidate|trial|draft|new|final[0-9]*|seed[0-9]+|v[0-9]+|qwen|comfyui|nano)(?:[_/.\\-]|$)',re.I)
STAGES=['night-town','rain-port','sakura-pass','bamboo-maze','hyakki-kyoto','snow-temple','spirit-ferry','yomi']
# Historical image masters and an explicitly local-only listening trial
# are inventoried while ignored by Git. They are NOT shipped dependencies.
# Keep their recorded hashes, so present local copies are still audited.
OPTIONAL_LOCAL_ONLY={
 'assets/audio/sfx/skills/needle/needle__burst__lv05.mp3',
 'assets/img/vfx/boss-water-r8/rainVortex_v01.png',
 'assets/img/vfx/boss-water-r8/tidalFan_v01.png',
 'assets/img/vfx/boss-water-r8/tide_v03.png',
 'assets/img/vfx/shield/guard_crack.png',
 'assets/img/vfx/shield/guard_full.png',
 'assets/img/vfx/shield/ofuda_ward_crack.svg',
 'assets/img/vfx/shield/ofuda_ward_full.svg',
}
# Explicit local runtime bundle: never promote these paths into public aliases.
# Clean/public checkouts may omit the entire Git-ignored bundle; a partial
# local bundle is an error, not an optional missing asset.
HARBOR_DEV_ROOT='art/dev-runtime/img/enemies/ikari-umibozu'
HARBOR_DEV_MOVES={
 'agy': ('death','emerge','exhausted','hurt','idle','stalk','submerge','walk'),
 'grok': ('chase','pillars','slam','sweep','tidal-fan','tide','tsunami'),
}
HARBOR_DEV_PATHS={
 f'{HARBOR_DEV_ROOT}/ikari-umibozu__{move}__{agent}.webp'
 for agent,moves in HARBOR_DEV_MOVES.items() for move in moves
}
def harbor_dev_inventory(root=ROOT):
 base=root/HARBOR_DEV_ROOT
 if not base.exists():return []
 manifest=json.loads((base/'motion-manifest.json').read_text(encoding='utf8'))
 clips={}
 for row in manifest['clips']:
  path=f"{HARBOR_DEV_ROOT}/ikari-umibozu__{row['move']}__{row['agent']}.webp"
  assert path in HARBOR_DEV_PATHS and path not in clips,('invalid harbor DEV clip',path)
  clips[path]=row['sha256']
 assert set(clips)==HARBOR_DEV_PATHS,('incomplete harbor DEV manifest',sorted(HARBOR_DEV_PATHS-set(clips)))
 actual={p.relative_to(root).as_posix() for p in base.rglob('*') if p.is_file() and p.suffix.lower() in MEDIA}
 assert actual==HARBOR_DEV_PATHS,('harbor DEV bundle mismatch',sorted(HARBOR_DEV_PATHS-actual),sorted(actual-HARBOR_DEV_PATHS))
 items=[]
 for path,sha in sorted(clips.items()):
  f=root/path
  assert digest(f)==sha,('harbor DEV manifest hash mismatch',path)
  items.append(dict(path=path,status='trial_pending_review',bytes=f.stat().st_size,sha256=sha))
 return items
def optional_local_paths():
 return OPTIONAL_LOCAL_ONLY | (HARBOR_DEV_PATHS if not (ROOT/HARBOR_DEV_ROOT).exists() else set())
def digest(p):
 data=p.read_bytes()
 # Tracked SVG source blobs are LF; Windows autocrlf worktrees may hold CRLF.
 # Match the canonical bytes used in the service-worker media revision check.
 if p.suffix.lower()=='.svg':data=data.replace(b'\r\n',b'\n')
 return hashlib.sha256(data).hexdigest()
def valid_alias(e):
 original=ROOT/e['source'];target=ROOT/e['canonical']
 if not target.is_file() or digest(target)!=e['sha256']:return False
 if original.is_file():return digest(original)==e['sha256']
 allowed=RETIRED_ALIAS_SOURCES if e['route'] else RETIRED_COPY_SOURCES
 if e['source'] not in allowed:return False
 retired=json.loads(INV.read_text(encoding='utf-8')).get('retired',[])
 return any(row['path']==e['source'] for row in retired)
def stage2_approved_sources():
 """Only publish files explicitly selected by runtime or enemy manifests.

 Raw S2 art-manifest status=ART_CANDIDATE is provenance, not game approval;
 the later runtime-art-manifest marks a subset APPROVED_RUNTIME.
 """
 runtime=json.loads((ROOT/'assets/img/runtime-art-manifest.json').read_text(encoding='utf8'))
 stage=runtime['stages']['rain-port']
 assert stage['status']=='APPROVED'
 selected={}
 def scan(obj):
  if isinstance(obj,dict):
   if obj.get('runtime_status') in ('APPROVED_RUNTIME','USER_SELECTED_RUNTIME') and obj.get('path'):
    source=obj.get('legacy_source_path',obj['path'])
    assert source.startswith(('assets/img/rain-port/s2-production/','assets/img/stages/rain-port/')),source
    f=ROOT/obj['path']
    assert f.is_file() and digest(f)==obj['sha256'],source
    selected[source]=obj['sha256']
   for value in obj.values():scan(value)
  elif isinstance(obj,list):
   for value in obj:scan(value)
 scan(stage)
 assert len(selected)==20,('Unexpected S2 runtime approval count',len(selected))
 enemy=json.loads((ROOT/'docs/assets/rain-port/runtime-manifest-20261014.json').read_text(encoding='utf8'))
 assert enemy['status']=='USER_APPROVED_FOR_RUNTIME'
 assert len(enemy['runtime_sprites'])==4
 for record in enemy['runtime_sprites'].values():
  source=record.get('legacy_runtime_path',record['runtime_path'])
  assert source.startswith('assets/img/rain-port/enemies/')
  assert digest(ROOT/record['runtime_path'])==record['sha256'],source
  selected[source]=record['sha256']
 assert len(selected)==24
 return selected

def plan():
 out=[]
 approved_s2=stage2_approved_sources()
 def add(s,t,category,route=True):
  a=ROOT/s
  if s in (RETIRED_ALIAS_SOURCES if route else RETIRED_COPY_SOURCES) and not a.is_file():
   retired=next(e for e in json.loads(INV.read_text(encoding='utf-8')).get('retired',[]) if e['path']==s)
   entry=dict(source=s,canonical=t,category=category,route=route,sha256=digest(ROOT/t) if (ROOT/t).is_file() else retired['sha256'])
   assert valid_alias(entry),entry
   out.append(entry);return
  if not a.is_file():raise ValueError('missing approved source '+s)
  assert not BAD.search(t),t
  if s in approved_s2:
   assert digest(a)==approved_s2[s],('Approval SHA mismatch',s)
   route=True
  out.append(dict(source=s,canonical=t,category=category,route=route,sha256=digest(a)))
 for name,folder,prefix,role in [('BGM','stages/night-town','night-town','battle'),('BOSS','boss','boss','encounter'),('MAP','menu','menu','journey')]:
  add(f'assets/audio/{name}.mp3',f'assets/audio/bgm/{folder}/{prefix}__{role}.mp3','bgm')
 sfx={
 'barrier-lv5':('skills/barrier','barrier__cast__lv05'),
 'boom-lv1-4':('skills/boom','boom__cast__tier01-04'),'boom-lv5':('skills/boom','boom__cast__lv05'),
 'boomerang':('skills/boomerang','boomerang__cast'),
 'boss-death':('enemies/boss','boss__death'),'break-shield':('system','system__shield-break'),
 'dash':('world','world__dash'),'delivery-success':('ui','ui__delivery-success'),
 'delivery-wrong':('ui','ui__delivery-wrong'),'fanfare':('system','system__fanfare'),
 'fire-lv1-4':('skills/fire','fire__cast__tier01-04'),'fire-lv5-ball':('skills/fire','fire__ball__lv05'),
 'fire-lv5-dragon':('skills/fire','fire__dragon__lv05'),'fire-lv5':('skills/fire','fire__cast__lv05'),
 'katana-lv5':('skills/katana','katana__slash__lv05'),'level-up':('system','system__level-up'),
 'lose':('system','system__lose'),'needle':('skills/needle','needle__cast'),
 'ofuda':('skills/ofuda','ofuda__cast'),'sanctuary':('skills/sanctuary','sanctuary__cast'),
 'slash':('world','world__slash'),'sword-slash5':('skills/katana','katana__slash__variation05'),
 'thunder-lv1-4':('skills/thunder','thunder__cast__tier01-04'),
 'thunder-lv5':('skills/thunder','thunder__cast__lv05'),
 'warning-pulse':('system','system__warning-pulse')}
 for name,(folder,stem) in sfx.items():add('assets/audio/sfx/'+name+'.mp3','assets/audio/sfx/'+folder+'/'+stem+'.mp3','sfx')
 for name,kind,role in [('ground','scenery/terrain','ground'),('ground_dirt','scenery/terrain','ground-dirt'),
   ('house_shop','scenery/houses','house-shop'),('house_shrine','scenery/houses','house-shrine'),
   ('house_tavern','scenery/houses','house-tavern'),('prop_torii','scenery/objects','torii'),
   ('prop_lantern','scenery/objects','lantern'),('prop_sakura','scenery/objects','sakura')]:
  add(f'assets/img/scenery/{name}.webp',f'assets/img/stages/night-town/{kind}/night-town__{role}.webp','stage')
 for name in ('hud_lantern_oil','hud_radar_frame','hud_omamori_hint_listen','hud_skill_fan'):
  add(f'assets/img/ui/{name}.webp',
      'assets/img/stage-ui/ui__'+name[4:].replace('_','-')+'.webp','ui')
 base=ROOT/'assets/img/rain-port/s2-production'
 for f in sorted(set(base.rglob('*.webp')) | {ROOT/p for p in RETIRED_ALIAS_SOURCES if p.startswith('assets/img/rain-port/s2-production/')}):
  # B17: user-selected irregular dark stone slabs, distinct from archived pebble ground.
  a=f.relative_to(base).parts
  kind='scenery/houses' if a[0]=='buildings' else 'scenery/objects' if a[0]=='props' else 'scenery/terrain' if a[0]=='environment' else 'scenery/terrain'
  add(f.relative_to(ROOT).as_posix(),
      f'assets/img/stages/rain-port/{kind}/rain-port__'+re.sub(r'_v[0-9]+$','',f.stem).replace('_','-')+'.webp','stage',f.relative_to(ROOT).as_posix() in approved_s2)
 # Currently selected baseline yokai art, migrated with exactly matching bytes.
 # Existing motion sheets stay sheets; do NOT split them into invented frames.
 for f in sorted(set((ROOT/'assets/img/yokai').glob('*.webp')) | {ROOT/p for p in RETIRED_ALIAS_SOURCES if p.startswith('assets/img/yokai/')}):
  key=f.stem
  monster=key.removesuffix('_motion_v1')
  name='night-town-boss' if monster=='boss' else monster.replace('_','-')
  role='motion-sheet' if key.endswith('_motion_v1') else 'sprite__idle'
  canonical=f'assets/img/stages/night-town/bosses/{name}/{name}__{role}.webp' if name=='night-town-boss' else f'assets/img/enemies/{name}/{name}__{role}.webp'
  add(f.relative_to(ROOT).as_posix(),canonical,'enemy',True)
 # The existing 23 raster skill assets have known semantic IDs and roles.
 for f in sorted((ROOT/'assets/img/vfx/raster').glob('*.webp')):
  stem=f.stem
  m=re.match(r'^(fire)_(orbit|attack|dragon)_l([1-5])$',stem)
  k=re.match(r'^(katana)_l([1-5])$',stem)
  if m: id,role,level=m.groups();suffix=f'{id}__{role}__lv0{level}'
  elif k: id,level=k.groups();suffix=f'{id}__slash__lv0{level}'
  elif stem.startswith('dragon_'):
   id='fire';suffix='fire__'+stem.replace('dragon_','dragon-').replace('_l5','__lv05').replace('_','-')
  elif stem.startswith('barrier_'):
   id='barrier';suffix='barrier__'+stem.replace('barrier_','').replace('_','-')
  elif stem.startswith('thunder_'):
   id='thunder';suffix='thunder__'+stem.replace('thunder_','').replace('_','-')
  else:id=stem.split('_')[0];suffix=id+'__cast'
  add(f.relative_to(ROOT).as_posix(),
      f'assets/img/vfx/skills/{id}/{suffix}.webp','skill_vfx',True)
 # A retired source cannot appear in glob results; retain its approved alias.
 if not (ROOT/RETIRED_BARRIER).is_file():
  add(RETIRED_BARRIER,'assets/img/vfx/skills/barrier/barrier__ground-45.webp','skill_vfx',True)
 # Stage2 enemy sprites: copy, but let existing boss/minion image loader use
 # its original URLs until independent renderer QA.
 for f in sorted(set((ROOT/'assets/img/rain-port/enemies').glob('*.webp')) | {ROOT/p for p in RETIRED_ALIAS_SOURCES if p.startswith('assets/img/rain-port/enemies/')}):
  name=f.stem
  role='attack' if name.endswith('_attack') else 'idle'
  base=name.rsplit('_',1)[0].replace('_','-')
  canonical=f'assets/img/stages/rain-port/bosses/{base}/{base}__sprite__{role}.webp' if base=='boss-ikari-umibozu' else f'assets/img/stages/rain-port/enemies/{base}/{base}__sprite__{role}.webp'
  add(f.relative_to(ROOT).as_posix(),canonical,'enemy',True)
 # Distinct Boss effect packs. Original version names are removed from the
 # canonical name but not from the original bytes or manifest.
 for base,boss,destdir in [('boss-night-town','night-town-boss','assets/img/stages/night-town/bosses/night-town-boss/vfx'),
                           ('boss-water-r8','ikari-umibozu','assets/img/stages/rain-port/bosses/ikari-umibozu/vfx')]:
  originals=set((ROOT/'assets/img/vfx'/base).glob('*.webp'))
  originals.update(ROOT/p for p in RETIRED_COPY_SOURCES if p.startswith(f'assets/img/vfx/{base}/'))
  for f in sorted(originals):
   role=re.sub(r'_v[0-9]+$','',f.stem).replace('_','-')
   role=re.sub(r'(?<=[a-z])(?=[A-Z])','-',role).lower()
   add(f.relative_to(ROOT).as_posix(),
       f'{destdir}/{boss}__{role}.webp','enemy_vfx',False)
 # User-facing skill and passive illustrations: source is currently a UI
 # upgrade sheet. No automated reroute: dimensions/crops have to be checked.
 originals=set((ROOT/'assets/img/ui/upgrade/illustrations').glob('*.webp'))
 originals.update(ROOT/p for p in RETIRED_COPY_SOURCES if p.startswith('assets/img/ui/upgrade/illustrations/'))
 for f in sorted(originals):
  stem=f.stem.replace('_','-')
  add(f.relative_to(ROOT).as_posix(),
      f'assets/img/cards/{stem}/cards/{stem}__card.webp','skill_card',False)
 for f in sorted((ROOT/'assets/img/ui/choice-art').glob('*.webp')):
  stem=f.stem.replace('_','-')
  add(f.relative_to(ROOT).as_posix(),
      f'assets/img/cards/{stem}/icons/{stem}__icon.webp','skill_icon',False)
 # Root-converged media (M6-CLEAN-3G-R2): old root URLs stay legal aliases;
 # canonical names drop version tags per BAD guard, bytes unchanged.
 for source,canonical,category in [
  ('assets/img/player_attack_v2.webp','assets/img/player/player__attack-legacy.webp','player'),
  ('assets/img/player_dash_v2.webp','assets/img/player/player__dash-legacy.webp','player'),
  ('assets/img/player_hurt_v2.webp','assets/img/player/player__hurt-legacy.webp','player'),
  ('assets/img/player_idle_v2.webp','assets/img/player/player__idle-legacy.webp','player'),
  ('assets/img/player_kneel_v1.webp','assets/img/player/player__kneel-legacy.webp','player'),
  ('assets/img/player_rest_v1.webp','assets/img/player/player__rest-legacy.webp','player'),
  ('assets/img/player_walk_left_v2.webp','assets/img/player/player__walk-left-legacy.webp','player'),
  ('assets/img/player_walk_right_v2.webp','assets/img/player/player__walk-right-legacy.webp','player'),
  ('assets/img/player_win_v1.webp','assets/img/player/player__win-legacy.webp','player'),
  ('assets/img/cover.jpg','assets/img/other/cover.jpg','ui'),
  ('assets/img/cover.webp','assets/img/other/cover.webp','ui'),
  ('assets/img/overworld_approved_v2.webp','assets/img/other/overworld__journey.webp','ui'),
  ('assets/img/map_night_town_v1.webp','assets/img/stages/night-town/scenery/terrain/map__night-town.webp','stage'),
  ('assets/img/map_rain_port_v1.webp','assets/img/stages/rain-port/scenery/terrain/map__rain-port.webp','stage'),
  ('assets/img/boss.png','assets/img/stages/night-town/bosses/night-town-boss/boss.png','enemy'),
  ('assets/img/boss.webp','assets/img/stages/night-town/bosses/night-town-boss/boss.webp','enemy'),
  ('assets/img/boss_motion_v1.png','assets/img/stages/night-town/bosses/night-town-boss/boss__motion-sheet-root.png','enemy'),
  ('assets/img/boss_motion_v1.webp','assets/img/stages/night-town/bosses/night-town-boss/boss__motion-sheet-root.webp','enemy'),
 ]:
  add(source,canonical,category,True)
 assert len({e['canonical'] for e in out})==len(out),'collision'
 return sorted(out,key=lambda e:e['source'])
def registry(entries):
 templates={
 'stage_scene':'assets/img/stages/{stage}/scene/{stage}__{role}.webp',
 'stage_tiles':'assets/img/stages/{stage}/tiles/{stage}__{role}.webp',
 'stage_props':'assets/img/stages/{stage}/props/{stage}__{role}.webp',
 'stage_objects':'assets/img/stages/{stage}/objects/{stage}__{role}.webp',
 'enemy':'assets/img/enemies/{enemy}/{enemy}__{role}[__{state}][__fNN].webp',
 'player':'assets/img/characters/{character}/{character}__{role}[__fNN].webp',
 'skill_cards':'assets/img/cards/{skill}/cards/{skill}__card[__lvNN].webp',
 'skill_icons':'assets/img/cards/{skill}/icons/{skill}__icon[__lvNN].webp',
 'skill_vfx':'assets/img/vfx/skills/{skill}/{skill}__{role}[__lvNN][__fNN].webp',
 'enemy_vfx':'assets/img/vfx/enemies/{effect}/{effect}__{role}[__fNN].webp',
 'ui':'assets/img/ui/{area}/ui__{role}.webp',
 'bgm':'assets/audio/bgm/{area}/{id}__{role}.mp3',
 'skill_sfx':'assets/audio/sfx/skills/{skill}/{skill}__{role}[__lvNN].mp3',
 'enemy_sfx':'assets/audio/sfx/enemies/{enemy}/{enemy}__{role}.mp3',
 'system_sfx':'assets/audio/sfx/{area}/{id}__{role}.mp3',
 'voice':'assets/audio/voice/{speaker}/{speaker}__{role}.mp3',
 'delivery_image':'assets/img/vocabulary-icons/{stage}/NN.webp',
 'delivery_audio':'assets/audio/delivery/{stage}/NN.mp3'}
 return dict(schema=1,updated='2026-10-31',authority='docs/ASSET_CONVENTIONS.md',
   stage_ids=STAGES,templates=templates,
   approvals={'delivery_img':['night-town','rain-port','sakura-pass','bamboo-maze'],'delivery_audio':['night-town'],
              'skill_refinements':SKILL_REFINEMENTS,
              'stage_scene':{'sakura-pass':'assets/img/stages/sakura-pass/manifest.json'},
              'stage_enemy':{'rain-port':'assets/img/stages/rain-port/enemies-manifest.json'},
              'stage_2_existing_bundle':'assets/img/stages/rain-port/'},
   trials={'delivery_img':[],'delivery_audio':['rain-port','sakura-pass','bamboo-maze'],
           'stage4_art_manifest':'assets/img/stages/bamboo-maze/manifest.json',
           'shikigami_art_manifest':'assets/img/vfx/shikigami/manifest.json',
           'stage3_boss_sfx_manifest':'assets/audio/sfx/enemies/sakura-tengu/manifest.json',
           'boss_roster_manifest':'assets/img/enemies/boss-roster-trial-manifest.json',
           'skill_art_manifest':'assets/img/cards/skill-art-trial-manifest.json'},
   policy='All eight stages are available in public classroom playtest through sequential progression. Stages 5 through 8 and skills 10 through 13 use canonical trial assets. Delivery audio and trial art remain subject to user review.',
   aliases=entries)
def runtime(entries):
 pairs={e['source']:e['canonical'] for e in entries if e['route']}
 return ('// GENERATED by tools/asset_registry.py --build; immutable approved URL aliases.\n'
 '(()=>{const root=typeof window!=="undefined"?window:globalThis;\n'
 'const aliases=Object.freeze('+json.dumps(pairs,ensure_ascii=False,separators=(',',':'),sort_keys=True)+');\n'
 'function resolve(path){if(typeof path!=="string")return path;const i=path.search(/[?#]/);'
 'const base=i<0?path:path.slice(0,i);return (aliases[base]||base)+(i<0?"":path.slice(i))}\n'
 'root.ASSET_PATHS=Object.freeze({resolve,aliases});})();\n')
def inventory(entries):
 src={e['source']:e for e in entries};dest={e['canonical'] for e in entries}
 rain=json.loads((ROOT/'assets/img/stages/rain-port/enemies-manifest.json').read_text(encoding='utf-8'))
 sakura=json.loads((ROOT/'assets/img/stages/sakura-pass/manifest.json').read_text(encoding='utf-8'))
 bamboo=json.loads((ROOT/'assets/img/stages/bamboo-maze/manifest.json').read_text(encoding='utf-8'))
 skills=json.loads((ROOT/'assets/img/cards/skill-art-trial-manifest.json').read_text(encoding='utf-8'))
 bosses=json.loads((ROOT/'assets/img/enemies/boss-roster-trial-manifest.json').read_text(encoding='utf-8'))
 selected={x['path'] for slot in rain['slots'].values() for x in slot['sprites']}
 # Approved replacements need no duplicate legacy WebP in the shipped tree.
 selected.update(x['path'] for x in json.loads((ROOT/'assets/img/runtime-art-manifest.json').read_text(encoding='utf8'))['stages']['rain-port']['buildings'])
 refinements=json.loads((ROOT/SKILL_REFINEMENTS).read_text(encoding='utf-8'))
 for asset in refinements['assets']+refinements['reused']:
  path=asset['path']
  assert path.startswith(('assets/img/','assets/audio/')) and not BAD.search(path),path
  assert digest(ROOT/path)==asset['sha256'],('C2 approval hash mismatch',path)
  source=ROOT/asset['source'] if asset.get('source') else None
  if source and source.is_file():
   assert digest(source)==asset['sha256'],('C2 approval source hash mismatch',source)
 selected.update(asset['path'] for asset in refinements['assets'])
 finale=json.loads((ROOT/'assets/img/stages/night-town/boss-finale-manifest.json').read_text(encoding='utf-8'))
 for asset in finale['assets']:
  path=asset['path']
  assert path.startswith(('assets/img/','assets/audio/','assets/fonts/')),path
  assert digest(ROOT/path)==asset['sha256'],('Night Town finale hash mismatch',path)
  selected.add(path)
 selected.update(x['path'] for x in sakura['assets'] if x['status']=='USER_SELECTED_RUNTIME')
 selected.update(f'assets/img/vocabulary-icons/{stage}/{index:02d}.webp'
                 for stage in ('rain-port','sakura-pass','bamboo-maze') for index in range(1,21))
 art_trials={x['path'] for manifest in (bamboo,skills,bosses) for x in manifest['assets']}
 for stage in ('hyakki-kyoto','snow-temple','spirit-ferry','yomi'):
  manifest=json.loads((ROOT/f'assets/img/stages/{stage}/manifest.json').read_text(encoding='utf-8'))
  art_trials.update(x['path'] for x in manifest['assets'])
  if stage!='yomi':
   art_trials.update(f'assets/{kind}/delivery/{stage}/{i:02d}.{ext}' for i in range(1,21) for kind,ext in (('img','webp'),('audio','mp3')))
 expansion=json.loads((ROOT/'assets/img/cards/expansion-manifest.json').read_text(encoding='utf-8'))
 # Player approved the existing life-oil artwork on 2026-12-07.
 selected.add('assets/img/stages/night-town/scenery/objects/night-town__life-oil.webp')
 # Player approved the finisher illustration and animation in R3 on 2026-12-08.
 selected.add('assets/img/stages/night-town/scenery/terrain/night-town__finisher.webp')
 # Rain-port released artwork, selected animation atlas hashes verified against manifest.
 selected.update(p.relative_to(ROOT).as_posix() for p in (ROOT/'assets/img/stages/rain-port/scenery/terrain').glob('rain-port__reef-*.webp'))
 selected.update(('assets/img/stages/rain-port/scenery/terrain/rain-port__finisher.webp','assets/img/stages/rain-port/scenery/terrain/rain-port__shore-wave.webp','assets/audio/sfx/stages/rain-port/rain-port__shore-impact.mp3','assets/img/vfx/enemies/ikari-umibozu/ikari-umibozu__four-way-tsunami.webp','assets/img/vfx/enemies/ikari-umibozu/ikari-umibozu__tsunami-loop.webp'))
 harbor_public=ROOT/'assets/img/stages/rain-port/bosses/ikari-umibozu'
 for clip in json.loads((harbor_public/'motion-manifest.json').read_text(encoding='utf8'))['clips']:
  f=harbor_public/clip['file']
  assert digest(f)==clip['sha256'],f
  selected.add(f.relative_to(ROOT).as_posix())
 # Derived HD-2D atlases from approved player sprites (same preview dimensions).
 selected.update(f'assets/img/player/player__hd2d-{name}.webp' for name in ('idle','run','attack'))
 # V3-H student-trial basic player locomotion (idle/walk/run-r1), 2026-12-15.
 _pm=json.loads((ROOT/'assets/img/player/manifest.json').read_text(encoding='utf8'))
 for _asset in _pm['frames']:
  assert digest(ROOT/_asset['path'])==_asset['sha256'],_asset['path']
  selected.add(_asset['path'])
 art_trials.update(x['path'] for x in expansion['assets'].values())
 audio=json.loads((ROOT/'assets/audio/stage58-manifest.json').read_text(encoding='utf-8'))
 art_trials.update(x['path'] for x in audio['assets'])
 # M7-S3 approved 2026-12-27: formal Hanatengu atlas and five original cues.
 selected.update(f'assets/img/stages/sakura-pass/scenery/objects/sakura-pass__petal__f{i:02}.webp' for i in range(1,5))
 selected.update(f'assets/img/stages/sakura-pass/bosses/{boss}/{boss}__sprite__{pose}__native.webp'
                 for boss in ('ancient-sakura-guardian','night-sakura-princess','sakura-tengu') for pose in ('idle','attack'))
 selected.update(('assets/img/stages/sakura-pass/bosses/sakura-tengu/sakura-tengu__telegraph-atlas.webp', 'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__feather-volley.mp3', 'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__gale-dash.mp3', 'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__clone-split.mp3', 'assets/audio/sfx/player/player__hurt-light.mp3', 'assets/audio/sfx/player/player__hurt-heavy.mp3'))
 selected.update(('assets/audio/sfx/player/player__hit-normal.mp3', 'assets/audio/sfx/player/player__hit-heavy.mp3', 'assets/audio/sfx/world/world__spirit-gem.mp3'))

 # Classroom boss motion and cues. Only these derived files belong to the runtime.
 for action,count in (('run',12),('idle',12),('basic-attack',10),('slam-charge',8)):
  selected.update(f'assets/img/stages/night-town/bosses/stone-lion/{action}/key{i:02d}.webp' for i in range(count))
 for directory in ('night-town/bosses/dual-lantern-nekomata','rain-port/bosses/tide-crab','bamboo-maze/bosses/bamboo-boar'):
  selected.add('assets/img/stages/'+directory+'/rig-atlas.webp')
 selected.update('assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__rain-'+cue+'.wav'
                 for cue in 'coil lift pierce quill dive crash draw spiral'.split())
 selected.update('assets/audio/sfx/enemies/bamboo-boar/bamboo-boar__'+cue+'.mp3'
                 for cue in 'basic-swing basic-hit charge-warn charge-launch hit-player wall-stop shoots-warn shoots-impact'.split())
 items=[]
 for base in ('assets/img','assets/audio','assets/fonts'):
  for f in sorted((ROOT/base).rglob('*')):
   if not f.is_file() or f.suffix.lower() not in MEDIA:continue
   path=f.relative_to(ROOT).as_posix();e=src.get(path)
   if base=='assets/fonts' and f.name not in PUBLIC_FONTS:continue
   if base=='assets/fonts':status='canonical'
   elif e:status='legacy_alias_active' if e['route'] else 'legacy_source_pending_renderer'
   elif path in selected:status='canonical'
   elif path=='assets/audio/sfx/skills/shikigami/shikigami__howl__lv05.mp3':status='canonical'
   elif path.startswith(('assets/img/stages/hyakki-kyoto/bosses/kyoto-crossroads-boss/','assets/img/stages/snow-temple/bosses/snow-ice-pillar-boss/',
                         'assets/img/vfx/enemies/yomi-cinder-burst/')):status='trial_pending_review'
   elif path in art_trials or path=='assets/audio/sfx/skills/needle/needle__burst__lv05.mp3' or path.startswith(('assets/audio/delivery/bamboo-maze/','assets/img/vfx/shikigami/')):status='trial_pending_review'
   elif path.startswith(('assets/img/vfx/enemies/sakura-tengu/','assets/audio/sfx/enemies/sakura-tengu/','assets/img/vfx/skills/violet-scent/','assets/img/vfx/skills/seal-nail/')) or path.startswith(tuple('assets/img/stages/sakura-pass/'+('bosses/' if i in ('sakura-tengu','ancient-sakura-guardian','night-sakura-princess') else 'enemies/')+i+'/' for i in ('sakura-kodama','hanakage-fox','moss-tanuki','stone-lantern-kid','paper-umbrella-spirit','sakura-tengu','ancient-sakura-guardian','night-sakura-princess'))) or path.startswith(('assets/img/stages/sakura-pass/','assets/img/vocabulary-icons/rain-port/','assets/audio/delivery/rain-port/','assets/img/vocabulary-icons/sakura-pass/','assets/audio/delivery/sakura-pass/','assets/img/ui/charm-passive/b7/','assets/img/ui/charm-passive/b9/','assets/img/ui/charm-passive/b10/','assets/img/passive-icons/','assets/img/other/','assets/img/passive-icons/','assets/img/stage-ui/','assets/img/ui/passive/b9/','assets/img/passive-icons/')) or path in ('assets/img/passive-icons/dash_medallion_b7.webp','assets/img/vfx/boss-night-town/seal_break_painted.webp'):status='trial_pending_review'
   elif path in ('assets/img/vfx/shield/ward_spirit_full.webp','assets/img/vfx/shield/ward_spirit_crack.webp','assets/img/vfx/shield/ward_bagua_full.webp','assets/img/vfx/shield/ward_bagua_break.webp','assets/img/vfx/boss-night-town/slam_earth_warning.webp','assets/img/vfx/boss-night-town/slam_earth_impact.webp','assets/img/vfx/boss-night-town/charge_aura.webp','assets/img/vfx/boss-night-town/charge_single_b13.webp'):status='trial_pending_review'
   elif path.startswith(('assets/img/ui/passive/warm/','assets/img/ui/charm-passive/clean/')) or path == 'assets/img/vfx/boss-night-town/charge_aligned.webp':status='canonical'
   elif path in dest or path.startswith(('assets/img/vocabulary-icons/','assets/audio/delivery/','assets/audio/bgm/stages/')) or path in ('assets/img/vfx/shield/ofuda_ward_full.svg','assets/img/vfx/shield/ofuda_ward_crack.svg'):status='canonical'
   elif path in {
    'assets/img/ui/menu/pause__board.webp',
    'assets/img/ui/menu/exit__board.webp',
    'assets/img/ui/menu__button.webp',
    'assets/img/ui/menu__button__hover.webp',
    'assets/img/ui/menu__button__danger.webp',
    'assets/img/ui/menu__button__danger-hover.webp',
    'assets/img/ui/menu__button__disabled.webp',
   }:
    # Approved visual concept, local runtime trial until player accepts it in-game.
    status='trial_pending_review'
   elif re.fullmatch(r'assets/img/cards/[a-z0-9-]+/cards/[a-z0-9-]+__art\.webp',path) or path in ('assets/img/stage-ui/ui__upgrade-card-frame.png','assets/img/stage-ui/ui__upgrade-card-frame.webp','assets/img/other/exit__blank.webp'):
    # Phase 42 raster card-center art: local user playtest, not shipped approval.
    status='trial_pending_review'
   elif BAD.search(path):status='legacy_review_required'
   else:status='legacy_unmigrated'
   items.append(dict(path=path,status=status,bytes=f.stat().st_size,sha256=digest(f)))
 items.extend(harbor_dev_inventory())
 retired=json.loads(INV.read_text(encoding='utf-8')).get('retired',[]) if INV.is_file() else []
 return dict(schema=1,updated='2026-10-31',notes='Unmigrated paths are inventoried, not approved for new usage; never delete without reference audit.',
             retired=retired,
             totals=dict(files=len(items),by_status=dict(Counter(x['status'] for x in items))),files=items)
def dump(obj):return json.dumps(obj,ensure_ascii=False,indent=2)+'\n'
def build(entries):
 for e in entries:
  source=ROOT/e['source'];dest=ROOT/e['canonical']
  if source.is_file():assert digest(source)==e['sha256']
  else:assert valid_alias(e),e
  if dest.exists() and digest(dest)!=e['sha256']:raise RuntimeError('refusing overwrite '+str(dest))
 n=0
 for e in entries:
  src=ROOT/e['source'];dest=ROOT/e['canonical']
  if not dest.exists():
   dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,dest);n+=1
  assert digest(dest)==e['sha256']
 REG.write_text(dump(registry(entries)),encoding='utf8')
 JS.write_text(runtime(entries),encoding='utf8')
 doc=inventory(entries)
 # Preserve historical hashes of explicitly optional local-only masters when
 # rebuilding on a checkout that does not contain them.
 old=json.loads(INV.read_text(encoding='utf8')) if INV.is_file() else {}
 present={row['path'] for row in doc['files']}
 doc['files'].extend(row for row in old.get('files',[]) if row['path'] in optional_local_paths() and row['path'] not in present)
 doc['files'].sort(key=lambda row:row['path'])
 doc['totals']=dict(files=len(doc['files']),by_status=dict(Counter(row['status'] for row in doc['files'])))
 INV.write_text(dump(doc),encoding='utf8')
 print('BUILD',len(entries),'mapped',n,'safe copies',sum(x['route'] for x in entries),'active aliases',len(doc['files']),'inventoried files')
def check():
 r=json.loads(REG.read_text(encoding='utf8'));entries=r['aliases']
 for e in entries:
  assert valid_alias(e),e
  assert not BAD.search(e['canonical']),e
 assert JS.read_text(encoding='utf8')==runtime(entries),'stale JS resolver'
 old={e['path']:e['sha256'] for e in json.loads(INV.read_text(encoding='utf8'))['files']}
 now={e['path']:e['sha256'] for e in inventory(entries)['files']}
 absent=old.keys()-now.keys()
 optional=optional_local_paths()
 assert absent <= optional,('disappeared',sorted(absent-optional)[:12])
 local_only=OPTIONAL_LOCAL_ONLY | HARBOR_DEV_PATHS
 assert not (local_only & {e['source'] for e in entries}), 'local candidates must not be approved aliases'
 assert not (local_only & {e['canonical'] for e in entries}), 'local candidates must not be approved targets'
 assert not now.keys()-old.keys(),('new files not inventoried',list(now.keys()-old.keys())[:12])
 modified=[f for f in old if f in now and old[f]!=now[f]]
 assert not modified,('asset bytes changed without review: run --build only after approved change',modified[:12])
 print('PASS',len(now),'files',len(entries),'aliases/copies;',len(absent),
       'historical ignored local-only art sources absent; no missing shipped/modified/new unregistered media')
def main():
 ap=argparse.ArgumentParser();group=ap.add_mutually_exclusive_group(required=True)
 for name in ['build','check','plan']:group.add_argument('--'+name,action='store_true')
 args=ap.parse_args()
 if args.check:check();return
 entries=plan()
 if args.plan:
  print('PLAN',len(entries),dict(Counter((e['category'],e['route']) for e in entries)))
  for e in entries:print(e['source'],'->',e['canonical'],e['route'])
 else:build(entries)
if __name__=='__main__':main()
