# Prepares what the identity service needs, then exits. See setup.ts.
# The versions are those the service runs: `ory_versions` in variables.tf.
ARG KRATOS_VERSION
ARG HYDRA_VERSION
ARG KETO_VERSION
FROM oryd/kratos:${KRATOS_VERSION} AS kratos
FROM oryd/hydra:${HYDRA_VERSION} AS hydra
FROM oryd/keto:${KETO_VERSION} AS keto

FROM oven/bun:1.4.5-alpine
COPY --from=kratos /usr/bin/kratos /usr/bin/kratos
COPY --from=hydra /usr/bin/hydra /usr/bin/hydra
COPY --from=keto /usr/bin/keto /usr/bin/keto
COPY setup.ts /setup.ts
USER bun
CMD ["bun", "/setup.ts"]
