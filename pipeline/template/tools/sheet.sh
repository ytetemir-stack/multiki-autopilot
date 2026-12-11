# usage: sh tools/sheet.sh name t1 t2 t3 ...  -> out/chk/name.jpg (contact strip)
export PLAYWRIGHT_CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
R=~/lemo-opuscar/core/render; n=$1; shift; ins=""; fl=""; i=0
for t in "$@"; do node $R/still.mjs . $t --size 1080x1920 --out out/chk --prefix c_ >/dev/null 2>&1; ins="$ins -i out/chk/c_$t.jpg"; fl="$fl[$i]scale=300:-1[v$i];"; i=$((i+1)); done
st=""; for k in $(seq 0 $((i-1))); do st="$st[v$k]"; done
ffmpeg -v error -y $ins -filter_complex "${fl}${st}hstack=$i" out/chk/$n.jpg
