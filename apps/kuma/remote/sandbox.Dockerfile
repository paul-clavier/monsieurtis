# One session: Pi, and the machine its commands run on.
FROM node:24-bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl git jq python3 ripgrep fd-find unzip \
 && ln -s /usr/bin/fdfind /usr/local/bin/fd \
 && rm -rf /var/lib/apt/lists/* \
 && usermod --login agent --home /home/agent --move-home node \
 && groupmod --new-name agent node \
 && mkdir /work
WORKDIR /kuma
RUN echo '{"type":"module"}' > package.json \
 && npm install --omit=dev --no-audit --no-fund @earendil-works/pi-coding-agent@1.11.0
COPY runner.mjs pi-extension.js /kuma/
CMD ["node", "/kuma/runner.mjs"]
