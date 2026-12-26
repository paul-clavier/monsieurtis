# Dumps the databases of an app into its bucket. The major version of Postgres
# must be that of the databases, or a later one.
FROM postgres:18-alpine
RUN apk add --no-cache rclone
COPY backup.sh /backup.sh
USER postgres
ENTRYPOINT ["/bin/sh", "/backup.sh"]
