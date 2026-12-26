# Everything of the identity service but Crocus: the Ory servers, the proxy in
# front of them, their config, and the job that prepares them. One image, that
# each container starts with its own command (see ../service.tf):
#
#   caddy run --config /config/Caddyfile
#   /serve.sh kratos serve all --config /config/kratos.yaml --watch-courier
#   /serve.sh hydra serve all --config /config/hydra.yaml
#   /serve.sh keto serve all --config /config/keto.yaml
#   bun /setup.ts
#
# Read the release notes before a new version: setup.ts migrates the databases,
# and an older version can't read them afterwards.
FROM oryd/kratos:v1.3.1 AS kratos
FROM oryd/hydra:v26.2.0 AS hydra
FROM oryd/keto:v0.12.0 AS keto
FROM caddy:2.10.2-alpine AS caddy

FROM oven/bun:1.4.5-alpine
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY --from=kratos /usr/bin/kratos /usr/bin/kratos
COPY --from=hydra /usr/bin/hydra /usr/bin/hydra
COPY --from=keto /usr/bin/keto /usr/bin/keto
COPY config /config
COPY setup.ts serve.sh /
USER bun
CMD ["bun", "/setup.ts"]
