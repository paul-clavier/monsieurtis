#!/bin/sh
# Starts one of Ory's servers: `serve.sh kratos serve all …`.
#
# Neon stops a database after 5 minutes without a query, and closes its connections.
# The servers would fail on the next call, as they are paused meanwhile and don't
# notice. So they never use a connection older than that.
set -eu
case "$DSN" in *\?*) separator="&" ;; *) separator="?" ;; esac
export DSN="${DSN}${separator}max_conn_lifetime=4m"
exec "$@"
