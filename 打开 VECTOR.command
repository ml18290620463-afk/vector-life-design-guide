#!/bin/zsh
cd -- "${0:A:h}" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
export HOST=127.0.0.1 VITE_DEV_HOST=127.0.0.1 PORT=3000 VITE_DEV_PORT=3000
if [[ "${1:-}" == "--now-mobile" ]]; then
  url='http://127.0.0.1:3000/now?preview=mobile'
else
  url='http://127.0.0.1:3000/future?preview=web'
fi

vector_ready() {
  /usr/bin/curl --noproxy '*' -fs --max-time 2 "$url" | /usr/bin/grep -q '<title>VECTOR'
}

if vector_ready; then
  /usr/bin/open "$url"
  exit $?
fi
if /usr/bin/curl --noproxy '*' -s --max-time 2 -o /dev/null "$url"; then
  echo '3000 端口已有其他服务，未启动 VECTOR。'
  exit 1
fi
echo "正在打开 VECTOR $url"
echo '请保留此终端窗口，可以最小化。按 Control + C 停止预览。'
(
  for attempt in {1..60}; do
    if vector_ready; then
      /usr/bin/open "$url"
      exit
    fi
    sleep 0.5
  done
  echo "启动时间较长，稍后可手动打开 $url"
) &
watcher=$!
trap 'kill "$watcher" 2>/dev/null || true' EXIT
npm run dev
