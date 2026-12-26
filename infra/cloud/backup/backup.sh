#!/bin/sh
# DATABASES="linlin=DATABASE_URL": each name, and the variable with its address.
# Restore one with: pg_restore --no-owner --dbname "$DATABASE_URL" <file>
set -eu

export RCLONE_CONFIG_BUCKET_TYPE=s3
export RCLONE_CONFIG_BUCKET_PROVIDER="${S3_PROVIDER:-Cloudflare}"
export RCLONE_CONFIG_BUCKET_ENDPOINT="$S3_ENDPOINT"
export RCLONE_CONFIG_BUCKET_ACCESS_KEY_ID="$S3_ACCESS_KEY_ID"
export RCLONE_CONFIG_BUCKET_SECRET_ACCESS_KEY="$S3_SECRET_ACCESS_KEY"
# The key only opens the bucket's content.
export RCLONE_S3_NO_CHECK_BUCKET=true

now=$(date -u +%Y-%m-%dT%H%M%SZ)
for entry in $DATABASES; do
    name=${entry%%=*}
    url=$(printenv "${entry#*=}")
    file=$(mktemp)
    # To a file first: half a dump must not look like a backup.
    pg_dump --format=custom --no-owner --no-acl --file="$file" "$url"
    pg_restore --list "$file" >/dev/null
    rclone copyto "$file" "bucket:$S3_BUCKET/dbBackup/$name/$now.dump"
    echo "$name: $(wc -c <"$file") bytes"
    rm "$file"
done
