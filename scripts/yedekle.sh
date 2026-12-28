#!/bin/sh
# Docker kurulumunun veritabanını ve yüklenen kapaklarını yedekler.
#   ./scripts/yedekle.sh [hedef-klasör]     (varsayılan: ./yedek)
set -eu
cd "$(dirname "$0")/.."
target="${1:-./yedek}"
stamp="$(date +%Y%m%d-%H%M%S)"
umask 077
mkdir -p "$target"

# Yarım kalan yedek geçerli dosyanın yerini almasın.
docker compose exec -T db pg_dump -U masterstore -d masterstore -Fc > "$target/.db.tmp"
docker compose exec -T db pg_restore --list < "$target/.db.tmp" > /dev/null
mv "$target/.db.tmp" "$target/masterstore-$stamp.dump"

docker compose exec -T app tar -C /data -czf - uploads > "$target/.kapak.tmp"
mv "$target/.kapak.tmp" "$target/kapaklar-$stamp.tar.gz"

# 14 günden eski yedekler silinir.
find "$target" -maxdepth 1 -type f \( -name 'masterstore-*.dump' -o -name 'kapaklar-*.tar.gz' \) -mtime +14 -delete
echo "Yedek alındı: $target/masterstore-$stamp.dump, $target/kapaklar-$stamp.tar.gz"
