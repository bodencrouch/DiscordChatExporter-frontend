#!/bin/bash
set -e
mkdir -p /dcef/cache/preprocess

mkdir -p /dcef/cache/db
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
printf '%s\n' "$mongo_major_version" > "$version_file"
cd /dcef/backend/preprocess
python main_mongo.py docker
cd /dcef/backend/fastapi
python prod.py &
echo "############################################################"
echo "# Open http://127.0.0.1:21011/ in your browser to view GUI #"
echo "############################################################"
exec nginx -c /dcef/backend/nginx/conf/nginx-docker.conf
