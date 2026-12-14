# Lean test image: Node + Playwright with only Chromium's headless shell (no full browser bundle).
# The repo is not copied in; mount it read-only at run time (see tests/run-all.sh).
FROM node:22-bookworm-slim

ARG PLAYWRIGHT_VERSION=1.66.0
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    NODE_PATH=/usr/local/lib/node_modules

RUN npm install -g playwright@${PLAYWRIGHT_VERSION} \
 && playwright install --with-deps --only-shell chromium \
 && npm cache clean --force \
 && rm -rf /var/lib/apt/lists/* /tmp/*

USER node
WORKDIR /repo
CMD ["sh", "tests/run-all.sh"]
