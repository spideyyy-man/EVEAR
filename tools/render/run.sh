#!/bin/bash
# run.sh kind argument : one render job. Inputs are in $W, results are left in results/
set -eo pipefail
export W="$RUNNER_TEMP/w" SHOP="$RUNNER_TEMP/w/shop" OAK="$RUNNER_TEMP/w/shop/oak.jpg" EV=.45 PYTHONUNBUFFERED=1
[ "$5" = tall ] && export TALL=1
B() { "$RUNNER_TEMP/blender/blender" -b --factory-startup --python-exit-code 1 -P "$@" 2>&1 | grep -v "DeprecationWarning\|use_nodes" | tail -n 60; }
mkdir -p results "$W/out" "$W/store/out"; cp scripts/shoot.py "$W/store/"; cp scripts/cloth.py scripts/studio2.py "$W/sew/"; cp scripts/thread.py scripts/filmsew.py "$W/film/" 2>/dev/null || { mkdir -p "$W/film"; cp scripts/thread.py scripts/filmsew.py "$W/film/"; }
size=${3:-1600}; spp=${4:-24}
case $1 in
  shop) B "$W/store/shoot.py" -- "$W" "$2"; mv "$W"/store/out/* results/ ;;
  photo) mkdir -p "$W/hung" "$W/folded"
    B "$W/sew/studio2.py" -- hung "$W/sew/h" "$W/hung" "$W/sew/products.json" ${4:-48} ${3:-960} $2:0 $2:1 $2:2
    B "$W/sew/studio2.py" -- fold "$W/sew/f" "$W/folded" "$W/sew/products.json" ${4:-48} 640 $2:0 $2:1 $2:2
    mv "$W/hung" "$W/folded" results/ ;;
  thread) B "$W/film/thread.py" -- "$W/out" ${2//,/ } $spp $size; mv "$W"/out/* results/ ;;
  sew) export SWATCH="$W/swatch.png"; [ "${2%%,*}" -lt 122 ] && TALL= B "$W/film/thread.py" -- "$W/out" 95 95 1 48 1728
    B "$W/film/filmsew.py" -- "$W/sew" "$SHOP/plaster.jpg" "$W/out" ${2//,/ } $spp $size; mv "$W"/out/* results/ ;;
  pull) B "$W/store/shoot.py" -- "$W" "film:$2,$size,$spp"; mv "$W"/film/shop/* results/ ;;
  film) # film newest-run,older-run,... : joins the rendered parts and packs them for the site
    pip install -q pillow; F=()
    for r in ${2//,/ }; do for i in $(seq 90); do [ "$(gh run view $r --json status -q .status)" = completed ] && break; sleep 20; done; gh run download $r -D "$W/parts/$r"; F+=("$W/parts/$r"); done
    for t in wide tall; do python3 tools/film/join.py "$W/$t" $t "${F[@]}"; python3 scripts/sheet.py "$W/$t" results/$t-all.jpg 1 240 5 $([ $t = tall ] && echo 12 || echo 6); python3 scripts/sheet.py "$W/$t" results/$t-joins.jpg 88 99 1 4; done
    python3 scripts/sheet.py "$W/wide" results/wide-shop.jpg 180 193 1 4
    python3 tools/film/pack.py "$W/wide" --tall "$W/tall" --chapters 1,53,81,121,161,191; mv src/assets/film/* results/ ;;
esac
[ -n "$(ls -A results)" ]; find results -type f | head -20
