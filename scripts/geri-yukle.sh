#!/bin/sh
# Yedeği Docker kurulumuna geri yükler. DİKKAT: var olan veritabanının yerini alır.
#   ./scripts/geri-yukle.sh yedek/masterstore-....dump [yedek/kapaklar-....tar.gz]
set -eu
dump="$(realpath "${1:?Kullanım: $0 <veritabanı yedeği> [kapak yedeği]}")"
covers="${2:+$(realpath "$2")}"
cd "$(dirname "$0")/.."

printf 'Şu anki veritabanı silinip %s yüklenecek. Sürdürmek için "evet" yazın: ' "$(basename "$dump")"
read -r answer
[ "$answer" = "evet" ] || { echo "Vazgeçildi."; exit 1; }

docker compose exec -T db pg_restore --list < "$dump" > /dev/null
docker compose stop app cron
docker compose exec -T db pg_restore -U masterstore -d masterstore --clean --if-exists --no-owner --single-transaction --exit-on-error < "$dump"
# Yedek eski bir sürümdense eksik göçler uygulanır; ardından uygulama yeniden açılır.
docker compose up -d
if [ -n "$covers" ]; then docker compose exec -T app tar -C /data -xzf - < "$covers"; fi
echo "Geri yükleme tamamlandı."
