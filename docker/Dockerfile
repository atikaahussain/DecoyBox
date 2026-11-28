# Builds the decoybox-sandbox image used for both containers in a run.
# Python 3.12 slim plus strace, which records the files a package opens.
# The tripwire and runner scripts are copied in; nothing else from the project is.
# Everything runs as the unprivileged user 'victim', whose home holds the decoy files.
# Build it with: docker build -t decoybox-sandbox -f docker/Dockerfile .
FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends strace \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir setuptools wheel
RUN useradd -m victim
COPY decoybox/tripwire.py /opt/tripwire.py
COPY docker/runner.py /opt/runner.py
USER victim
