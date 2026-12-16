#!/bin/bash
set -e
mkdir -p /dcef/cache/preprocess /dcef/cache/db
version_file=/dcef/cache/db-mongodb-major-version
mongo_major_version=$(mongod --version | sed -n 's/^db version v\([0-9]*\)\..*/\1/p')
if [ -z "$mongo_major_version" ]; then
	echo "Could not determine the MongoDB version." >&2
	exit 1
fi
recorded_version=
if [ -f "$version_file" ]; then recorded_version=$(cat "$version_file"); fi
if [ -n "$(ls -A /dcef/cache/db)" ] && [ "$recorded_version" != "$mongo_major_version" ]; then
	echo "The database cache belongs to a different or unknown MongoDB major version." >&2
	echo "Use the original MongoDB version with this cache, or import your exports into a fresh cache volume." >&2
	exit 1
fi

mongo_log=/dcef/cache/mongod.log
if ! mongod --dbpath "/dcef/cache/db/" --wiredTigerCacheSizeGB 1.5 --fork --logpath "$mongo_log"; then
	if [ -f "$mongo_log" ]; then tail -n 25 "$mongo_log"; fi
	echo "MongoDB failed to start. DCEF did not import or open the archive." >&2
	exit 1
fi
api_pid=
nginx_pid=
shutdown() {
	if [ -n "$nginx_pid" ]; then kill -QUIT "$nginx_pid" 2>/dev/null || true; fi
	if [ -n "$api_pid" ]; then kill -TERM "$api_pid" 2>/dev/null || true; fi
	if [ -n "$nginx_pid" ]; then wait "$nginx_pid" 2>/dev/null || true; fi
	if [ -n "$api_pid" ]; then wait "$api_pid" 2>/dev/null || true; fi
	mongod --dbpath /dcef/cache/db/ --shutdown
}
trap shutdown EXIT
trap 'exit 0' TERM INT

printf '%s\n' "$mongo_major_version" > "$version_file"
cd /dcef/backend/preprocess
python main_mongo.py docker

cd /dcef/backend/fastapi
python prod.py &
api_pid=$!
nginx -c /dcef/backend/nginx/conf/nginx-docker.conf &
nginx_pid=$!
echo "Open http://127.0.0.1:21011/ to view the archive."

wait -n "$api_pid" "$nginx_pid"
